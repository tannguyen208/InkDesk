// Grid lines + "snap the side you grab" (Settings → Hiển thị → Đường lưới).
//
// The grid itself is Excalidraw's grid mode (gridModeEnabled / gridSize). When
// it is on, the SDK snaps a dragged selection to the grid; scripts/grid-anchor.mjs
// lets this module choose WHICH point of the selection snaps, from where the
// pointer grabbed it: left / center / right by thirds of the width, and top /
// middle / bottom by thirds of the height. Hold Ctrl to drag without snapping.
export const GRID_SIZES = [10, 20, 40];
export const DEFAULT_GRID = { on: false, size: 20 };
const STORAGE_KEY = 'inkdesk.grid';

export function normalizeGrid(value) {
  return {
    on: value?.on === true,
    size: GRID_SIZES.includes(value?.size) ? value.size : DEFAULT_GRID.size,
  };
}
export function readGrid() {
  try {
    return normalizeGrid(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return DEFAULT_GRID;
  }
}
export function storeGrid(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeGrid(value)));
  } catch {}
}

// Which coordinate of [start, end] snaps for a pointer at `value`.
const pick = (value, start, end) => {
  const size = end - start;
  if (!(size > 0) || !Number.isFinite(value)) return start;
  const ratio = (value - start) / size;
  return ratio < 1 / 3 ? start : ratio > 2 / 3 ? end : (start + end) / 2;
};

// bounds = the selection's original [x1, y1, x2, y2] in scene coordinates;
// pointer = where the drag started, in scene coordinates. Returns bounds whose
// first two values are the point that should land on the grid.
export function gridAnchor(bounds, pointer) {
  if (!pointer || !Array.isArray(bounds) || bounds.length < 4) return null;
  const [x1, y1, x2, y2] = bounds;
  return [pick(pointer.x, x1, x2), pick(pointer.y, y1, y2), x2, y2];
}

// Remember where each drag starts (scene coordinates of the main canvas) and
// expose the anchor to the patched SDK. Returns an uninstall function.
export function installGridAnchor(getApi) {
  let origin = null;
  const down = (event) => {
    if (event.button !== 0 || !event.target?.closest?.('.canvas-host')) return;
    const state = getApi()?.getAppState?.();
    if (!state) return;
    const zoom = state.zoom?.value || 1;
    origin = {
      x: (event.clientX - (state.offsetLeft || 0)) / zoom - state.scrollX,
      y: (event.clientY - (state.offsetTop || 0)) / zoom - state.scrollY,
    };
  };
  window.addEventListener('pointerdown', down, true);
  window.__INKDESK_GRID_ANCHOR = (bounds) => gridAnchor(bounds, origin);
  return () => {
    window.removeEventListener('pointerdown', down, true);
    delete window.__INKDESK_GRID_ANCHOR;
  };
}
