// Document Builder layout engine: stacks, flex (grow / shrink / wrap /
// justify / align), grid (fr tracks, spans, auto fit), overlay, hug sizing,
// nested containers, re-parenting rules and the preset library.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const load = (file) =>
  import(pathToFileURL(path.resolve(__dirname, '../src/features/document/model/', file)).href);

(async () => {
  const L = await load('layout.js');
  const P = await load('presets.js');
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
  const k = 1; // 1 canvas unit per mm keeps the numbers readable
  const kid = (id, width, height, item = {}) => ({
    id,
    width,
    height,
    item: L.normalizeItem(item),
  });
  const box = { x: 0, y: 0, width: 100, height: 50 };
  const layout = (l) =>
    L.normalizeLayout({ padding: { top: 0, right: 0, bottom: 0, left: 0 }, gap: 0, ...l });

  // Horizontal stack, gap, padding.
  let r = L.computeLayout(
    box,
    layout({ mode: 'horizontal', gap: 5, padding: { top: 2, right: 2, bottom: 2, left: 2 } }),
    [kid('a', 20, 10), kid('b', 30, 10)],
    k,
  ).rects;
  check(
    'horizontal stack places children left to right with gap and padding',
    r.get('a').x === 2 && r.get('b').x === 27 && r.get('a').y === 2,
  );
  // Fill shares remaining space; grow weights.
  r = L.computeLayout(
    box,
    layout({ mode: 'horizontal' }),
    [
      kid('a', 20, 10),
      kid('b', 0, 10, { sizing: { width: 'fill' } }),
      kid('c', 0, 10, { sizing: { width: 'fill' }, grow: 3 }),
    ],
    k,
  ).rects;
  check(
    'fill children share free space by grow weight',
    near(r.get('b').width, 20) && near(r.get('c').width, 60) && near(r.get('c').x, 40),
  );
  // Shrink when too big.
  r = L.computeLayout(
    box,
    layout({ mode: 'horizontal' }),
    [kid('a', 80, 10), kid('b', 80, 10)],
    k,
  ).rects;
  check('children shrink to fit', near(r.get('a').width, 50) && near(r.get('b').x, 50));
  // Justify and align.
  r = L.computeLayout(
    box,
    layout({ mode: 'horizontal', justify: 'space-between', align: 'center' }),
    [kid('a', 10, 10), kid('b', 10, 20), kid('c', 10, 10)],
    k,
  ).rects;
  check(
    'space-between and align centre',
    r.get('a').x === 0 && r.get('c').x === 90 && r.get('b').x === 45 && r.get('a').y === 20,
  );
  r = L.computeLayout(
    box,
    layout({ mode: 'horizontal', justify: 'end', align: 'stretch' }),
    [kid('a', 10, 10, { sizing: { width: 'fixed', height: 'hug' } })],
    k,
  ).rects;
  check('justify end and stretch', r.get('a').x === 90 && r.get('a').height === 50);
  r = L.computeLayout(
    box,
    layout({ mode: 'horizontal', align: 'stretch' }),
    [kid('a', 10, 10, { sizing: { width: 'fixed', height: 'fixed' } })],
    k,
  ).rects;
  check('fixed size is not stretched', r.get('a').height === 10);
  // Vertical with reverse.
  r = L.computeLayout(
    box,
    layout({ mode: 'vertical', reverse: true }),
    [kid('a', 10, 10), kid('b', 10, 15)],
    k,
  ).rects;
  check('reverse direction', r.get('b').y === 0 && r.get('a').y === 15);
  // Wrap.
  r = L.computeLayout(
    box,
    layout({ mode: 'flex', direction: 'row', wrap: true, gap: 4 }),
    [kid('a', 40, 10), kid('b', 40, 10), kid('c', 40, 10)],
    k,
  ).rects;
  check(
    'flex wrap starts a new line',
    r.get('c').x === 0 && r.get('c').y === 14 && r.get('b').x === 44,
  );
  r = L.computeLayout(
    box,
    layout({ mode: 'flow', gap: 2 }),
    [kid('a', 60, 8), kid('b', 60, 8)],
    k,
  ).rects;
  check('flow wraps inline content', r.get('b').y === 10);
  // Percent, min/max.
  r = L.computeLayout(
    box,
    layout({ mode: 'horizontal' }),
    [
      kid('a', 0, 10, { sizing: { width: 'percent' }, percentWidth: 25 }),
      kid('b', 0, 10, { sizing: { width: 'fill' }, maxWidth: 30 }),
    ],
    k,
  ).rects;
  check('percent size and max width', r.get('a').width === 25 && r.get('b').width === 30);
  // Margin.
  r = L.computeLayout(
    box,
    layout({ mode: 'vertical' }),
    [kid('a', 10, 10, { margin: { top: 3, left: 4 } }), kid('b', 10, 10)],
    k,
  ).rects;
  check('item margins', r.get('a').y === 3 && r.get('a').x === 4 && r.get('b').y === 13);
  // Grid.
  r = L.computeLayout(
    { x: 0, y: 0, width: 100, height: 60 },
    layout({ mode: 'grid', columns: 2, rows: 2, gap: 10 }),
    [
      kid('a', 1, 1, { sizing: { width: 'fill', height: 'fill' } }),
      kid('b', 1, 1, { sizing: { width: 'fill', height: 'fill' } }),
      kid('c', 1, 1, { sizing: { width: 'fill', height: 'fill' } }),
    ],
    k,
  ).rects;
  check(
    'grid cells with gap',
    r.get('a').width === 45 &&
      r.get('b').x === 55 &&
      r.get('c').y === 35 &&
      r.get('c').height === 25,
  );
  r = L.computeLayout(
    { x: 0, y: 0, width: 100, height: 60 },
    layout({ mode: 'grid', columns: 3, rows: 2, columnSizes: [1, 2, 1] }),
    [
      kid('a', 1, 1, { sizing: { width: 'fill', height: 'fill' }, colSpan: 2, rowSpan: 2 }),
      kid('b', 1, 1, { sizing: { width: 'fill', height: 'fill' } }),
      kid('c', 1, 1, { sizing: { width: 'fill', height: 'fill' } }),
    ],
    k,
  ).rects;
  check(
    'grid fr tracks and merged cells (spans)',
    r.get('a').width === 75 &&
      r.get('a').height === 60 &&
      r.get('b').x === 75 &&
      r.get('c').y === 30 &&
      r.get('c').x === 75,
  );
  r = L.computeLayout(
    { x: 0, y: 0, width: 100, height: 30 },
    layout({ mode: 'grid', autoFill: true, minColumnWidth: 30 }),
    [kid('a', 1, 1, { sizing: { width: 'fill', height: 'fill' } })],
    k,
  ).rects;
  check('auto fill makes as many columns as fit', near(r.get('a').width, 100 / 3));
  r = L.computeLayout(
    { x: 0, y: 0, width: 100, height: 30 },
    layout({ mode: 'grid', autoFit: true, minColumnWidth: 30 }),
    [kid('a', 1, 1, { sizing: { width: 'fill', height: 'fill' } })],
    k,
  ).rects;
  check('auto fit collapses empty columns', r.get('a').width === 100);
  r = L.computeLayout(
    { x: 0, y: 0, width: 100, height: 60 },
    layout({ mode: 'grid', columns: 2, rows: 2, autoFlow: 'column' }),
    [
      kid('a', 1, 1, { sizing: { width: 'fill', height: 'fill' } }),
      kid('b', 1, 1, { sizing: { width: 'fill', height: 'fill' } }),
    ],
    k,
  ).rects;
  check('grid auto flow by column', r.get('b').x === 0 && r.get('b').y === 30);
  // Overlay.
  r = L.computeLayout(
    box,
    layout({ mode: 'overlay', align: 'center', justify: 'center' }),
    [kid('a', 1, 1, { sizing: { width: 'fill', height: 'fill' } }), kid('b', 20, 10)],
    k,
  ).rects;
  check(
    'overlay stacks children in the same place',
    r.get('a').width === 100 && r.get('b').x === 40 && r.get('b').y === 20,
  );
  // Hug.
  const hug = L.computeLayout(
    box,
    layout({ mode: 'vertical', gap: 5, padding: { top: 2, right: 2, bottom: 2, left: 2 } }),
    [kid('a', 20, 10), kid('b', 30, 15)],
    k,
  ).content;
  check('hug content size includes gaps and padding', hug.width === 34 && hug.height === 34);
  // Absolute does not move anything.
  check(
    'absolute containers do not move children',
    L.computeLayout(box, layout({ mode: 'absolute' }), [kid('a', 10, 10)], k).rects.size === 0,
  );

  // ── Element trees ──
  const el = (id, x, y, w, h, extra = {}) => ({
    id,
    type: 'rectangle',
    x,
    y,
    width: w,
    height: h,
    angle: 0,
    version: 1,
    isDeleted: false,
    frameId: 'pg',
    groupIds: [],
    ...extra,
  });
  const container = (id, x, y, w, h, l, parentId = null, order = 0) =>
    el(id, x, y, w, h, {
      customData: {
        inkdesk: {
          layout: { padding: { top: 0, right: 0, bottom: 0, left: 0 }, gap: 0, ...l },
          item: { parentId, order },
        },
      },
    });
  const child = (id, x, y, w, h, parentId, order, item = {}) =>
    el(id, x, y, w, h, { customData: { inkdesk: { item: { parentId, order, ...item } } } });
  let els = [
    container('outer', 0, 0, 100, 100, { mode: 'vertical' }),
    container(
      'inner',
      500,
      500,
      50,
      50,
      { mode: 'horizontal', sizing: { height: 'hug' } },
      'outer',
      1,
    ),
    child('top', 0, 0, 30, 20, 'outer', 0),
    child('x1', 0, 0, 10, 12, 'inner', 0),
    child('x2', 0, 0, 15, 8, 'inner', 1),
  ];
  els = L.applyLayouts(els, 1);
  const at = (id) => els.find((e) => e.id === id);
  check(
    'nested containers are laid out top-down',
    at('inner').y === 20 && at('x1').y === 20 && at('x2').x === 10,
  );
  check('hug containers size to their content first', at('inner').height === 12);
  check('applyLayouts is stable (second pass changes nothing)', L.applyLayouts(els, 1) === els);
  // Absolute container moved by its parent carries its children.
  els = [
    container('outer', 0, 0, 100, 100, { mode: 'vertical' }),
    child('first', 0, 0, 10, 30, 'outer', 0),
    container('abs', 0, 200, 50, 50, { mode: 'absolute' }, 'outer', 1),
    child('free', 10, 210, 5, 5, 'abs', 0),
  ];
  els = L.applyLayouts(els, 1);
  check(
    'children of an absolute container keep their place inside it',
    at('abs').y === 30 && at('free').y === 40 && at('free').x === 10,
  );
  // Cycles and drop targets.
  check(
    'a container cannot go inside its own descendant',
    L.wouldCycle(els, 'outer', 'abs') && !L.wouldCycle(els, 'free', 'outer'),
  );
  const target = L.containerAt(els, { x: 20, y: 50 }, { frameId: 'pg', exclude: new Set() });
  check('drop target is the deepest container under the point', target.id === 'abs');
  check(
    'dragged elements are not their own drop target',
    L.containerAt(els, { x: 20, y: 50 }, { frameId: 'pg', exclude: new Set(['abs', 'free']) })
      .id === 'outer',
  );
  // Reorder by position (drop into a stack).
  els = [
    container('s', 0, 0, 100, 100, { mode: 'vertical' }),
    child('a', 0, 0, 10, 10, 's', 0),
    child('b', 0, 10, 10, 10, 's', 1),
    child('c', 0, 5, 10, 2, 's', 2),
  ];
  els = L.reorderByPosition(els, 's');
  check(
    'dropping into a stack orders children by position',
    ['a', 'c', 'b'].every((id, i) => L.itemOf(els.find((e) => e.id === id)).order === i),
  );
  // Switching modes keeps children.
  els = els.map((e) =>
    e.id === 's'
      ? {
          ...e,
          customData: {
            inkdesk: { ...e.customData.inkdesk, layout: { mode: 'grid', columns: 2 } },
          },
        }
      : e,
  );
  els = L.applyLayouts(els, 1);
  check('changing the layout mode keeps all children', L.childrenIndex(els).get('s').length === 3);

  // ── Presets ──
  const ids = P.presetIds();
  check(
    'the library has basic, page, column, grid and composite presets',
    P.PRESET_CATEGORIES.every((c) => P.presetIds(c).length > 0) && ids.length >= 50,
  );
  let all = true;
  for (const id of ids) {
    const specs = P.buildPreset(id, {
      x: 0,
      y: 0,
      k: 1,
      area: {
        content: { x: 15, y: 15, width: 180, height: 267 },
        full: { x: 0, y: 0, width: 210, height: 297 },
      },
    });
    const root = specs[0];
    if (!specs.length || root.item.parentId !== null) all = false;
    for (const s of specs.slice(1)) if (!specs.some((p) => p.id === s.item.parentId)) all = false;
  }
  check('every preset builds a connected tree', all);
  const cols = P.buildPreset('col30_70', { x: 0, y: 0, k: 1 });
  check(
    'column presets come from one grid configuration',
    cols[0].layout.mode === 'grid' &&
      JSON.stringify(cols[0].layout.columnSizes) === '[3,7]' &&
      cols.length === 3,
  );
  const hbf = P.buildPreset('headerBodyFooter', {
    x: 0,
    y: 0,
    k: 1,
    area: { content: { x: 15, y: 15, width: 180, height: 267 } },
  });
  check(
    'page presets fill the content area',
    hbf[0].x === 15 && hbf[0].height === 267 && hbf.length === 4,
  );

  console.log(`\n${checks.length} document layout checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
