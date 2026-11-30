// One page → vector SVG, with the drawing SDK's own exporter (the same
// renderer as the canvas, so preview, thumbnails and PDF match). Only the
// scene is drawn: grids, guides, margins, rulers, selection and page shadows
// are editor layers and never part of it. Hidden and editor-only elements are
// left out of print output.
import { exportToSvg } from '../../drawing/export.js';

const cache = new Map();
const LIMIT = 120;

/** Elements of a page for output ('print' drops hidden + editor-only; 'thumb' drops hidden). */
export function pageElements(elements, pageId, mode = 'print') {
  const out = new Set();
  const skip = (e) => {
    const v = e.customData?.inkdesk?.visibility;
    return v === 'hidden' || (mode === 'print' && v === 'editor');
  };
  for (const e of elements)
    if (!e.isDeleted && e.frameId === pageId && !e.containerId && !skip(e)) out.add(e.id);
  // Bound text goes with its container.
  for (const e of elements)
    if (!e.isDeleted && e.containerId && out.has(e.containerId)) out.add(e.id);
  return elements.filter((e) => out.has(e.id));
}

/**
 * SVG markup of a page (viewBox = page in canvas units). `background` fills
 * the sheet. Cached by content.
 */
export function pageSvg(elements, files, frame, { mode = 'print', background = '#ffffff' } = {}) {
  const content = pageElements(elements, frame.id, mode);
  const key = JSON.stringify([
    mode,
    background,
    frame.x,
    frame.y,
    frame.width,
    frame.height,
    content.map((e) => [e.id, e.version, e.versionNonce]),
  ]);
  if (cache.has(key)) return cache.get(key);
  const used = new Set(content.filter((e) => e.fileId).map((e) => e.fileId));
  const result = exportToSvg({
    elements: content,
    files: Object.fromEntries(Object.entries(files || {}).filter(([id]) => used.has(id))),
    appState: {
      exportBackground: !!background && background !== 'transparent',
      viewBackgroundColor: background || 'transparent',
      exportWithDarkMode: false,
    },
    exportingFrame: frame,
    exportPadding: 0,
  }).then((svg) => {
    const element =
      typeof svg === 'string'
        ? new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
        : svg;
    element.removeAttribute('width');
    element.removeAttribute('height');
    element.setAttribute('preserveAspectRatio', 'none');
    return element.outerHTML;
  });
  cache.set(key, result);
  if (cache.size > LIMIT) cache.delete(cache.keys().next().value);
  result.catch(() => cache.delete(key));
  return result;
}
