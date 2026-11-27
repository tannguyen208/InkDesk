// Renderer side of the zoom-mode adapters (main side: electron/zoom-modes.cjs).
// Both modes work inside the main drawing UI; neither opens the image editor
// (that one belongs to the Screenshot feature only). Every adapter has the
// same shape, so App never branches on the mode itself:
//
//   id, labelKey, hintKey, icon   Settings presentation
//   show(ctx)                     the user showed the overlay (app start, F11, tray)
//   command(ctx, { action })      a zoom hotkey routed to this mode
//
// `ctx` is supplied by App (it owns cross-feature state):
//   ctx.captureDesktopSnapshot()  freeze the screen as the canvas background
//   ctx.clearDesktopSnapshot()    drop it and return to the live desktop
//   ctx.toggleSnapshotZoom()      200% around the pointer ↔ 1:1
//   ctx.stepSnapshotZoom(steps)   ±25% per notch around the pointer
export const zoomAdapters = {
  live: {
    id: 'live',
    labelKey: 'zoomMode.live',
    hintKey: 'zoomMode.liveHint',
    icon: 'zoom',
    // Driven entirely by the native Live Zoom controller and its hotkeys.
    show() {},
    command() {},
  },
  snapshot: {
    id: 'snapshot',
    labelKey: 'zoomMode.snapshot',
    hintKey: 'zoomMode.snapshotHint',
    icon: 'image',
    show: (ctx) => ctx.captureDesktopSnapshot(),
    command(ctx, { action, value }) {
      if (action === 'toggle' || action === 'draw') ctx.toggleSnapshotZoom();
      if (action === 'wheel') ctx.stepSnapshotZoom(Number(value) || 0);
      if (action === 'close') ctx.clearDesktopSnapshot();
    },
  },
};
export const ZOOM_MODES = Object.keys(zoomAdapters);
export const getZoomAdapter = (id) => zoomAdapters[id] || zoomAdapters.live;

const STORAGE_KEY = 'inkdesk.zoom-mode';
// Browser preview fallback; the desktop app keeps the mode in the main process.
export function readStoredZoomMode() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return ZOOM_MODES.includes(value) ? value : 'live';
  } catch {
    return 'live';
  }
}
export function storeZoomMode(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {}
}
