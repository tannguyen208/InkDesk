// Annotation geometry in image-relative coordinates (0..1 on both axes), so
// annotations stay on the same spot of the screenshot at any display size.
// Pure functions: they return the fields to patch, never mutate.

export const MIN_BOX = 0.01;
export const MIN_ARROW = 0.02;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const round = (v) => Math.round(v * 10000) / 10000;

/** Moves an annotation by (dx, dy), keeping all of it on the image. */
export function translate(a, dx, dy) {
  if (a.type === 'box') {
    return {
      x: round(clamp(a.x + dx, 0, 1 - a.w)),
      y: round(clamp(a.y + dy, 0, 1 - a.h)),
    };
  }
  if (a.type === 'arrow') {
    const ddx = clamp(dx, -Math.min(a.x, a.x2), 1 - Math.max(a.x, a.x2));
    const ddy = clamp(dy, -Math.min(a.y, a.y2), 1 - Math.max(a.y, a.y2));
    return {
      x: round(a.x + ddx),
      y: round(a.y + ddy),
      x2: round(a.x2 + ddx),
      y2: round(a.y2 + ddy),
    };
  }
  return { x: round(clamp(a.x + dx, 0, 1)), y: round(clamp(a.y + dy, 0, 1)) };
}

/** Normalized rectangle between two points (any drag direction). */
export function rectFromPoints(x0, y0, x1, y1) {
  const ax = clamp(x0, 0, 1),
    ay = clamp(y0, 0, 1),
    bx = clamp(x1, 0, 1),
    by = clamp(y1, 0, 1);
  return {
    x: round(Math.min(ax, bx)),
    y: round(Math.min(ay, by)),
    w: round(Math.abs(bx - ax)),
    h: round(Math.abs(by - ay)),
  };
}

const OPPOSITE = { nw: 'se', ne: 'sw', sw: 'ne', se: 'nw' };
function corner(a, name) {
  return {
    x: name.includes('w') ? a.x : a.x + a.w,
    y: name.includes('n') ? a.y : a.y + a.h,
  };
}

/** Resizes a box by dragging one corner handle to (px, py); the opposite corner stays. */
export function resizeBox(a, handle, px, py) {
  const fixed = corner(a, OPPOSITE[handle]);
  const r = rectFromPoints(fixed.x, fixed.y, px, py);
  return { ...r, w: Math.max(MIN_BOX, r.w), h: Math.max(MIN_BOX, r.h) };
}

/** Moves one end of an arrow. */
export function moveArrowEnd(a, handle, px, py) {
  return handle === 'start'
    ? { x: round(clamp(px, 0, 1)), y: round(clamp(py, 0, 1)) }
    : { x2: round(clamp(px, 0, 1)), y2: round(clamp(py, 0, 1)) };
}

export const isUsableBox = (r) => r.w >= MIN_BOX && r.h >= MIN_BOX;
export const isUsableArrow = (a) => Math.hypot(a.x2 - a.x, a.y2 - a.y) >= MIN_ARROW;

/** Applies a patch to an annotation (for drag previews). */
export const patched = (a, patch) => ({ ...a, ...patch });
