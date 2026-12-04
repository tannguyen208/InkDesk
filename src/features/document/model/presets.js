// Layout component library. Every preset is DATA (a tree of container /
// spacer / divider / placeholder nodes with layout configs), turned into
// drawing elements by one generic builder — no preset has its own renderer.
// Pure module: `buildPreset` returns element specs; the editor converts them
// to drawing elements and runs the layout engine.
import { elementId } from './pageOps.js';
import { normalizeItem, normalizeLayout } from './layout.js';

const box = (mode, extra = {}) => ({ kind: 'container', layout: { mode, ...extra } });
const fill = { sizing: { width: 'fill', height: 'fill' } };
const cell = (role = 'container', extra = {}) => ({
  kind: 'container',
  layout: { mode: 'absolute', role, padding: { top: 2, right: 2, bottom: 2, left: 2 } },
  item: fill,
  ...extra,
});

/** Columns with fr weights, as a grid row of cells. */
function columns(weights, role = 'column') {
  return {
    ...box('grid', {
      columns: weights.length,
      rows: 1,
      columnSizes: weights,
      gap: 5,
      role: 'columns',
    }),
    width: 180,
    height: 120,
    children: weights.map(() => cell(role)),
  };
}
function grid(cols, rows) {
  return {
    ...box('grid', { columns: cols, rows, gap: 4, role: 'grid' }),
    width: 180,
    height: 40 * rows,
    children: Array.from({ length: cols * rows }, () => cell('cell')),
  };
}
const vstack = (children, extra = {}) => ({
  ...box('vertical', { gap: 4, role: 'stack', ...extra }),
  width: 180,
  height: 240,
  children,
});
const hstack = (children, extra = {}) => ({
  ...box('horizontal', { gap: 4, role: 'stack', ...extra }),
  width: 180,
  height: 120,
  children,
});
const fixedH = (role, height) => ({
  ...cell(role),
  item: { sizing: { width: 'fill', height: 'fixed' } },
  height,
});
const fixedW = (role, width) => ({
  ...cell(role),
  item: { sizing: { width: 'fixed', height: 'fill' } },
  width,
});
const placeholder = (label = 'placeholder', extra = {}) => ({
  kind: 'placeholder',
  label,
  item: fill,
  ...extra,
});

export const PRESET_CATEGORIES = ['basic', 'page', 'columns', 'grids', 'composite'];

/** id → { category, build(): node } (sizes in mm). */
export const PRESETS = {
  // Basic
  container: {
    category: 'basic',
    build: () => ({ ...box('absolute', { role: 'container' }), width: 80, height: 50 }),
  },
  frame: {
    category: 'basic',
    build: () => ({
      ...box('absolute', { role: 'frame', padding: { top: 0, right: 0, bottom: 0, left: 0 } }),
      width: 100,
      height: 70,
    }),
  },
  freeCanvas: {
    category: 'basic',
    build: () => ({
      ...box('absolute', { role: 'freeCanvas', padding: { top: 0, right: 0, bottom: 0, left: 0 } }),
      width: 120,
      height: 80,
    }),
  },
  group: {
    category: 'basic',
    build: () => ({
      ...box('absolute', { role: 'group', padding: { top: 0, right: 0, bottom: 0, left: 0 } }),
      width: 60,
      height: 40,
    }),
  },
  hstack: { category: 'basic', build: () => hstack([cell(), cell(), cell()], { role: 'hstack' }) },
  vstack: { category: 'basic', build: () => vstack([cell(), cell(), cell()], { role: 'vstack' }) },
  flex: {
    category: 'basic',
    build: () => ({
      ...box('flex', { direction: 'row', role: 'flex', align: 'center' }),
      width: 180,
      height: 60,
      children: [cell(), cell()],
    }),
  },
  flexWrap: {
    category: 'basic',
    build: () => ({
      ...box('flex', { direction: 'row', wrap: true, role: 'flexWrap' }),
      width: 180,
      height: 80,
      children: Array.from({ length: 6 }, () => ({
        ...cell(),
        item: { sizing: { width: 'fixed', height: 'fixed' } },
        width: 50,
        height: 30,
      })),
    }),
  },
  gridContainer: { category: 'basic', build: () => grid(2, 2) },
  columnContainer: { category: 'basic', build: () => columns([1, 1]) },
  rowContainer: {
    category: 'basic',
    build: () => vstack([cell('row'), cell('row')], { role: 'rows' }),
  },
  overlay: {
    category: 'basic',
    build: () => ({
      ...box('overlay', { role: 'overlay' }),
      width: 120,
      height: 80,
      children: [cell('layer'), placeholder()],
    }),
  },
  section: {
    category: 'basic',
    build: () => ({
      ...vstack([fixedH('heading', 12), cell('body')], { role: 'section' }),
      height: 120,
    }),
  },
  inline: {
    category: 'basic',
    build: () => ({
      ...box('flow', { role: 'inline', gap: 2 }),
      width: 140,
      height: 16,
      sizing: { height: 'hug' },
      children: [],
    }),
  },
  flow: {
    category: 'basic',
    build: () => ({
      ...box('flow', { role: 'flow', gap: 3 }),
      width: 180,
      height: 80,
      children: [],
    }),
  },
  spacer: {
    category: 'basic',
    build: () => ({
      kind: 'spacer',
      width: 10,
      height: 10,
      item: { sizing: { width: 'fixed', height: 'fixed' } },
    }),
  },
  divider: {
    category: 'basic',
    build: () => ({
      kind: 'divider',
      width: 180,
      height: 0,
      item: { sizing: { width: 'fill', height: 'fixed' } },
    }),
  },
  placeholder: { category: 'basic', build: () => ({ ...placeholder(), width: 80, height: 50 }) },
  // Page layout frames
  headerFrame: {
    category: 'page',
    build: () => ({
      ...box('horizontal', { role: 'header', align: 'center' }),
      width: 180,
      height: 15,
    }),
  },
  footerFrame: {
    category: 'page',
    build: () => ({
      ...box('horizontal', { role: 'footer', align: 'center' }),
      width: 180,
      height: 12,
    }),
  },
  contentFrame: {
    category: 'page',
    build: () => ({ ...box('absolute', { role: 'content' }), width: 180, height: 220 }),
  },
  sidebarFrame: {
    category: 'page',
    build: () => ({ ...box('vertical', { role: 'sidebar' }), width: 50, height: 220 }),
  },
  backgroundFrame: {
    category: 'page',
    build: () => ({
      ...box('absolute', { role: 'background', padding: { top: 0, right: 0, bottom: 0, left: 0 } }),
      width: 210,
      height: 297,
      page: 'full',
    }),
  },
  overlayFrame: {
    category: 'page',
    build: () => ({ ...box('overlay', { role: 'overlayFrame' }), width: 180, height: 120 }),
  },
  masterFrame: {
    category: 'page',
    build: () => ({
      ...box('absolute', { role: 'master' }),
      width: 180,
      height: 267,
      page: 'content',
    }),
  },
  // Column presets
  col1: { category: 'columns', build: () => columns([1]) },
  col50_50: { category: 'columns', build: () => columns([1, 1]) },
  col30_70: { category: 'columns', build: () => columns([3, 7]) },
  col70_30: { category: 'columns', build: () => columns([7, 3]) },
  col25_75: { category: 'columns', build: () => columns([1, 3]) },
  col75_25: { category: 'columns', build: () => columns([3, 1]) },
  col3: { category: 'columns', build: () => columns([1, 1, 1]) },
  col25_50_25: { category: 'columns', build: () => columns([1, 2, 1]) },
  col4: { category: 'columns', build: () => columns([1, 1, 1, 1]) },
  col5: { category: 'columns', build: () => columns([1, 1, 1, 1, 1]) },
  col6: { category: 'columns', build: () => columns([1, 1, 1, 1, 1, 1]) },
  // Grid presets
  grid2x2: { category: 'grids', build: () => grid(2, 2) },
  grid2x3: { category: 'grids', build: () => grid(2, 3) },
  grid3x2: { category: 'grids', build: () => grid(3, 2) },
  grid3x3: { category: 'grids', build: () => grid(3, 3) },
  grid4x2: { category: 'grids', build: () => grid(4, 2) },
  grid4x3: { category: 'grids', build: () => grid(4, 3) },
  grid4x4: { category: 'grids', build: () => grid(4, 4) },
  // Composite presets
  headerBody: {
    category: 'composite',
    build: () => ({ ...vstack([fixedH('header', 20), cell('body')]), page: 'content' }),
  },
  headerBodyFooter: {
    category: 'composite',
    build: () => ({
      ...vstack([fixedH('header', 20), cell('body'), fixedH('footer', 15)]),
      page: 'content',
    }),
  },
  leftSidebar: {
    category: 'composite',
    build: () => ({ ...hstack([fixedW('sidebar', 50), cell('body')]), page: 'content' }),
  },
  rightSidebar: {
    category: 'composite',
    build: () => ({ ...hstack([cell('body'), fixedW('sidebar', 50)]), page: 'content' }),
  },
  doubleSidebar: {
    category: 'composite',
    build: () => ({
      ...hstack([fixedW('sidebar', 40), cell('body'), fixedW('sidebar', 40)]),
      page: 'content',
    }),
  },
  topContentColumns: {
    category: 'composite',
    build: () => ({
      ...vstack([fixedH('top', 60), { ...columns([1, 1]), item: fill }]),
      page: 'content',
    }),
  },
  columnsBottomContent: {
    category: 'composite',
    build: () => ({
      ...vstack([{ ...columns([1, 1]), item: fill }, fixedH('bottom', 60)]),
      page: 'content',
    }),
  },
  mainStackedSidebar: {
    category: 'composite',
    build: () => ({
      ...hstack([
        cell('main'),
        {
          ...vstack([cell('side'), cell('side'), cell('side')]),
          item: { sizing: { width: 'fixed', height: 'fill' } },
          width: 55,
        },
      ]),
      page: 'content',
    }),
  },
  heroGrid: {
    category: 'composite',
    build: () => ({
      ...vstack([fixedH('hero', 80), { ...grid(3, 2), item: fill }]),
      page: 'content',
    }),
  },
  featureShowcase: {
    category: 'composite',
    build: () => ({
      ...vstack([fixedH('title', 18), { ...grid(2, 2), item: fill }]),
      page: 'content',
    }),
  },
  screenshotDescription: {
    category: 'composite',
    build: () => ({
      ...vstack([
        {
          ...placeholder('screenshot'),
          item: { sizing: { width: 'fill', height: 'fill' }, grow: 3 },
        },
        { ...cell('description'), item: { sizing: { width: 'fill', height: 'fill' }, grow: 2 } },
      ]),
      height: 200,
    }),
  },
  descriptionScreenshot: {
    category: 'composite',
    build: () => ({
      ...vstack([
        { ...cell('description'), item: { sizing: { width: 'fill', height: 'fill' }, grow: 2 } },
        {
          ...placeholder('screenshot'),
          item: { sizing: { width: 'fill', height: 'fill' }, grow: 3 },
        },
      ]),
      height: 200,
    }),
  },
  beforeAfter: {
    category: 'composite',
    build: () => ({
      ...columns([1, 1], 'column'),
      children: [placeholder('before'), placeholder('after')],
    }),
  },
  mosaic: {
    category: 'composite',
    build: () => ({
      ...box('grid', { columns: 3, rows: 3, gap: 4, role: 'mosaic' }),
      width: 180,
      height: 180,
      children: [
        { ...placeholder(), item: { ...fill, colSpan: 2, rowSpan: 2 } },
        placeholder(),
        placeholder(),
        { ...placeholder(), item: { ...fill, colSpan: 3 } },
      ],
    }),
  },
};

export const presetIds = (category) =>
  Object.keys(PRESETS).filter((id) => !category || PRESETS[id].category === category);

/**
 * Element specs for a preset placed with its top-left at (x, y) canvas units.
 * `area` (page content box / full page, canvas units) sizes presets marked
 * `page: 'content' | 'full'`. Returns [{ id, kind, x, y, width, height,
 * layout?, item, label? }]; the root comes first.
 */
export function buildPreset(id, { x, y, k, area }) {
  const preset = PRESETS[id];
  if (!preset) throw new Error(`Unknown layout preset: ${id}`);
  const root = preset.build();
  const specs = [];
  const walk = (node, parentId, order, ox, oy) => {
    const specId = elementId('el');
    let width = (node.width ?? 40) * k,
      height = (node.height ?? 30) * k;
    let px = ox,
      py = oy;
    if (!parentId && node.page && area?.[node.page]) {
      ({ x: px, y: py, width, height } = area[node.page]);
    }
    specs.push({
      id: specId,
      kind: node.kind,
      x: px,
      y: py,
      width,
      height: node.kind === 'divider' ? 0 : height,
      layout: node.layout
        ? normalizeLayout({ ...node.layout, sizing: node.sizing ?? node.layout.sizing })
        : null,
      item: normalizeItem({ ...(node.item || {}), parentId, order }),
      label: node.label || null,
      preset: parentId ? null : id,
    });
    (node.children || []).forEach((child, i) => walk(child, specId, i, px, py));
  };
  walk(root, null, 0, x, y);
  return specs;
}
