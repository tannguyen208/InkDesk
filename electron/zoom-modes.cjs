const fs = require('node:fs/promises');
const path = require('node:path');

// Zoom modes behind one adapter interface. main.cjs and live-integration.cjs
// only talk to the active adapter:
//
//   id                    'live' | 'snapshot'
//   intercept(action, v)  true when the adapter handles a zoom hotkey itself
//                         (the Live Zoom controller then ignores it)
//   onShow()              the user showed the overlay (app start, F11, tray)
//   deactivate()          another mode is being selected
//
// live:     the native Live Zoom (magnifier helper) exactly as before.
// snapshot: when the overlay is shown, the renderer freezes the current screen
//           at full resolution as the background of the MAIN drawing UI (not
//           the image editor); drawing, notes and zoom happen on it there.
//           Esc resets everything; Shift+F11 restores the last session.
const ZOOM_MODES = ['live', 'snapshot'];

module.exports = async function createZoomModes({
  app,
  win,
  liveBridge = () => null,
  log = () => {},
  file = path.join(app.getPath('userData'), 'zoom-mode.json'),
}) {
  const send = (command) => {
    if (!win.isDestroyed()) win.webContents.send('command', command);
  };
  const adapters = {
    live: {
      id: 'live',
      intercept: () => false,
      onShow: () => {},
      deactivate: async () => {},
    },
    snapshot: {
      id: 'snapshot',
      intercept(action, value) {
        if (!['toggle', 'draw', 'mode', 'wheel'].includes(action)) return false;
        send({ type: 'zoom-mode-command', mode: 'snapshot', action, value });
        return true;
      },
      onShow: () => send({ type: 'zoom-mode-show', mode: 'snapshot' }),
      // Leaving snapshot mode drops the frozen background (back to the live desktop).
      deactivate: async () =>
        send({ type: 'zoom-mode-command', mode: 'snapshot', action: 'close' }),
    },
  };
  let active = 'live';
  try {
    const saved = JSON.parse(await fs.readFile(file, 'utf8'))?.mode;
    if (ZOOM_MODES.includes(saved)) active = saved;
  } catch {}
  const state = () => ({ mode: active, modes: [...ZOOM_MODES] });
  return {
    state,
    adapter: () => adapters[active],
    intercept: (action, value) => adapters[active].intercept(action, value),
    onShow: () => adapters[active].onShow(),
    async set(mode) {
      if (!ZOOM_MODES.includes(mode)) throw new Error('Unknown zoom mode');
      if (mode === active) return state();
      log(`zoom mode ${active} -> ${mode}`);
      await adapters[active].deactivate();
      // Leaving Live Zoom mode never leaves the desktop magnified.
      if (active === 'live') await liveBridge()?.command('exit');
      active = mode;
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify({ mode }, null, 2));
      return state();
    },
  };
};
module.exports.ZOOM_MODES = ZOOM_MODES;
