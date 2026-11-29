// Smart Listing scene engine: reads nodes from a plain element list and
// returns a new list in which every node's label, appearance and connectors
// match the numbering engine. Pure apart from the injected `kit`:
//   kit.convert(skeletons) → elements   (SDK convertToExcalidrawElements)
//   kit.measure(text, fontSize, bold) → width
//   kit.circle({ id, label, origin, settings, group, data }) → elements
//     (the classic Listing marker: ellipse + label, unchanged look)
//   kit.fonts → { bold, regular } font family ids
// so the same code runs on the live canvas, in Manual CMS scenes and in tests.
import {
  DEFAULT_GROUP_ID,
  computeLabels,
  normalizeGroup,
  normalizeNode,
  orderedNodes,
} from './numbering.js';
import { ANNOTATION_SHAPES, STATUS_COLORS, resolveConfig } from './presets.js';
import { connectorSkeleton, nodeOrigin, nodeSkeletons } from './build.js';

export const isNodeBody = (e) => !!e && !e.isDeleted && e.customData?.inkdesk?.kind === 'listing';
const partOf = (e) => {
  const data = e.customData?.inkdesk;
  return data && (data.kind === 'listing-label' || data.kind === 'listing-part')
    ? data.markerId
    : null;
};
const isConnector = (e) => e.customData?.inkdesk?.kind === 'listing-connector';

/** Classic markers (circle, no rich layout) keep the original ellipse look. */
export const isClassic = (config) =>
  config.shape === 'circle' && !config.rich && !ANNOTATION_SHAPES.includes(config.shape);

/** Smart style from the classic Listing settings plus group/node overrides. */
export function styleFrom(settings = {}, overrides = {}) {
  const base = {
    size: Math.max(Number(settings.width) || 16, Number(settings.height) || 16) + 8,
    color: settings.backgroundColor,
    borderColor: settings.strokeColor,
    borderWidth: settings.strokeWidth,
    borderStyle: settings.strokeStyle,
    opacity: settings.opacity,
    fill: settings.fillStyle === 'none' ? 'outline' : 'solid',
    // White is the automatic default (it adapts to outline and contrast
    // presets); any other text colour is applied as chosen.
    textColor:
      settings.textColor && settings.textColor.toLowerCase() !== '#ffffff'
        ? settings.textColor
        : undefined,
    fontFamily: settings.fontFamily,
  };
  for (const key of Object.keys(base)) if (base[key] === undefined) delete base[key];
  return { ...base, ...overrides };
}

/** Node records ({ ...data, id, element }) of the live elements. */
export function sceneNodes(elements) {
  return elements
    .filter(isNodeBody)
    .map((e) => ({ ...normalizeNode(e.customData.inkdesk, e.id), element: e }));
}

/**
 * Group configs present in the scene: each group's snapshot from its most
 * recently created node, then `overrides` (by group id) on top.
 */
export function sceneGroups(nodes, overrides = {}) {
  const groups = new Map();
  const latest = new Map();
  for (const node of nodes) {
    const prev = latest.get(node.groupId);
    if (!prev || String(node.createdAt) >= String(prev.createdAt)) latest.set(node.groupId, node);
  }
  for (const [id, node] of latest)
    groups.set(id, {
      ...normalizeGroup({ ...(node.group || {}), id }),
      style: node.group?.style || {},
      connector: node.group?.connector,
      connectorStyle: node.group?.connectorStyle,
    });
  for (const [id, group] of Object.entries(overrides))
    if (groups.has(id)) groups.set(id, { ...groups.get(id), ...group, id });
  return groups;
}

/** Signature of everything that changes a node's elements. */
// Bump when the drawn layout changes, so placed nodes are rebuilt once.
const LAYOUT_VERSION = 2; // 2: labels centred on their ink
const nodeSignature = (node, label, config, settings) =>
  JSON.stringify([
    LAYOUT_VERSION,
    label,
    config.shape,
    config.rich,
    config.connector === 'progress' ? config.connector : 0,
    config.contrast,
    config.style,
    node.title || '',
    node.description || '',
    node.status || '',
    node.icon || '',
    node.offset || null,
    isClassic(config) ? settings : 0,
  ]);

/**
 * Builds one node's elements. `node.groupConfig` is the group, `origin` the
 * anchor in scene units.
 */
export function buildNode(kit, { id, node, group, label, origin, groupElementId, settings }) {
  const config = resolveConfig(group, node);
  config.style = styleFrom(settings, config.style);
  const sig = nodeSignature(node, label, config, settings);
  const { element, ...rest } = node;
  const data = {
    ...rest,
    id: undefined,
    kind: 'listing',
    group: { ...group },
    label,
    sig,
    settings,
  };
  delete data.id;
  const zoom = Math.max(1, Number(node.stroke?.zoom) || 1);
  if (isClassic(config))
    return rememberSize(
      kit.circle({ id, label, origin, settings, group: groupElementId, data }),
      id,
    );
  const skeletons = nodeSkeletons({
    id,
    data,
    config,
    label,
    origin,
    group: groupElementId,
    scale: 1 / zoom,
    measure: kit.measure,
    metrics: kit.metrics,
    fontFamily: kit.fonts?.bold ?? 2,
    regularFont: kit.fonts?.regular ?? 2,
  });
  return rememberSize(kit.convert(skeletons), id);
}

/** Stores the body's built size, so a later resize with the handles is noticed. */
function rememberSize(elements, id) {
  const body = elements.find((e) => e.id === id);
  if (body?.customData?.inkdesk)
    body.customData = {
      ...body.customData,
      inkdesk: { ...body.customData.inkdesk, built: { w: body.width, h: body.height } },
    };
  return elements;
}

const clampSize = (n) => Math.max(4, Math.min(320, Math.round(n)));
/**
 * A node resized with the editor's handles: its new size becomes the node's
 * own size (so renumbering or restyling never snaps it back). Returns the
 * node with scaled settings and the anchor scaled with the body, or null.
 */
export function adoptedResize(node, settings, classic = true) {
  const body = node.element;
  const built = node.built;
  if (!built || !(built.w > 0) || !(built.h > 0)) return null;
  const sx = Math.abs(body.width) / built.w,
    sy = Math.abs(body.height) / built.h;
  if (Math.abs(sx - 1) < 0.02 && Math.abs(sy - 1) < 0.02) return null;
  // One scale for both axes (the axis that changed most), so a side handle
  // or an uneven corner drag never squashes the marker: it keeps its shape.
  const k = Math.abs(sx - 1) >= Math.abs(sy - 1) ? sx : sy;
  const w = settings.width || 16,
    h = settings.height || 16;
  let width, height;
  if (classic) {
    width = clampSize(w * k);
    height = clampSize(h * k);
  } else {
    // Other shapes are sized max(width, height) + 8 (styleFrom).
    width = height = clampSize((Math.max(w, h) + 8) * k - 8);
  }
  const offset = node.originOffset;
  const origin = offset
    ? { x: body.x + offset.dx * sx, y: body.y + offset.dy * sy }
    : { x: body.x + body.width / 2, y: body.y + body.height / 2 };
  const { size, ...styleOverrides } = node.styleOverrides || {};
  return {
    node: { ...node, styleOverrides, settings: { ...settings, width, height } },
    settings: { ...settings, width, height },
    origin,
  };
}

/**
 * Brings every node and connector up to date.
 * @param {object[]} elements scene elements (deleted ones are kept as-is)
 * @param {object} kit see the file header
 * @param {object} [options]
 * @param {Record<string, object>} [options.groups] group config overrides by id
 * @param {Set<string>|true} [options.force] node ids to rebuild regardless
 * @param {object} [options.settings] classic settings for nodes without any
 * @param {Map<string, object>} [options.patch] node data patches by id
 * @returns {{ elements: object[], changed: boolean }}
 */
export function syncScene(elements, kit, options = {}) {
  const patch = options.patch || new Map();
  const nodes = sceneNodes(elements).map((node) =>
    patch.has(node.id) ? { ...node, ...patch.get(node.id) } : node,
  );
  const groups = sceneGroups(nodes, options.groups);
  const replace = new Map(); // body id → new elements
  const remove = new Set();
  // Old part ids reused by a rebuilt node: the new copy is emitted with the body.
  const superseded = new Set();
  const live = elements.filter((e) => !e.isDeleted);
  const parts = new Map();
  for (const e of live) {
    const owner = partOf(e);
    if (owner) parts.set(owner, [...(parts.get(owner) || []), e]);
  }
  const bodies = new Map();
  for (const [groupId, group] of groups) {
    const ordered = orderedNodes(nodes, groupId);
    const labels = computeLabels(ordered, group);
    for (const listed of ordered) {
      const { text } = labels.get(listed.id);
      const resized = adoptedResize(
        listed,
        listed.settings || options.settings || {},
        isClassic(resolveConfig(group, listed)),
      );
      const node = resized ? resized.node : listed;
      const settings = node.settings || options.settings || {};
      const config = resolveConfig(group, node);
      config.style = styleFrom(settings, config.style);
      const sig = nodeSignature(node, text, config, settings);
      const groupChanged = JSON.stringify(node.group || {}) !== JSON.stringify(group);
      const forced = options.force === true || options.force?.has?.(node.id);
      const body = node.element;
      if (!forced && !resized && !groupChanged && !patch.has(node.id) && node.sig === sig) {
        bodies.set(node.id, body);
        continue;
      }
      const built = buildNode(kit, {
        id: node.id,
        node,
        group,
        label: text,
        origin: resized ? resized.origin : nodeOrigin(body),
        groupElementId: body.groupIds?.[0] || node.id + '-group',
        settings,
      });
      // Keep the node's place in the z-order and its other element ids stable.
      const oldParts = parts.get(node.id) || [];
      for (const part of oldParts) remove.add(part.id);
      const used = new Set();
      for (const el of built) {
        if (el.id === node.id) continue;
        const role = el.customData?.inkdesk?.kind + ':' + (el.customData?.inkdesk?.role || '');
        const reuse = oldParts.find(
          (p) =>
            !used.has(p.id) &&
            p.customData?.inkdesk?.kind + ':' + (p.customData?.inkdesk?.role || '') === role,
        );
        if (reuse) {
          used.add(reuse.id);
          el.id = reuse.id;
        }
      }
      for (const el of built) if (remove.delete(el.id)) superseded.add(el.id);
      replace.set(node.id, built);
      bodies.set(
        node.id,
        built.find((e) => e.id === node.id),
      );
    }
  }
  // Parts whose node is gone (deleted or undone) are removed too.
  for (const [owner, list] of parts)
    if (!bodies.has(owner)) for (const part of list) remove.add(part.id);

  // Connectors.
  const desired = new Map(); // key → skeleton
  for (const [groupId, group] of groups) {
    const kind = group.connector || resolveConfig(group, {}).connector;
    if (!kind || kind === 'none') continue;
    const ordered = orderedNodes(nodes, groupId);
    const cs = group.connectorStyle || {};
    for (let i = 0; i < ordered.length - 1; i++) {
      const a = bodies.get(ordered[i].id),
        b = bodies.get(ordered[i + 1].id);
      if (!a || !b) continue;
      if (cs.visible === false) continue;
      const status = ordered[i + 1].status || ordered[i + 1].group?.status;
      const skeleton = connectorSkeleton(a, b, groupId, {
        kind,
        route: cs.route,
        lineStyle: cs.lineStyle,
        arrowhead: cs.arrowhead,
        color: cs.color,
        width: cs.width,
        statusColor:
          kind === 'progress' ? STATUS_COLORS[ordered[i].status || 'pending'] : undefined,
        pending: kind === 'progress' && (ordered[i].status || 'pending') === 'pending',
      });
      skeleton.customData.inkdesk.sig = JSON.stringify([
        skeleton.type,
        skeleton.x,
        skeleton.y,
        skeleton.points,
        skeleton.strokeColor,
        skeleton.strokeWidth,
        skeleton.strokeStyle,
        skeleton.endArrowhead,
        skeleton.roundness,
        status,
      ]);
      desired.set(a.id + '>' + b.id, skeleton);
    }
  }
  const keepConnectors = new Set();
  const addConnectors = [];
  for (const e of live) {
    if (!isConnector(e)) continue;
    const data = e.customData.inkdesk;
    const want = desired.get(data.from + '>' + data.to);
    if (want && want.customData.inkdesk.sig === data.sig && !keepConnectors.has(e.id)) {
      keepConnectors.add(e.id);
      desired.delete(data.from + '>' + data.to);
    } else remove.add(e.id);
  }
  for (const [key, skeleton] of desired) {
    const old = live.find(
      (e) => isConnector(e) && e.customData.inkdesk.from + '>' + e.customData.inkdesk.to === key,
    );
    const [el] = kit.convert([skeleton]);
    if (old) {
      el.id = old.id;
      remove.delete(old.id);
      replace.set(old.id, [el]);
    } else addConnectors.push(el);
  }

  if (!replace.size && !remove.size && !superseded.size && !addConnectors.length)
    return { elements, changed: false };
  const out = [];
  for (const e of elements) {
    if (superseded.has(e.id) && !replace.has(e.id)) continue;
    if (replace.has(e.id) && !e.isDeleted) out.push(...replace.get(e.id));
    else if (remove.has(e.id) && !e.isDeleted && !replace.has(e.id)) {
      if (kit.markDeleted) out.push(kit.markDeleted(e));
    } else out.push(e);
  }
  // Connectors go under the nodes.
  const firstNode = out.findIndex(isNodeBody);
  if (addConnectors.length) out.splice(firstNode < 0 ? out.length : firstNode, 0, ...addConnectors);
  return { elements: out, changed: true };
}

/** Group id helper for callers that do not know any group yet. */
export const defaultGroupId = () => DEFAULT_GROUP_ID;
