// Coordinate systems of the Document Builder and the conversions between
// them. Pure module.
//
//   screen    client px (pointer events)
//   viewport  px inside the canvas host (screen − host offset)
//   canvas    drawing-scene units (CSS px at 96 dpi), independent of zoom/pan
//   page      mm from the page's top-left corner (X → right, Y → down)
//   container mm inside a (possibly rotated) container box of a parent
//   pdf       pt from the page's bottom-left corner (Y → up)
//
// Zoom and pan only change the viewport transform, never canvas or page
// geometry, so they cannot move anything on a page.
import { PX_PER_MM, mmToPt } from './units.js';

// ── 2D affine matrices: [a, b, c, d, e, f] maps (x, y) → (a·x + c·y + e, b·x + d·y + f).
export const IDENTITY = [1, 0, 0, 1, 0, 0];
export const translation = (x, y) => [1, 0, 0, 1, x, y];
export const scaling = (sx, sy = sx) => [sx, 0, 0, sy, 0, 0];
export function rotation(angle, cx = 0, cy = 0) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  return [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy];
}
/** m1 · m2: apply m2 first, then m1. */
export function multiply(m1, m2) {
  const [a1, b1, c1, d1, e1, f1] = m1,
    [a2, b2, c2, d2, e2, f2] = m2;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}
export function invert(m) {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (!det) throw new Error('Matrix is not invertible');
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}
export const apply = (m, p) => ({
  x: m[0] * p.x + m[2] * p.y + m[4],
  y: m[1] * p.x + m[3] * p.y + m[5],
});

// ── Viewport ⇄ canvas. `view` = { scrollX, scrollY, zoom, offsetLeft, offsetTop }
// (the drawing editor's camera; zoom is a number).
export const canvasToViewportMatrix = (view) =>
  multiply(scaling(view.zoom), translation(view.scrollX, view.scrollY));
export const viewportToCanvas = (p, view) => ({
  x: p.x / view.zoom - view.scrollX,
  y: p.y / view.zoom - view.scrollY,
});
export const canvasToViewport = (p, view) => ({
  x: (p.x + view.scrollX) * view.zoom,
  y: (p.y + view.scrollY) * view.zoom,
});
export const screenToViewport = (p, view) => ({
  x: p.x - (view.offsetLeft || 0),
  y: p.y - (view.offsetTop || 0),
});
export const screenToCanvas = (p, view) => viewportToCanvas(screenToViewport(p, view), view);

// ── Canvas ⇄ page. `page` = { x, y } canvas position of its top-left corner
// (plus widthMm / heightMm for PDF conversion).
export const pageToCanvasMatrix = (page) =>
  multiply(translation(page.x, page.y), scaling(PX_PER_MM));
export const canvasToPage = (p, page) => ({
  x: (p.x - page.x) / PX_PER_MM,
  y: (p.y - page.y) / PX_PER_MM,
});
export const pageToCanvas = (p, page) => ({
  x: page.x + p.x * PX_PER_MM,
  y: page.y + p.y * PX_PER_MM,
});
/** Page mm (Y down, top-left origin) → PDF pt (Y up, bottom-left origin). */
export const pageToPdf = (p, page) => ({ x: mmToPt(p.x), y: mmToPt(page.heightMm - p.y) });
export const pdfToPage = (p, page) => ({
  x: (p.x * 25.4) / 72,
  y: page.heightMm - (p.y * 25.4) / 72,
});

// ── Nested containers. A box = { x, y, width, height, rotation } in its
// parent's coordinates, rotated about its centre (like drawing elements).
// Its local origin is its own (unrotated) top-left corner.
export function localToParentMatrix(box) {
  const cx = box.width / 2,
    cy = box.height / 2;
  return multiply(translation(box.x, box.y), rotation(box.rotation || 0, cx, cy));
}
/** Matrix from the innermost box's local space to the outermost parent's space. */
export function chainToRoot(boxes) {
  return boxes.reduce((m, box) => multiply(m, localToParentMatrix(box)), IDENTITY);
}
export const localToRoot = (p, boxes) => apply(chainToRoot(boxes), p);
export const rootToLocal = (p, boxes) => apply(invert(chainToRoot(boxes)), p);

/**
 * Re-parents a box: returns its geometry inside `toBoxes` that keeps the same
 * place and orientation in the root space as it had inside `fromBoxes`.
 */
export function reparent(box, fromBoxes, toBoxes) {
  const total = multiply(invert(chainToRoot(toBoxes)), chainToRoot(fromBoxes));
  const cx = box.width / 2,
    cy = box.height / 2;
  const centre = apply(total, { x: box.x + cx, y: box.y + cy });
  const rotationDelta = Math.atan2(total[1], total[0]);
  return {
    ...box,
    x: centre.x - cx,
    y: centre.y - cy,
    rotation: normalizeAngle((box.rotation || 0) + rotationDelta),
  };
}
export function normalizeAngle(angle) {
  const full = Math.PI * 2;
  const value = ((angle % full) + full) % full;
  return Math.abs(value - full) < 1e-9 ? 0 : value;
}

/** Axis-aligned bounds of a box rotated about its centre. */
export function rotatedBounds(box) {
  const m = localToParentMatrix(box);
  const corners = [
    { x: 0, y: 0 },
    { x: box.width, y: 0 },
    { x: box.width, y: box.height },
    { x: 0, y: box.height },
  ].map((p) => apply(m, p));
  const xs = corners.map((p) => p.x),
    ys = corners.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

/** 3 × 3 anchor grid: ax, ay ∈ {0, 0.5, 1}. */
export const ANCHORS = [
  [0, 0],
  [0.5, 0],
  [1, 0],
  [0, 0.5],
  [0.5, 0.5],
  [1, 0.5],
  [0, 1],
  [0.5, 1],
  [1, 1],
];
/** The anchor point of a rect { x, y, width, height }. */
export const anchorPoint = (rect, ax, ay) => ({
  x: rect.x + rect.width * ax,
  y: rect.y + rect.height * ay,
});
