// Turns a Smart Listing node's geometry (geometry.js) into drawing-engine
// element skeletons. Pure apart from the injected `convert` (the SDK's
// convertToExcalidrawElements) and `measure`, so tests can run it with fakes.
//
// Element roles (customData.inkdesk.kind):
//   'listing'            body element: carries all node data (id = node id)
//   'listing-label'      number text           { markerId }
//   'listing-part'       other decoration       { markerId, role }
//   'listing-connector'  line/arrow between two nodes of a group
//                        { groupId, from, to }
// Every element of a node shares one group id, so the node moves as one.
import { connectorPath, leaderPath, nodeGeometry, rotatePoint } from './geometry.js';

const DASH = { solid: 'solid', dashed: 'dashed', dotted: 'dotted' };

/**
 * Element skeletons of one node placed with its origin at `origin` (scene).
 * @param {object} input
 * @param {string} input.id node id (body element id)
 * @param {object} input.data node data stored on the body (kind 'listing' …)
 * @param {object} input.config resolveConfig() output
 * @param {string} input.label label text
 * @param {{x:number,y:number}} input.origin anchor point (scene)
 * @param {string} input.group group id shared by the node's elements
 * @param {number} [input.scale] scene units per CSS pixel (1 / creation zoom)
 * @param {Function} [input.measure] (text, fontSize, bold) → width
 * @returns {object[]} skeletons for convertToExcalidrawElements
 */
export function nodeSkeletons({
  id,
  data,
  config,
  label,
  origin,
  group,
  scale = 1,
  measure,
  fontFamily = 2,
  regularFont = fontFamily,
  metrics,
}) {
  const geometry = nodeGeometry({
    shape: config.shape,
    rich: config.rich,
    label,
    node: data,
    style: config.style,
    contrast: config.contrast,
    connector: config.connector,
    measure: measure ? (t, f, b) => measure(t, f, b) : undefined,
    offset: data.offset,
    layout: config.style.layout,
  });
  const s = geometry.style;
  const k = scale;
  const rotation = s.rotation;
  const angle = (rotation * Math.PI) / 180;
  // Local → scene: scale, rotate around the origin, translate.
  const place = (x, y) => {
    const r = rotatePoint(x * k, y * k, rotation);
    return { x: origin.x + r.x, y: origin.y + r.y };
  };
  // An element is rotated around its own centre; its centre is placed by `place`.
  const boxAt = (x, y, w, h) => {
    const c = place(x + w / 2, y + h / 2);
    return { x: c.x - (w * k) / 2, y: c.y - (h * k) / 2, width: w * k, height: h * k, angle };
  };
  const common = (prim) => ({
    groupIds: [group],
    strokeColor: prim.stroke ?? 'transparent',
    backgroundColor: prim.fill ?? 'transparent',
    fillStyle: 'solid',
    strokeWidth: Math.max(0.5, (prim.strokeWidth ?? 1) * k),
    strokeStyle: DASH[prim.dash] || 'solid',
    roughness: 0,
    opacity: s.opacity,
  });
  const tag = (prim) =>
    prim.role === 'body'
      ? { inkdesk: { ...data, kind: 'listing' } }
      : prim.role === 'label'
        ? { inkdesk: { kind: 'listing-label', markerId: id } }
        : { inkdesk: { kind: 'listing-part', markerId: id, role: prim.role } };
  const out = [];
  const leader =
    geometry.annotation && config.shape === 'callout'
      ? leaderPath({ x: 0, y: 0 }, geometry.center, config.style.leader || 'straight')
      : null;
  if (leader) {
    const pts = leader.map(([x, y]) => place(x, y));
    out.push({
      type: 'line',
      ...common({ stroke: s.accent, strokeWidth: Math.max(1.5, s.borderWidth), dash: 'solid' }),
      x: pts[0].x,
      y: pts[0].y,
      points: pts.map((p) => [p.x - pts[0].x, p.y - pts[0].y]),
      roundness: config.style.leader === 'curved' ? { type: 2 } : null,
      customData: { inkdesk: { kind: 'listing-part', markerId: id, role: 'leader' } },
    });
    // Anchor dot.
    const dot = 4;
    out.push({
      type: 'ellipse',
      ...common({ fill: s.accent, stroke: s.accent, strokeWidth: 1 }),
      ...boxAt(-dot / 2, -dot / 2, dot, dot),
      customData: { inkdesk: { kind: 'listing-part', markerId: id, role: 'anchor' } },
    });
  }
  for (const prim of geometry.primitives) {
    const customData = tag(prim);
    if (prim.t === 'text') {
      const width = measure
        ? measure(prim.text, prim.fontSize, prim.bold)
        : prim.text.length * prim.fontSize * 0.6;
      // Text box height and where its ink centre is (from the box top): the
      // glyphs, not the box, are centred on the shape's text point.
      const m = metrics?.(prim.text, prim.fontSize, prim.bold);
      const height = m?.height ?? prim.fontSize * 1.25 * String(prim.text).split('\n').length;
      const inkCenter = m?.inkCenter ?? height / 2;
      const left = prim.align === 'left' ? prim.left : prim.cx - width / 2;
      out.push({
        type: 'text',
        ...boxAt(left, prim.cy - inkCenter, width, height),
        groupIds: [group],
        text: prim.text,
        fontSize: prim.fontSize * k,
        fontFamily: prim.bold ? fontFamily : regularFont,
        strokeColor: prim.color,
        opacity: s.opacity,
        textAlign: prim.align === 'left' ? 'left' : 'center',
        verticalAlign: 'middle',
        containerId: null,
        customData,
      });
      continue;
    }
    if (prim.t === 'polygon' || prim.t === 'polyline') {
      // Scene points (scaled + rotated), then relative to the first point, as
      // the engine expects; a polygon repeats its first point to close.
      const scene = prim.points.map(([x, y]) => place(x, y));
      if (prim.t === 'polygon') scene.push(scene[0]);
      out.push({
        type: 'line',
        ...common(prim),
        x: scene[0].x,
        y: scene[0].y,
        points: scene.map((p) => [p.x - scene[0].x, p.y - scene[0].y]),
        polygon: prim.t === 'polygon',
        backgroundColor: prim.t === 'polygon' ? (prim.fill ?? 'transparent') : 'transparent',
        roundness: null,
        customData,
      });
      continue;
    }
    const type = prim.t === 'rect' ? 'rectangle' : prim.t;
    out.push({
      type,
      ...common(prim),
      ...boxAt(prim.x, prim.y, prim.w, prim.h),
      roundness: type === 'rectangle' && prim.radius ? { type: 3, value: prim.radius * k } : null,
      boundElements: [],
      customData,
    });
  }
  // The body must exist (the text shape's invisible box is one); ensure it
  // has the node id and comes first so selection/hit-testing find it.
  for (const e of out) if (!e.id) e.id = globalThis.crypto.randomUUID();
  const bodyIndex = out.findIndex((e) => e.customData.inkdesk.kind === 'listing');
  const [body] = out.splice(bodyIndex, 1);
  body.id = id;
  // Remember where the anchor sits relative to the body, so the node can be
  // rebuilt after it was moved (body.x/y + originOffset = anchor).
  body.customData.inkdesk.originOffset = { dx: origin.x - body.x, dy: origin.y - body.y };
  body.customData.inkdesk.center = {
    dx: place(geometry.center.x, geometry.center.y).x - body.x,
    dy: place(geometry.center.x, geometry.center.y).y - body.y,
  };
  body.customData.inkdesk.radius = geometry.radius * k;
  return [body, ...out];
}

/**
 * Scene bounds of an element. Line/polygon elements start at their first
 * point, and their points may extend left of / above it.
 */
export function elementBounds(e) {
  if (Array.isArray(e.points) && e.points.length) {
    const xs = e.points.map((p) => e.x + p[0]),
      ys = e.points.map((p) => e.y + p[1]);
    return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
  }
  const x1 = Math.min(e.x, e.x + e.width),
    y1 = Math.min(e.y, e.y + e.height);
  return { x1, y1, x2: x1 + Math.abs(e.width), y2: y1 + Math.abs(e.height) };
}

/** Scene anchor of an existing node body. */
export const nodeOrigin = (body) => {
  const o = body.customData?.inkdesk?.originOffset;
  return o
    ? { x: body.x + o.dx, y: body.y + o.dy }
    : { x: body.x + body.width / 2, y: body.y + body.height / 2 };
};
/** Scene point connectors aim at. */
export const nodeCenter = (body) => {
  const c = body.customData?.inkdesk?.center;
  return c
    ? { x: body.x + c.dx, y: body.y + c.dy }
    : { x: body.x + body.width / 2, y: body.y + body.height / 2 };
};
export const nodeRadius = (body) =>
  Number(body.customData?.inkdesk?.radius) || Math.max(body.width, body.height) / 2;

/**
 * Connector skeleton between two node bodies.
 * @param {object} options { kind ('arrow'|'line'|'curve'|'progress'), route,
 *   lineStyle, arrowhead, color, width, status (of the target node) }
 */
export function connectorSkeleton(from, to, groupId, options = {}) {
  const kind = options.kind || 'arrow';
  const route = kind === 'curve' ? 'curved' : options.route || 'straight';
  const pts = connectorPath(nodeCenter(from), nodeCenter(to), {
    route,
    gapA: nodeRadius(from) + 3,
    gapB: nodeRadius(to) + 3,
  });
  const color =
    kind === 'progress'
      ? options.statusColor || options.color || '#868e96'
      : options.color || from.strokeColor || '#e03131';
  const arrow = kind === 'arrow' || kind === 'curve' || kind === 'progress';
  const head = options.arrowhead || 'arrow';
  return {
    type: arrow ? 'arrow' : 'line',
    x: pts[0][0],
    y: pts[0][1],
    points: pts.map(([x, y]) => [x - pts[0][0], y - pts[0][1]]),
    strokeColor: color,
    backgroundColor: 'transparent',
    strokeWidth: Math.max(0.5, Number(options.width) || 2),
    strokeStyle:
      DASH[options.lineStyle] || (kind === 'progress' && options.pending ? 'dashed' : 'solid'),
    roughness: 0,
    opacity: Math.min(from.opacity ?? 100, 100),
    roundness: route === 'curved' ? { type: 2 } : null,
    ...(arrow
      ? {
          startArrowhead: null,
          endArrowhead: head === 'none' ? null : head === 'dot' ? 'circle' : head,
          elbowed: false,
        }
      : {}),
    locked: false,
    id: globalThis.crypto.randomUUID(),
    customData: { inkdesk: { kind: 'listing-connector', groupId, from: from.id, to: to.id } },
  };
}
