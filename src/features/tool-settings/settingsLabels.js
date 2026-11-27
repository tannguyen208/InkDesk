import { t } from '../../shared/i18n/index.js';

// Labels resolve through the i18n catalog at render time (current language).
const TOOLS = new Set([
  'selection',
  'freedraw',
  'line',
  'arrow',
  'rectangle',
  'diamond',
  'ellipse',
  'text',
  'eraser',
  'laser',
  'bucketfill',
  'frame',
  'image',
  'autoshape',
  'listing',
]);
export const toolTitle = (tool) => (TOOLS.has(tool) ? t('tool.' + tool) : t('panel.settings'));
export const actionLabel = (name) => t('action.' + name);
export const capKeys = [
  '',
  'arrow',
  'bar',
  'circle',
  'circle_outline',
  'triangle',
  'triangle_outline',
  'diamond',
  'diamond_outline',
  'cardinality_one',
  'cardinality_many',
  'cardinality_one_or_many',
  'cardinality_exactly_one',
  'cardinality_zero_or_one',
  'cardinality_zero_or_many',
];
export const capLabel = (key) => t('cap.' + (key || 'none'));
