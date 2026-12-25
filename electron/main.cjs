const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  globalShortcut,
  screen,
  Menu,
  Tray,
  nativeImage,
  desktopCapturer,
  shell,
  clipboard,
  ClipboardItem,
  protocol,
  safeStorage,
} = require('electron');
const captureRegion = require('./capture.cjs');
const { LIVE_ZOOM_ENABLED } = require('./zoom-modes.cjs');
const i18n = require('./i18n.cjs');
const manuals = require('./manuals.cjs');
// Manual CMS image assets (inkdesk-asset://); privileged schemes must be
// registered before the app is ready.
if (protocol) manuals.registerAssetScheme(protocol);
const { t } = i18n;
const fs = require('node:fs/promises');
const path = require('node:path');
let liveBridge,
  visibility,
  appShortcuts,
  reopenTimer,
  pendingClear,
  clearSequence = 0;
// Live Zoom / visibility diagnostics: %APPDATA%\inkdesk\live-debug.log (capped at 1 MB).
function debugLog(message) {
  try {
    const nodeFs = require('node:fs'),
      file = path.join(app.getPath('userData'), 'live-debug.log');
    try {
      if (nodeFs.statSync(file).size > 1024 * 1024) nodeFs.rmSync(file, { force: true });
    } catch {}
    nodeFs.appendFileSync(file, `${new Date().toISOString()} ${message}\n`);
  } catch {}
}
// Esc: stash + clear the drawings and hide in one step; F11 shows again.
async function clearAndHide(source = 'unknown') {
  debugLog('clear+hide requested by ' + source);
  if (pendingClear) return pendingClear;
  if (!win || win.isDestroyed() || visibility?.isHidden()) return;
  pendingClear = (async () => {
    const id = ++clearSequence;
    await new Promise((resolve, reject) => {
      const finish = (event, result) => {
        if (event.sender !== win.webContents || result.id !== id) return;
        cleanup();
        result.error ? reject(new Error(result.error)) : resolve();
      };
      const timeout = setTimeout(() => {
        cleanup();
        // The renderer cannot cancel an in-flight stash. If it completes later,
        // hide then, so a cleared canvas is never left visible.
        const late = (event, result) => {
          if (event.sender !== win.webContents || result.id !== id) return;
          ipcMain.removeListener('scene:stash-complete', late);
          if (!result.error && !win.isDestroyed()) visibility.hide().catch(console.error);
        };
        ipcMain.on('scene:stash-complete', late);
        setTimeout(() => ipcMain.removeListener('scene:stash-complete', late), 120000).unref();
        reject(new Error(t('stash.timeout')));
      }, 15000);
      const cleanup = () => {
        clearTimeout(timeout);
        ipcMain.removeListener('scene:stash-complete', finish);
      };
      ipcMain.on('scene:stash-complete', finish);
      win.webContents.send('command', { type: 'stash-clear', id });
    });
    await visibility.hide();
  })();
  try {
    return await pendingClear;
  } finally {
    pendingClear = null;
  }
}

let win,
  tray,
  passThrough = false,
  removedQueue = Promise.resolve(),
  interactionLock = false,
  capturing = false,
  // Manual CMS mode: the overlay window shows the Manual CMS (opaque, normal
  // z-order, taskbar button) instead of the transparent drawing overlay.
  manualsMode = false,
  regions = [],
  hoverTimer,
  recoveryQueue = Promise.resolve(),
  allowClose = false,
  closing = false;
const testMode = process.argv.includes('--smoke-test');
const devCheck = process.argv.includes('--verify-dev');
const backgroundCheck = process.argv.includes('--verify-background');
let devUrl;
if (!app.isPackaged && process.env?.INKDESK_DEV_URL) {
  const url = new URL(process.env.INKDESK_DEV_URL);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1')
    throw new Error('Development server must use HTTP on 127.0.0.1.');
  devUrl = url.href;
  process.on('message', (message) => {
    if (message?.type === 'inkdesk:dev-restart' || message?.type === 'inkdesk:dev-stop') app.quit();
  });
  process.on('disconnect', () => app.quit());
  process.on('SIGINT', () => app.quit());
}
const recoveryPath = () =>
  path.join(
    app.getPath('userData'),
    testMode ? 'smoke-recovery.excalidraw' : 'recovery.excalidraw',
  );
const mode = () => ({
  overlay: true,
  manuals: manualsMode,
  passThrough,
  hidden: visibility?.isHidden() || false,
  live: liveBridge?.state(),
});
function publishMode() {
  win.webContents.send('mode:changed', mode());
  if (tray) tray.setToolTip(passThrough ? t('tray.tipDesktop') : t('tray.tipDraw'));
}
function updateMouseTarget() {
  if (!win || win.isDestroyed() || capturing || visibility?.isHidden()) return;
  if (manualsMode) {
    win.setIgnoreMouseEvents(false);
    return;
  }
  const liveMode = liveBridge?.state().mode;
  if (liveMode === 'LIVE_ZOOM_INTERACT') {
    win.setIgnoreMouseEvents(true, { forward: true });
    return;
  }
  if (liveMode === 'LIVE_ZOOM_DRAW' || liveMode === 'LIVE_ZOOM_PAN') {
    win.setIgnoreMouseEvents(false);
    return;
  }
  const cursor = screen.getCursorScreenPoint(),
    bounds = win.getBounds();
  const x = cursor.x - bounds.x,
    y = cursor.y - bounds.y;
  const overTools = regions.some(
    (r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height,
  );
  win.setIgnoreMouseEvents(passThrough && !interactionLock && !overTools, { forward: true });
}
// The configurable "hide" key (default Esc) is only held while the overlay is visible.
function registerOverlayEscape() {
  // In Manual CMS mode Esc belongs to the app (dialogs, Preview, deselect).
  if (manualsMode) return true;
  return appShortcuts ? appShortcuts.registerHide() : false;
}
/**
 * Switches the overlay window between the drawing overlay (always on top,
 * transparent, no taskbar button, Esc = clear and hide) and the Manual CMS
 * (normal window level so other apps can come in front, taskbar button, Esc
 * handled in the page, never click-through).
 */
function setManualsMode(value) {
  const next = value === true;
  if (!win || win.isDestroyed()) return mode();
  if (next === manualsMode) {
    if (next) {
      win.show();
      win.focus();
    }
    return mode();
  }
  manualsMode = next;
  if (manualsMode) {
    appShortcuts?.unregisterHide();
    setPassThrough(false);
    win.setAlwaysOnTop(false);
    win.setSkipTaskbar(false);
    win.focus();
  } else {
    win.setSkipTaskbar(true);
    win.setAlwaysOnTop(true, 'screen-saver');
    if (!visibility?.isHidden()) registerOverlayEscape();
  }
  updateMouseTarget();
  publishMode();
  return mode();
}
/** Tray / dock: show the Manual CMS inside the overlay window. */
function openManuals() {
  if (!win || win.isDestroyed()) return;
  setManualsMode(true);
  win.webContents.send('command', { type: 'open-manuals' });
}
function setPassThrough(value) {
  if (!value) {
    visibility?.revealIntent();
    if (win) registerOverlayEscape();
  }
  if (liveBridge?.state().mode !== 'NORMAL' && liveBridge) {
    return liveBridge.enter(value ? 'LIVE_ZOOM_INTERACT' : 'LIVE_ZOOM_DRAW');
  }
  if (!win || win.isDestroyed()) return mode();
  passThrough = Boolean(value);
  updateMouseTarget();
  if (!passThrough) {
    win.show();
    win.focus();
  }
  publishMode();
  return mode();
}
// Shortcut/tray callbacks drop the promise setPassThrough may return in Live Zoom.
function togglePassThrough(value) {
  const report = (error) => {
    if (win && !win.isDestroyed()) win.webContents.send('live:error', error.message);
    else console.error(error);
  };
  try {
    const result = setPassThrough(value);
    if (typeof result?.then === 'function') result.then(undefined, report);
  } catch (error) {
    report(error);
  }
}
async function writeDurably(file, content) {
  const tmp = file + '.tmp',
    handle = await fs.open(tmp, 'w');
  try {
    await handle.writeFile(content);
    await handle.sync();
  } finally {
    await handle.close();
  }
  // Antivirus or the indexer can briefly lock the target on Windows.
  for (let attempt = 0; ; attempt++) {
    try {
      return await fs.rename(tmp, file);
    } catch (error) {
      if (attempt >= 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
}
// Windows groups windows and labels notifications by this ID (same as the
// installer's appId), so InkDesk never shows up as "Electron".
if (process.platform === 'win32') app.setAppUserModelId?.('com.inkdesk.app');
if (!app.requestSingleInstanceLock() && !testMode) app.quit();
else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      togglePassThrough(false);
    }
  });
  const startup = app.whenReady().then(async () => {
    i18n.init(app);
    let nativeCapture, windowList;
    if (process.platform === 'win32') {
      try {
        nativeCapture = require('./gdi-capture.cjs')();
      } catch (error) {
        console.warn('Windows region capture unavailable; using Electron fallback:', error.message);
      }
      try {
        windowList = require('./window-list.cjs')();
      } catch (error) {
        console.warn('Window snip unavailable:', error.message);
      }
    }
    // While a snip is being selected, the hide key (Esc) cancels the snip
    // instead of clearing and hiding the overlay, like Snipping Tool.
    let snipActive = false;
    // The Listing tool is active: Esc exits the tool instead of hiding.
    let listingActive = false;
    // An overlay popup (radial tool menu, Settings sheet) is open: Esc closes it.
    let popupActive = false;
    Menu.setApplicationMenu(null);
    let display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    win = new BrowserWindow({
      ...display.bounds,
      title: 'InkDesk',
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      show: false,
      resizable: false,
      skipTaskbar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        additionalArguments: testMode || devCheck || backgroundCheck ? ['--inkdesk-test'] : [],
      },
    });
    visibility = require('./overlay-visibility.cjs')({
      win,
      exitLive: async () => {
        await liveBridge?.command('suspend');
        win.webContents.send('command', { type: 'suspend-overlay' });
      },
      onShown: () => {
        passThrough = false;
        if (!registerOverlayEscape() && !appShortcuts?.isSuspended())
          win.webContents.send(
            'live:error',
            t('hide.busy', { key: appShortcuts?.get('hide') || 'Esc' }),
          );
        updateMouseTarget();
      },
      onHidden: () => appShortcuts?.unregisterHide(),
      onChange: publishMode,
    });
    const reportError = (error) => {
      if (!win.isDestroyed()) win.webContents.send('live:error', error.message);
    };
    // Zoom mode adapter (Settings → Zoom mode): Live Zoom or frozen snapshot.
    const zoomModes = await require('./zoom-modes.cjs')({
      app,
      win,
      liveBridge: () => liveBridge,
      log: debugLog,
    });
    ipcMain.handle('zoom-mode:get', () => zoomModes.state());
    ipcMain.handle('zoom-mode:set', (_event, value) => zoomModes.set(String(value)));
    // A user "show" (app start, F11, tray) lets the active zoom mode start its
    // session in the main UI (snapshot mode freezes the screen as background).
    // Shift+F11 restore deliberately does not, so the restored session wins.
    const showOverlay = () =>
      visibility
        .show()
        .then(() => {
          if (!visibility.isHidden()) zoomModes.onShow();
        })
        .catch(reportError);
    const handlers = {
      show: showOverlay,
      restore: async () => {
        try {
          // A failed Esc was already reported; still show and restore.
          await pendingClear?.catch(() => {});
          await visibility.show();
          win.webContents.send('command', { type: 'restore-last-removed' });
        } catch (error) {
          reportError(error);
        }
      },
      clearAll: () => {
        if (!win.isDestroyed()) win.webContents.send('command', { type: 'clear-all' });
      },
      drawOn: () => togglePassThrough(false),
      hide: () => {
        if (snipActive && !win.isDestroyed() && !visibility.isHidden()) {
          snipActive = false;
          win.webContents.send('command', { type: 'cancel-snip' });
          return;
        }
        if (popupActive && !win.isDestroyed() && !visibility.isHidden()) {
          popupActive = false;
          win.webContents.send('command', { type: 'close-popup' });
          return;
        }
        if (listingActive && !win.isDestroyed() && !visibility.isHidden()) {
          listingActive = false;
          win.webContents.send('command', { type: 'exit-listing' });
          return;
        }
        return clearAndHide('global hide shortcut').catch(reportError);
      },
    };
    appShortcuts = require('./app-shortcuts.cjs')({
      app,
      globalShortcut,
      handlers,
      otherShortcuts: () => liveBridge?.shortcutList?.() || [],
      onChange: (state) => {
        updateTrayMenu();
        if (!win.isDestroyed()) win.webContents.send('shortcuts:changed', state);
      },
    });
    await appShortcuts.load();
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || appShortcuts.isSuspended()) return;
      if (appShortcuts.matchesInput('hide', input)) {
        event.preventDefault();
        handlers.hide();
      }
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    // Same physical UI size whatever Windows scale/resolution the user picks.
    require('./ui-scale.cjs')({ win, screen, ipcMain, log: debugLog });
    screen.on?.('display-metrics-changed', (_event, changed) => {
      if (changed.id === display.id && !win.isDestroyed()) {
        // Exiting also resets the renderer (closing Static Capture); only do it
        // when a Live Zoom session is actually active.
        if (liveBridge && liveBridge.state().mode !== 'NORMAL')
          liveBridge.command('exit').catch(console.error);
        display = changed;
        win.setBounds(changed.bounds);
      }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.once('ready-to-show', () => {
      if (!visibility.isHidden()) {
        win.show();
        if (!testMode && !devCheck && !backgroundCheck) zoomModes.onShow();
      }
    });
    // PNG is used for reliable Windows tray support.
    // Multi-size .ico on Windows (sharp 16-24 px tray and taskbar icons).
    const icon = nativeImage.createFromPath(
      path.join(
        __dirname,
        process.platform === 'win32' ? '../assets/icon.ico' : '../assets/icon.png',
      ),
    );
    win.setIcon(icon);
    // Manual CMS: shown inside the overlay window (Manuals mode, see
    // setManualsMode); storage under userData/manuals.
    if (protocol) {
      const manualStore = manuals.createManualStore({
        root: path.join(app.getPath('userData'), testMode ? 'smoke-manuals' : 'manuals'),
        user: (() => {
          try {
            return require('node:os').userInfo().username;
          } catch {
            return '';
          }
        })(),
        trash: (folder) => shell.trashItem(folder),
      });
      // PDF export renders in hidden print windows (electron/manual-export.cjs).
      const exporter = require('./manual-export.cjs')({
        BrowserWindow,
        dialog,
        shell,
        app,
        store: manualStore,
        devUrl,
        distDir: path.join(__dirname, '../dist'),
        parentWindow: () => win,
      });
      manuals.registerManualIpc({
        ipcMain,
        protocol,
        store: manualStore,
        isTrusted: (event) => event.sender === win.webContents,
        openWindow: () => openManuals(),
        exporter,
        // Generate with AI: Claude writes a manual spec in TOON.
        ai: require('./ai-generate.cjs')({
          dialog,
          app,
          safeStorage,
          parentWindow: () => win,
        }),
      });
    }
    tray = new Tray(icon);
    const shortLabel = (accelerator) =>
      String(accelerator).replace('CommandOrControl', 'Ctrl').replace('Control', 'Ctrl');
    function updateTrayMenu() {
      if (!tray) return;
      tray.setContextMenu(
        Menu.buildFromTemplate([
          {
            label: t('tray.show', { key: shortLabel(appShortcuts.get('show')) }),
            click: showOverlay,
          },
          {
            label: t('tray.manuals'),
            click: openManuals,
          },
          { label: t('tray.update'), click: checkForUpdates },
          { type: 'separator' },
          { label: t('tray.quit'), click: () => app.quit() },
        ]),
      );
    }
    updateTrayMenu();
    tray.on('double-click', showOverlay);
    // Updates only when the user asks (tray or canvas right-click menu); see
    // electron/updater.cjs. Before installing, the renderer flushes the
    // drawing exactly like a normal close, then the queued writes finish.
    const updater = require('./updater.cjs')({
      app,
      dialog,
      shell,
      t,
      settingsFile: path.join(app.getPath('userData'), 'settings.json'),
      parentWindow: () => (win && !win.isDestroyed() && win.isVisible() ? win : null),
      onStatus: (text) => {
        if (tray) tray.setToolTip(text || (passThrough ? t('tray.tipDesktop') : t('tray.tipDraw')));
      },
      flushBeforeInstall: async () => {
        if (win && !win.isDestroyed()) {
          await new Promise((resolve) => {
            const timer = setTimeout(done, 4000);
            timer.unref?.();
            function done() {
              clearTimeout(timer);
              ipcMain.removeListener('window:flushed', done);
              resolve();
            }
            ipcMain.on('window:flushed', done);
            win.webContents.send('window:flush');
          });
        }
        await Promise.all([recoveryQueue.catch(() => {}), removedQueue.catch(() => {})]);
        // The installer closes every window; nothing is left to flush.
        allowClose = true;
      },
    });
    function checkForUpdates() {
      return updater.check().catch((error) => {
        console.error('Update check failed:', error);
        return 'failed';
      });
    }
    ipcMain.handle('update:check', (event) =>
      event.sender === win.webContents ? checkForUpdates() : 'denied',
    );
    // Settings → Updates: mode radio buttons, version and "Check now".
    ipcMain.handle('update:state', () => updater.state());
    ipcMain.handle('update:set-mode', (event, value) => {
      if (event.sender !== win.webContents) throw new Error('denied');
      updater.setMode(String(value));
      return updater.state();
    });
    if (!testMode && !devCheck && !backgroundCheck) updater.scheduleStartupCheck();
    const unavailable = appShortcuts.registerAll();
    reopenTimer = setInterval(() => appShortcuts.ensureShow(), 2000);
    reopenTimer.unref();
    if (!registerOverlayEscape()) unavailable.push(appShortcuts.get('hide'));
    // Key recording (Settings → phím tắt): release every global hotkey so the
    // pressed keys reach the recorder. Losing focus ends it, so the hotkeys
    // never stay released while the user is in another app.
    const suspendShortcuts = (value) => {
      const state = appShortcuts.suspend(value);
      liveBridge?.suspendShortcuts?.(value);
      return state;
    };
    ipcMain.handle('shortcuts:get', () => appShortcuts.state());
    ipcMain.handle('shortcuts:set', (_event, { action, accelerator } = {}) =>
      appShortcuts.set(action, accelerator),
    );
    ipcMain.handle('shortcuts:capture', (_event, value) => suspendShortcuts(value === true));
    // UI language chosen in Settings: tray, dialogs and main-process errors follow it.
    ipcMain.handle('app:language', (_event, code) => {
      if (i18n.setLanguage(String(code))) {
        updateTrayMenu();
        publishMode();
        if (!win.isDestroyed()) win.webContents.send('shortcuts:changed', appShortcuts.state());
      }
      return i18n.getLanguage();
    });
    win.on('blur', () => {
      if (appShortcuts.isSuspended()) suspendShortcuts(false);
    });
    // A crashed renderer cannot answer the Esc stash request; reload it so the
    // overlay never stays stuck on top capturing the mouse.
    win.webContents.on('render-process-gone', (_event, details) => {
      console.error('Renderer gone:', details?.reason);
      // A recorder that died mid-capture must not leave the hotkeys released.
      if (appShortcuts.isSuspended()) suspendShortcuts(false);
      if (closing || win.isDestroyed()) return;
      setTimeout(() => {
        if (!win.isDestroyed()) win.webContents.reload();
      }, 500);
    });
    if (process.platform === 'win32')
      liveBridge = await require('./live-integration.cjs')({
        win,
        app,
        ipcMain,
        globalShortcut,
        screen,
        isOverlayHidden: () => visibility.isHidden(),
        ensureEscape: () => {
          if (!registerOverlayEscape())
            throw new Error(t('hide.busy', { key: appShortcuts.get('hide') }));
        },
        // While Live Zoom is "coming soon" neither backend is started: no helper
        // probe at launch, no Windows Magnifier. The bridge stays because it owns
        // the zoom hotkeys that snapshot mode receives through `intercept`.
        ...(LIVE_ZOOM_ENABLED && {
          helperFactory: (options) => require('./native-helper-client.cjs')(options),
          systemFactory: (options) =>
            require('./system-magnifier.cjs')({
              ...options,
              openPath: (file) => shell.openPath(file),
            }),
        }),
        log: debugLog,
        intercept: (action, value) => zoomModes.intercept(action, value),
        otherShortcuts: () => {
          const { config, labels } = appShortcuts.state();
          return Object.entries(config).map(([action, accelerator]) => ({
            accelerator,
            label: labels[action],
          }));
        },
        onChange: () => {
          const liveMode = liveBridge?.state().mode;
          if (liveMode === 'LIVE_ZOOM_DRAW') passThrough = false;
          else if (liveMode === 'LIVE_ZOOM_INTERACT') passThrough = true;
          publishMode();
          updateMouseTarget();
        },
      });
    screen.on?.('display-removed', () => {
      if (!screen.getAllDisplays?.().some((value) => value.id === display.id)) {
        display = screen.getPrimaryDisplay();
        if (!win.isDestroyed()) win.setBounds(display.bounds);
      }
    });
    ipcMain.handle('overlay:display', async (_event, id) => {
      const selected = screen.getAllDisplays().find((value) => String(value.id) === String(id));
      if (!selected) throw new Error('Monitor no longer exists');
      await liveBridge?.command('exit');
      display = selected;
      win.setBounds(display.bounds);
      publishMode();
      return liveBridge?.state();
    });
    // Screen recording (dock → Record): getDisplayMedia is granted only to the
    // overlay, right after it armed a recording, for the monitor it covers.
    const recorder = require('./screen-recorder.cjs')({
      win,
      desktopCapturer,
      dialog,
      shell,
      app,
      display: () => display,
    });
    win.webContents.session?.setDisplayMediaRequestHandler?.(
      (request, callback) => recorder.handleRequest(request, callback),
      { useSystemPicker: false },
    );
    const fromOverlay = (event) => {
      if (event.sender !== win.webContents) throw new Error('Not allowed');
    };
    ipcMain.handle('record:arm', (event) => {
      fromOverlay(event);
      return recorder.arm();
    });
    ipcMain.handle('record:save', (event, clip) => {
      fromOverlay(event);
      return recorder.save(clip);
    });
    ipcMain.handle('record:open', (event, filePath, reveal) => {
      fromOverlay(event);
      return recorder.open(filePath, reveal === true);
    });
    ipcMain.handle('mode:get', () => mode());
    ipcMain.handle('manuals:mode', (event, value) => {
      if (event.sender !== win.webContents) throw new Error('Not allowed');
      return setManualsMode(value === true);
    });
    ipcMain.handle('pass:toggle', () => setPassThrough(!passThrough));
    ipcMain.handle('pass:draw', () => setPassThrough(false));
    ipcMain.on('overlay:lock', (_event, value) => {
      interactionLock = value === true;
      updateMouseTarget();
    });
    ipcMain.handle('zoom:capture', async (_event, rect) => {
      if (liveBridge && liveBridge.state().mode !== 'NORMAL')
        throw new Error('Exit Live Zoom before freezing a capture.');
      if (capturing) throw new Error(t('capture.busy'));
      capturing = true;
      try {
        return await captureRegion(
          {
            win,
            screen,
            desktopCapturer,
            nativeCapture,
            shouldRestoreOverlay: () => !visibility.isHidden(),
          },
          rect,
        );
      } finally {
        capturing = false;
        updateMouseTarget();
      }
    });
    ipcMain.on('snip:active', (_event, value) => {
      snipActive = value === true;
    });
    ipcMain.on('listing:active', (_event, value) => {
      listingActive = value === true;
    });
    ipcMain.on('popup:active', (_event, value) => {
      popupActive = value === true;
    });
    // Window snip targets in overlay DIP coordinates, topmost first.
    ipcMain.handle('snip:windows', () => {
      if (!windowList) return [];
      const bounds = win.getBounds();
      const result = [];
      for (const physical of windowList.list()) {
        const dip = screen.screenToDipRect(win, physical);
        const left = Math.max(0, dip.x - bounds.x),
          top = Math.max(0, dip.y - bounds.y);
        const right = Math.min(bounds.width, dip.x - bounds.x + dip.width),
          bottom = Math.min(bounds.height, dip.y - bounds.y + dip.height);
        if (right - left >= 12 && bottom - top >= 12)
          result.push({ x: left, y: top, width: right - left, height: bottom - top });
      }
      return result;
    });
    // Snipping Tool behaviour: every snip goes to the clipboard and, unless
    // only copying, is also saved to Pictures\Screenshots automatically.
    ipcMain.handle('snip:output', async (_event, { content, save = true } = {}) => {
      if (typeof content !== 'string' || !content) throw new Error(t('file.badFormat'));
      const buffer = Buffer.from(content, 'base64');
      const image = nativeImage.createFromBuffer(buffer);
      if (image.isEmpty()) throw new Error(t('file.badFormat'));
      // Electron 45 removed clipboard.writeImage; the clipboard is now the async
      // W3C-style API that takes ClipboardItems.
      await clipboard.write([
        new ClipboardItem({ 'image/png': new Blob([image.toPNG()], { type: 'image/png' }) }),
      ]);
      if (!save || testMode) return null;
      const folder = path.join(app.getPath('pictures'), 'Screenshots');
      await fs.mkdir(folder, { recursive: true });
      const now = new Date(),
        pad = (value) => String(value).padStart(2, '0');
      const stamp =
        `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ` +
        `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      let file = path.join(folder, `Screenshot ${stamp}.png`);
      for (let index = 2; ; index++) {
        try {
          await fs.writeFile(file, buffer, { flag: 'wx' });
          return file;
        } catch (error) {
          if (error.code !== 'EEXIST' || index > 99) throw error;
          file = path.join(folder, `Screenshot ${stamp} (${index}).png`);
        }
      }
    });
    ipcMain.on('overlay:regions', (_event, value) => {
      if (!Array.isArray(value) || value.length > 10) return;
      regions = value.filter(
        (r) =>
          r &&
          ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(r[key])) &&
          r.width > 0 &&
          r.height > 0,
      );
      updateMouseTarget();
    });
    hoverTimer = setInterval(updateMouseTarget, 100);
    hoverTimer.unref();
    ipcMain.handle('window:hide', () => clearAndHide('renderer request (window:hide)'));
    ipcMain.on('window:close', () => win.close());
    win.on('close', (event) => {
      if (allowClose || testMode) return;
      event.preventDefault();
      if (closing) return;
      closing = true;
      win.webContents.send('window:flush');
      // The timeout only covers an unresponsive renderer; writes already
      // queued in the main process are always allowed to finish.
      setTimeout(() => finishClose(), 4000).unref();
    });
    let closeFinishing = false;
    async function finishClose() {
      if (closeFinishing) return;
      closeFinishing = true;
      await Promise.all([recoveryQueue.catch(() => {}), removedQueue.catch(() => {})]);
      allowClose = true;
      if (!win.isDestroyed()) win.close();
    }
    ipcMain.on('window:flushed', () => {
      if (closing) return finishClose().catch(console.error);
    });
    ipcMain.handle('file:open', async () => {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'InkDesk', extensions: ['excalidraw', 'json'] }],
      });
      if (result.canceled) return null;
      const stat = await fs.stat(result.filePaths[0]);
      if (stat.size > 100 * 1024 * 1024) throw new Error(t('file.tooLarge'));
      return {
        content: await fs.readFile(result.filePaths[0], 'utf8'),
        name: path.basename(result.filePaths[0]),
      };
    });
    ipcMain.handle('file:save', async (_event, { content, name, extension }) => {
      if (!['excalidraw', 'svg', 'png', 'json'].includes(extension))
        throw new Error(t('file.badFormat'));
      const result = await dialog.showSaveDialog(win, {
        defaultPath: `${path.basename(name || 'Ban-ve', path.extname(name || ''))}.${extension}`,
        filters: [
          {
            name: extension === 'excalidraw' ? 'InkDesk' : extension.toUpperCase(),
            extensions: [extension],
          },
        ],
      });
      if (result.canceled) return null;
      await fs.writeFile(
        result.filePath,
        extension === 'png' ? Buffer.from(content, 'base64') : content,
      );
      return path.basename(result.filePath);
    });
    const removedPath = () =>
      path.join(
        app.getPath('userData'),
        testMode ? 'smoke-last-removed.json' : 'last-removed.json',
      );
    ipcMain.handle('removed:read', async () => {
      await removedQueue.catch(() => {});
      try {
        return await fs.readFile(removedPath(), 'utf8');
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    });
    ipcMain.handle('removed:write', async (_event, content) => {
      if (typeof content !== 'string' || content.length > 150 * 1024 * 1024)
        throw Error(t('recovery.tooLarge'));
      removedQueue = removedQueue
        .catch(() => {})
        .then(async () => {
          await fs.mkdir(app.getPath('userData'), { recursive: true });
          await writeDurably(removedPath(), content);
        });
      await removedQueue;
      return true;
    });
    ipcMain.handle('recovery:read', async () => {
      try {
        return await fs.readFile(recoveryPath(), 'utf8');
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    });
    ipcMain.handle('recovery:write', async (_event, content) => {
      if (typeof content !== 'string' || content.length > 150 * 1024 * 1024)
        throw new Error(t('data.invalid'));
      recoveryQueue = recoveryQueue
        .catch(() => {})
        .then(async () => {
          await fs.mkdir(app.getPath('userData'), { recursive: true });
          await writeDurably(recoveryPath(), content);
        });
      await recoveryQueue;
      return true;
    });
    if (devUrl) {
      await win.loadURL(devUrl);
      process.send?.({ type: 'inkdesk:dev-ready', url: devUrl });
    } else await win.loadFile(path.join(__dirname, '../dist/index.html'));
    if (unavailable.length)
      dialog.showMessageBox(win, {
        type: 'warning',
        message: t('startup.busy'),
        detail: t('startup.busyDetail', { keys: unavailable.join('\n') }),
      });
    if (testMode && process.argv.includes('--capture-benchmark'))
      require('./benchmark.cjs')({ app, win, screen, desktopCapturer, nativeCapture });
    else if (testMode) require('./smoke.cjs')({ app, win, setPassThrough, mode });
    if (devUrl && devCheck) require('./dev-check.cjs')({ win });
    if (devUrl && backgroundCheck)
      require('./background-check.cjs')({ win, visibility, globalShortcut });
  });
  Promise.resolve(startup).catch((error) => {
    // Startup failed after the overlay/tray/shortcuts were created; without
    // this the user is left with an inert always-on-top window.
    console.error(error);
    dialog.showErrorBox(t('startup.failed'), String(error?.stack || error));
    app.exit(1);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    clearInterval(hoverTimer);
    clearInterval(reopenTimer);
    try {
      liveBridge?.dispose();
    } catch (error) {
      console.error(error);
    }
    globalShortcut.unregisterAll();
    tray?.destroy();
  });
}
