// Page operations on a drawing scene (array of drawing elements). Pages are
// frame elements (see schema.js). Every function is pure: it returns a new
// element array; changed elements get a new version so the drawing editor's
// history records them. Frame creation is injected (`makeFrame`) because the
// real frame element comes from the drawing SDK.
import { PX_PER_MM, paperDimensions, detectPaper } from './units.js';
import { isPageFrame, pageCustomData, pagesOf, normalizePageSettings } from './schema.js';

export function withChanges(element, patch) {
  return {
    ...element,
    ...patch,
    version: (element.version || 0) + 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    updated: Date.now(),
  };
}

let counter = 0;
export function elementId(prefix = 'el') {
  counter = (counter + 1) % 1296;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

const live = (elements) => elements.filter((e) => !e.isDeleted);
/** Elements on a page (its frame children), not the frame itself. */
export const pageChildren = (elements, pageId) =>
  live(elements).filter((e) => e.frameId === pageId && e.id !== pageId);

/** Moves elements by (dx, dy) canvas units. */
export function translate(elements, ids, dx, dy) {
  if (!dx && !dy) return elements;
  const set = new Set(ids);
  return elements.map((e) => (set.has(e.id) ? withChanges(e, { x: e.x + dx, y: e.y + dy }) : e));
}

/** Moves a page and everything on it (page-local geometry is unchanged). */
export function movePage(elements, pageId, x, y) {
  const frame = elements.find((e) => e.id === pageId);
  if (!frame) return elements;
  const ids = [pageId, ...pageChildren(elements, pageId).map((e) => e.id)];
  return translate(elements, ids, x - frame.x, y - frame.y);
}

/**
 * Canvas positions for pages in `order` so they never overlap.
 * vertical / horizontal: one column / row; grid: `columns` per row.
 * Returns Map(pageId → {x, y}); 'free' returns an empty map.
 */
export function arrangement(pages, mode, gapMm = 20, columns = 3, origin = { x: 0, y: 0 }) {
  const out = new Map();
  if (mode === 'free' || !pages.length) return out;
  const gap = gapMm * PX_PER_MM;
  if (mode === 'vertical' || mode === 'horizontal') {
    let cursor = 0;
    for (const p of pages) {
      out.set(
        p.id,
        mode === 'vertical'
          ? { x: origin.x, y: origin.y + cursor }
          : { x: origin.x + cursor, y: origin.y },
      );
      cursor += (mode === 'vertical' ? p.height : p.width) + gap;
    }
    return out;
  }
  if (mode === 'spread') {
    // Two-page spreads: page 1 alone on the right, then left/right pairs.
    const w = Math.max(...pages.map((p) => p.width));
    let y = origin.y;
    for (let i = -1; i < pages.length; i += 2) {
      const pair = [pages[i], pages[i + 1]];
      if (pair[0]) out.set(pair[0].id, { x: origin.x + w - pair[0].width, y });
      if (pair[1]) out.set(pair[1].id, { x: origin.x + w, y });
      y += Math.max(...pair.filter(Boolean).map((p) => p.height)) + gap;
    }
    return out;
  }
  let y = origin.y;
  for (let i = 0; i < pages.length; i += columns) {
    const row = pages.slice(i, i + columns);
    let x = origin.x;
    for (const p of row) {
      out.set(p.id, { x, y });
      x += p.width + gap;
    }
    y += Math.max(...row.map((p) => p.height)) + gap;
  }
  return out;
}

/** Applies the document arrangement (no-op for 'free'). */
export function arrangePages(elements, view) {
  const pages = pagesOf(elements);
  if (!pages.length) return elements;
  const origin = { x: Math.min(...pages.map((p) => p.x)), y: Math.min(...pages.map((p) => p.y)) };
  const positions = arrangement(pages, view.arrangement, view.pageGap, view.gridColumns, origin);
  let out = elements;
  for (const [id, p] of positions) out = movePage(out, id, p.x, p.y);
  return out;
}

/** Rewrites page `order` values as 0..n-1 following `ids`. */
export function setPageOrder(elements, ids) {
  const index = new Map(ids.map((id, i) => [id, i]));
  return elements.map((e) => {
    if (!isPageFrame(e) || !index.has(e.id)) return e;
    const settings = normalizePageSettings(e.customData?.inkdesk?.page);
    if (settings.order === index.get(e.id)) return e;
    return withChanges(e, {
      customData: pageCustomData(e, { ...settings, order: index.get(e.id) }),
    });
  });
}

/** Moves a page `delta` places in document order. */
export function reorderPage(elements, pageId, delta) {
  const ids = pagesOf(elements).map((p) => p.id);
  const from = ids.indexOf(pageId);
  const to = Math.min(ids.length - 1, Math.max(0, from + delta));
  if (from < 0 || from === to) return elements;
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  return setPageOrder(elements, ids);
}

/** Moves a page to index `to` in document order. */
export function movePageTo(elements, pageId, to) {
  const ids = pagesOf(elements).map((p) => p.id);
  const from = ids.indexOf(pageId);
  if (from < 0) return elements;
  ids.splice(from, 1);
  ids.splice(Math.min(Math.max(0, to), ids.length), 0, pageId);
  return setPageOrder(elements, ids);
}

/**
 * Inserts a new page at document index `index` (default: end).
 * `settings` may set paperSize / orientation / widthMm / heightMm and any page setting.
 */
export function addPage(elements, { index, name, settings = {}, makeFrame, position }) {
  const pages = pagesOf(elements);
  const named = paperDimensions(settings.paperSize || 'A4', settings.orientation || 'portrait');
  const widthMm = settings.widthMm ?? named?.widthMm ?? 210;
  const heightMm = settings.heightMm ?? named?.heightMm ?? 297;
  const detected = detectPaper(widthMm, heightMm);
  const at =
    position ||
    (pages.length
      ? {
          x: pages[pages.length - 1].x,
          y: pages[pages.length - 1].y + pages[pages.length - 1].height + 20 * PX_PER_MM,
        }
      : { x: 0, y: 0 });
  const id = elementId('pg');
  const stored = normalizePageSettings({ ...settings, ...detected, order: pages.length });
  const frame = makeFrame({
    id,
    x: at.x,
    y: at.y,
    width: widthMm * PX_PER_MM,
    height: heightMm * PX_PER_MM,
    name: name ?? '',
  });
  const withPage = [...elements, { ...frame, customData: pageCustomData(frame, stored) }];
  const ids = pages.map((p) => p.id);
  ids.splice(index ?? ids.length, 0, id);
  return { elements: setPageOrder(withPage, ids), id };
}

/** Updates page settings (and size when paperSize / orientation / widthMm / heightMm change). */
export function updatePage(elements, pageId, patch) {
  return elements.map((e) => {
    if (e.id !== pageId || !isPageFrame(e)) return e;
    const current = normalizePageSettings(e.customData?.inkdesk?.page);
    const next = { ...current, ...patch };
    let width = e.width,
      height = e.height;
    if ('paperSize' in patch || 'orientation' in patch) {
      const named = paperDimensions(next.paperSize, next.orientation);
      if (named) {
        width = named.widthMm * PX_PER_MM;
        height = named.heightMm * PX_PER_MM;
      } else if ('orientation' in patch && patch.orientation !== current.orientation) {
        [width, height] = [height, width];
      }
    }
    if (Number.isFinite(patch.widthMm) && patch.widthMm > 0) width = patch.widthMm * PX_PER_MM;
    if (Number.isFinite(patch.heightMm) && patch.heightMm > 0) height = patch.heightMm * PX_PER_MM;
    if ('widthMm' in patch || 'heightMm' in patch)
      Object.assign(next, detectPaper(width / PX_PER_MM, height / PX_PER_MM));
    const changes = { customData: pageCustomData(e, next) };
    if (width !== e.width || height !== e.height) Object.assign(changes, { width, height });
    if ('name' in patch) changes.name = String(patch.name);
    if ('locked' in patch) changes.locked = !!patch.locked;
    return withChanges(e, changes);
  });
}

/** Deletes a page and everything on it. */
export function deletePage(elements, pageId) {
  const ids = new Set([pageId, ...pageChildren(elements, pageId).map((e) => e.id)]);
  // Bound text of a deleted container goes too.
  for (const e of elements) if (e.containerId && ids.has(e.containerId)) ids.add(e.id);
  const out = elements.map((e) => (ids.has(e.id) ? withChanges(e, { isDeleted: true }) : e));
  return setPageOrder(
    out,
    pagesOf(out).map((p) => p.id),
  );
}

/**
 * Copies of `list` moved by (dx, dy) with fresh ids. References inside the
 * copied set (frame, bound text, groups, arrow bindings, layout parents) point
 * to the copies; references to elements outside it are kept (frame, parent)
 * or dropped (bindings). `idFor(e)` may choose the new id. Returns { copies, map }.
 */
export function cloneElements(list, dx = 0, dy = 0, { idFor, frameId } = {}) {
  const map = new Map(
    list.map((e) => [e.id, idFor?.(e) ?? elementId(e.type === 'frame' ? 'pg' : 'el')]),
  );
  const groups = new Map();
  const group = (g) => {
    if (!groups.has(g)) groups.set(g, elementId('gr'));
    return groups.get(g);
  };
  const ref = (id) => (id && map.has(id) ? map.get(id) : id);
  const binding = (b) =>
    b && map.has(b.elementId) ? { ...b, elementId: map.get(b.elementId) } : b ? null : b;
  const copies = list.map((e) => {
    const inkdesk = e.customData?.inkdesk;
    const item = inkdesk?.item;
    return {
      ...e,
      id: map.get(e.id),
      x: e.x + dx,
      y: e.y + dy,
      seed: Math.floor(Math.random() * 2 ** 31),
      version: 1,
      versionNonce: Math.floor(Math.random() * 2 ** 31),
      updated: Date.now(),
      index: null,
      isDeleted: false,
      frameId:
        e.frameId && map.has(e.frameId)
          ? map.get(e.frameId)
          : frameId !== undefined
            ? frameId
            : e.frameId,
      containerId: ref(e.containerId) ?? null,
      groupIds: (e.groupIds || []).map(group),
      boundElements: e.boundElements
        ? e.boundElements.filter((b) => map.has(b.id)).map((b) => ({ ...b, id: map.get(b.id) }))
        : e.boundElements,
      startBinding: binding(e.startBinding),
      endBinding: binding(e.endBinding),
      customData:
        item && item.parentId
          ? {
              ...e.customData,
              inkdesk: { ...inkdesk, item: { ...item, parentId: ref(item.parentId) } },
            }
          : e.customData,
    };
  });
  return { copies, map };
}

/**
 * Copies a page with all its content right after it (in order and on the
 * canvas). Ids, groups, bindings, container links and layout parents are remapped.
 */
export function duplicatePage(elements, pageId, { offset } = {}) {
  const frame = elements.find((e) => e.id === pageId && isPageFrame(e));
  if (!frame) return { elements, id: null };
  const children = pageChildren(elements, pageId);
  const dx = offset?.x ?? frame.width + 20 * PX_PER_MM,
    dy = offset?.y ?? 0;
  const { copies, map } = cloneElements([frame, ...children], dx, dy);
  copies[0].name = frame.name ? `${frame.name} (2)` : frame.name;
  const ids = pagesOf(elements).map((p) => p.id);
  ids.splice(ids.indexOf(pageId) + 1, 0, map.get(pageId));
  return { elements: setPageOrder([...elements, ...copies], ids), id: map.get(pageId) };
}

/** The page under a canvas point (topmost in canvas order), or null. */
export function pageAt(pages, point) {
  for (let i = pages.length - 1; i >= 0; i--) {
    const p = pages[i];
    if (point.x >= p.x && point.x <= p.x + p.width && point.y >= p.y && point.y <= p.y + p.height)
      return p;
  }
  return null;
}
