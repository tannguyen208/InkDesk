const fs = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const assert = require('node:assert/strict');
(async () => {
  const output = path.resolve(__dirname, '../work/main-tests');
  await fs.mkdir(output, { recursive: true });
  const handlers = new Map(),
    app = new EventEmitter(),
    ipcMain = new EventEmitter(),
    checks = [];
  let clipboardItems = null;
  let window,
    tray,
    ready,
    cursor = { x: 300, y: 300 };
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  app.requestSingleInstanceLock = () => true;
  app.whenReady = () => ({
    then: (fn) => {
      ready = fn();
    },
  });
  app.getPath = () => output;
  app.quit = () => {};
  ipcMain.handle = (key, fn) => handlers.set(key, fn);
  class Window extends EventEmitter {
    constructor(opts) {
      super();
      window = this;
      this.opts = opts;
      this.bounds = { x: opts.x, y: opts.y, width: opts.width, height: opts.height };
      this.webContents = new EventEmitter();
      this.messages = [];
      this.webContents.send = (...args) => {
        this.messages.push(args);
        // Simulate the renderer acknowledging an Esc stash.
        const [channel, command] = args;
        if (channel === 'command' && command?.type === 'stash-clear')
          setImmediate(() =>
            ipcMain.emit('scene:stash-complete', { sender: this.webContents }, { id: command.id }),
          );
      };
      this.webContents.setWindowOpenHandler = (fn) => {
        this.openHandler = fn;
      };
    }
    getBounds() {
      return this.bounds;
    }
    setBounds(value) {
      this.bounds = value;
    }
    isMaximized() {
      return false;
    }
    unmaximize() {}
    setResizable(value) {
      this.resizable = value;
    }
    setAlwaysOnTop(value) {
      this.topmost = value;
    }
    setSkipTaskbar(value) {
      this.skipTaskbar = value;
    }
    setIgnoreMouseEvents(value) {
      this.ignored = value;
    }
    show() {
      this.visible = true;
    }
    hide() {
      this.visible = false;
    }
    setFocusable(value) {
      this.focusable = value;
    }
    focus() {}
    setIcon() {}
    isMinimized() {
      return false;
    }
    isDestroyed() {
      return !!this.closed;
    }
    async loadFile(file, options) {
      assert.ok(
        ['index.html', 'manuals.html'].includes(path.basename(file)) &&
          path.basename(path.dirname(file)) === 'dist',
      );
      this.loaded = { file: path.basename(file), options };
    }
    setMenu() {}
    restore() {}
    close() {
      let prevented = false;
      this.emit('close', {
        preventDefault: () => {
          prevented = true;
        },
      });
      if (!prevented) this.closed = true;
    }
  }
  class Tray {
    constructor() {
      tray = this;
    }
    setContextMenu(menu) {
      this.menu = menu;
    }
    setToolTip() {}
    on() {}
    destroy() {}
  }
  const registered = new Map();
  const dialog = {
    showSaveDialog: async () => ({
      canceled: false,
      filePath: path.join(output, 'saved.excalidraw'),
    }),
    showOpenDialog: async () => ({
      canceled: false,
      filePaths: [path.join(output, 'saved.excalidraw')],
    }),
    showMessageBox() {},
  };
  const displays = [
    { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 },
    { id: 2, bounds: { x: -1600, y: 0, width: 1600, height: 900 }, scaleFactor: 1.5 },
  ];
  let schemes, assetProtocol;
  const protocol = {
    registerSchemesAsPrivileged: (list) => (schemes = list),
    handle: (scheme, fn) => (assetProtocol = { scheme, fn }),
  };
  const electron = {
    protocol,
    shell: { trashItem: async () => {} },
    app,
    ipcMain,
    BrowserWindow: Window,
    Tray,
    dialog,
    Menu: { setApplicationMenu() {}, buildFromTemplate: (items) => items },
    nativeImage: {
      createFromPath: () => ({}),
      createFromBuffer: (buffer) => ({
        isEmpty: () => !buffer.length,
        toPNG: () => buffer,
      }),
    },
    // Electron 45 clipboard: async W3C-style API only (no writeImage).
    clipboard: {
      write: async (items) => {
        clipboardItems = items;
      },
    },
    ClipboardItem: class {
      constructor(items) {
        this.items = items;
        this.types = Object.keys(items);
      }
    },
    screen: {
      getCursorScreenPoint: () => cursor,
      getDisplayNearestPoint: () => displays[0],
      getAllDisplays: () => displays,
    },
    globalShortcut: {
      register: (key, fn) => {
        registered.set(key, fn);
        return true;
      },
      isRegistered: (key) => registered.has(key),
      unregister: (key) => registered.delete(key),
      unregisterAll() {},
    },
  };
  const filename = path.resolve(__dirname, '../electron/main.cjs');
  vm.runInNewContext(
    await fs.readFile(filename, 'utf8'),
    {
      require: (name) =>
        name === 'electron'
          ? electron
          : require(name.startsWith('.') ? path.resolve(path.dirname(filename), name) : name),
      __dirname: path.dirname(filename),
      process: { argv: [] },
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      Buffer,
      Blob,
    },
    { filename },
  );
  await ready;
  check(
    'Window enables transparency and isolated sandboxed renderer',
    window.opts.transparent &&
      window.opts.webPreferences.sandbox &&
      window.opts.webPreferences.contextIsolation &&
      !window.opts.webPreferences.nodeIntegration,
  );
  check('External popup windows are denied', window.openHandler().action === 'deny');
  check(
    'F11, Shift+F11, Ctrl+F11, visible-overlay Escape and the draw-recovery hotkey are registered',
    registered.size === 5 &&
      !registered.has('CommandOrControl+Alt+T') &&
      registered.has('F11') &&
      registered.has('Shift+F11') &&
      registered.has('Escape'),
  );
  registered.get('Control+F11')();
  check(
    'Ctrl+F11 sends the same clear-all command without changing visibility',
    window.messages.some(
      ([channel, command]) => channel === 'command' && command.type === 'clear-all',
    ),
  );
  check(
    'Launch starts on desktop with monitor bounds and always-on-top',
    window.topmost &&
      window.bounds.width === 1920 &&
      window.opts.resizable === false &&
      window.opts.skipTaskbar,
  );
  check(
    'Whiteboard mode has been removed',
    (await handlers.get('mode:get')()).overlay && !handlers.has('mode:toggle'),
  );
  await handlers.get('pass:toggle')();
  check('Pass-through invokes native ignore-mouse setting', window.ignored);
  cursor = { x: 100, y: 100 };
  ipcMain.emit('overlay:regions', null, [{ x: 90, y: 90, width: 100, height: 50 }]);
  check(
    'Toolbar stays interactive while desktop click-through is enabled',
    !window.ignored && (await handlers.get('mode:get')()).passThrough,
  );
  cursor = { x: 300, y: 300 };
  ipcMain.emit('overlay:regions', null, [{ x: 90, y: 90, width: 100, height: 50 }]);
  check('Pointer outside toolbar returns input to desktop', window.ignored);
  ipcMain.emit('overlay:lock', null, true);
  check('Zoom modal locks interaction even if desktop click-through is on', !window.ignored);
  ipcMain.emit('overlay:lock', null, false);
  check('Closing zoom releases the interaction lock', window.ignored);
  check('Region capture is exposed through a dedicated IPC handler', handlers.has('zoom:capture'));
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  await handlers.get('snip:output')(null, { content: png.toString('base64'), save: false });
  const clipped = clipboardItems?.[0]?.items?.['image/png'];
  check(
    'Snip output is copied to the clipboard as a PNG item (Electron 45 async clipboard)',
    clipboardItems?.length === 1 &&
      clipped instanceof Blob &&
      clipped.type === 'image/png' &&
      Buffer.from(await clipped.arrayBuffer()).equals(png),
  );
  registered.get('CommandOrControl+Alt+D')();
  check('Recovery hotkey restores mouse interaction', !window.ignored);
  registered.get('CommandOrControl+Alt+D')();
  check(
    'Drawing shortcut cannot leave desktop mode',
    (await handlers.get('mode:get')()).overlay && window.topmost,
  );
  await handlers.get('overlay:display')(null, 2);
  check(
    'Monitor selection preserves negative desktop origin and selected DIP dimensions',
    window.bounds.x === -1600 && window.bounds.width === 1600,
  );
  await assert.rejects(() => handlers.get('overlay:display')(null, 'missing'), /no longer/);
  check('Invalid monitor selection leaves the active monitor unchanged', window.bounds.x === -1600);
  await handlers.get('window:hide')();
  check(
    'Escape/hide suspends overlay without destroying its renderer or quitting',
    window.visible === false &&
      !window.closed &&
      (await handlers.get('mode:get')()).hidden &&
      !registered.has('Escape') &&
      registered.has('F11'),
  );
  await registered.get('F11')();
  check(
    'F11 restores drawing overlay and rearms Escape',
    window.visible === true &&
      window.focusable &&
      (await handlers.get('mode:get')()).hidden === false &&
      registered.has('Escape'),
  );
  const write = handlers.get('recovery:write');
  await Promise.all([write(null, 'first'), write(null, 'second'), write(null, 'third')]);
  check(
    'Queued atomic autosave keeps latest content',
    (await handlers.get('recovery:read')()) === 'third',
  );
  await handlers.get('file:save')(null, {
    content: '{"type":"excalidraw"}',
    name: 'drawing',
    extension: 'excalidraw',
  });
  const file = await handlers.get('file:open')();
  check(
    'Native file handlers round-trip UTF-8 scene data',
    file.content === '{"type":"excalidraw"}',
  );
  dialog.showSaveDialog = async (_win, options) => {
    check('JSON export uses a JSON file filter', options.filters[0].extensions[0] === 'json');
    return { canceled: false, filePath: path.join(output, 'listing.json') };
  };
  await handlers.get('file:save')(null, {
    content: JSON.stringify({ inkdesk: { listing: [{ number: 1, note: 'Ghi chú tiếng Việt' }] } }),
    name: 'InkDesk-listing',
    extension: 'json',
  });
  check(
    'Native JSON export writes listing notes as UTF-8',
    JSON.parse(await fs.readFile(path.join(output, 'listing.json'), 'utf8')).inkdesk.listing[0]
      .note === 'Ghi chú tiếng Việt',
  );
  await assert.rejects(() => handlers.get('file:save')(null, { content: '', extension: 'exe' }));
  check('Unsupported export extensions are rejected', true);
  dialog.showSaveDialog = async () => ({ canceled: true });
  check(
    'Canceling save preserves existing files',
    (await handlers.get('file:save')(null, { content: 'replacement', extension: 'excalidraw' })) ===
      null &&
      (await fs.readFile(path.join(output, 'saved.excalidraw'), 'utf8')) ===
        '{"type":"excalidraw"}',
  );
  // Manual CMS: a mode of the overlay window (no second window).
  check(
    'Manual CMS asset scheme is registered before ready and served',
    schemes?.[0]?.scheme === 'inkdesk-asset' && assetProtocol?.scheme === 'inkdesk-asset',
  );
  const manualsItem = tray.menu.find((item) => item.label === 'Tài liệu hướng dẫn');
  check('Tray menu opens the Manual CMS', !!manualsItem);
  check(
    'The overlay window may read manuals; other senders may not',
    Array.isArray(await handlers.get('manuals:list')({ sender: window.webContents })),
  );
  await assert.rejects(handlers.get('manuals:list')({ sender: {} }), /Not allowed/);
  const overlayWindow = window;
  const entered = await handlers.get('manuals:mode')({ sender: window.webContents }, true);
  check(
    'Manuals mode keeps one window, drops always-on-top, shows a taskbar button and is never click-through',
    window === overlayWindow &&
      entered.manuals === true &&
      window.topmost === false &&
      window.skipTaskbar === false &&
      window.ignored === false &&
      window.messages.some((m) => m[0] === 'mode:changed' && m[1].manuals === true),
  );
  manualsItem.click();
  check(
    'The tray item switches the overlay to Manuals',
    window.messages.some((m) => m[0] === 'command' && m[1]?.type === 'open-manuals'),
  );
  const left = await handlers.get('manuals:mode')({ sender: window.webContents }, false);
  check(
    'Leaving Manuals mode puts the overlay back on top without a taskbar button',
    left.manuals === false && window.topmost === true && window.skipTaskbar === true,
  );
  window.close();
  check(
    'Closing waits for renderer to flush autosave',
    !window.closed && window.messages.some((message) => message[0] === 'window:flush'),
  );
  await ipcMain.listeners('window:flushed')[0]();
  check('Window closes after persistence completes', window.closed);
  app.emit('will-quit');
  await fs.writeFile(
    path.join(output, 'report.json'),
    JSON.stringify(
      {
        passed: true,
        checks,
        scope: 'Main-process logic with mocked Electron APIs; native effects unverified',
      },
      null,
      2,
    ),
  );
  console.log('ALL ' + checks.length + ' CHECKS PASSED');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
