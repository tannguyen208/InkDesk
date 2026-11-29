// Smart Listing rendering primitives. One pure function describes a node as a
// few primitives in local coordinates (the clicked point is 0,0); the canvas
// builder (build.js) turns them into drawing elements and the preset
// thumbnails / cursor preview (Thumb.jsx) draw them as SVG, so a preset looks
// the same everywhere.
//
// Primitive: { t: 'ellipse'|'rect'|'diamond'|'polygon'|'polyline'|'text', role,
//   x, y, w, h | points | cx, cy, text, fontSize, bold,
//   fill, stroke, strokeWidth, dash, radius }
import { ANNOTATION_SHAPES, STATUS_COLORS } from './presets.js';

/** Rough text width when no real measurement is available (tests, SVG). */
export function estimateText(text, fontSize, bold = false) {
  let width = 0;
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    width += code > 0x2e7f ? 1 : /[MW@%]/.test(ch) ? 0.85 : /[il.,:;|!'1]/.test(ch) ? 0.34 : 0.6;
  }
  return width * fontSize * (bold ? 1.06 : 1);
}
const lines = (text) => String(text || '').split('\n');
const blockSize = (text, fontSize, bold, measure) => {
  const parts = lines(text);
  return {
    w: Math.max(0, ...parts.map((line) => measure(line, fontSize, bold))),
    h: parts.length * fontSize * 1.25,
  };
};

/**
 * Colours and size of a node. `style` keys: size, color (border/accent),
 * fill ('solid'|'outline'|'transparent'), fillColor, textColor, borderWidth,
 * borderStyle, opacity, rotation (degrees), fontFamily.
 */
export function resolveStyle(style = {}, { contrast = false, status = null, connector } = {}) {
  let accent = style.color || (contrast ? '#1e1e1e' : '#e03131');
  if (connector === 'progress' && status) accent = STATUS_COLORS[status] || accent;
  const fill = ['solid', 'outline', 'transparent'].includes(style.fill) ? style.fill : 'solid';
  const fillColor = contrast && !style.fillColor ? '#ffd43b' : style.fillColor || accent;
  const solid = fill === 'solid';
  return {
    size: Math.max(10, Math.min(160, Number(style.size) || 24)),
    accent,
    fill,
    fillColor: solid ? fillColor : 'transparent',
    borderColor: fill === 'transparent' ? 'transparent' : style.borderColor || accent,
    textColor:
      style.textColor ||
      (solid ? (contrast || fillColor === '#ffd43b' ? '#1e1e1e' : '#ffffff') : accent),
    customText: Boolean(style.textColor),
    borderWidth: Math.max(0, Math.min(8, Number(style.borderWidth ?? 2))),
    borderStyle: ['dashed', 'dotted'].includes(style.borderStyle) ? style.borderStyle : 'solid',
    opacity: Math.max(10, Math.min(100, Number(style.opacity ?? 100))),
    rotation: Number(style.rotation) || 0,
    fontFamily: style.fontFamily ?? 2,
  };
}

/** Font size that fits `text` into a box (never above `base`). */
function fitFont(text, base, boxW, boxH, measure) {
  const { w, h } = blockSize(text, base, true, measure);
  const ratio = Math.min(1, boxW / Math.max(0.001, w), boxH / Math.max(0.001, h));
  return Math.max(4, base * ratio);
}

const shapeStroke = (s) => ({
  fill: s.fillColor,
  stroke: s.borderColor,
  strokeWidth: s.borderWidth,
  dash: s.borderStyle,
});

/** Number marker body of a given shape, centred on (cx, cy). */
function markerBody(shape, label, s, measure, cx = 0, cy = 0) {
  const size = s.size;
  const base = size * 0.58;
  const out = [];
  const text = (fontSize, x = cx, y = cy) => ({
    t: 'text',
    role: 'label',
    cx: x,
    cy: y,
    text: label,
    fontSize,
    bold: true,
    color: s.textColor,
  });
  let box;
  switch (shape) {
    case 'square':
      box = { x: cx - size / 2, y: cy - size / 2, w: size, h: size };
      out.push({ t: 'rect', role: 'body', ...box, radius: 0, ...shapeStroke(s) });
      out.push(text(fitFont(label, base, size * 0.8, size * 0.8, measure)));
      break;
    case 'rounded': {
      const tw = measure(label, base, true);
      const w = Math.max(size, tw + size * 0.6);
      box = { x: cx - w / 2, y: cy - size / 2, w, h: size };
      out.push({ t: 'rect', role: 'body', ...box, radius: size * 0.3, ...shapeStroke(s) });
      out.push(text(base));
      break;
    }
    case 'diamond': {
      const d = size * 1.3;
      box = { x: cx - d / 2, y: cy - d / 2, w: d, h: d };
      out.push({ t: 'diamond', role: 'body', ...box, ...shapeStroke(s) });
      out.push(text(fitFont(label, base, d * 0.5, d * 0.5, measure)));
      break;
    }
    case 'hexagon': {
      const w = size * 1.16,
        h = size;
      box = { x: cx - w / 2, y: cy - h / 2, w, h };
      const points = [
        [cx - w / 2, cy],
        [cx - w / 4, cy - h / 2],
        [cx + w / 4, cy - h / 2],
        [cx + w / 2, cy],
        [cx + w / 4, cy + h / 2],
        [cx - w / 4, cy + h / 2],
      ];
      out.push({ t: 'polygon', role: 'body', points, box, ...shapeStroke(s) });
      out.push(text(fitFont(label, base, w * 0.66, h * 0.8, measure)));
      break;
    }
    case 'shield': {
      const w = size,
        h = size * 1.18;
      box = { x: cx - w / 2, y: cy - h / 2, w, h };
      const points = [
        [cx - w / 2, cy - h / 2],
        [cx + w / 2, cy - h / 2],
        [cx + w / 2, cy + h * 0.08],
        [cx, cy + h / 2],
        [cx - w / 2, cy + h * 0.08],
      ];
      out.push({ t: 'polygon', role: 'body', points, box, ...shapeStroke(s) });
      out.push(text(fitFont(label, base, w * 0.72, h * 0.55, measure), cx, cy - h * 0.08));
      break;
    }
    case 'text': {
      const font = base * 1.15;
      const tw = measure(label, font, true);
      // Padding scales with the font, so a resized node keeps its proportions.
      const pad = font * 0.12;
      box = { x: cx - tw / 2 - pad, y: cy - font * 0.65, w: tw + pad * 2, h: font * 1.3 };
      // An invisible body carries the node data and the hit area.
      out.push({
        t: 'rect',
        role: 'body',
        ...box,
        radius: 0,
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 1,
        dash: 'solid',
      });
      out.push({
        ...text(font),
        color: s.customText || s.fill !== 'solid' ? s.textColor : s.accent,
      });
      break;
    }
    default: {
      // circle
      box = { x: cx - size / 2, y: cy - size / 2, w: size, h: size };
      out.push({ t: 'ellipse', role: 'body', ...box, ...shapeStroke(s) });
      out.push(text(fitFont(label, base, size * 0.72, size * 0.72, measure)));
    }
  }
  return { primitives: out, box };
}

/** Annotation markers: the body sits at `offset` from the anchor (0,0). */
function annotationBody(shape, label, s, measure, offset) {
  const size = s.size;
  const ox = offset?.dx ?? 0,
    oy = offset?.dy ?? 0;
  const base = size * 0.58;
  const out = [];
  let tip, box, center;
  switch (shape) {
    case 'pin': {
      const r = size / 2;
      const cy = oy - size * 1.25;
      // Round head whose sides run tangent down to the tip at the anchor.
      const phi = Math.acos(Math.min(1, r / (oy - cy)));
      const start = Math.PI / 2 + phi,
        end = Math.PI / 2 - phi + Math.PI * 2;
      const points = [];
      for (let i = 0; i <= 20; i++) {
        const a = start + ((end - start) * i) / 20;
        points.push([ox + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      points.push([ox, oy]);
      box = { x: ox - r, y: cy - r, w: size, h: oy - (cy - r) };
      out.push({ t: 'polygon', role: 'body', points, box, ...shapeStroke(s) });
      out.push({
        t: 'text',
        role: 'label',
        cx: ox,
        cy,
        text: label,
        fontSize: fitFont(label, base, size * 0.72, size * 0.72, measure),
        bold: true,
        color: s.textColor,
      });
      tip = { x: ox, y: oy };
      center = { x: ox, y: cy };
      break;
    }
    case 'bubble': {
      const tw = measure(label, base, true);
      const w = Math.max(size * 1.2, tw + size * 0.6),
        h = size;
      const left = ox - size * 0.3,
        top = oy - size * 1.45,
        bottom = top + h;
      const points = [
        [left, top],
        [left + w, top],
        [left + w, bottom],
        [ox + size * 0.32, bottom],
        [ox, oy],
        [ox + size * 0.06, bottom],
        [left, bottom],
      ];
      box = { x: left, y: top, w, h: oy - top };
      out.push({ t: 'polygon', role: 'body', points, box, ...shapeStroke(s) });
      out.push({
        t: 'text',
        role: 'label',
        cx: left + w / 2,
        cy: top + h / 2,
        text: label,
        fontSize: base,
        bold: true,
        color: s.textColor,
      });
      tip = { x: ox, y: oy };
      center = { x: left + w / 2, y: top + h / 2 };
      break;
    }
    case 'flag': {
      const tw = measure(label, base, true);
      const w = Math.max(size * 1.3, tw + size * 0.75),
        h = size * 0.95;
      const top = oy - size * 1.7;
      out.push({
        t: 'polyline',
        role: 'pole',
        points: [
          [ox, oy],
          [ox, top],
        ],
        stroke: s.accent,
        strokeWidth: Math.max(1.5, s.borderWidth),
        dash: 'solid',
      });
      const points = [
        [ox, top],
        [ox + w, top],
        [ox + w - size * 0.28, top + h / 2],
        [ox + w, top + h],
        [ox, top + h],
      ];
      box = { x: ox, y: top, w, h: oy - top };
      out.push({ t: 'polygon', role: 'body', points, box, ...shapeStroke(s) });
      out.push({
        t: 'text',
        role: 'label',
        cx: ox + (w - size * 0.28) / 2,
        cy: top + h / 2,
        text: label,
        fontSize: base * 0.92,
        bold: true,
        color: s.textColor,
      });
      tip = { x: ox, y: oy };
      center = { x: ox + w / 2, y: top + h / 2 };
      break;
    }
    case 'target': {
      const r = size * 0.55;
      box = { x: ox - r, y: oy - r, w: r * 2, h: r * 2 };
      out.push({
        t: 'ellipse',
        role: 'body',
        ...box,
        fill: 'transparent',
        stroke: s.accent,
        strokeWidth: Math.max(1.5, s.borderWidth),
        dash: 'solid',
      });
      out.push({
        t: 'polyline',
        role: 'cross',
        points: [
          [ox - r * 1.45, oy],
          [ox + r * 1.45, oy],
        ],
        stroke: s.accent,
        strokeWidth: 1.5,
        dash: 'solid',
      });
      out.push({
        t: 'polyline',
        role: 'cross',
        points: [
          [ox, oy - r * 1.45],
          [ox, oy + r * 1.45],
        ],
        stroke: s.accent,
        strokeWidth: 1.5,
        dash: 'solid',
      });
      const badge = markerBody(
        label.length > 2 ? 'rounded' : 'circle',
        label,
        { ...s, size: size * 0.85 },
        measure,
        ox + r * 1.35,
        oy - r * 1.35,
      );
      for (const prim of badge.primitives)
        out.push(prim.role === 'body' ? { ...prim, role: 'badge' } : prim);
      tip = { x: ox, y: oy };
      center = { x: ox, y: oy };
      break;
    }
    default: {
      // callout: a marker body at the end of a leader line
      const marker = markerBody(label.length > 2 ? 'rounded' : 'circle', label, s, measure, ox, oy);
      out.push(...marker.primitives);
      box = marker.box;
      tip = { x: ox, y: oy };
      center = { x: ox, y: oy };
    }
  }
  return { primitives: out, box, tip, center };
}

const DEFAULT_OFFSET = { callout: (s) => ({ dx: s * 1.6, dy: -s * 1.6 }) };

/**
 * Rich node: a number badge plus title / description / icon / status /
 * checkbox, in a light container sized to its content.
 */
function richBody(kind, label, node, s, measure, layout = 'horizontal') {
  const size = s.size;
  const pad = size * 0.3,
    gap = size * 0.35;
  const out = [];
  const titleFont = size * 0.62,
    descFont = size * 0.5;
  const title = node.title ?? '';
  const description = kind === 'description' ? (node.description ?? '') : '';
  const items = []; // blocks right of (or below) the badge
  if (kind === 'icon')
    items.push({
      t: 'text',
      role: 'icon',
      text: node.icon || '★',
      fontSize: size * 0.8,
      bold: false,
      color: s.accent,
    });
  if (kind === 'status') {
    const status = node.status || 'pending';
    const text = status;
    const font = size * 0.46;
    const w = measure(text, font, true) + size * 0.5;
    items.push({
      pill: true,
      text,
      font,
      w,
      h: size * 0.7,
      color: STATUS_COLORS[status] || s.accent,
    });
  }
  if (title || kind === 'title' || kind === 'description' || kind === 'checklist')
    items.push({
      t: 'text',
      role: 'title',
      text: title || '…',
      fontSize: titleFont,
      bold: true,
      color: '#1e1e1e',
    });
  if (description)
    items.push({
      t: 'text',
      role: 'description',
      text: description,
      fontSize: descFont,
      bold: false,
      color: '#495057',
    });

  const sizes = items.map((item) =>
    item.pill ? { w: item.w, h: item.h } : blockSize(item.text, item.fontSize, item.bold, measure),
  );
  const vertical = layout === 'vertical';
  // Badge (or checkbox) at the origin.
  const badgeShape = kind === 'checklist' ? 'square' : 'circle';
  let badge;
  if (kind === 'checklist') {
    const box = { x: -size / 2, y: -size / 2, w: size, h: size };
    badge = {
      box,
      primitives: [
        {
          t: 'rect',
          role: 'checkbox',
          ...box,
          radius: size * 0.15,
          fill: '#ffffff',
          stroke: s.accent,
          strokeWidth: Math.max(1.5, s.borderWidth),
          dash: 'solid',
        },
      ],
    };
    if (node.status === 'completed')
      badge.primitives.push({
        t: 'polyline',
        role: 'check',
        points: [
          [-size * 0.28, 0],
          [-size * 0.06, size * 0.22],
          [size * 0.3, -size * 0.24],
        ],
        stroke: '#2f9e44',
        strokeWidth: Math.max(2, s.borderWidth + 0.5),
        dash: 'solid',
      });
    // The number label sits right after the checkbox.
    items.unshift({
      t: 'text',
      role: 'label',
      text: label,
      fontSize: titleFont,
      bold: true,
      color: s.accent,
    });
    sizes.unshift(blockSize(label, titleFont, true, measure));
  } else badge = markerBody(badgeShape, label, s, measure, 0, 0);

  let x = size / 2 + gap,
    y = -size / 2;
  let contentW = 0,
    contentH = 0;
  const placed = [];
  items.forEach((item, index) => {
    const sz = sizes[index];
    let px, py;
    if (vertical) {
      px = -sz.w / 2;
      py = size / 2 + gap + contentH;
      contentH += sz.h + gap * 0.4;
      contentW = Math.max(contentW, sz.w);
    } else if (item.role === 'description') {
      // The description goes under the title.
      const title = placed.find((p) => p.item.role === 'title');
      px = title ? title.px : x;
      py = title ? title.py + title.sz.h + gap * 0.2 : -sz.h / 2;
      if (!title) x += sz.w + gap;
    } else {
      px = x;
      py = -sz.h / 2;
      x += sz.w + gap;
    }
    placed.push({ item, sz, px, py });
  });
  // Vertical-centre the title/description stack horizontally laid out.
  if (!vertical) {
    const stack = placed.filter((p) => p.item.role === 'title' || p.item.role === 'description');
    if (stack.length === 2) {
      const total = stack[0].sz.h + stack[1].sz.h + gap * 0.2;
      stack[0].py = -total / 2;
      stack[1].py = -total / 2 + stack[0].sz.h + gap * 0.2;
    }
  }
  const minX = Math.min(-size / 2, ...placed.map((p) => p.px)),
    maxX = Math.max(size / 2, ...placed.map((p) => p.px + p.sz.w)),
    minY = Math.min(-size / 2, ...placed.map((p) => p.py)),
    maxY = Math.max(size / 2, ...placed.map((p) => p.py + p.sz.h));
  const box = { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  out.push({
    t: 'rect',
    role: 'body',
    ...box,
    radius: size * 0.25,
    fill: s.fill === 'transparent' ? 'transparent' : '#ffffff',
    stroke: s.fill === 'transparent' ? 'transparent' : '#ced4da',
    strokeWidth: 1,
    dash: 'solid',
  });
  for (const prim of badge.primitives)
    out.push(prim.role === 'body' ? { ...prim, role: 'badge' } : prim);
  for (const { item, sz, px, py } of placed) {
    if (item.pill) {
      out.push({
        t: 'rect',
        role: 'pill',
        x: px,
        y: py,
        w: sz.w,
        h: sz.h,
        radius: sz.h / 2,
        fill: item.color,
        stroke: item.color,
        strokeWidth: 1,
        dash: 'solid',
      });
      out.push({
        t: 'text',
        role: 'status',
        cx: px + sz.w / 2,
        cy: py + sz.h / 2,
        text: item.text,
        fontSize: item.font,
        bold: true,
        color: '#ffffff',
      });
    } else out.push({ ...item, cx: px + sz.w / 2, cy: py + sz.h / 2, align: 'left', left: px });
  }
  return { primitives: out, box, tip: { x: 0, y: 0 }, center: { x: 0, y: 0 } };
}

/**
 * Describes one node.
 * @param {{ shape, rich, label, node, style, contrast, connector, measure, offset, layout }} input
 * @returns {{ primitives, box, tip, center, radius, annotation: boolean }}
 *   tip: where a leader line meets the marker (local); center: where
 *   connectors aim; radius: half the marker's extent (connector gap).
 */
export function nodeGeometry({
  shape = 'circle',
  rich = null,
  label = '1',
  node = {},
  style = {},
  contrast = false,
  connector,
  measure = estimateText,
  offset,
  layout,
}) {
  const s = resolveStyle(style, { contrast, status: node.status, connector });
  if (rich) {
    const g = richBody(rich, label, node, s, measure, layout || style.layout);
    return { ...g, radius: s.size / 2, annotation: false, style: s };
  }
  if (ANNOTATION_SHAPES.includes(shape)) {
    const off = offset || DEFAULT_OFFSET[shape]?.(s.size) || { dx: 0, dy: 0 };
    const g = annotationBody(shape, label, s, measure, off);
    return { ...g, radius: s.size / 2, annotation: true, offset: off, style: s };
  }
  const g = markerBody(shape, label, s, measure, 0, 0);
  return {
    ...g,
    tip: { x: 0, y: 0 },
    center: { x: 0, y: 0 },
    radius: Math.max(g.box.w, g.box.h) / 2,
    annotation: false,
    style: s,
  };
}

/** Rotates a point around the origin by `degrees`. */
export function rotatePoint(x, y, degrees) {
  const a = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
}

/**
 * Connector path between two node centres, trimmed by each node's radius so
 * it never runs through a marker. Routes: straight, elbow, curved.
 * @returns {number[][]} points
 */
export function connectorPath(a, b, { route = 'straight', gapA = 0, gapB = 0 } = {}) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length,
    uy = dy / length;
  if (route === 'elbow') {
    // Horizontal first, then vertical; trimmed at both ends along each leg.
    const horizontalFirst = Math.abs(dx) >= Math.abs(dy);
    const corner = horizontalFirst ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    const startDir = horizontalFirst
      ? { x: Math.sign(dx) || 1, y: 0 }
      : { x: 0, y: Math.sign(dy) || 1 };
    const endDir = horizontalFirst
      ? { x: 0, y: Math.sign(dy) || 1 }
      : { x: Math.sign(dx) || 1, y: 0 };
    return [
      [a.x + startDir.x * gapA, a.y + startDir.y * gapA],
      [corner.x, corner.y],
      [b.x - endDir.x * gapB, b.y - endDir.y * gapB],
    ];
  }
  const start = [a.x + ux * gapA, a.y + uy * gapA],
    end = [b.x - ux * gapB, b.y - uy * gapB];
  if (route === 'curved') {
    const mx = (start[0] + end[0]) / 2 - uy * length * 0.18,
      my = (start[1] + end[1]) / 2 + ux * length * 0.18;
    return [start, [mx, my], end];
  }
  return [start, end];
}

/** Leader line from an anchor to a marker tip: straight, angled or curved. */
export function leaderPath(anchor, tip, style = 'straight') {
  if (Math.hypot(tip.x - anchor.x, tip.y - anchor.y) < 2) return null;
  if (style === 'angled')
    return [
      [anchor.x, anchor.y],
      [tip.x, anchor.y],
      [tip.x, tip.y],
    ];
  if (style === 'curved') {
    const mx = (anchor.x + tip.x) / 2,
      my = Math.min(anchor.y, tip.y) - Math.abs(tip.x - anchor.x) * 0.2;
    return [
      [anchor.x, anchor.y],
      [mx, my],
      [tip.x, tip.y],
    ];
  }
  return [
    [anchor.x, anchor.y],
    [tip.x, tip.y],
  ];
}
