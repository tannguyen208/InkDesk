// The Manual CMS window: a normal framed, resizable window with a taskbar
// button (unlike the transparent overlay). It loads manuals.html, a separate
// Vite entry that never loads the Excalidraw SDK. One instance; opening again
// focuses it.
const path = require('node:path');

module.exports = function createManualWindow({ BrowserWindow, icon, devUrl, t, distDir }) {
  let win = null;

  function load(target) {
    if (devUrl) return target.loadURL(new URL('manuals.html#/manuals', devUrl).href);
    return target.loadFile(path.join(distDir, 'manuals.html'), { hash: '/manuals' });
  }

  async function open() {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      return true;
    }
    win = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 960,
      minHeight: 600,
      title: t('manuals.windowTitle'),
      icon,
      show: false,
      backgroundColor: '#F4F5F7',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.setMenu?.(null);
    // In-app navigation is hash-only; everything else stays out of this window.
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.once('ready-to-show', () => win?.show());
    win.on('closed', () => {
      win = null;
    });
    await load(win);
    return true;
  }

  return {
    open,
    /** True when an IPC event comes from this window. */
    owns: (webContents) => !!win && !win.isDestroyed() && webContents === win.webContents,
    get window() {
      return win;
    },
  };
};
