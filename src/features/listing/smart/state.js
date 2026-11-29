// Smart Listing tool state (per user, not per scene): the active group
// config (preset, format, numbering, connector and style overrides), the
// favourite and recently used presets. Stored next to the classic Listing
// settings; scenes keep their own copy of each group on every node.
import { DEFAULT_GROUP_ID, normalizeGroup } from './numbering.js';
import { CONNECTORS, presetById } from './presets.js';

const KEY = 'inkdesk.smart-listing';
export const SMART_EVENT = 'inkdesk:smart-listing';

export function normalizeSmartState(value = {}) {
  const preset = presetById(value.group?.presetId || 'circle');
  const group = {
    ...normalizeGroup({
      // A preset brings its own format/affixes unless the user changed them.
      format: preset.format,
      padding: preset.padding ?? 0,
      prefix: preset.prefix ?? '',
      suffix: preset.suffix ?? '',
      ...(value.group || {}),
      presetId: preset.id,
      id: value.group?.id || DEFAULT_GROUP_ID,
    }),
    connector: CONNECTORS.includes(value.group?.connector)
      ? value.group.connector
      : preset.connector || 'none',
    connectorStyle: {
      route: 'straight',
      lineStyle: 'solid',
      arrowhead: 'arrow',
      width: 2,
      visible: true,
      ...(value.group?.connectorStyle || {}),
    },
    style: (({ size, ...rest }) => rest)({
      ...(preset.color ? { color: preset.color } : {}),
      ...(value.group?.style || {}),
    }),
  };
  return {
    group,
    favorites: Array.isArray(value.favorites)
      ? value.favorites.filter((id) => typeof id === 'string').slice(0, 36)
      : [],
    recent: Array.isArray(value.recent)
      ? value.recent.filter((id) => typeof id === 'string').slice(0, 8)
      : [],
  };
}

export function readSmartState() {
  try {
    return normalizeSmartState(JSON.parse(localStorage.getItem(KEY)) || {});
  } catch {
    return normalizeSmartState();
  }
}

export function writeSmartState(value) {
  const next = normalizeSmartState(value);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent(SMART_EVENT, { detail: next }));
  } catch {}
  return next;
}

/** State after choosing a preset: the preset's format, shape, connector and affixes. */
export function choosePreset(state, presetId) {
  const preset = presetById(presetId);
  const { style = {} } = state.group;
  const { shape, rich, ...keep } = style;
  return normalizeSmartState({
    ...state,
    group: {
      ...state.group,
      presetId: preset.id,
      format: preset.format,
      padding: preset.padding ?? 0,
      prefix: preset.prefix ?? '',
      suffix: preset.suffix ?? '',
      connector: preset.connector || 'none',
      style: { ...keep, ...(preset.color ? { color: preset.color } : {}) },
    },
    recent: [preset.id, ...state.recent.filter((id) => id !== preset.id)].slice(0, 8),
  });
}

export const toggleFavorite = (state, presetId) =>
  normalizeSmartState({
    ...state,
    favorites: state.favorites.includes(presetId)
      ? state.favorites.filter((id) => id !== presetId)
      : [...state.favorites, presetId],
  });
