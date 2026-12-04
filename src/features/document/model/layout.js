// Layout containers and the auto-layout engine. Pure module.
//
// A CONTAINER is an ordinary drawing element (a rectangle, so it keeps every
// appearance property) with `customData.inkdesk.layout` (LayoutConfig). Any
// element — including another container — is IN a container when its
// `customData.inkdesk.item.parentId` names it (ItemConfig). Pages stay free
// canvases: the default container mode is 'absolute', which never moves its
// children; the other modes position them:
//
//   horizontal / vertical / flex   one-axis stacking (flex: direction + wrap)
//   flow                           left-to-right, wrapping (inline flow)
//   grid                           rows × columns with fr tracks and spans
//   overlay                        children stacked on top of each other
//
// Lengths in configs are mm; the engine works in canvas units (k = units per mm).
import { withChanges } from './pageOps.js';
import { resizeElement, placeBoundText } from './transform.js';

export const LAYOUT_MODES = [
  'absolute',
  'horizontal',
  'vertical',
  'flex',
  'grid',
  'overlay',
  'flow',
];
export const JUSTIFY = ['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly'];
export const ALIGN = ['start', 'center', 'end', 'stretch'];
export const SIZING = ['fixed', 'hug', 'fill', 'percent'];

const num = (v, d) => (Number.isFinite(v) ? v : d);
const nonNeg = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d);
const oneOf = (v, list, d = list[0]) => (list.includes(v) ? v : d);
const optional = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
const tracks = (v) =>
  Array.isArray(v) && v.length && v.every((x) => Number.isFinite(x) && x > 0) ? v : null;
const box4 = (p, d = 0) => ({
  top: nonNeg(p?.top, d),
  right: nonNeg(p?.right, d),
  bottom: nonNeg(p?.bottom, d),
  left: nonNeg(p?.left, d),
});

export function normalizeLayout(l) {
  return {
    role: typeof l?.role === 'string' ? l.role : 'container',
    mode: oneOf(l?.mode, LAYOUT_MODES),
    direction: oneOf(l?.direction, ['row', 'column']),
    reverse: l?.reverse === true,
    wrap: l?.wrap === true,
    gap: nonNeg(l?.gap, 4),
    rowGap: optional(l?.rowGap),
    columnGap: optional(l?.columnGap),
    padding: box4(l?.padding, 4),
    justify: oneOf(l?.justify, JUSTIFY),
    align: oneOf(l?.align, ALIGN),
    columns: Math.max(1, Math.round(num(l?.columns, 2))),
    rows: Math.max(0, Math.round(num(l?.rows, 0))),
    columnSizes: tracks(l?.columnSizes),
    rowSizes: tracks(l?.rowSizes),
    autoFlow: oneOf(l?.autoFlow, ['row', 'column']),
    autoFit: l?.autoFit === true,
    autoFill: l?.autoFill === true,
    minColumnWidth: Math.max(1, num(l?.minColumnWidth, 40)),
    sizing: {
      width: oneOf(l?.sizing?.width, ['fixed', 'hug']),
      height: oneOf(l?.sizing?.height, ['fixed', 'hug']),
    },
  };
}

export function normalizeItem(i) {
  return {
    parentId: typeof i?.parentId === 'string' && i.parentId ? i.parentId : null,
    order: num(i?.order, 0),
    sizing: {
      width: oneOf(i?.sizing?.width, SIZING),
      height: oneOf(i?.sizing?.height, SIZING),
    },
    percentWidth: Math.min(100, Math.max(1, num(i?.percentWidth, 50))),
    percentHeight: Math.min(100, Math.max(1, num(i?.percentHeight, 50))),
    grow: nonNeg(i?.grow, 0),
    shrink: nonNeg(i?.shrink, 1),
    basis: optional(i?.basis),
    alignSelf: oneOf(i?.alignSelf, ['auto', ...ALIGN]),
    minWidth: optional(i?.minWidth),
    maxWidth: optional(i?.maxWidth),
    minHeight: optional(i?.minHeight),
    maxHeight: optional(i?.maxHeight),
    colSpan: Math.max(1, Math.round(num(i?.colSpan, 1))),
    rowSpan: Math.max(1, Math.round(num(i?.rowSpan, 1))),
    margin: box4(i?.margin, 0),
  };
}

export const layoutOf = (e) =>
  e?.customData?.inkdesk?.layout ? normalizeLayout(e.customData.inkdesk.layout) : null;
export const itemOf = (e) => normalizeItem(e?.customData?.inkdesk?.item);
export const isContainer = (e) => !!e && !e.isDeleted && !!e.customData?.inkdesk?.layout;
export const parentOf = (e) => e?.customData?.inkdesk?.item?.parentId || null;

export const withInkdesk = (e, key, value) => ({
  ...(e.customData || {}),
  inkdesk: { ...(e.customData?.inkdesk || {}), [key]: value },
});

const clamp = (v, min, max) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));

/**
 * Child rectangles for one container.
 * @param {{x,y,width,height}} box container (canvas units)
 * @param {object} layout normalized LayoutConfig (mm)
 * @param {{id, width, height, item}[]} children in order (sizes in canvas units)
 * @param {number} k canvas units per mm
 * @returns {{ rects: Map<string,{x,y,width,height}>, content: {width,height} }}
 *   `content` = size the container needs to hug its children (incl. padding).
 */
export function computeLayout(box, layout, children, k) {
  const rects = new Map();
  const pad = {
    top: layout.padding.top * k,
    right: layout.padding.right * k,
    bottom: layout.padding.bottom * k,
    left: layout.padding.left * k,
  };
  const inner = {
    x: box.x + pad.left,
    y: box.y + pad.top,
    width: Math.max(0, box.width - pad.left - pad.right),
    height: Math.max(0, box.height - pad.top - pad.bottom),
  };
  const content = { width: box.width, height: box.height };
  if (layout.mode === 'absolute' || !children.length) {
    if (layout.mode !== 'absolute') content.width = pad.left + pad.right;
    if (layout.mode !== 'absolute') content.height = pad.top + pad.bottom;
    return { rects, content };
  }
  const limits = (c, w, h) => ({
    width: clamp(
      w,
      c.item.minWidth != null ? c.item.minWidth * k : null,
      c.item.maxWidth != null ? c.item.maxWidth * k : null,
    ),
    height: clamp(
      h,
      c.item.minHeight != null ? c.item.minHeight * k : null,
      c.item.maxHeight != null ? c.item.maxHeight * k : null,
    ),
  });
  const align = (mode, free) => (mode === 'center' ? free / 2 : mode === 'end' ? free : 0);

  if (layout.mode === 'overlay') {
    for (const c of children) {
      const m = c.item.margin;
      const room = {
        width: inner.width - (m.left + m.right) * k,
        height: inner.height - (m.top + m.bottom) * k,
      };
      const size = limits(
        c,
        sizeOn(c, 'width', room.width, k),
        sizeOn(c, 'height', room.height, k),
      );
      const self = c.item.alignSelf === 'auto' ? layout.align : c.item.alignSelf;
      rects.set(c.id, {
        x:
          inner.x +
          m.left * k +
          align(
            layout.justify === 'center' || layout.justify === 'end' ? layout.justify : 'start',
            room.width - size.width,
          ),
        y:
          inner.y +
          m.top * k +
          align(self === 'stretch' ? 'start' : self, room.height - size.height),
        ...size,
      });
    }
    content.width = Math.max(...children.map((c) => rects.get(c.id).width)) + pad.left + pad.right;
    content.height =
      Math.max(...children.map((c) => rects.get(c.id).height)) + pad.top + pad.bottom;
    return { rects, content };
  }

  if (layout.mode === 'grid')
    return gridLayout(box, inner, pad, layout, children, k, limits, align);

  // ── One-axis layouts ──
  const row =
    layout.mode === 'horizontal' ||
    layout.mode === 'flow' ||
    (layout.mode === 'flex' && layout.direction === 'row');
  const wrap = layout.mode === 'flow' || (layout.mode === 'flex' && layout.wrap);
  const M = row ? 'width' : 'height',
    C = row ? 'height' : 'width';
  const mainStart = row ? 'left' : 'top',
    mainEnd = row ? 'right' : 'bottom',
    crossStart = row ? 'top' : 'left',
    crossEnd = row ? 'bottom' : 'right';
  const gapMain = (row ? (layout.columnGap ?? layout.gap) : (layout.rowGap ?? layout.gap)) * k;
  const gapCross = (row ? (layout.rowGap ?? layout.gap) : (layout.columnGap ?? layout.gap)) * k;
  const innerMain = inner[M],
    innerCross = inner[C];
  const ordered = layout.reverse ? [...children].reverse() : children;
  const items = ordered.map((c) => {
    const m = c.item.margin;
    const marginMain = (m[mainStart] + m[mainEnd]) * k;
    const marginCross = (m[crossStart] + m[crossEnd]) * k;
    const sizing = c.item.sizing[M];
    let base;
    if (c.item.basis != null) base = c.item.basis * k;
    else if (sizing === 'fill') base = 0;
    else if (sizing === 'percent')
      base = ((row ? c.item.percentWidth : c.item.percentHeight) / 100) * innerMain;
    else base = c[M];
    const grow = sizing === 'fill' ? c.item.grow || 1 : c.item.grow;
    return { c, base, grow, shrink: c.item.shrink, marginMain, marginCross };
  });
  // Lines (wrapping).
  const lines = [];
  let line = [],
    used = 0;
  for (const it of items) {
    const size = it.base + it.marginMain;
    if (wrap && line.length && used + gapMain + size > innerMain + 1e-6) {
      lines.push(line);
      line = [];
      used = 0;
    }
    used += (line.length ? gapMain : 0) + size;
    line.push(it);
  }
  if (line.length) lines.push(line);
  let crossCursor = inner[row ? 'y' : 'x'];
  let contentMain = 0,
    contentCross = 0;
  const lineCrossSizes = lines.map((ln) =>
    lines.length === 1 && !wrap
      ? innerCross
      : Math.max(
          ...ln.map((it) => (it.c.item.sizing[C] === 'fill' ? 0 : it.c[C]) + it.marginCross),
        ),
  );
  lines.forEach((ln, li) => {
    const totalBase =
      ln.reduce((s, it) => s + it.base + it.marginMain, 0) + gapMain * (ln.length - 1);
    let free = innerMain - totalBase;
    const sizes = ln.map((it) => it.base);
    const growTotal = ln.reduce((s, it) => s + it.grow, 0);
    if (free > 0 && growTotal > 0) {
      ln.forEach((it, i) => (sizes[i] += (free * it.grow) / growTotal));
      free = 0;
    } else if (free < 0) {
      const weight = ln.reduce((s, it) => s + it.shrink * it.base, 0);
      if (weight > 0) {
        ln.forEach(
          (it, i) => (sizes[i] = Math.max(0, sizes[i] + (free * it.shrink * it.base) / weight)),
        );
        free = 0;
      }
    }
    const lineCross = lineCrossSizes[li];
    let offset = 0,
      between = gapMain;
    const n = ln.length;
    if (free > 0)
      switch (layout.justify) {
        case 'center':
          offset = free / 2;
          break;
        case 'end':
          offset = free;
          break;
        case 'space-between':
          between = n > 1 ? gapMain + free / (n - 1) : gapMain;
          break;
        case 'space-around':
          offset = free / n / 2;
          between = gapMain + free / n;
          break;
        case 'space-evenly':
          offset = free / (n + 1);
          between = gapMain + free / (n + 1);
          break;
        default:
      }
    let cursor = inner[row ? 'x' : 'y'] + offset;
    ln.forEach((it, i) => {
      const c = it.c;
      const m = c.item.margin;
      const self = c.item.alignSelf === 'auto' ? layout.align : c.item.alignSelf;
      const crossSizing = c.item.sizing[C];
      const room = lineCross - it.marginCross;
      let cross =
        crossSizing === 'fill' || (self === 'stretch' && crossSizing !== 'fixed')
          ? room
          : crossSizing === 'percent'
            ? ((row ? c.item.percentHeight : c.item.percentWidth) / 100) * innerCross
            : c[C];
      const size = limits(c, row ? sizes[i] : cross, row ? cross : sizes[i]);
      cross = size[C];
      const mainPos = cursor + m[mainStart] * k;
      const crossPos =
        crossCursor + m[crossStart] * k + align(self === 'stretch' ? 'start' : self, room - cross);
      rects.set(
        c.id,
        row
          ? { x: mainPos, y: crossPos, width: size.width, height: size.height }
          : { x: crossPos, y: mainPos, width: size.width, height: size.height },
      );
      cursor += size[M] + it.marginMain + (i < n - 1 ? between : 0);
    });
    contentMain = Math.max(contentMain, cursor - inner[row ? 'x' : 'y'] - offset);
    contentCross += lineCross + (li < lines.length - 1 ? gapCross : 0);
    crossCursor += lineCross + gapCross;
  });
  // Hug: natural size (no grow), plus padding.
  const natural = lines.map(
    (ln) =>
      ln.reduce((s, it) => s + (it.base || it.c[M]) + it.marginMain, 0) + gapMain * (ln.length - 1),
  );
  const hugMain = Math.max(...natural);
  const hugCross =
    lines.length === 1 && !wrap
      ? Math.max(
          ...items.map((it) => (it.c.item.sizing[C] === 'fill' ? 0 : it.c[C]) + it.marginCross),
        )
      : contentCross;
  content[M] = hugMain + pad[mainStart] + pad[mainEnd];
  content[C] = hugCross + pad[crossStart] + pad[crossEnd];
  return { rects, content };
}

function sizeOn(c, axis, room, k) {
  const sizing = c.item.sizing[axis];
  if (sizing === 'fill') return room;
  if (sizing === 'percent')
    return ((axis === 'width' ? c.item.percentWidth : c.item.percentHeight) / 100) * room;
  return c[axis];
}

/** Track sizes (canvas units) from fr weights. */
export function trackSizes(total, count, gap, weights) {
  const w = weights && weights.length === count ? weights : Array(count).fill(1);
  const sum = w.reduce((s, v) => s + v, 0);
  const room = Math.max(0, total - gap * (count - 1));
  return w.map((v) => (room * v) / sum);
}

function gridLayout(box, inner, pad, layout, children, k, limits, align) {
  const rects = new Map();
  const colGap = (layout.columnGap ?? layout.gap) * k,
    rowGap = (layout.rowGap ?? layout.gap) * k;
  let cols = layout.columns;
  if (layout.autoFit || layout.autoFill) {
    const min = layout.minColumnWidth * k;
    cols = Math.max(1, Math.floor((inner.width + colGap) / (min + colGap)));
    if (layout.autoFit)
      cols = Math.min(
        cols,
        Math.max(
          1,
          children.reduce((s, c) => s + c.item.colSpan, 0),
        ),
      );
  }
  // Place items (auto flow), honouring spans.
  const taken = new Set();
  const key = (r, c) => `${r}:${c}`;
  const fits = (r, c, rs, cs) => {
    if (c + cs > cols) return false;
    for (let i = 0; i < rs; i++)
      for (let j = 0; j < cs; j++) if (taken.has(key(r + i, c + j))) return false;
    return true;
  };
  const placed = [];
  let rowsUsed = 0;
  let r = 0,
    c = 0;
  for (const child of children) {
    const cs = Math.min(cols, child.item.colSpan),
      rs = child.item.rowSpan;
    if (layout.autoFlow === 'column' && layout.rows > 0) {
      // Column-major flow over a fixed number of rows.
      let found = false;
      for (let cc = 0; !found && cc < 1000; cc++)
        for (let rr = 0; rr + rs <= layout.rows; rr++)
          if (fits(rr, cc, rs, cs)) {
            r = rr;
            c = cc;
            found = true;
            break;
          }
      cols = Math.max(cols, c + cs);
    } else {
      while (!fits(r, c, rs, cs)) {
        c++;
        if (c >= cols) {
          c = 0;
          r++;
        }
      }
    }
    for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) taken.add(key(r + i, c + j));
    placed.push({ child, r, c, rs, cs });
    rowsUsed = Math.max(rowsUsed, r + rs);
    if (layout.autoFlow !== 'column') c += cs;
  }
  const rows = Math.max(layout.rows, rowsUsed, 1);
  const colW = trackSizes(inner.width, cols, colGap, layout.columnSizes);
  const rowH = trackSizes(inner.height, rows, rowGap, layout.rowSizes);
  const colX = colW.map((_, i) => inner.x + colW.slice(0, i).reduce((s, v) => s + v + colGap, 0));
  const rowY = rowH.map((_, i) => inner.y + rowH.slice(0, i).reduce((s, v) => s + v + rowGap, 0));
  for (const p of placed) {
    const cell = {
      x: colX[p.c],
      y: rowY[p.r],
      width: colW.slice(p.c, p.c + p.cs).reduce((s, v) => s + v, 0) + colGap * (p.cs - 1),
      height: rowH.slice(p.r, p.r + p.rs).reduce((s, v) => s + v, 0) + rowGap * (p.rs - 1),
    };
    const ch = p.child;
    const m = ch.item.margin;
    const room = {
      width: cell.width - (m.left + m.right) * k,
      height: cell.height - (m.top + m.bottom) * k,
    };
    const self = ch.item.alignSelf === 'auto' ? layout.align : ch.item.alignSelf;
    const stretch = (axis) =>
      ch.item.sizing[axis] === 'fill' || (self === 'stretch' && ch.item.sizing[axis] !== 'fixed');
    const size = limits(
      ch,
      stretch('width') ? room.width : sizeOn(ch, 'width', room.width, k),
      stretch('height') ? room.height : sizeOn(ch, 'height', room.height, k),
    );
    const justify = ['center', 'end'].includes(layout.justify) ? layout.justify : 'start';
    rects.set(ch.id, {
      x: cell.x + m.left * k + align(justify, room.width - size.width),
      y: cell.y + m.top * k + align(self === 'stretch' ? 'start' : self, room.height - size.height),
      ...size,
    });
  }
  const content = {
    width: box.width,
    height: pad.top + pad.bottom + rowH.reduce((s, v) => s + v, 0) + rowGap * (rows - 1),
  };
  return { rects, content, columns: colW, rows: rowH, colX, rowY };
}

/** Children of each container, ordered by item order then position. */
export function childrenIndex(elements) {
  const byParent = new Map();
  for (const e of elements) {
    if (e.isDeleted) continue;
    const parent = parentOf(e);
    if (!parent) continue;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(e);
  }
  for (const list of byParent.values())
    list.sort((a, b) => itemOf(a).order - itemOf(b).order || a.y - b.y || a.x - b.x);
  return byParent;
}

/** All descendants (ids) of a container. */
export function descendants(elements, id, index = childrenIndex(elements)) {
  const out = new Set();
  const walk = (pid) => {
    for (const c of index.get(pid) || []) {
      if (out.has(c.id)) continue;
      out.add(c.id);
      walk(c.id);
    }
  };
  walk(id);
  return out;
}

/** Would making `childId` a child of `parentId` create a cycle? */
export function wouldCycle(elements, childId, parentId) {
  if (!parentId) return false;
  if (childId === parentId) return true;
  return descendants(elements, childId).has(parentId);
}

/**
 * Applies every container's layout (nested containers included): hug sizes
 * bottom-up, then positions top-down. Returns the new element array (only
 * changed elements are replaced).
 */
export function applyLayouts(elements, k) {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const index = childrenIndex(elements);
  const containers = elements.filter(isContainer);
  if (!containers.length) return elements;
  const changed = new Map();
  const current = (id) => changed.get(id) || byId.get(id);
  const set = (id, rect) => {
    const e = current(id);
    if (!e) return;
    const same =
      Math.abs(e.x - rect.x) < 1e-6 &&
      Math.abs(e.y - rect.y) < 1e-6 &&
      Math.abs(e.width - rect.width) < 1e-6 &&
      Math.abs(e.height - rect.height) < 1e-6;
    if (same) return;
    let next;
    if (Math.abs(e.width - rect.width) < 1e-6 && Math.abs(e.height - rect.height) < 1e-6)
      next = withChanges(e, { x: rect.x, y: rect.y });
    else next = resizeElement(e, rect);
    changed.set(id, next);
    // Absolute children of a moved container follow it.
    const dx = next.x - e.x,
      dy = next.y - e.y;
    if ((dx || dy) && isContainer(e) && layoutOf(e).mode === 'absolute')
      for (const id2 of descendants(elements, e.id, index)) {
        const d = current(id2);
        if (d) changed.set(id2, withChanges(d, { x: d.x + dx, y: d.y + dy }));
      }
  };
  const kids = (id) =>
    (index.get(id) || []).map((e) => ({
      id: e.id,
      width: current(e.id).width,
      height: current(e.id).height,
      item: itemOf(e),
    }));
  // Hug sizes bottom-up.
  const depth = new Map();
  const depthOf = (e, seen = new Set()) => {
    if (depth.has(e.id)) return depth.get(e.id);
    const p = parentOf(e);
    const parent = p && byId.get(p);
    const d = parent && !seen.has(p) ? depthOf(parent, new Set([...seen, e.id])) + 1 : 0;
    depth.set(e.id, d);
    return d;
  };
  const sorted = [...containers].sort((a, b) => depthOf(b) - depthOf(a));
  for (const cont of sorted) {
    const l = layoutOf(cont);
    if (l.mode === 'absolute' || (l.sizing.width !== 'hug' && l.sizing.height !== 'hug')) continue;
    const e = current(cont.id);
    const { content } = computeLayout(e, l, kids(cont.id), k);
    set(cont.id, {
      x: e.x,
      y: e.y,
      width: l.sizing.width === 'hug' ? content.width : e.width,
      height: l.sizing.height === 'hug' ? content.height : e.height,
    });
  }
  // Positions top-down.
  for (const cont of [...sorted].reverse()) {
    const l = layoutOf(cont);
    if (l.mode === 'absolute') continue;
    const e = current(cont.id);
    const { rects } = computeLayout(e, l, kids(cont.id), k);
    for (const [id, rect] of rects) set(id, rect);
  }
  if (!changed.size) return elements;
  // Text bound inside moved / resized shapes follows them.
  const out = elements.map((e) => changed.get(e.id) || e);
  return out.map((e) =>
    e.containerId && changed.has(e.containerId) && !changed.has(e.id)
      ? placeBoundText(e, changed.get(e.containerId))
      : e,
  );
}

/** Sets an element's container (null = the page itself) and its order. */
export const setParent = (e, parentId, order = 0) =>
  withChanges(e, { customData: withInkdesk(e, 'item', { ...itemOf(e), parentId, order }) });

/**
 * Orders the children of `parentId` by their current position along the
 * container's main axis (for drops into auto-layout containers).
 */
export function reorderByPosition(elements, parentId) {
  const parent = elements.find((e) => e.id === parentId);
  const l = layoutOf(parent);
  if (!l) return elements;
  const row =
    l.mode === 'horizontal' || l.mode === 'flow' || (l.mode === 'flex' && l.direction === 'row');
  const kids = elements.filter((e) => !e.isDeleted && parentOf(e) === parentId);
  const centre = (e) => ({ x: e.x + e.width / 2, y: e.y + e.height / 2 });
  const grid = l.mode === 'grid';
  kids.sort((a, b) => {
    const p = centre(a),
      q = centre(b);
    if (grid) return Math.abs(p.y - q.y) > Math.min(a.height, b.height) / 2 ? p.y - q.y : p.x - q.x;
    return row ? p.x - q.x : p.y - q.y;
  });
  const orderOf = new Map(kids.map((e, i) => [e.id, i]));
  return elements.map((e) =>
    orderOf.has(e.id) && itemOf(e).order !== orderOf.get(e.id)
      ? setParent(e, parentId, orderOf.get(e.id))
      : e,
  );
}

/**
 * Deepest container whose box contains `point`, among containers on the same
 * page, skipping `exclude` ids (the dragged elements and their descendants).
 */
export function containerAt(elements, point, { frameId, exclude = new Set() } = {}) {
  let best = null,
    bestDepth = -1;
  const byId = new Map(elements.map((e) => [e.id, e]));
  const depthOf = (e) => {
    let d = 0,
      p = parentOf(e);
    const seen = new Set();
    while (p && byId.get(p) && !seen.has(p)) {
      seen.add(p);
      d++;
      p = parentOf(byId.get(p));
    }
    return d;
  };
  for (const e of elements) {
    if (!isContainer(e) || exclude.has(e.id)) continue;
    if (frameId !== undefined && e.frameId !== frameId) continue;
    if (point.x < e.x || point.x > e.x + e.width || point.y < e.y || point.y > e.y + e.height)
      continue;
    const d = depthOf(e);
    if (d > bestDepth) {
      best = e;
      bestDepth = d;
    }
  }
  return best;
}
