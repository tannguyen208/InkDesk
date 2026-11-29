// Smart Listing presets. A preset is only configuration: a number format, a
// marker shape, an optional connection behaviour and an optional rich layout.
// The same rendering primitives (geometry.js) draw every preset, and users can
// change format, shape and connection independently of the preset.

export const SHAPES = [
  'circle',
  'square',
  'rounded',
  'diamond',
  'hexagon',
  'shield',
  'pin',
  'bubble',
  'flag',
  'target',
  'callout',
  'text',
];
/** Shapes whose anchor (the point clicked) is separate from the marker body. */
export const ANNOTATION_SHAPES = ['pin', 'bubble', 'flag', 'target', 'callout'];

export const CONNECTORS = ['none', 'arrow', 'line', 'curve', 'progress'];
export const CONNECTOR_ROUTES = ['straight', 'elbow', 'curved'];
export const LINE_STYLES = ['solid', 'dashed', 'dotted'];
export const ARROWHEADS = ['arrow', 'triangle', 'dot', 'bar', 'none'];
export const RICH_LAYOUTS = ['title', 'description', 'icon', 'status', 'checklist'];
export const STATUSES = ['pending', 'active', 'completed', 'skipped', 'error'];
export const STATUS_COLORS = {
  pending: '#868e96',
  active: '#1971c2',
  completed: '#2f9e44',
  skipped: '#adb5bd',
  error: '#e03131',
};
export const ICONS = ['★', '✔', '⚠', 'ℹ', '✖', '➜', '⚙', '🔒', '📌', '❓'];
export const FILL_MODES = ['solid', 'outline', 'transparent'];

export const CATEGORIES = [
  'basic',
  'shapes',
  'annotation',
  'custom',
  'connected',
  'rich',
  'technical',
];

const p = (id, category, config) => ({ id, category, ...config });

/**
 * Every preset (the spec's 7 categories; 36 entries — the spec's tables list
 * six Basic, six Shape, six Annotation, six Custom, four Connected, six Rich
 * and two Technical types).
 */
export const PRESETS = [
  // Basic
  p('numeric', 'basic', { format: 'numeric', shape: 'circle' }),
  p('zero-padding', 'basic', { format: 'zero-padding', shape: 'rounded', padding: 3 }),
  p('alphabet-upper', 'basic', { format: 'alphabet-upper', shape: 'circle' }),
  p('alphabet-lower', 'basic', { format: 'alphabet-lower', shape: 'circle' }),
  p('roman-upper', 'basic', { format: 'roman-upper', shape: 'rounded' }),
  p('roman-lower', 'basic', { format: 'roman-lower', shape: 'rounded' }),
  // Shapes
  p('circle', 'shapes', { format: 'numeric', shape: 'circle' }),
  p('square', 'shapes', { format: 'numeric', shape: 'square' }),
  p('rounded', 'shapes', { format: 'numeric', shape: 'rounded' }),
  p('diamond', 'shapes', { format: 'numeric', shape: 'diamond' }),
  p('hexagon', 'shapes', { format: 'numeric', shape: 'hexagon' }),
  p('shield', 'shapes', { format: 'numeric', shape: 'shield' }),
  // Annotation
  p('map-pin', 'annotation', { format: 'numeric', shape: 'pin' }),
  p('callout', 'annotation', { format: 'numeric', shape: 'callout' }),
  p('speech-bubble', 'annotation', { format: 'numeric', shape: 'bubble' }),
  p('flag', 'annotation', { format: 'numeric', shape: 'flag' }),
  p('target', 'annotation', { format: 'numeric', shape: 'target' }),
  p('bracket', 'annotation', {
    format: 'zero-padding',
    shape: 'text',
    padding: 2,
    prefix: '[',
    suffix: ']',
  }),
  // Custom
  p('prefix', 'custom', { format: 'zero-padding', shape: 'rounded', padding: 2, prefix: 'STEP-' }),
  p('suffix', 'custom', { format: 'numeric', shape: 'rounded', suffix: '-A' }),
  p('fraction', 'custom', { format: 'fraction', shape: 'rounded' }),
  p('hierarchical', 'custom', { format: 'hierarchical', shape: 'rounded' }),
  p('japanese-circle', 'custom', { format: 'japanese-circle', shape: 'text' }),
  p('kanji', 'custom', { format: 'kanji', shape: 'circle' }),
  // Connected
  p('workflow', 'connected', { format: 'numeric', shape: 'circle', connector: 'arrow' }),
  p('timeline', 'connected', { format: 'numeric', shape: 'circle', connector: 'line' }),
  p('free-path', 'connected', { format: 'numeric', shape: 'circle', connector: 'curve' }),
  p('step-progress', 'connected', {
    format: 'numeric',
    shape: 'circle',
    connector: 'progress',
    status: 'pending',
  }),
  // Rich
  p('number-title', 'rich', { format: 'zero-padding', padding: 2, shape: 'circle', rich: 'title' }),
  p('number-description', 'rich', {
    format: 'zero-padding',
    padding: 2,
    shape: 'circle',
    rich: 'description',
  }),
  p('number-icon', 'rich', { format: 'zero-padding', padding: 2, shape: 'circle', rich: 'icon' }),
  p('status-badge', 'rich', {
    format: 'zero-padding',
    padding: 2,
    shape: 'circle',
    rich: 'status',
    status: 'completed',
  }),
  p('checklist', 'rich', {
    format: 'zero-padding',
    padding: 2,
    shape: 'square',
    rich: 'checklist',
  }),
  p('issue-marker', 'rich', {
    format: 'zero-padding',
    padding: 3,
    shape: 'rounded',
    prefix: 'BUG-',
    color: '#e03131',
  }),
  // Technical
  p('reference-point', 'technical', {
    format: 'numeric',
    shape: 'target',
    prefix: 'P',
    contrast: true,
  }),
  p('station-marker', 'technical', {
    format: 'zero-padding',
    padding: 2,
    shape: 'flag',
    prefix: 'STA-',
    contrast: true,
  }),
];

export const presetById = (id) => PRESETS.find((preset) => preset.id === id) || PRESETS[6];

/**
 * Effective appearance of a node: preset defaults ← group overrides ← node
 * overrides. Format/shape/connector/rich are independent axes.
 */
export function resolveConfig(group = {}, node = {}) {
  const preset = presetById(node.presetId || group.presetId);
  const style = { ...(group.style || {}), ...(node.styleOverrides || {}) };
  return {
    presetId: preset.id,
    format: group.format || preset.format,
    shape: style.shape || group.shape || preset.shape,
    connector: group.connector || preset.connector || 'none',
    rich: style.rich ?? group.rich ?? preset.rich ?? null,
    contrast: preset.contrast === true,
    style,
  };
}
