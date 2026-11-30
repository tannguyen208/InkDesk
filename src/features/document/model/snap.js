// Page snap engine: grid, guides, margins, page edges and page centre.
// (Snapping to other objects' edges, centres and equal spacing is the drawing
// editor's own object snapping, which stays on alongside this.)
//
// Works in page mm. The threshold is given in screen px and converted with
// the zoom, so it feels the same at every zoom level. Pure module.
import { PX_PER_MM } from './units.js';
import { contentBox, nearestGridLine } from './grid.js';

/** Snap target kinds, most important first (wins a tie). */
export const SNAP_PRIORITY = ['guide', 'margin', 'page', 'grid'];
const rank = (kind) => SNAP_PRIORITY.indexOf(kind);

/** Fixed (non-grid) targets of a page on one axis: [{ value, kind }] in mm. */
export function pageTargets(page, axis, snapTo) {
  const out = [];
  const length = axis === 'x' ? page.widthMm : page.heightMm;
  if (snapTo.page)
    out.push(
      { value: 0, kind: 'page' },
      { value: length / 2, kind: 'page' },
      { value: length, kind: 'page' },
    );
  if (snapTo.margins) {
    const box = contentBox(page);
    const start = axis === 'x' ? box.x : box.y;
    const size = axis === 'x' ? box.width : box.height;
    out.push(
      { value: start, kind: 'margin' },
      { value: start + size / 2, kind: 'margin' },
      { value: start + size, kind: 'margin' },
    );
  }
  if (snapTo.guides)
    for (const g of page.allGuides || page.guides)
      if (g.axis === axis) out.push({ value: g.position, kind: 'guide' });
  return out;
}

/**
 * Best snap of a set of points on one axis.
 * @param {{ value: number, part: string }[]} points  e.g. start / center / end of the box
 * @returns {{ delta: number, value: number, kind: string, part: string } | null}
 */
export function snapAxis(points, page, axis, snapTo, threshold) {
  const targets = pageTargets(page, axis, snapTo);
  let best = null;
  const consider = (point, value, kind) => {
    const delta = value - point.value;
    const distance = Math.abs(delta);
    if (distance > threshold) return;
    if (
      !best ||
      distance < best.distance - 1e-9 ||
      (Math.abs(distance - best.distance) <= 1e-9 && rank(kind) < rank(best.kind))
    )
      best = { delta, value, kind, part: point.part, distance };
  };
  for (const point of points) {
    for (const t of targets) consider(point, t.value, t.kind);
    if (snapTo.grid && page.grid.snapEnabled) {
      const line = nearestGridLine(page, axis, point.value);
      if (line !== null) consider(point, line, 'grid');
    }
  }
  if (!best) return null;
  const { distance: _distance, ...result } = best;
  return result;
}

const boxPoints = (min, max) => [
  { value: min, part: 'start' },
  { value: (min + max) / 2, part: 'center' },
  { value: max, part: 'end' },
];

/**
 * Snaps a moving box. `box` = { minX, minY, maxX, maxY } in page mm.
 * @returns {{ dx: number, dy: number, lines: { axis: 'x'|'y', value: number, kind: string }[] }}
 *   dx/dy in mm; `lines` are the targets snapped to (for the indicators).
 */
export function snapMove(box, page, { snapTo, threshold }) {
  const x = snapAxis(boxPoints(box.minX, box.maxX), page, 'x', snapTo, threshold);
  const y = snapAxis(boxPoints(box.minY, box.maxY), page, 'y', snapTo, threshold);
  const lines = [];
  if (x) lines.push({ axis: 'x', value: x.value, kind: x.kind });
  if (y) lines.push({ axis: 'y', value: y.value, kind: y.kind });
  return { dx: x?.delta || 0, dy: y?.delta || 0, lines };
}

/**
 * Snaps the moving edges of a box being resized. `edges` = { left, right,
 * top, bottom } booleans. Returns the adjusted box (page mm) and lines.
 */
export function snapResize(box, edges, page, { snapTo, threshold }) {
  const out = { ...box };
  const lines = [];
  const snapEdge = (key, axis) => {
    const hit = snapAxis([{ value: box[key], part: key }], page, axis, snapTo, threshold);
    if (!hit) return;
    out[key] = hit.value;
    lines.push({ axis, value: hit.value, kind: hit.kind });
  };
  if (edges.left) snapEdge('minX', 'x');
  if (edges.right) snapEdge('maxX', 'x');
  if (edges.top) snapEdge('minY', 'y');
  if (edges.bottom) snapEdge('maxY', 'y');
  if (out.maxX - out.minX < 0.01) Object.assign(out, { minX: box.minX, maxX: box.maxX });
  if (out.maxY - out.minY < 0.01) Object.assign(out, { minY: box.minY, maxY: box.maxY });
  return { box: out, lines };
}

/** Offset (mm) that keeps a box inside the page; 0 when it already fits or is larger. */
export function restrictToPage(box, page) {
  const clamp = (min, max, length) => {
    if (max - min > length) return 0;
    if (min < 0) return -min;
    if (max > length) return length - max;
    return 0;
  };
  return {
    dx: clamp(box.minX, box.maxX, page.widthMm),
    dy: clamp(box.minY, box.maxY, page.heightMm),
  };
}

/** Snap threshold in mm for a screen-px threshold at a zoom level. */
export const thresholdMm = (px, zoom) => px / (zoom * PX_PER_MM);

/** Canvas bounds → page mm bounds. */
export const boundsToPage = (b, page) => ({
  minX: (b.minX - page.x) / PX_PER_MM,
  minY: (b.minY - page.y) / PX_PER_MM,
  maxX: (b.maxX - page.x) / PX_PER_MM,
  maxY: (b.maxY - page.y) / PX_PER_MM,
});
