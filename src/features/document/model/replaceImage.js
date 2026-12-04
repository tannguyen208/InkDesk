// Replacing a screenshot with a newer capture. Pure module.
//
// The new image fits inside the old image's box (top-aligned, centred across),
// so the page layout below it never moves. Everything drawn on top of the old
// image (Listing markers, arrows, callouts, labels) keeps its position relative
// to the picture: each item moves with the point under its centre and keeps
// its size, so markers still point at the same spot when the screen only
// changed in size. Bound text moves with its container.
import { withChanges } from './pageOps.js';

const centre = (e) => ({ x: e.x + e.width / 2, y: e.y + e.height / 2 });
const inside = (p, b) => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

/** The new image box: `natural` (width / height) fitted into `box`, top-aligned, centred across. */
export function fitBox(box, natural) {
  const ratio = natural.width / natural.height;
  if (!(ratio > 0) || !Number.isFinite(ratio)) return { ...box };
  let width = box.width,
    height = width / ratio;
  if (height > box.height) {
    height = box.height;
    width = height * ratio;
  }
  return { x: box.x + (box.width - width) / 2, y: box.y, width, height };
}

/** Items drawn on top of the image: same page, centre over the image, above it in z-order. */
export function overlaysOf(elements, image) {
  const z = elements.indexOf(image);
  const box = { x: image.x, y: image.y, width: image.width, height: image.height };
  return elements.filter(
    (e, i) =>
      i > z &&
      !e.isDeleted &&
      e.id !== image.id &&
      !e.containerId &&
      e.frameId === image.frameId &&
      inside(centre(e), box),
  );
}

/**
 * Elements with image `imageId` showing `fileId` (natural size `natural`).
 * Returns { elements, moved } (moved = number of overlay items kept on it).
 */
export function replaceImage(elements, imageId, { fileId, natural }) {
  const image = elements.find((e) => e.id === imageId && e.type === 'image' && !e.isDeleted);
  if (!image || !fileId) return { elements, moved: 0 };
  const from = { x: image.x, y: image.y, width: image.width, height: image.height };
  const to = fitBox(from, natural);
  const overlays = overlaysOf(elements, image);
  const delta = new Map();
  for (const e of overlays) {
    const c = centre(e);
    const fx = (c.x - from.x) / from.width,
      fy = (c.y - from.y) / from.height;
    delta.set(e.id, { dx: to.x + fx * to.width - c.x, dy: to.y + fy * to.height - c.y });
  }
  const out = elements.map((e) => {
    if (e === image)
      return withChanges(e, {
        fileId,
        ...to,
        crop: null,
        scale: [1, 1],
        status: 'pending',
      });
    const d = delta.get(e.id) || (e.containerId && delta.get(e.containerId));
    return d && (d.dx || d.dy) ? withChanges(e, { x: e.x + d.dx, y: e.y + d.dy }) : e;
  });
  return { elements: out, moved: overlays.length };
}
