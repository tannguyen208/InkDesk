import { useEffect, useRef, useState } from 'react';
import {
  CaptureUpdateAction,
  Fonts,
  convertToExcalidrawElements,
  newElementWith,
  serializeAsJSON,
  viewportCoordsToSceneCoords,
} from '@excalidraw/excalidraw';

import { getVerticalOffset } from '@excalidraw/common';
import { listingBaseFont, listingBoldFont } from './listingFonts.js';
import { strokeRenderFactor } from '../drawing/strokeZoom.js';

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
    textColor: '#ffffff',
    roughness: number('roughness', 0, 2),
    fontFamily: [2, 3, 5, 6].includes(value.fontFamily) ? value.fontFamily : 2,
    textAlign: ['left', 'center', 'right'].includes(value.textAlign) ? value.textAlign : 'center',
    verticalAlign: ['top', 'middle', 'bottom'].includes(value.verticalAlign)
      ? value.verticalAlign
      : 'middle',
    fontSize: number('fontSize', 10, 48),
    radius: number('radius', 2, 160),
    strokeWidth: number('strokeWidth', 1, 8),
    opacity: number('opacity', 0, 100),
    strokeStyle: ['solid', 'dashed', 'dotted'].includes(value.strokeStyle)
      ? value.strokeStyle
      : 'solid',
    fillStyle: ['solid', 'hachure', 'cross-hatch', 'none'].includes(value.fillStyle)
      ? value.fillStyle
      : 'solid',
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
function measureListingText(text, fontSize, fontFamily) {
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
export function resolveListingStyle(settings, sourceColor, number) {
  const s = normalizeListingSettings(settings),
    text = String(number),
    fontFamily = listingBoldFont(s.fontFamily),
    width = s.width,
    height = s.height;
  const original = measureListingText(text, s.fontSize, fontFamily);
  // Fit the label into an ellipse; never enlarge the configured marker bounds.
  const ratio = Math.min(
    1,
    0.82 / Math.max(0.001, Math.hypot(original.width / width, original.height / height)),
  );
  const labelFontSize = Math.max(1, s.fontSize * ratio),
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
        : (height - label.height) / 2;
  return {
    ...s,
    width,
    height,
    diameter: Math.max(width, height),
    strokeColor: s.strokeColor || '#e03131',
    backgroundColor: s.fillStyle === 'none' ? 'transparent' : s.backgroundColor || '#e03131',
    textColor: '#ffffff',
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
  const elements = api.getSceneElements(),
    map = new Map(elements.map((e) => [e.id, e])),
    labels = new Map(
      elements
        .filter((e) => e.type === 'text' && e.customData?.inkdesk?.kind === 'listing-label')
        .map((e) => [e.customData.inkdesk.markerId, e]),
    );
  return elements
    .filter((e) => e.type === 'ellipse' && e.customData?.inkdesk?.kind === 'listing')
    .map((e) => {
      const data = e.customData.inkdesk,
        label =
          (e.boundElements || []).map((b) => map.get(b.id)).find((t) => t?.type === 'text') ||
          labels.get(e.id);
      return {
        id: e.id,
        number: data.number,
        label: label?.text ?? String(data.number),
        note: data.note || '',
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
        a.number - b.number ||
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
export function addListing(api, clientX, clientY, settings = readListingSettings()) {
  const state = api.getAppState(),
    point = viewportCoordsToSceneCoords({ clientX, clientY }, state),
    number = nextListingNumber(listingItems(api));
  const elements = markerElements({
    id: crypto.randomUUID(),
    number,
    point,
    settings,
    sourceColor: state.currentItemStrokeColor,
    group: crypto.randomUUID(),
    marker: {
      kind: 'listing',
      number,
      note: '',
      stroke: {
        zoom: window.__INKDESK_STROKE_CREATION_ZOOM || 1,
        baselineWidth: settings.strokeWidth,
        // Dashes keep their 100% screen size (screen-true stroke policy).
        detailScale: 1,
      },
      createdAt: new Date().toISOString(),
    },
  });
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), ...elements],
    appState: { selectedElementIds: {} },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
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
  const elements = api.getSceneElementsIncludingDeleted(),
    map = new Map(elements.map((e) => [e.id, e])),
    updates = new Map();
  for (const old of elements) {
    if (old.isDeleted || old.type !== 'ellipse' || old.customData?.inkdesk?.kind !== 'listing')
      continue;
    const text =
      (old.boundElements || [])
        .map((b) => map.get(b.id))
        .find((e) => e?.type === 'text' && !e.isDeleted) ||
      elements.find(
        (e) => !e.isDeleted && e.type === 'text' && e.customData?.inkdesk?.markerId === old.id,
      );
    const generated = markerElements({
      id: old.id,
      number: old.customData.inkdesk.number,
      label: text?.text,
      point: { x: old.x + old.width / 2, y: old.y + old.height / 2 },
      settings,
      sourceColor: api.getAppState().currentItemStrokeColor,
      group: old.groupIds[0] || crypto.randomUUID(),
      marker: old.customData.inkdesk,
    });
    const circle = generated.find((e) => e.type === 'ellipse'),
      label = generated.find((e) => e.type === 'text');
    const pick = (e, keys) => Object.fromEntries(keys.map((k) => [k, e[k]]));
    updates.set(
      old.id,
      newElementWith(
        old,
        pick(circle, [
          'x',
          'y',
          'width',
          'height',
          'strokeColor',
          'backgroundColor',
          'fillStyle',
          'strokeWidth',
          'strokeStyle',
          'roughness',
          'opacity',
          'customData',
          'boundElements',
        ]),
      ),
    );
    if (text && label)
      updates.set(
        text.id,
        newElementWith(
          text,
          pick(label, [
            'x',
            'y',
            'width',
            'height',
            'fontSize',
            'fontFamily',
            'strokeColor',
            'opacity',
            'textAlign',
            'verticalAlign',
            'containerId',
            'customData',
          ]),
        ),
      );
  }
  api.updateScene({
    elements: elements.map((e) => updates.get(e.id) || e),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}
export function activateListing(api, host) {
  if (api && !isListingTool(api.getAppState().activeTool))
    writeListingSettings({
      ...readListingSettings(),
      width: 16,
      height: 16,
      radius: 8,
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
  if (!api) return;
  const elements = api.getSceneElementsIncludingDeleted(),
    circle = elements.find(
      (e) => e.id === id && !e.isDeleted && e.customData?.inkdesk?.kind === 'listing',
    );
  if (!circle) return;
  const ids = new Set([
    id,
    ...(circle.boundElements || []).filter((b) => b.type === 'text').map((b) => b.id),
    ...elements
      .filter(
        (e) =>
          e.type === 'text' && (e.containerId === id || e.customData?.inkdesk?.markerId === id),
      )
      .map((e) => e.id),
  ]);
  const selectedElementIds = Object.fromEntries(
    Object.entries(api.getAppState().selectedElementIds).filter(([key]) => !ids.has(key)),
  );
  api.updateScene({
    elements: elements.map((e) =>
      ids.has(e.id) && !e.isDeleted ? newElementWith(e, { isDeleted: true }) : e,
    ),
    appState: { selectedElementIds, selectedGroupIds: {}, editingGroupId: null },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}
export function setListingNote(api, id, note) {
  const elements = api.getSceneElementsIncludingDeleted().map((e) =>
    e.id === id && !e.isDeleted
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
export function listingExport(api, context) {
  return JSON.stringify(
    {
      ...JSON.parse(
        serializeAsJSON(api.getSceneElements(), api.getAppState(), api.getFiles(), 'local'),
      ),
      inkdesk: {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        ...context,
        listingSettings: readListingSettings(),
        listing: listingItems(api),
      },
    },
    null,
    2,
  );
}
function writeListingSettings(value) {
  const next = normalizeListingSettings(value);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: next }));
  return next;
}
export function useListing(api, hostRef, { enabled = true, onPlace = 1 } = {}) {
  const [items, setItems] = useState([]),
    [active, setActive] = useState(false),
    [settings, setSettings] = useState(readListingSettings),
    [sourceColor, setSourceColor] = useState('#e03131'),
    [preview, setPreview] = useState(null);
  const pointer = useRef(null),
    hover = useRef(null);
  useEffect(() => {
    setSettings(readListingSettings());
    const sync = (event) => setSettings(event.detail || readListingSettings());
    window.addEventListener(SETTINGS_EVENT, sync);
    return () => window.removeEventListener(SETTINGS_EVENT, sync);
  }, []);
  const updateSettings = (patch) => {
    const previous = readListingSettings(),
      next = { ...previous, ...patch };
    if (patch.radius !== undefined && patch.width === undefined && patch.height === undefined) {
      next.width = next.height = Number(patch.radius) * 2;
    }
    setSettings(writeListingSettings(next));
  };
  useEffect(() => {
    if (!api) return;
    const update = () => {
      const next = listingItems(api);
      setItems((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      setActive(isListingTool(api.getAppState().activeTool));
      if (!isListingTool(api.getAppState().activeTool)) {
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
      addListing(api, event.clientX, event.clientY, settings);
      pointer.current = null;
      hover.current = null;
      setPreview(null);
      onPlace?.();
    };
    host.addEventListener('pointerdown', place, true);
    return () => host.removeEventListener('pointerdown', place, true);
  }, [api, hostRef, enabled, onPlace, settings]);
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
      hover.current = { x: event.clientX, y: event.clientY, scale: api.getAppState().zoom.value };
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
  const next = nextListingNumber(items);
  useEffect(() => {
    if (active)
      Fonts.loadElementsFonts([
        { type: 'text', fontFamily: listingBoldFont(settings.fontFamily), text: String(next) },
      ]).catch(() => {});
  }, [active, settings.fontFamily, next]);
  return {
    items,
    active,
    settings,
    sourceColor,
    updateSettings,
    next,
    preview: enabled && active ? preview : null,
  };
}
