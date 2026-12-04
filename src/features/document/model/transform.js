// Precise transforms of drawing elements for the Transform inspector: move,
// resize about an anchor, rotate, z-order. Geometry is in canvas units here;
// the inspector converts to and from page mm. Pure module.
import { withChanges } from './pageOps.js';
import { normalizeAngle } from './coords.js';

const LINEAR = new Set(['line', 'arrow', 'freedraw']);

/** Selected ids plus the text bound inside selected containers. */
export function withBoundText(elements, ids) {
  const set = new Set(ids);
  for (const e of elements)
    if (!e.isDeleted && e.containerId && set.has(e.containerId)) set.add(e.id);
  return set;
}

/** Unrotated box of one element: { x, y, width, height } (lines: from their extreme points). */
export function elementBox(e) {
  if (LINEAR.has(e.type) && Array.isArray(e.points) && e.points.length) {
    const xs = e.points.map((p) => p[0]),
      ys = e.points.map((p) => p[1]);
    const minX = Math.min(0, ...xs),
      minY = Math.min(0, ...ys);
    return { x: e.x + minX, y: e.y + minY, width: e.width, height: e.height };
  }
  return { x: e.x, y: e.y, width: e.width, height: e.height };
}

/** Can the inspector set width and height independently? (Text keeps its proportions.) */
export const canStretch = (e) => e.type !== 'text';

/**
 * Resizes one element to `box` = { x, y, width, height } (unrotated, canvas
 * units). Lines and freehand strokes scale their points; text scales its font.
 */
export function resizeElement(e, box) {
  const fx = e.width ? box.width / e.width : 1;
  const fy = e.height ? box.height / e.height : 1;
  const patch = { x: box.x, y: box.y, width: box.width, height: box.height };
  if (LINEAR.has(e.type) && Array.isArray(e.points)) {
    // A line's box starts at its leftmost / topmost point, which can lie
    // left of or above the element origin.
    const minX = Math.min(0, ...e.points.map((p) => p[0])),
      minY = Math.min(0, ...e.points.map((p) => p[1]));
    patch.points = e.points.map(([px, py]) => [px * fx, py * fy]);
    patch.x = box.x - minX * fx;
    patch.y = box.y - minY * fy;
  }
  if (e.type === 'text') {
    const f = Math.min(fx, fy);
    Object.assign(patch, {
      width: e.width * f,
      height: e.height * f,
      fontSize: (e.fontSize || 20) * f,
    });
  }
  return withChanges(e, patch);
}

/** Re-centres text bound inside a container after the container changed. */
export function placeBoundText(text, container) {
  return withChanges(text, {
    x: container.x + (container.width - text.width) / 2,
    y: container.y + (container.height - text.height) / 2,
    angle: container.angle || 0,
  });
}

/** Applies `fn(element)` to the selected elements and keeps their bound text in place. */
function updateSelected(elements, ids, fn) {
  const set = new Set(ids);
  const changed = new Map();
  let out = elements.map((e) => {
    if (!set.has(e.id) || e.isDeleted) return e;
    const next = fn(e);
    if (next !== e) changed.set(e.id, next);
    return next;
  });
  if (changed.size)
    out = out.map((e) =>
      e.containerId && changed.has(e.containerId) && !set.has(e.id)
        ? placeBoundText(e, changed.get(e.containerId))
        : e,
    );
  return out;
}

/** Moves the selection by (dx, dy). Bound text moves with its container. */
export function moveBy(elements, ids, dx, dy) {
  if (!dx && !dy) return elements;
  const set = withBoundText(elements, ids);
  return elements.map((e) =>
    set.has(e.id) && !e.isDeleted ? withChanges(e, { x: e.x + dx, y: e.y + dy }) : e,
  );
}

/** Resizes a single element so its box becomes `box`. */
export const resizeTo = (elements, id, box) =>
  updateSelected(elements, [id], (e) => resizeElement(e, box));

/** Sets the rotation (radians) of the selected elements, each about its centre. */
export const rotateTo = (elements, ids, angle) =>
  updateSelected(elements, ids, (e) =>
    e.type === 'frame' ? e : withChanges(e, { angle: normalizeAngle(angle) }),
  );

export const setLocked = (elements, ids, locked) =>
  updateSelected(elements, ids, (e) => withChanges(e, { locked }));

/**
 * New box after editing one field with the anchor fixed. `field` is 'width' or
 * 'height'; `keepRatio` scales the other side too.
 */
export function resizeAboutAnchor(box, field, value, ax, ay, keepRatio) {
  const ratio = box.height ? box.width / box.height : 1;
  let width = box.width,
    height = box.height;
  if (field === 'width') {
    width = value;
    if (keepRatio) height = ratio ? value / ratio : height;
  } else {
    height = value;
    if (keepRatio) width = value * ratio;
  }
  return {
    x: box.x + (box.width - width) * ax,
    y: box.y + (box.height - height) * ay,
    width,
    height,
  };
}

/**
 * Z-order: 'front' | 'forward' | 'backward' | 'back' among the elements of the
 * same page (frame). Frames themselves are not reordered.
 */
export function reorder(elements, ids, where) {
  const set = new Set(ids);
  const selected = elements.filter((e) => set.has(e.id) && e.type !== 'frame');
  if (!selected.length) return elements;
  const rest = elements.filter((e) => !set.has(e.id) || e.type === 'frame');
  const peers = (e) => (x) => !x.isDeleted && x.type !== 'frame' && x.frameId === e.frameId;
  let index;
  if (where === 'front' || where === 'back') {
    const sameFrame = rest.filter(peers(selected[0]));
    if (!sameFrame.length) index = where === 'front' ? rest.length : 0;
    else {
      const anchor = where === 'front' ? sameFrame[sameFrame.length - 1] : sameFrame[0];
      index = rest.indexOf(anchor) + (where === 'front' ? 1 : 0);
    }
  } else {
    const first = elements.indexOf(selected[0]);
    const last = elements.indexOf(selected[selected.length - 1]);
    const isPeer = peers(selected[0]);
    if (where === 'forward') {
      const next = elements.slice(last + 1).find((x) => !set.has(x.id) && isPeer(x));
      if (!next) return elements;
      index = rest.indexOf(next) + 1;
    } else {
      const prev = elements
        .slice(0, first)
        .reverse()
        .find((x) => !set.has(x.id) && isPeer(x));
      if (!prev) return elements;
      index = rest.indexOf(prev);
    }
  }
  // A null fractional index is regenerated by the drawing editor from the array order.
  const moved = selected.map((e) => withChanges(e, { index: null }));
  return [...rest.slice(0, index), ...moved, ...rest.slice(index)];
}
