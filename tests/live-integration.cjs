const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const root = path.resolve('work/integration-fixture');
  await fs.mkdir(root, { recursive: true });
  await fs.rm(path.join(root, 'live-shortcuts.json'), { force: true });
  const handlers = new Map(),
    ipcMain = { handle: (key, fn) => handlers.set(key, fn) },
    app = new EventEmitter(),
    screen = new EventEmitter(),
    win = new EventEmitter(),
    registered = new Map(),
    checks = [];
  let unavailable = '',
    destroyed = false,
    mutations = 0;
  app.getPath = () => root;
  screen.getAllDisplays = () => [{ id: 1 }];
  win.webContents = new EventEmitter();
  win.webContents.send = () => {};
  win.setFocusable = () => {};
  win.isDestroyed = () => destroyed;
  const globalShortcut = {
    register: (key, fn) => {
      if (key === unavailable || registered.has(key)) return false;
      registered.set(key, fn);
      return true;
    },
    unregister: (key) => registered.delete(key),
  };
  const nativeFactory = () => ({
    capability: () => ({ uiAccess: false }),
    setInput() {
      mutations++;
    },
    setVisual() {
      mutations++;
    },
    dispose() {},
  });
  const bridge = await require('../electron/live-integration.cjs')({
    win,
    app,
    screen,
    ipcMain,
    globalShortcut,
    nativeFactory,
  });
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  check(
    'Only the two proposed hotkeys are registered at startup',
    registered.size === 2 && !registered.has('Escape'),
  );
  await assert.rejects(() => handlers.get('live:command')(null, { action: 'toggle' }), /UIAccess/);
  check(
    'Permission rejection leaves input, desktop and Escape registration unchanged',
    mutations === 0 && !registered.has('Escape') && bridge.state().mode === 'NORMAL',
  );
  const config = { live: 'Ctrl+8', draw: 'Ctrl+Shift+8', panModifier: 'Alt' };
  await handlers.get('live:shortcuts')(null, config);
  check(
    'Configurable hotkeys persist and replace previous bindings',
    registered.has('Ctrl+8') &&
      !registered.has('CommandOrControl+4') &&
      JSON.parse(await fs.readFile(path.join(root, 'live-shortcuts.json'), 'utf8')).panModifier ===
        'Alt',
  );
  unavailable = 'Ctrl+9';
  await assert.rejects(
    () => handlers.get('live:shortcuts')(null, { ...config, live: 'Ctrl+9' }),
    /unavailable/,
  );
  check(
    'Shortcut conflict rolls back both prior registrations',
    registered.has('Ctrl+8') && registered.has('Ctrl+Shift+8') && registered.size === 2,
  );
  await assert.rejects(
    () => handlers.get('live:shortcuts')(null, { ...config, live: 'Alt+Ctrl+D' }),
    /conflicts/,
  );
  check('Reserved shortcut validation recognizes reordered modifiers', registered.size === 2);
  await assert.rejects(
    () => handlers.get('live:command')(null, { action: 'inject-input' }),
    /Unknown/,
  );
  check('IPC rejects unsupported commands', mutations === 0);
  screen.emit('display-removed');
  win.webContents.emit('render-process-gone');
  destroyed = true;
  bridge.dispose();
  check(
    'Display/renderer loss and destroyed-window cleanup are safe',
    registered.size === 0 && mutations === 0,
  );
  destroyed = false;
  win.show = () => {};
  win.focus = () => {};
  let launches = 0,
    focusable = true;
  win.setFocusable = (value) => {
    focusable = value;
  };
  const local = await require('../electron/live-integration.cjs')({
    win,
    app,
    screen,
    ipcMain,
    globalShortcut,
    nativeFactory,
    systemFactory: (options) =>
      require('../electron/system-magnifier.cjs')({
        ...options,
        windowsDirectory: 'C:\\Windows',
        exists: async () => {},
        openPath: async () => {
          launches++;
          return '';
        },
      }),
  });
  await local.command('toggle');
  check(
    'Local Live Zoom opens Windows backend without UIAccess or native mutations',
    local.state().backend === 'windows-magnifier' &&
      local.state().mode === 'LIVE_ZOOM_DRAW' &&
      launches === 1 &&
      mutations === 0 &&
      focusable &&
      !registered.has('Escape'),
  );
  await local.command('draw');
  check(
    'Local Live Interact releases overlay focus without restarting Magnifier',
    local.state().mode === 'LIVE_ZOOM_INTERACT' && !focusable && launches === 1,
  );
  await assert.rejects(() => local.command('zoom', 2), /Win/);
  check('Local zoom command explains Windows-owned controls', mutations === 0);
  await local.command('exit');
  check(
    'Local exit documents separate Windows Magnifier lifetime',
    local.state().mode === 'NORMAL' && local.state().notice.includes('Win+Esc'),
  );
  local.dispose();
  win.isVisible = () => false;
  win.isMinimized = () => false;
  win.setAlwaysOnTop = () => {};
  win.moveTop = () => {};
  let missingLaunches = 0,
    missingProbed = 0,
    missingDisposed = 0;
  const missing = await require('../electron/live-integration.cjs')({
    win,
    app,
    screen,
    ipcMain,
    globalShortcut,
    nativeFactory,
    systemFactory: (options) =>
      require('../electron/system-magnifier.cjs')({
        ...options,
        windowsDirectory: 'C:\\Windows',
        exists: async () => {},
        openPath: async () => {
          missingLaunches++;
          return '';
        },
      }),
    helperFactory: () => ({
      state: () => ({
        mode: 'NORMAL',
        backend: 'native-helper',
        capabilities: { available: false, reason: 'helper not installed' },
      }),
      probe: async () => {
        missingProbed++;
        throw new Error('helper not installed');
      },
      enter: async () => {
        throw new Error('helper not installed');
      },
      command: async () => {
        throw new Error('helper not installed');
      },
      dispose() {
        missingDisposed++;
      },
    }),
  });
  await missing.command('toggle');
  check(
    'Missing signed helper falls back to Windows Magnifier without a startup error',
    missing.state().backend === 'windows-magnifier' &&
      missing.state().mode === 'LIVE_ZOOM_DRAW' &&
      missingLaunches === 1 &&
      missingProbed === 0 &&
      missingDisposed === 1 &&
      mutations === 0,
  );
  await missing.command('exit');
  missing.dispose();
  let helperMode = 'NORMAL',
    helperFactoryCalled = 0;
  const integrated = await require('../electron/live-integration.cjs')({
    win,
    app,
    screen,
    ipcMain,
    globalShortcut,
    nativeFactory,
    systemFactory: () => {
      throw new Error('System fallback must not be opened');
    },
    helperFactory: ({ onChange }) => {
      helperFactoryCalled++;
      const state = () => ({
        mode: helperMode,
        backend: 'native-helper',
        view: { scale: 2, x: 0, y: 0 },
        capabilities: { available: true },
      });
      return {
        state,
        probe: async () => state(),
        enter: async (mode) => {
          onChange({ ...state(), mode: 'NORMAL' });
          helperMode = mode;
          onChange(state());
          return state();
        },
        command: async (action) => {
          if (action === 'exit') helperMode = 'NORMAL';
          onChange(state());
          return state();
        },
        dispose() {},
      };
    },
  });
  await integrated.command('toggle');
  check(
    'Signed helper route is selected instead of opening Windows Magnifier',
    integrated.state().backend === 'native-helper' &&
      helperMode === 'LIVE_ZOOM_DRAW' &&
      helperFactoryCalled === 1,
  );
  check(
    'Helper startup handshake cannot accidentally unregister emergency Escape',
    registered.has('Escape'),
  );
  await registered.get('Escape')();
  check(
    'Confirmed helper exit unregisters emergency Escape',
    !registered.has('Escape') && helperMode === 'NORMAL',
  );
  integrated.dispose();
  await fs.writeFile(
    'work/live-integration-tests.json',
    JSON.stringify(
      { checks, scope: 'Electron lifecycle and shortcut adapter simulation' },
      null,
      2,
    ),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
