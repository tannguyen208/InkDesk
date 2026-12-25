// What a PDF export contains. Pure module.
import { flatten } from './structure.js';

export const EXPORT_RANGES = ['all', 'current', 'selected', 'range', 'chapter', 'section'];
export const DPI_OPTIONS = [96, 150, 300, 600];
/** 'pdf' (printToPDF) or 'html' (one self-contained web page, desktop app only). */
// toon: the whole document's data as TOON text (not a page layout).
export const EXPORT_FORMATS = ['pdf', 'html', 'toon'];

export function normalizeExportOptions(o) {
  const int = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 1 ? Math.round(Number(v)) : d);
  return {
    range: EXPORT_RANGES.includes(o?.range) ? o.range : 'all',
    from: int(o?.from, 1),
    to: int(o?.to, 9999),
    pageIds: Array.isArray(o?.pageIds) ? o.pageIds.filter((x) => typeof x === 'string') : [],
    nodeId: typeof o?.nodeId === 'string' ? o.nodeId : null,
    dpi: DPI_OPTIONS.includes(Number(o?.dpi)) ? Number(o.dpi) : 300,
    watermark: typeof o?.watermark === 'string' ? o.watermark.slice(0, 60) : '',
    bookmarks: o?.bookmarks !== false,
    format: EXPORT_FORMATS.includes(o?.format) ? o.format : 'pdf',
  };
}

/** Pages a structure node covers: from its page up to the next node at the same or a higher level. */
export function nodeSpan(structure, pageIds, nodeId) {
  const flat = flatten(structure);
  const at = flat.findIndex((f) => f.node.id === nodeId);
  if (at < 0) return [];
  const start = pageIds.indexOf(flat[at].node.pageId);
  if (start < 0) return [];
  let end = pageIds.length;
  for (const f of flat.slice(at + 1)) {
    if (f.depth > flat[at].depth) continue;
    const i = pageIds.indexOf(f.node.pageId);
    if (i > start) {
      end = i;
      break;
    }
  }
  return pageIds.slice(start, end);
}

/** Ordered page ids to print. */
export function exportPageIds(pages, structure, options, { activeId } = {}) {
  const ids = pages.map((p) => p.id);
  const o = normalizeExportOptions(options);
  switch (o.range) {
    case 'current':
      return ids.includes(activeId) ? [activeId] : [];
    case 'selected':
      return ids.filter((id) => o.pageIds.includes(id));
    case 'range':
      return ids.slice(Math.max(0, o.from - 1), Math.min(ids.length, o.to));
    case 'chapter':
    case 'section':
      return o.nodeId ? nodeSpan(structure, ids, o.nodeId) : [];
    default:
      return ids;
  }
}

/**
 * Bookmarks (PDF outline) for the printed pages: structure nodes starting on
 * a printed page, with their depth. [{ pageId, depth, label }]
 */
export function bookmarks(structure, numbers, printed) {
  const set = new Set(printed);
  return flatten(structure)
    .filter((f) => set.has(f.node.pageId))
    .map((f) => ({
      pageId: f.node.pageId,
      depth: Math.min(5, f.depth),
      label: `${numbers.get(f.node.id)?.number ? numbers.get(f.node.id).number + ' ' : ''}${f.node.title}`,
    }));
}

/** Pixel size an image needs at `dpi` for its placed size (canvas units = CSS px at 96 dpi). */
export const targetPixels = (placedPx, dpi) => Math.max(1, Math.round((placedPx / 96) * dpi));
