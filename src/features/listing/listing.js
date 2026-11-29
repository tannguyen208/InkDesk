import { useEffect, useRef, useState } from 'react';
import {
  CaptureUpdateAction,
  Fonts,
  convertToExcalidrawElements,
  newElementWith,
  viewportCoordsToSceneCoords,
} from '@excalidraw/excalidraw';

import { getVerticalOffset } from '@excalidraw/common';
import { listingBaseFont, listingBoldFont, listingFontName } from './listingFonts.js';
import { inkExtent } from './smart/inkMetrics.js';
import { strokeRenderFactor } from '../drawing/strokeZoom.js';
import { isNodeBody, sceneGroups, sceneNodes, syncScene, buildNode } from './smart/scene.js';
import {
  appendOrder,
  creationNumber,
  insertOrder,
  newGroup as nextGroupConfig,
  nextLabel,
  nextValue,
  normalizeNode,
  orderedNodes,
  reindex as reindexOrder,
} from './smart/numbering.js';
import { elementBounds, nodeOrigin } from './smart/build.js';
import { listingKeyAction } from './smart/keys.js';
import {
  SMART_EVENT,
  choosePreset,
  readSmartState,
  toggleFavorite,
  writeSmartState,
} from './smart/state.js';

export const LISTING_DEFAULTS = {
  fontSize: 16,
  radius: 8,
  width: 16,
  height: 16,
  strokeWidth: 2,
  strokeStyle: 'solid',
  fillStyle: 'solid',
  strokeColor: '#e03131',
  backgroundColor: '#e03131',
  textColor: '#ffffff',
  opacity: 100,
  fontWeight: 700,
  roughness: 0,
  fontFamily: 2,
  textAlign: 'center',
  verticalAlign: 'middle',
};
const SETTINGS_KEY = 'inkdesk.listing-settings',
  SETTINGS_EVENT = 'inkdesk:listing-settings';
export function normalizeListingSettings(value = {}) {
  const number = (key, min, max) => {
    const n = Number(value[key] ?? LISTING_DEFAULTS[key]);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : LISTING_DEFAULTS[key];
  };
  const color = (key) =>
    /^#[0-9a-f]{6}$/i.test(value[key] || '') ? value[key] : LISTING_DEFAULTS[key];
  const legacySize = Number(value.radius || 8) * 2;
  const dimensions = {
    ...value,
    width: value.width ?? (value.radius ? legacySize : LISTING_DEFAULTS.width),
    height: value.height ?? (value.radius ? legacySize : LISTING_DEFAULTS.height),
  };
  const dimension = (key) =>
    Math.max(4, Math.min(320, Math.round(Number(dimensions[key]) || LISTING_DEFAULTS[key])));
  return {
    geometryVersion: 4,
    width: dimension('width'),
    height: dimension('height'),
    // The inspector edits only the stroke, background and text colours; the
    // rest is fixed: sans bold label centred and fitted to the marker, smooth
    // solid 2 px outline, solid (or no) fill, fully opaque. Size changes
    // with [ / ].
    textColor: color('textColor'),
    roughness: 0,
    fontFamily: 2,
    textAlign: 'center',
    verticalAlign: 'middle',
    fontSize: LISTING_DEFAULTS.fontSize,
    radius: number('radius', 2, 160),
    strokeWidth: 2,
    opacity: 100,
    strokeStyle: 'solid',
    fillStyle: value.fillStyle === 'none' ? 'none' : 'solid',
    strokeColor: color('strokeColor'),
    backgroundColor: color('backgroundColor'),
    fontWeight: 700,
  };
}
export function readListingSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    const modern = [2, 3, 4].includes(stored.geometryVersion);
    const initial = modern
      ? {
          ...stored,
          width: stored.geometryVersion === 2 && stored.width === 12 ? 16 : (stored.width ?? 16),
          height: stored.geometryVersion !== 4 && stored.height === 12 ? 16 : (stored.height ?? 16),
        }
      : { ...stored, width: 16, height: 16, radius: 8 };
    const next = normalizeListingSettings(initial);
    if (stored.geometryVersion !== 4) localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return normalizeListingSettings(LISTING_DEFAULTS);
  }
}
const labelMeasurements = new Map();
if (typeof document !== 'undefined')
  document.fonts?.addEventListener('loadingdone', () => labelMeasurements.clear());
export function measureListingText(text, fontSize, fontFamily) {
  const key = [text, fontSize, fontFamily].join(':');
  if (labelMeasurements.has(key)) return labelMeasurements.get(key);
  const [label] = convertToExcalidrawElements(
    [
      {
        id: 'listing-text-measure',
        type: 'text',
        text,
        x: 0,
        y: 0,
        fontSize,
        fontFamily,
        textAlign: 'left',
        verticalAlign: 'top',
      },
    ],
    { regenerateIds: false },
  );
  const measured = { width: label.width, height: label.height, lineHeight: label.lineHeight };
  if (labelMeasurements.size > 256) labelMeasurements.clear();
  labelMeasurements.set(key, measured);
  return measured;
}
/**
 * Height of a label's text box and the distance from its top to the centre
 * of the drawn glyphs (ink). Centring that point — not the box — puts digits
 * and capitals in the visual middle; a box keeps room for descenders, so
 * box-centred numbers look high. Falls back to the box centre.
 */
export function labelMetrics(text, fontSize, fontFamily) {
  const m = measureListingText(String(text), fontSize, fontFamily);
  const bold = listingBaseFont(fontFamily) !== fontFamily;
  const ink = inkExtent(text, fontSize, { bold, family: listingFontName(fontFamily) });
  if (!ink) return { height: m.height, inkCenter: m.height / 2 };
  const baseline = getVerticalOffset(fontFamily, fontSize, fontSize * m.lineHeight);
  return { height: m.height, inkCenter: baseline - (ink.ascent - ink.descent) / 2 };
}

export function resolveListingStyle(settings, sourceColor, number) {
  const s = normalizeListingSettings(settings),
    text = String(number),
    fontFamily = listingBoldFont(s.fontFamily),
    width = s.width,
    height = s.height;
  // The number scales with the marker (16 px font in a 16 px marker), so a
  // bigger or smaller marker keeps the same proportions; then it is fitted
  // into the ellipse (never past the marker bounds).
  const baseFont = Math.max(width, height) * (LISTING_DEFAULTS.fontSize / LISTING_DEFAULTS.width);
  const original = measureListingText(text, baseFont, fontFamily);
  const ratio = Math.min(
    1,
    0.82 / Math.max(0.001, Math.hypot(original.width / width, original.height / height)),
  );
  const labelFontSize = Math.max(1, baseFont * ratio),
    label = measureListingText(text, labelFontSize, fontFamily);
  const insetX = Math.min(2, width * 0.08),
    insetY = Math.min(2, height * 0.08);
  const labelLeft =
    s.textAlign === 'left'
      ? insetX
      : s.textAlign === 'right'
        ? width - insetX - label.width
        : (width - label.width) / 2;
  const labelTop =
    s.verticalAlign === 'top'
      ? insetY
      : s.verticalAlign === 'bottom'
        ? height - insetY - label.height
        : height / 2 - labelMetrics(text, labelFontSize, fontFamily).inkCenter;
  return {
    ...s,
    width,
    height,
    diameter: Math.max(width, height),
    strokeColor: s.strokeColor || '#e03131',
    backgroundColor: s.fillStyle === 'none' ? 'transparent' : s.backgroundColor || '#e03131',
    textColor: s.textColor || '#ffffff',
    fontWeight: 700,
    labelFontSize,
    labelWidth: label.width,
    labelHeight: label.height,
    labelLeft,
    labelTop,
    labelBaseline: getVerticalOffset(fontFamily, labelFontSize, labelFontSize * label.lineHeight),
  };
}
export const LISTING_TOOL = 'inkdesk-listing';
export const isListingTool = (tool) => tool?.type === 'custom' && tool.customType === LISTING_TOOL;
export function listingItems(api) {
  if (!api) return [];
  return listingItemsOf(api.getSceneElements());
}
/** Listing nodes of an element list, in group then sequence order. */
export function listingItemsOf(elements) {
  const map = new Map(elements.map((e) => [e.id, e])),
    labels = new Map(
      elements
        .filter((e) => e.type === 'text' && e.customData?.inkdesk?.kind === 'listing-label')
        .map((e) => [e.customData.inkdesk.markerId, e]),
    );
  const groupOrder = new Map();
  return elements
    .filter((e) => !e.isDeleted && e.customData?.inkdesk?.kind === 'listing')
    .map((e) => {
      const data = normalizeNode(e.customData.inkdesk, e.id),
        label =
          (e.boundElements || []).map((b) => map.get(b.id)).find((t) => t?.type === 'text') ||
          labels.get(e.id);
      if (!groupOrder.has(data.groupId)) groupOrder.set(data.groupId, groupOrder.size);
      return {
        id: e.id,
        number: data.number,
        label: label?.text ?? data.label ?? String(data.number),
        note: data.note || '',
        groupId: data.groupId,
        groupIndex: groupOrder.get(data.groupId),
        order: data.order,
        presetId: data.presetId,
        title: data.title || '',
        description: data.description || '',
        status: data.status || '',
        icon: data.icon || '',
        numberOverride: data.numberOverride ?? null,
        lockedNumber: data.lockedNumber ?? null,
        x: e.x + e.width / 2,
        y: e.y + e.height / 2,
        width: e.width,
        height: e.height,
        color: e.backgroundColor,
        strokeColor: e.strokeColor,
        opacity: e.opacity,
        radius: e.width / 2,
        radiusX: e.width / 2,
        radiusY: e.height / 2,
        fontSize: label?.fontSize,
        fontFamily: label ? listingBaseFont(label.fontFamily) : undefined,
        textAlign: label?.textAlign,
        verticalAlign: label?.verticalAlign,
        roughness: e.roughness,
        fontWeight: 700,
        textColor: label?.strokeColor,
        strokeWidth: e.strokeWidth,
        strokeStyle: e.strokeStyle,
        fillStyle: e.fillStyle,
        createdAt: data.createdAt,
      };
    })
    .sort(
      (a, b) =>
        a.groupIndex - b.groupIndex ||
        a.order - b.order ||
        String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
        a.id.localeCompare(b.id),
    );
}
export const nextListingNumber = (items) =>
  Math.max(0, ...items.map((item) => Number(item.number) || 0)) + 1;
function markerElements({ id, number, label, point, settings, sourceColor, group, marker }) {
  const base = resolveListingStyle(settings, sourceColor, label ?? number);
  // A marker placed during Live Zoom keeps the on-screen size it has at 100%:
  // its scene geometry is divided by the zoom at creation time.
  const birth = Math.max(1, Number(marker.stroke?.zoom) || 1),
    k = 1 / birth;
  const style = {
    ...base,
    width: base.width * k,
    height: base.height * k,
    labelFontSize: base.labelFontSize * k,
    labelLeft: base.labelLeft * k,
    labelTop: base.labelTop * k,
    strokeWidth: base.strokeWidth * strokeRenderFactor(birth),
  };
  // Grouped, unbound text avoids the SDK's bound-label auto-resize of small ellipses.
  const elements = convertToExcalidrawElements(
    [
      {
        id,
        type: 'ellipse',
        x: point.x - style.width / 2,
        y: point.y - style.height / 2,
        width: style.width,
        height: style.height,
        groupIds: [group],
        boundElements: [],
        strokeColor: style.strokeColor,
        backgroundColor: style.backgroundColor,
        fillStyle: style.fillStyle === 'none' ? 'solid' : style.fillStyle,
        strokeWidth: style.strokeWidth,
        strokeStyle: style.strokeStyle,
        roughness: style.roughness,
        opacity: style.opacity,
        customData: {
          inkdesk: {
            ...marker,
            stroke: { ...marker.stroke, baselineWidth: base.strokeWidth },
            settings: normalizeListingSettings(settings),
          },
        },
      },
      {
        type: 'text',
        x: 0,
        y: 0,
        text: label ?? String(number),
        fontSize: style.labelFontSize,
        fontFamily: listingBoldFont(style.fontFamily),
        strokeColor: style.textColor,
        opacity: style.opacity,
        textAlign: 'left',
        verticalAlign: 'top',
        groupIds: [group],
        containerId: null,
        customData: { inkdesk: { kind: 'listing-label', markerId: id } },
      },
    ],
    { regenerateIds: false },
  );
  const text = elements.find((e) => e.type === 'text');
  if (text) {
    text.x = point.x - style.width / 2 + style.labelLeft;
    text.y = point.y - style.height / 2 + style.labelTop;
    text.textAlign = style.textAlign;
    text.verticalAlign = style.verticalAlign;
  }
  return elements;
}
/** Drawing-engine adapter for the Smart Listing scene engine (smart/scene.js). */
export function listingKit(settings = readListingSettings()) {
  const family = settings.fontFamily ?? 2;
  return {
    convert: (skeletons) => {
      const converted = convertToExcalidrawElements(skeletons, { regenerateIds: false });
      const byId = new Map(skeletons.map((sk) => [sk.id, sk]));
      // Keep what the skeleton laid out (position, rotation, closed polygons).
      return converted.map((e) => {
        const sk = byId.get(e.id);
        if (!sk) return e;
        const fix = { angle: sk.angle ?? 0 };
        if (sk.type === 'text') Object.assign(fix, { x: sk.x, y: sk.y });
        if (sk.polygon) fix.polygon = true;
        if (sk.roundness !== undefined) fix.roundness = sk.roundness;
        // Lines/polygons: the converter leaves a default 100×0 box; the
        // editor resizes by width/height, so they must match the points.
        if (Array.isArray(sk.points) && sk.points.length) {
          const xs = sk.points.map((q) => q[0]),
            ys = sk.points.map((q) => q[1]);
          Object.assign(fix, {
            points: sk.points.map(([x, y]) => [x, y]),
            width: Math.max(...xs) - Math.min(...xs),
            height: Math.max(...ys) - Math.min(...ys),
          });
        }
        return { ...e, ...fix };
      });
    },
    measure: (text, fontSize, bold) =>
      measureListingText(text, fontSize, bold ? listingBoldFont(family) : family).width,
    metrics: (text, fontSize, bold) =>
      labelMetrics(text, fontSize, bold ? listingBoldFont(family) : family),
    fonts: { bold: listingBoldFont(family), regular: family },
    circle: ({ id, label, origin, settings: own, group, data }) =>
      markerElements({
        id,
        number: data.number,
        label,
        point: origin,
        settings: own,
        sourceColor: own.strokeColor,
        group,
        marker: data,
      }),
    markDeleted: (e) => newElementWith(e, { isDeleted: true }),
  };
}

/**
 * Brings Listing nodes and connectors of an element list up to date
 * (numbering, labels, appearance). Returns the same array when nothing
 * changed.
 */
export function syncListingElements(elements, options = {}) {
  return syncScene(elements, listingKit(options.settings), options).elements;
}

/** Groups override: the tool's active group as the user configured it. */
const activeGroups = (smart = readSmartState()) => ({ [smart.group.id]: smart.group });

/** Syncs the live scene (not an undo step: follows undo, delete and moves). */
export function syncListing(api, options = {}) {
  if (!api) return false;
  const elements = api.getSceneElementsIncludingDeleted();
  const { elements: next, changed } = syncScene(elements, listingKit(), {
    groups: activeGroups(),
    ...options,
  });
  if (!changed) return false;
  api.updateScene({
    elements: next,
    captureUpdate: options.capture ? CaptureUpdateAction.IMMEDIATELY : CaptureUpdateAction.NEVER,
  });
  return true;
}

/**
 * A Listing marker (ellipse + label) centred at `point` in scene units, for
 * scenes edited outside a live editor (Manual CMS screenshots). Same
 * elements addListing creates.
 */
export function createListingMarker({
  id = crypto.randomUUID(),
  number,
  point,
  note = '',
  settings = readListingSettings(),
  sourceColor = '#e03131',
}) {
  return markerElements({
    id,
    number,
    point,
    settings,
    sourceColor,
    group: crypto.randomUUID(),
    marker: {
      kind: 'listing',
      number,
      note,
      stroke: { zoom: 1, baselineWidth: settings.strokeWidth, detailScale: 1 },
      createdAt: new Date().toISOString(),
    },
  });
}

/**
 * Renumbers Listing markers in a plain element list: `numbers` maps marker
 * id → number (the Manual CMS step order). Each marker's sequence position
 * and number become that value and the scene is re-synced, so labels,
 * shapes and connectors follow. Returns the same array when nothing changed.
 */
export function renumberListingElements(elements, numbers) {
  const patch = new Map();
  for (const e of elements) {
    const data = e.customData?.inkdesk;
    if (e.isDeleted || data?.kind !== 'listing' || !numbers.has(e.id)) continue;
    const number = numbers.get(e.id);
    if (Number(data.number) === number && Number(data.order ?? data.number) === number && data.sig)
      continue;
    patch.set(e.id, { number, order: number });
  }
  const nodes = sceneNodes(elements);
  const needs = patch.size || nodes.some((n) => !n.sig);
  if (!needs) return elements;
  return syncScene(elements, listingKit(), { patch, settings: readListingSettings() }).elements;
}

export function addListing(
  api,
  clientX,
  clientY,
  settings = readListingSettings(),
  { insertAfter, smart = readSmartState() } = {},
) {
  const state = api.getAppState(),
    point = viewportCoordsToSceneCoords({ clientX, clientY }, state);
  const elements = api.getSceneElementsIncludingDeleted();
  const nodes = sceneNodes(elements);
  let group = smart.group;
  // A group that continued another one's numbering starts over at 1 once
  // the canvas no longer has any Listing (cleared, or everything deleted).
  if (group.continued && !nodes.length) {
    group = { ...group, startNumber: 1, continued: false };
    writeSmartState({ ...smart, group });
  }
  const ordered = orderedNodes(nodes, group.id);
  const order =
    insertAfter !== undefined ? insertOrder(ordered, insertAfter) : appendOrder(ordered);
  const number = creationNumber(ordered, group);
  const id = crypto.randomUUID();
  const node = {
    groupId: group.id,
    order,
    number,
    presetId: group.presetId,
    note: '',
    ...(smart.status ? { status: smart.status } : {}),
    settings,
    stroke: {
      zoom: window.__INKDESK_STROKE_CREATION_ZOOM || 1,
      baselineWidth: settings.strokeWidth,
      // Dashes keep their 100% screen size (screen-true stroke policy).
      detailScale: 1,
    },
    createdAt: new Date().toISOString(),
  };
  const kit = listingKit(settings);
  const built = buildNode(kit, {
    id,
    node,
    group,
    label: nextLabel(ordered, group).text,
    origin: point,
    groupElementId: crypto.randomUUID(),
    settings,
  });
  const { elements: next } = syncScene([...elements, ...built], kit, {
    groups: { [group.id]: group },
  });
  api.updateScene({
    elements: next,
    appState: { selectedElementIds: {} },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return id;
}
// Listing markers are screen-constant: at any Live Zoom level they look as they
// do at 100%. Their scene geometry (ellipse size, stroke, label font/position)
// is rescaled around the marker centre whenever the zoom changes. Not an undo step.
export function fitListingToZoom(api, zoom) {
  if (!api || !(zoom >= 1)) return false;
  const elements = api.getSceneElementsIncludingDeleted(),
    labels = new Map(
      elements
        .filter((e) => e.type === 'text' && e.customData?.inkdesk?.kind === 'listing-label')
        .map((e) => [e.customData.inkdesk.markerId, e]),
    ),
    updates = new Map();
  for (const circle of elements) {
    const data = circle.customData?.inkdesk;
    if (circle.isDeleted || circle.type !== 'ellipse' || data?.kind !== 'listing') continue;
    const from = Math.max(1, Number(data.stroke?.zoom) || 1);
    if (Math.abs(from - zoom) < 1e-6) continue;
    const f = from / zoom,
      cx = circle.x + circle.width / 2,
      cy = circle.y + circle.height / 2;
    updates.set(
      circle.id,
      newElementWith(circle, {
        x: cx - (circle.width * f) / 2,
        y: cy - (circle.height * f) / 2,
        width: circle.width * f,
        height: circle.height * f,
        strokeWidth: circle.strokeWidth * f,
        customData: {
          ...circle.customData,
          inkdesk: { ...data, stroke: { ...data.stroke, zoom } },
        },
      }),
    );
    const text = labels.get(circle.id);
    if (text && !text.isDeleted)
      updates.set(
        text.id,
        newElementWith(text, {
          x: cx + (text.x - cx) * f,
          y: cy + (text.y - cy) * f,
          width: text.width * f,
          height: text.height * f,
          fontSize: text.fontSize * f,
        }),
      );
  }
  if (!updates.size) return false;
  api.updateScene({
    elements: elements.map((e) => updates.get(e.id) || e),
    captureUpdate: CaptureUpdateAction.NEVER,
  });
  return true;
}
export function applyListingSettings(api, settings) {
  const normalized = normalizeListingSettings(settings);
  const patch = new Map(
    sceneNodes(api.getSceneElementsIncludingDeleted()).map((n) => [n.id, { settings: normalized }]),
  );
  const { elements, changed } = syncScene(
    api.getSceneElementsIncludingDeleted(),
    listingKit(normalized),
    { groups: activeGroups(), patch },
  );
  if (changed) api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}
export function activateListing(api, host) {
  if (api && !isListingTool(api.getAppState().activeTool))
    writeListingSettings({
      ...readListingSettings(),
      strokeColor: '#e03131',
      backgroundColor: '#e03131',
      fillStyle: 'solid',
      textColor: '#ffffff',
      fontWeight: 700,
    });
  api?.setActiveTool({ type: 'custom', customType: LISTING_TOOL, locked: true });
  host?.querySelector('.excalidraw')?.focus();
}
export function removeListingItem(api, id) {
  removeListingItems(api, [id]);
}
/** Deletes nodes (every element of each) and renumbers in one undo step. */
export function removeListingItems(api, ids) {
  if (!api || !ids.length) return;
  const drop = new Set(ids);
  const elements = api.getSceneElementsIncludingDeleted();
  const remove = new Set(
    elements
      .filter((e) => {
        if (e.isDeleted) return false;
        const data = e.customData?.inkdesk;
        return (
          (data?.kind === 'listing' && drop.has(e.id)) ||
          drop.has(data?.markerId) ||
          (e.type === 'text' && drop.has(e.containerId)) ||
          (data?.kind === 'listing-connector' && (drop.has(data.from) || drop.has(data.to)))
        );
      })
      .map((e) => e.id),
  );
  if (!remove.size) return;
  const selectedElementIds = Object.fromEntries(
    Object.entries(api.getAppState().selectedElementIds).filter(([key]) => !remove.has(key)),
  );
  const marked = elements.map((e) =>
    remove.has(e.id) ? newElementWith(e, { isDeleted: true }) : e,
  );
  const { elements: next } = syncScene(marked, listingKit(), { groups: activeGroups() });
  api.updateScene({
    elements: next,
    appState: { selectedElementIds, selectedGroupIds: {}, editingGroupId: null },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}
/** Updates node data (title, description, status, icon, overrides…). One undo step. */
export function updateListingNode(api, id, patchData) {
  const elements = api.getSceneElementsIncludingDeleted();
  const { elements: next, changed } = syncScene(elements, listingKit(), {
    groups: activeGroups(),
    patch: new Map([[id, patchData]]),
  });
  if (changed) api.updateScene({ elements: next, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}
/** Ids of the Listing nodes that have any element selected. */
export function selectedListingIds(api) {
  if (!api) return [];
  const selected = api.getAppState().selectedElementIds || {};
  const ids = new Set();
  for (const e of api.getSceneElements()) {
    if (!selected[e.id]) continue;
    const data = e.customData?.inkdesk;
    if (data?.kind === 'listing') ids.add(e.id);
    else if (data?.markerId) ids.add(data.markerId);
  }
  return [...ids];
}
/** Selects whole nodes (all of each node's elements). */
export function selectListingNodes(api, ids) {
  const elements = api.getSceneElements();
  const want = new Set(ids);
  const selectedElementIds = {};
  const selectedGroupIds = {};
  for (const e of elements) {
    const data = e.customData?.inkdesk;
    if ((data?.kind === 'listing' && want.has(e.id)) || want.has(data?.markerId)) {
      selectedElementIds[e.id] = true;
      if (e.groupIds?.[0]) selectedGroupIds[e.groupIds[0]] = true;
    }
  }
  api.updateScene({
    appState: { selectedElementIds, selectedGroupIds },
    captureUpdate: CaptureUpdateAction.NEVER,
  });
}
/**
 * Reindex (R): sequence positions become 1..n in the current order; stable
 * numbering gets fresh numbers. Groups: those of `ids`, or the active group.
 */
export function reindexListing(api, ids = []) {
  const elements = api.getSceneElementsIncludingDeleted();
  const nodes = sceneNodes(elements);
  const smart = readSmartState();
  const groups = sceneGroups(nodes, activeGroups(smart));
  const targets = new Set(
    ids.length ? nodes.filter((n) => ids.includes(n.id)).map((n) => n.groupId) : [smart.group.id],
  );
  const patch = new Map();
  for (const groupId of targets) {
    const group = groups.get(groupId);
    if (!group) continue;
    for (const [id, value] of reindexOrder(orderedNodes(nodes, groupId), group))
      patch.set(id, { ...value, numberOverride: null });
  }
  if (!patch.size) return;
  const { elements: next, changed } = syncScene(elements, listingKit(), {
    groups: activeGroups(smart),
    patch,
  });
  if (changed) api.updateScene({ elements: next, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}
/** Resizes nodes ([ / ]): selected nodes, or the active group's size. */
export function resizeListing(api, delta, ids = []) {
  const settings = readListingSettings();
  const grow = (s) => ({
    ...s,
    width: Math.max(4, Math.min(320, s.width + delta)),
    height: Math.max(4, Math.min(320, s.height + delta)),
  });
  // Nothing selected: the size of the next markers only (placed ones keep theirs).
  if (!ids.length) {
    writeListingSettings(grow(settings));
    return null;
  }
  const nodes = sceneNodes(api.getSceneElementsIncludingDeleted()).filter((n) =>
    ids.includes(n.id),
  );
  const patch = new Map();
  for (const node of nodes) {
    const { size, ...styleOverrides } = node.styleOverrides || {};
    patch.set(node.id, {
      styleOverrides,
      settings: normalizeListingSettings(grow(node.settings || settings)),
    });
  }
  const { elements, changed } = syncScene(api.getSceneElementsIncludingDeleted(), listingKit(), {
    groups: activeGroups(),
    patch,
  });
  if (changed) api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}
/** Shift+N: a new group continues with the same preset and style, numbering restarts. */
export function startListingGroup(api) {
  const smart = readSmartState();
  const groups = api
    ? [...sceneGroups(sceneNodes(api.getSceneElementsIncludingDeleted())).values()]
    : [];
  const group = nextGroupConfig(smart.group, groups, 'listing-' + crypto.randomUUID().slice(0, 8));
  return writeSmartState({
    ...smart,
    group: { ...smart.group, ...group, style: smart.group.style, connector: smart.group.connector },
  });
}
/** Node under a scene point (top-most), or null. */
export function listingNodeAt(api, point, pad = 2) {
  // Every element of a node counts (body, label, crosshair, badge…), except
  // a callout's leader line, whose box spans empty canvas.
  const parts = api.getSceneElements().filter((e) => {
    const data = e.customData?.inkdesk;
    if (e.isDeleted || !data) return false;
    if (data.kind === 'listing') return true;
    return (
      (data.kind === 'listing-part' || data.kind === 'listing-label') && data.role !== 'leader'
    );
  });
  for (let i = parts.length - 1; i >= 0; i--) {
    const { x1, y1, x2, y2 } = elementBounds(parts[i]);
    if (point.x >= x1 - pad && point.x <= x2 + pad && point.y >= y1 - pad && point.y <= y2 + pad)
      return parts[i].customData.inkdesk.kind === 'listing'
        ? parts[i].id
        : parts[i].customData.inkdesk.markerId;
  }
  return null;
}
/** Node closest to a scene point (for Alt+click insertion), or null. */
export function nearestListingNode(api, point) {
  let best = null,
    distance = Infinity;
  for (const e of api.getSceneElements().filter(isNodeBody)) {
    const o = nodeOrigin(e);
    const d = Math.hypot(o.x - point.x, o.y - point.y);
    if (d < distance) {
      distance = d;
      best = e.id;
    }
  }
  return best;
}
export function setListingNote(api, id, note) {
  const elements = api.getSceneElementsIncludingDeleted().map((e) =>
    e.id === id && !e.isDeleted && e.customData?.inkdesk?.kind === 'listing'
      ? newElementWith(e, {
          customData: {
            ...e.customData,
            inkdesk: { ...e.customData.inkdesk, note: note.slice(0, 2000) },
          },
        })
      : e,
  );
  api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}
function writeListingSettings(value) {
  const next = normalizeListingSettings(value);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: next }));
  return next;
}

/**
 * Listing tool hook: items, settings, the cursor preview and every canvas
 * interaction of the Smart Listing tool (place, Alt+click insert, Shift+click
 * multi-select, double-click edit). Keyboard shortcuts go through
 * `handleKey(event, { activate })`, which the host calls from its own key
 * handler before its tool shortcuts (so R, N, [ and ] win only while Listing
 * is active or Listing nodes are selected).
 */
export function useListing(api, hostRef, { enabled = true, onPlace = 1 } = {}) {
  const [items, setItems] = useState([]),
    [active, setActive] = useState(false),
    [settings, setSettings] = useState(readListingSettings),
    [smart, setSmart] = useState(readSmartState),
    [sourceColor, setSourceColor] = useState('#e03131'),
    [preview, setPreview] = useState(null),
    [selection, setSelection] = useState([]),
    [editing, setEditing] = useState(null);
  const pointer = useRef(null),
    hover = useRef(null),
    sceneKey = useRef(''),
    altHeld = useRef(false);
  useEffect(() => {
    setSettings(readListingSettings());
    const sync = (event) => setSettings(event.detail || readListingSettings());
    const syncSmart = (event) => setSmart(event.detail || readSmartState());
    window.addEventListener(SETTINGS_EVENT, sync);
    window.addEventListener(SMART_EVENT, syncSmart);
    return () => {
      window.removeEventListener(SETTINGS_EVENT, sync);
      window.removeEventListener(SMART_EVENT, syncSmart);
    };
  }, []);
  const updateSettings = (patch) => {
    const previous = readListingSettings(),
      next = { ...previous, ...patch };
    if (patch.radius !== undefined && patch.width === undefined && patch.height === undefined) {
      next.width = next.height = Number(patch.radius) * 2;
    }
    setSettings(writeListingSettings(next));
  };
  // Group/preset/style changes apply to the active group's nodes at once.
  const updateSmart = (next, { apply = true } = {}) => {
    const value = writeSmartState(typeof next === 'function' ? next(readSmartState()) : next);
    setSmart(value);
    if (apply && api) syncListing(api, { capture: true });
    return value;
  };
  useEffect(() => {
    if (!api) return;
    const update = () => {
      // Keep numbering, labels and connectors in step with the scene (undo,
      // delete, moves). Cheap key: skip when no element changed.
      const all = api.getSceneElementsIncludingDeleted();
      let key = all.length + ':';
      for (const e of all) key += e.version + ',';
      const state = api.getAppState();
      const transforming = state.isResizing || state.isRotating;
      if (key !== sceneKey.current && !transforming) {
        sceneKey.current = key;
        if (all.some((e) => e.customData?.inkdesk?.kind?.startsWith?.('listing'))) {
          if (syncListing(api)) return; // onChange runs again with the synced scene
        }
      }
      const next = listingItems(api);
      setItems((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      const ids = selectedListingIds(api);
      setSelection((old) => (old.join() === ids.join() ? old : ids));
      const isActive = isListingTool(api.getAppState().activeTool);
      setActive(isActive);
      if (!isActive) {
        pointer.current = null;
        setPreview(null);
      } else {
        const scale = api.getAppState().zoom.value;
        setPreview((p) => (p && p.scale !== scale ? { ...p, scale } : p));
      }
      setSourceColor(api.getAppState().currentItemStrokeColor);
    };
    update();
    return api.onChange(update);
  }, [api]);
  // Esc pressed as the desktop's global shortcut (see electron/main.cjs).
  useEffect(() => {
    if (!api || !enabled) return;
    const exit = () => {
      // An open options popup closes first (its own Esc handling).
      const popup = document.querySelector('.settings-overflow-popup');
      if (popup) {
        popup.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }
      if (isListingTool(api.getAppState().activeTool)) api.setActiveTool({ type: 'selection' });
    };
    window.addEventListener('inkdesk:exit-listing', exit);
    return () => window.removeEventListener('inkdesk:exit-listing', exit);
  }, [api, enabled]);
  // Tell the desktop shell while Listing is active, so the global Esc
  // shortcut exits the tool instead of clearing and hiding the overlay.
  useEffect(() => {
    if (!enabled) return;
    window.__inkdeskListingActive = active;
    window.inkdesk?.setListingActive?.(active);
    return () => {
      window.__inkdeskListingActive = false;
      window.inkdesk?.setListingActive?.(false);
    };
  }, [active, enabled]);
  useEffect(() => {
    const host = hostRef.current;
    if (!api || !host) return;
    const place = (event) => {
      if (
        !enabled ||
        event.button !== 0 ||
        !event.target.matches?.('canvas.excalidraw__canvas') ||
        !isListingTool(api.getAppState().activeTool)
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const point = viewportCoordsToSceneCoords(
        { clientX: event.clientX, clientY: event.clientY },
        api.getAppState(),
      );
      const hit = listingNodeAt(api, point);
      if (hit && event.detail >= 2) {
        // Double-click: edit the node.
        selectListingNodes(api, [hit]);
        setEditing(hit);
        return;
      }
      if (hit && event.shiftKey) {
        const current = selectedListingIds(api);
        selectListingNodes(
          api,
          current.includes(hit) ? current.filter((id) => id !== hit) : [...current, hit],
        );
        return;
      }
      if (hit && !event.altKey) {
        selectListingNodes(api, [hit]);
        return;
      }
      let insertAfter;
      if (event.altKey) {
        const selected = selectedListingIds(api);
        insertAfter = selected[selected.length - 1] ?? nearestListingNode(api, point) ?? null;
      }
      // Read the stored settings now: a change made by a key ([ / ]) just
      // before the click may not have reached this listener's closure yet.
      const id = addListing(api, event.clientX, event.clientY, readListingSettings(), {
        insertAfter,
        smart: readSmartState(),
      });
      if (insertAfter !== undefined) selectListingNodes(api, [id]);
      pointer.current = null;
      hover.current = null;
      setPreview(null);
      onPlace?.();
    };
    host.addEventListener('pointerdown', place, true);
    return () => host.removeEventListener('pointerdown', place, true);
  }, [api, hostRef, enabled, onPlace]);
  useEffect(() => {
    const host = hostRef.current;
    if (!api || !host) return;
    let frame;
    const clear = () => {
      cancelAnimationFrame(frame);
      frame = null;
      pointer.current = null;
      hover.current = null;
      setPreview(null);
    };
    const move = (event) => {
      if (
        !enabled ||
        event.pointerType === 'touch' ||
        !event.target.matches?.('canvas.excalidraw__canvas')
      ) {
        clear();
        return;
      }
      altHeld.current = event.altKey;
      hover.current = {
        x: event.clientX,
        y: event.clientY,
        scale: api.getAppState().zoom.value,
        insert: event.altKey,
      };
      if (!isListingTool(api.getAppState().activeTool)) {
        setPreview(null);
        return;
      }
      pointer.current = hover.current;
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = null;
          setPreview(pointer.current);
        });
    };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', clear);
    window.addEventListener('blur', clear);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', clear);
      window.removeEventListener('blur', clear);
    };
  }, [api, hostRef, enabled]);
  useEffect(() => {
    pointer.current = null;
    if (!enabled) hover.current = null;
    setPreview(null);
  }, [enabled]);
  useEffect(() => {
    if (enabled && active && hover.current)
      setPreview({ ...hover.current, scale: api.getAppState().zoom.value });
  }, [enabled, active, api]);
  const groupItems = items.filter((item) => item.groupId === smart.group.id);
  const nextInfo = nextLabel(
    groupItems.map((item) => ({ ...item, number: item.number })),
    smart.group,
  );
  const next = nextInfo.text;
  useEffect(() => {
    if (active)
      Fonts.loadElementsFonts([
        { type: 'text', fontFamily: listingBoldFont(settings.fontFamily), text: String(next) },
      ]).catch(() => {});
  }, [active, settings.fontFamily, next]);
  /**
   * Listing keys. Returns true when the event was handled (and stopped).
   * N activates Listing, Shift+N starts a new group (and activates); while
   * Listing is active or nodes are selected: Esc exits, R reindexes, [ / ]
   * resize, Delete removes the selected nodes.
   */
  const handleKey = (event, { activate } = {}) => {
    if (!api || !enabled || event.defaultPrevented) return false;
    const isActive = isListingTool(api.getAppState().activeTool);
    const selected = selectedListingIds(api);
    const action = listingKeyAction(event, { active: isActive, selected: selected.length });
    if (!action) return false;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    if (event.repeat && action.type !== 'resize') return true;
    switch (action.type) {
      case 'new-group':
        setSmart(startListingGroup(api));
        if (!isActive) activate?.();
        break;
      case 'activate':
        if (!isActive) activate?.();
        break;
      case 'exit':
        api.setActiveTool({ type: 'selection' });
        setPreview(null);
        break;
      case 'reindex':
        reindexListing(api, selected);
        break;
      case 'resize': {
        const value = resizeListing(api, action.delta, selected);
        if (value) {
          setSmart(value);
          syncListing(api, { capture: true });
        }
        break;
      }
      case 'delete':
        removeListingItems(api, selected);
        break;
    }
    return true;
  };
  return {
    items,
    active,
    settings,
    sourceColor,
    updateSettings,
    smart,
    updateSmart,
    choosePreset: (id) => {
      // Placed nodes keep their look: a preset change on a group that has
      // nodes continues in a new group (numbering carries on).
      const state = readSmartState();
      const ordered = orderedNodes(
        api ? sceneNodes(api.getSceneElementsIncludingDeleted()) : [],
        state.group.id,
      );
      if (!ordered.length) return updateSmart(choosePreset(state, id));
      const next = choosePreset(state, id);
      return updateSmart(
        {
          ...next,
          group: {
            ...next.group,
            id: 'listing-' + crypto.randomUUID().slice(0, 8),
            startNumber: nextValue(ordered, state.group),
            continued: true,
          },
        },
        { apply: false },
      );
    },
    toggleFavorite: (id) => updateSmart((state) => toggleFavorite(state, id), { apply: false }),
    newGroup: () => setSmart(startListingGroup(api)),
    reindex: () => api && reindexListing(api, selectedListingIds(api)),
    selection,
    editing,
    setEditing,
    updateNode: (id, patch) => api && updateListingNode(api, id, patch),
    handleKey,
    next,
    nextFallback: nextInfo.circledFallback,
    insertHint: (() => {
      const target = items.find((item) => item.id === selection[selection.length - 1]);
      return target ? `↳ ${target.label}` : '↳';
    })(),
    preview: enabled && active ? preview : null,
  };
}
