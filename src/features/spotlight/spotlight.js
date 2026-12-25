// Spotlight: the screen dims except a circle that follows the pointer, for
// presenting. Pure settings and geometry; Spotlight.jsx paints it.
//
// It is a paint-only layer (pointer-events: none): drawing, Listing and the
// desktop (pass-through mode forwards mouse moves) work as usual under it.

export const SPOTLIGHT_SIZES = { small: 80, medium: 130, large: 200 }; // radius, CSS px at --ui-k 1
export const SPOTLIGHT_DIMS = { light: 0.4, medium: 0.6, strong: 0.8 };
export const DEFAULT_SPOTLIGHT = { size: 'medium', dim: 'medium' };
const STORAGE_KEY = 'inkdesk.spotlight';

export function normalizeSpotlight(value) {
  return {
    size: value?.size in SPOTLIGHT_SIZES ? value.size : DEFAULT_SPOTLIGHT.size,
    dim: value?.dim in SPOTLIGHT_DIMS ? value.dim : DEFAULT_SPOTLIGHT.dim,
  };
}

export function readSpotlight() {
  try {
    return normalizeSpotlight(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return DEFAULT_SPOTLIGHT;
  }
}

export function storeSpotlight(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeSpotlight(value)));
  } catch {}
}

/** The next size (small → medium → large → small), for Shift+S. */
export function nextSpotlightSize(size) {
  const order = Object.keys(SPOTLIGHT_SIZES);
  return order[(order.indexOf(size) + 1) % order.length];
}

/**
 * CSS background of the dimming layer: clear inside the circle at (x, y),
 * a soft edge, then the dim colour. `scale` is the UI scale factor (--ui-k).
 */
export function spotlightBackground({ x, y }, settings, scale = 1) {
  const s = normalizeSpotlight(settings);
  const r = Math.round(SPOTLIGHT_SIZES[s.size] * (scale > 0 ? scale : 1));
  const edge = Math.max(4, Math.round(r * 0.12));
  const alpha = SPOTLIGHT_DIMS[s.dim];
  const px = Math.round(x),
    py = Math.round(y);
  return (
    `radial-gradient(circle at ${px}px ${py}px, transparent ${r}px, ` +
    `rgba(0, 0, 0, ${alpha}) ${r + edge}px)`
  );
}

/** Whether a key event toggles (S) or resizes (Shift+S) the spotlight; null otherwise. */
export function spotlightKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return null;
  if (event.code !== 'KeyS') return null;
  if (event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return null;
  return event.shiftKey ? 'size' : 'toggle';
}
