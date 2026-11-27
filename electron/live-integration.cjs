const fs = require('node:fs/promises');
const path = require('node:path');
const createLiveZoom = require('./live-zoom.cjs');
const { t } = require('./i18n.cjs');
const shortcutDefaults = {
  live: 'CommandOrControl+4',
  draw: 'CommandOrControl+Shift+4',
  panModifier: 'Space',
  zoomIn: 'CommandOrControl+Alt+Up',
  zoomOut: 'CommandOrControl+Alt+Down',
};
module.exports = async function integrate({
  win,
  app,
  ipcMain,
  globalShortcut,
  screen,
  onChange,
  ensureEscape,
  isOverlayHidden = () => false,
  nativeFactory = () => require('./magnification-native.cjs')(),
  systemFactory,
  helperFactory,
  log = () => {},
  // [{ accelerator, label }] held by the app's own shortcuts (never duplicated here).
  otherShortcuts = () => [],
  // Zoom-mode adapter hook: returns true when another mode handles the command.
  intercept = () => false,
}) {
  let shortcutsSuspended = false;
  let native;
  try {
    native = nativeFactory();
  } catch (error) {
    console.warn('Live Zoom unavailable:', error.message);
  }
  let escapeOwned = false,
    panTimer = null,
    config = { ...shortcutDefaults },
    conflicts = [],
    owned = [],
    zoomOwned = [],
    zoomQueue = Promise.resolve(),
    wheelRemainder = 0,
    lastLogged = '',
    lastRecovery = 0;
  const file = path.join(app.getPath('userData'), 'live-shortcuts.json');
  try {
    config = { ...config, ...JSON.parse(await fs.readFile(file, 'utf8')) };
  } catch {}
  let system = null,
    helper = null,
    helperEntering = false,
    originalForeground = null,
    previousContentProtection = null,
    desktopVisual = null,
    visualFailure = null;
  const overlayShown = () =>
    !isOverlayHidden() && !win.isDestroyed() && win.isVisible() && !win.isMinimized();
  const protectOverlay = () => {
    if (previousContentProtection === null) previousContentProtection = win.isContentProtected();
    win.setContentProtection(true);
    if (!win.isContentProtected())
      throw new Error('Windows did not enable InkDesk capture exclusion');
  };
  const syncVisual = (value) => {
    if (value.mode === 'NORMAL' || isOverlayHidden() || !win.isVisible()) {
      desktopVisual?.stop();
      return;
    }
    try {
      desktopVisual ??= require('./desktop-magnifier.cjs')({
        win,
        enableCaptureExclusion: protectOverlay,
        onError: (error) => {
          visualFailure = error;
          notifyError(error);
          leave().catch(notifyError);
        },
      });
      desktopVisual.apply(value);
      visualFailure = null;
    } catch (error) {
      visualFailure = error;
      notifyError(error);
      queueMicrotask(() => leave().catch(notifyError));
    }
  };
  const restoreProtection = () => {
    if (previousContentProtection === null) return;
    if (!win.isDestroyed()) win.setContentProtection(previousContentProtection);
    previousContentProtection = null;
  };
  const controller = createLiveZoom({
    native,
    displayCount: () => screen.getAllDisplays().length,
    publish: (state) => {
      if (state.mode !== 'LIVE_ZOOM_PAN') {
        clearInterval(panTimer);
        panTimer = null;
      }
      if (win.isDestroyed()) return;
      syncZoomShortcuts(state.mode);
      const interact = state.mode === 'LIVE_ZOOM_INTERACT';
      win.setFocusable(!interact);
      if (state.mode === 'NORMAL' && escapeOwned) {
        globalShortcut.unregister('Escape');
        escapeOwned = false;
      }
      if (!win.isDestroyed())
        win.webContents.send('live:changed', {
          ...state,
          shortcuts: config,
          conflicts,
          displays: screen.getAllDisplays(),
          selectedDisplay: screen.getDisplayMatching?.(win.getBounds())?.id,
        });
      onChange?.();
    },
  });
  const decorate = (value) => ({
    ...value,
    shortcuts: config,
    conflicts: [...conflicts],
    displays: screen.getAllDisplays().map((display) => ({
      id: display.id,
      label: display.label || String(display.id),
      scaleFactor: display.scaleFactor,
      bounds: display.bounds,
    })),
    selectedDisplay: screen.getDisplayMatching?.(win.getBounds())?.id,
  });
  const state = () =>
    decorate(
      helper
        ? helper.state()
        : system && (!controller.capabilities().available || system.state().mode !== 'NORMAL')
          ? system.state()
          : controller.state(),
    );
  if (helperFactory)
    helper = helperFactory({
      externalVisual: true,
      log,
      // A relaunched helper starts with mouse gestures disabled; without this,
      // Win+Alt+wheel stopped working after the helper was lost and reconnected.
      onConnect: () => syncMouse(),
      // The helper process can drop its pipe unexpectedly (seen right after a
      // fast wheel zoom). Reconnect and restore the zoom instead of leaving the
      // user at 100%; at most once per 10 s so a persistent failure cannot loop.
      onLost: (previous) => {
        const now = Date.now();
        if (!overlayShown() || now - lastRecovery < 10000) return;
        lastRecovery = now;
        const scale = Math.max(1, Math.min(8, Number(previous.view?.scale) || 1));
        const mode = previous.mode === 'LIVE_ZOOM_PAN' ? 'LIVE_ZOOM_DRAW' : previous.mode;
        log(`helper lost; recovering ${mode} ${Math.round(scale * 100)}%`);
        zoomQueue = zoomQueue
          .then(() => (overlayShown() && state().mode === 'NORMAL' ? enter(mode, scale) : null))
          .then(() => log('recovery done'))
          .catch((error) => {
            log('recovery failed: ' + error.message);
            notifyError(error);
          });
      },
      getOverlayWindow: () => {
        const handle = win.getNativeWindowHandle();
        return (
          handle.length === 8 ? handle.readBigUInt64LE() : BigInt(handle.readUInt32LE())
        ).toString();
      },
      onGesture: (gesture) => {
        if (!overlayShown()) return;
        wheelRemainder += gesture.delta;
        const steps = Math.trunc(wheelRemainder / 120);
        wheelRemainder -= steps * 120;
        if (!steps) return;
        // Win+Alt+wheel must go through the zoom-mode adapter too; otherwise it
        // started Live Zoom even while Snapshot mode was selected.
        if (state().mode === 'NORMAL' && intercept('wheel', steps)) return;
        zoomQueue = zoomQueue
          .then(async () => {
            if (!overlayShown()) return;
            if (state().mode === 'NORMAL') {
              if (steps > 0) await enter('LIVE_ZOOM_DRAW', Math.min(8, 1 + steps * 0.25));
            } else {
              if (state().mode === 'LIVE_ZOOM_INTERACT') await enter('LIVE_ZOOM_DRAW');
              await command('zoom', Math.max(1, Math.min(8, state().view.scale + steps * 0.25)));
            }
          })
          .catch(notifyError);
      },
      onChange: (value) => {
        const summary = `${value.mode} ${Math.round((value.view?.scale || 1) * 100)}%${value.error ? ' error=' + value.error : ''}`;
        if (summary !== lastLogged) log('state ' + (lastLogged = summary));
        syncVisual(value);
        if (value.mode === 'NORMAL' && !helperEntering) restoreProtection();
        syncZoomShortcuts(value.mode);
        if (value.mode === 'NORMAL' && escapeOwned && !helperEntering) {
          globalShortcut.unregister('Escape');
          escapeOwned = false;
        }
        if (win.isDestroyed()) return;
        win.setFocusable(value.mode !== 'LIVE_ZOOM_INTERACT');
        win.webContents.send('live:changed', decorate(value));
        onChange?.();
      },
    });
  // The signed UIAccess helper must be installed under Program Files. When it is
  // missing (dev checkout, local build), use Windows Magnifier instead of failing
  // the startup probe and every Live Zoom request with a "not installed" error.
  if (helper && !helper.state().capabilities.available) {
    log(
      'native helper unavailable, using Windows Magnifier: ' + helper.state().capabilities.reason,
    );
    helper.dispose();
    helper = null;
  }
  if (systemFactory && !helper)
    system = systemFactory({
      native,
      onChange: (value) => {
        if (win.isDestroyed()) return;
        syncZoomShortcuts(value.mode);
        win.setFocusable(value.mode !== 'LIVE_ZOOM_INTERACT');
        win.webContents.send('live:changed', decorate(value));
        onChange?.();
      },
    });
  async function enter(mode, initialScale = 1) {
    if (state().mode === 'NORMAL') originalForeground = native?.foreground?.();
    if (helper) {
      if (!helper.state().capabilities.available)
        throw new Error(helper.state().capabilities.reason);
      if (ensureEscape) ensureEscape();
      else if (!escapeOwned) {
        if (!globalShortcut.register('Escape', () => command('exit').catch(notifyError)))
          throw new Error('Escape is reserved by another application');
        escapeOwned = true;
      }
      helperEntering = true;
      try {
        await helper.enter(mode, initialScale);
        if (visualFailure) throw visualFailure;
        if (!isOverlayHidden() && mode !== 'LIVE_ZOOM_INTERACT') {
          win.setAlwaysOnTop(true, 'screen-saver');
          win.show();
          win.moveTop();
          win.focus();
        }
        return state();
      } catch (error) {
        if (helper.state().mode === 'NORMAL') {
          restoreProtection();
          if (escapeOwned) {
            globalShortcut.unregister('Escape');
            escapeOwned = false;
          }
        }
        throw error;
      } finally {
        helperEntering = false;
      }
    }
    if (system && (!controller.capabilities().available || system.state().mode !== 'NORMAL')) {
      await system.enter(mode);
      if (mode === 'LIVE_ZOOM_DRAW') {
        win.show();
        win.focus();
      }
      return state();
    }
    if (!controller.capabilities().available) throw new Error(controller.capabilities().reason);
    if (ensureEscape) ensureEscape();
    else if (!escapeOwned) {
      if (!globalShortcut.register('Escape', () => command('exit').catch(notifyError)))
        throw new Error('Escape is reserved by another application; Live Zoom was not activated.');
      escapeOwned = true;
    }
    try {
      await controller.enter(mode);
      if (mode !== 'LIVE_ZOOM_INTERACT') {
        win.show();
        win.focus();
      }
      return state();
    } catch (error) {
      if (controller.state().mode === 'NORMAL' && escapeOwned) {
        globalShortcut.unregister('Escape');
        escapeOwned = false;
      }
      throw error;
    }
  }
  async function command(action, value) {
    if (isOverlayHidden() && ['toggle', 'draw', 'mode', 'zoom', 'pan-start'].includes(action))
      return state();
    if (state().mode === 'NORMAL' && intercept(action, value)) return state();
    if (action === 'toggle') return state().mode === 'NORMAL' ? enter('LIVE_ZOOM_DRAW') : leave();
    if (action === 'draw')
      return enter(state().mode === 'LIVE_ZOOM_DRAW' ? 'LIVE_ZOOM_INTERACT' : 'LIVE_ZOOM_DRAW');
    if (action === 'mode') return enter(value);
    if (helper && ['zoom', 'pan-start', 'pan-end'].includes(action)) {
      const result = await helper.command(action, value);
      if (visualFailure) throw visualFailure;
      return result;
    }
    if (action === 'exit') return leave();
    if (action === 'suspend') return leave(true);
    if (system && system.state().mode !== 'NORMAL' && ['zoom', 'pan-start'].includes(action))
      throw new Error(
        'Windows Magnifier: Win +/− để zoom, Ctrl+Alt+mũi tên để pan, Win+Esc để tắt.',
      );
    if (action === 'zoom') {
      if (!Number.isFinite(value) || value < 1 || value > 8)
        throw new Error('Zoom must be between 1 and 8');
      return controller.zoom(value);
    }
    if (action === 'pan-start') {
      controller.panStart();
      clearInterval(panTimer);
      panTimer = setInterval(() => {
        try {
          controller.panTick();
        } catch (error) {
          clearInterval(panTimer);
          panTimer = null;
          console.error(error);
        }
      }, 16);
      panTimer.unref();
      return state();
    }
    if (action === 'pan-end') {
      clearInterval(panTimer);
      panTimer = null;
      return controller.panEnd();
    }
    throw new Error('Unknown Live Zoom command');
  }
  const leave = async (suspend = false) => {
    log(suspend ? 'leave Live Zoom (overlay hidden)' : 'leave Live Zoom (exit)');
    const result = await (helper
      ? helper.command('exit')
      : system && system.state().mode !== 'NORMAL'
        ? system.leave()
        : controller.exit());
    restoreProtection();
    clearInterval(panTimer);
    panTimer = null;
    if (escapeOwned) {
      globalShortcut.unregister('Escape');
      escapeOwned = false;
    }
    if (!win.isDestroyed()) {
      win.webContents.send('command', { type: suspend ? 'suspend-overlay' : 'reset-overlay' });
      if (originalForeground) native?.restoreForeground?.(originalForeground);
    }
    originalForeground = null;
    return result;
  };
  const notifyError = (error) => {
    log('error: ' + error.message);
    if (!win.isDestroyed()) win.webContents.send('live:error', error.message);
  };
  // Own zoom accelerators only during Live Zoom, leaving normal app shortcuts alone.
  function syncZoomShortcuts(mode) {
    if (shortcutsSuspended) return;
    const active = mode?.startsWith('LIVE_ZOOM_');
    const wanted = active ? [config.zoomIn, config.zoomOut] : [];
    if (
      wanted.length === zoomOwned.length &&
      wanted.every((key, index) => key === zoomOwned[index])
    )
      return;
    zoomOwned.forEach((key) => globalShortcut.unregister(key));
    zoomOwned = [];
    for (const [index, key] of wanted.entries()) {
      if (
        globalShortcut.register(key, () => {
          zoomQueue = zoomQueue
            .then(async () => {
              if (isOverlayHidden() || !state().mode.startsWith('LIVE_ZOOM_')) return;
              const scale = Math.max(
                1,
                Math.min(
                  8,
                  Math.round(((state().view?.scale || 1) + (index === 0 ? 0.25 : -0.25)) * 100) /
                    100,
                ),
              );
              await command('zoom', scale);
            })
            .catch(notifyError);
        })
      )
        zoomOwned.push(key);
      else if (!conflicts.includes(key)) conflicts.push(key);
    }
  }
  function validate(next) {
    if (!next || !['Space', 'Alt'].includes(next.panModifier))
      throw new Error('Pan modifier must be Space or Alt');
    for (const key of ['live', 'draw', 'zoomIn', 'zoomOut']) {
      if (
        typeof next[key] !== 'string' ||
        next[key].length > 80 ||
        !/^(CommandOrControl|Control|Ctrl|Alt)\+(?:(?:Shift|Alt|Control|Ctrl)\+)*(?:[A-Za-z0-9]|Up|Down)$/.test(
          next[key],
        )
      )
        throw new Error(
          'Use a modified letter, digit or Up/Down shortcut, for example Ctrl+Alt+Up.',
        );
    }
    const normalized = (key) => {
      const parts = key
          .toLowerCase()
          .replace(/commandorcontrol|control/g, 'ctrl')
          .split('+'),
        letter = parts.pop();
      if (new Set(parts).size !== parts.length) throw new Error('Duplicate shortcut modifier');
      return [...parts.sort(), letter].join('+');
    };
    const keys = ['live', 'draw', 'zoomIn', 'zoomOut'].map((key) => normalized(next[key]));
    const reserved = [
      'ctrl+alt+d',
      'ctrl+alt+i',
      'ctrl+alt+t',
      'ctrl+s',
      'ctrl+o',
      'ctrl+z',
      'ctrl+shift+z',
    ];
    if (
      new Set(keys).size !== keys.length ||
      keys.some((key) => reserved.map(normalized).includes(key))
    )
      throw new Error('Shortcut conflicts with another InkDesk action.');
    for (const { accelerator, label } of otherShortcuts()) {
      let other;
      try {
        other = normalized(accelerator);
      } catch {
        continue;
      }
      if (keys.includes(other)) throw new Error(t('sc.duplicate', { label }));
    }
  }
  function register(next) {
    next = { ...shortcutDefaults, ...next };
    validate(next);
    if (shortcutsSuspended) {
      // Recording a key: probe availability only; the keys are registered on resume.
      const busy = ['live', 'draw', 'zoomIn', 'zoomOut'].filter(
        (key) =>
          next[key] !== config[key] &&
          !(
            globalShortcut.register(next[key], () => {}) &&
            (globalShortcut.unregister(next[key]), true)
          ),
      );
      if (busy.length)
        throw new Error('Shortcut unavailable: ' + busy.map((key) => next[key]).join(', '));
      config = { ...next };
      conflicts = [];
      return;
    }
    const old = config,
      previousOwned = [...owned];
    previousOwned.forEach((key) => globalShortcut.unregister(key));
    owned = [];
    const failed = [];
    for (const [key, action] of [
      [next.live, 'toggle'],
      [next.draw, 'draw'],
    ]) {
      if (globalShortcut.register(key, () => command(action).catch(notifyError))) owned.push(key);
      else failed.push(key);
    }
    if (failed.length) {
      owned.forEach((key) => globalShortcut.unregister(key));
      owned = [];
      for (const [key, action] of [
        [old.live, 'toggle'],
        [old.draw, 'draw'],
      ])
        if (
          previousOwned.includes(key) &&
          globalShortcut.register(key, () => command(action).catch(notifyError))
        )
          owned.push(key);
      conflicts = failed;
      throw new Error('Shortcut unavailable: ' + failed.join(', '));
    }
    config = { ...next };
    conflicts = [];
    syncZoomShortcuts(state().mode);
  }
  const syncMouse = () => {
    wheelRemainder = 0;
    return helper?.command('gestures-enabled', overlayShown()).catch(notifyError);
  };
  if (helper) {
    helper
      .probe()
      .then((value) => {
        if (value.capabilities.mouseGestures) return syncMouse();
      })
      .catch(notifyError);
    win.on('show', syncMouse);
    win.on('hide', syncMouse);
    win.on('move', syncMouse);
    win.on('minimize', syncMouse);
    win.on('restore', syncMouse);
  }
  try {
    register(config);
  } catch (error) {
    conflicts = [error.message];
    console.warn(error.message);
  }
  ipcMain.handle('live:get', () => state());
  ipcMain.handle('live:command', async (_event, { action, value } = {}) => {
    if (action !== 'zoom') log(`command ${action}${value !== undefined ? ' ' + value : ''}`);
    try {
      return await command(action, value);
    } catch (error) {
      log(`command ${action} failed: ${error.message}`);
      notifyError(error);
      throw error;
    }
  });
  ipcMain.handle('live:shortcuts', async (_event, next) => {
    register(next);
    await fs.writeFile(file, JSON.stringify(config, null, 2));
    onChange?.();
    // Settings shows the keys from the live state; publish the new ones.
    if (!win.isDestroyed()) win.webContents.send('live:changed', state());
    return state();
  });
  const restore = () => {
    try {
      Promise.resolve(leave()).catch(notifyError);
    } catch (error) {
      notifyError(error);
    }
  };
  const displayChanged = () => {
    if (helper?.reset) helper.reset().then(syncMouse).catch(notifyError);
    else restore();
  };
  screen.on('display-added', displayChanged);
  screen.on('display-removed', displayChanged);
  screen.on('display-metrics-changed', displayChanged);
  win.on('blur', () => {
    clearInterval(panTimer);
    panTimer = null;
    if (helper) helper.command('pan-end').catch(notifyError);
    else if (!system || system.state().mode === 'NORMAL') controller.panEnd();
  });
  win.webContents.on('render-process-gone', restore);
  win.webContents.on('did-start-loading', restore);
  app.on('before-quit', restore);
  const liveLabels = {
    live: 'live.toggle',
    draw: 'live.draw',
    zoomIn: 'live.zoomIn',
    zoomOut: 'live.zoomOut',
  };
  return {
    state,
    command,
    enter,
    shortcutList: () =>
      Object.entries(liveLabels).map(([key, label]) => ({
        accelerator: config[key],
        label: t(label),
      })),
    // Release (true) / restore (false) every Live Zoom hotkey while a key is recorded.
    suspendShortcuts(value) {
      if (value === shortcutsSuspended) return;
      if (value) {
        owned.forEach((key) => globalShortcut.unregister(key));
        owned = [];
        zoomOwned.forEach((key) => globalShortcut.unregister(key));
        zoomOwned = [];
        shortcutsSuspended = true;
      } else {
        shortcutsSuspended = false;
        try {
          register(config);
        } catch (error) {
          conflicts = [error.message];
        }
        syncZoomShortcuts(state().mode);
      }
    },
    dispose: () => {
      helper?.dispose();
      desktopVisual?.dispose();
      restoreProtection();
      system?.dispose();
      clearInterval(panTimer);
      owned.forEach((key) => globalShortcut.unregister(key));
      zoomOwned.forEach((key) => globalShortcut.unregister(key));
      controller.dispose();
    },
  };
};
