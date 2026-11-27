// Machine-independent UI size.
//
// Chromium sizes CSS px by the Windows display scale (125 %, 150 %, ...), and
// the same scale looks bigger or smaller depending on resolution and monitor
// size. InkDesk's UI should look the same physical size whatever the user sets,
// so the renderer multiplies its UI tokens by
//
//   physical = (raw monitor DPI / 96) / Windows scale factor
//
// which makes one UI px ~1/96 inch (Windows' 100 % reference). Raw DPI comes
// from the monitor's EDID via GetDpiForMonitor(MDT_RAW_DPI) and follows the
// current resolution. Monitors without a usable EDID (many projectors, TVs,
// virtual displays) report nonsense or nothing; they keep Windows' own scale
// (factor 1). The factor is clamped so a bad report can never make the UI
// unusable. Only UI chrome uses it: the drawing canvas stays in desktop pixels.
const MIN_FACTOR = 0.75;
const MAX_FACTOR = 1.75;
const MDT_RAW_DPI = 2;
const MONITOR_DEFAULTTONEAREST = 2;

function loadNative(koffi) {
  const user = koffi.load('user32.dll'),
    shcore = koffi.load('shcore.dll');
  koffi.struct('InkDeskUiScalePoint', { x: 'int32', y: 'int32' });
  const monitorFromPoint = user.func(
    'void * __stdcall MonitorFromPoint(InkDeskUiScalePoint pt, uint32 flags)',
  );
  const dpiForMonitor = shcore.func(
    'int32 __stdcall GetDpiForMonitor(void *monitor, int32 type, _Out_ uint32 *x, _Out_ uint32 *y)',
  );
  return (screenPoint) => {
    const monitor = monitorFromPoint(screenPoint, MONITOR_DEFAULTTONEAREST);
    if (!monitor) return null;
    const x = [0],
      y = [0];
    return dpiForMonitor(monitor, MDT_RAW_DPI, x, y) === 0 ? (x[0] + y[0]) / 2 : null;
  };
}

function physicalFactor(rawDpi, scaleFactor) {
  if (!Number.isFinite(rawDpi) || rawDpi < 72 || rawDpi > 640) return 1;
  if (!Number.isFinite(scaleFactor) || scaleFactor <= 0) return 1;
  const factor = rawDpi / 96 / scaleFactor;
  return Math.round(Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, factor)) * 100) / 100;
}

module.exports = function createUiScale({
  win,
  screen,
  ipcMain,
  log = () => {},
  readRawDpi,
  koffi = () => require('koffi'),
}) {
  let read = readRawDpi;
  if (!read) {
    try {
      read = loadNative(koffi());
    } catch (error) {
      log('ui scale: raw DPI unavailable, using Windows scale (' + error.message + ')');
      read = () => null;
    }
  }
  let current = { factor: 1, rawDpi: null, scaleFactor: 1 };
  const measure = () => {
    if (!win || win.isDestroyed()) return current;
    const display = screen.getDisplayMatching?.(win.getBounds()) || screen.getPrimaryDisplay?.();
    if (!display) return current;
    const { bounds, scaleFactor } = display;
    const center = {
      x: Math.round(bounds.x + bounds.width / 2),
      y: Math.round(bounds.y + bounds.height / 2),
    };
    let rawDpi = null;
    try {
      rawDpi = read(screen.dipToScreenPoint ? screen.dipToScreenPoint(center) : center);
    } catch (error) {
      log('ui scale: raw DPI read failed (' + error.message + ')');
    }
    return { factor: physicalFactor(rawDpi, scaleFactor), rawDpi, scaleFactor };
  };
  const update = () => {
    const next = measure();
    if (next.factor === current.factor && next.rawDpi === current.rawDpi) return current;
    current = next;
    log(
      `ui scale ${current.factor} (raw ${current.rawDpi ?? 'n/a'} dpi, Windows ${Math.round(current.scaleFactor * 100)}%)`,
    );
    if (win && !win.isDestroyed()) win.webContents.send('ui:scale', current);
    return current;
  };
  update();
  ipcMain?.handle('ui:scale', () => update());
  for (const event of ['display-added', 'display-removed', 'display-metrics-changed'])
    screen.on?.(event, () => setImmediate(update));
  win?.on?.('move', update);
  win?.on?.('resize', update);
  return { state: () => current, update };
};
module.exports.physicalFactor = physicalFactor;
