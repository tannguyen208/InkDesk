// Document Builder model: units and paper sizes, coordinate conversion,
// nested transforms, grid geometry, snapping, page operations (order,
// arrangement, duplicate, delete), transforms and serialization.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const load = (file) =>
  import(pathToFileURL(path.resolve(__dirname, '../src/features/document/model/', file)).href);

(async () => {
  const units = await load('units.js');
  const coords = await load('coords.js');
  const schema = await load('schema.js');
  const grid = await load('grid.js');
  const snap = await load('snap.js');
  const ops = await load('pageOps.js');
  const guides = await load('guides.js');
  const tf = await load('transform.js');
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
  const K = units.PX_PER_MM;
  // Minimal frame factory (the editor uses the drawing SDK's).
  const makeFrame = ({ id, x, y, width, height, name }) => ({
    id,
    type: 'frame',
    x,
    y,
    width,
    height,
    name,
    angle: 0,
    version: 1,
    isDeleted: false,
    frameId: null,
    groupIds: [],
    customData: undefined,
  });
  const rect = (id, x, y, w, h, frameId = null, extra = {}) => ({
    id,
    type: 'rectangle',
    x,
    y,
    width: w,
    height: h,
    angle: 0,
    version: 1,
    isDeleted: false,
    frameId,
    groupIds: [],
    ...extra,
  });

  // ── Units and paper ──
  check(
    'A4 portrait is 210 × 297 mm',
    JSON.stringify(units.paperDimensions('A4')) === JSON.stringify({ widthMm: 210, heightMm: 297 }),
  );
  check('A4 landscape is 297 × 210 mm', units.paperDimensions('A4', 'landscape').widthMm === 297);
  check(
    'B5 and US Legal sizes',
    units.paperDimensions('B5').widthMm === 176 &&
      units.paperDimensions('Legal').heightMm === 355.6,
  );
  check(
    '1 inch = 25.4 mm = 72 pt = 96 px',
    near(units.toMm(1, 'in'), 25.4) &&
      near(units.fromMm(25.4, 'pt'), 72) &&
      near(units.fromMm(25.4, 'px'), 96),
  );
  check('cm conversion', near(units.toMm(2.5, 'cm'), 25));
  check('A4 frame width in canvas units', near(210 * K, 793.7007874, 1e-6));
  check(
    'detectPaper recognises A3 landscape',
    JSON.stringify(units.detectPaper(420, 297)) ===
      JSON.stringify({ paperSize: 'A3', orientation: 'landscape' }),
  );
  check('detectPaper reports custom sizes', units.detectPaper(100, 100).paperSize === 'custom');
  check(
    'formatLength keeps 0.01 mm precision',
    units.formatLength(12.345, 'mm') === '12.35' && units.formatLength(0.004, 'mm') === '0',
  );
  check('round removes float noise', units.round(0.1 + 0.2, 2) === 0.3);

  // ── Coordinates ──
  const view = { scrollX: 120, scrollY: -40, zoom: 1.75, offsetLeft: 300, offsetTop: 64 };
  const canvasPoint = { x: 431.5, y: 902.25 };
  const screen = coords.canvasToViewport(canvasPoint, view);
  const back = coords.screenToCanvas(
    { x: screen.x + view.offsetLeft, y: screen.y + view.offsetTop },
    view,
  );
  check('screen ⇄ canvas round trip', near(back.x, canvasPoint.x) && near(back.y, canvasPoint.y));
  const page = { x: 50, y: -200, widthMm: 210, heightMm: 297 };
  const local = coords.canvasToPage(coords.pageToCanvas({ x: 105, y: 148.5 }, page), page);
  check('canvas ⇄ page round trip', near(local.x, 105) && near(local.y, 148.5));
  check(
    'page origin is the top-left corner',
    coords.canvasToPage({ x: 50, y: -200 }, page).x === 0,
  );
  const pdf = coords.pageToPdf({ x: 0, y: 0 }, page);
  check('page top-left is PDF (0, 842)', near(pdf.x, 0) && near(pdf.y, 841.8897638, 1e-6));
  const pdfBack = coords.pdfToPage(coords.pageToPdf({ x: 12.34, y: 56.78 }, page), page);
  check('page ⇄ PDF round trip', near(pdfBack.x, 12.34) && near(pdfBack.y, 56.78));
  // Zoom and pan change only the viewport mapping, not page geometry.
  const zoomed = { ...view, zoom: 0.33, scrollX: 999 };
  const a = coords.canvasToPage(coords.screenToCanvas({ x: 700, y: 500 }, view), page);
  const sameCanvas = coords.screenToCanvas({ x: 700, y: 500 }, view);
  const viaZoomed = coords.screenToCanvas(
    {
      ...coords.canvasToViewport(sameCanvas, zoomed),
      x: coords.canvasToViewport(sameCanvas, zoomed).x + zoomed.offsetLeft,
      y: coords.canvasToViewport(sameCanvas, zoomed).y + zoomed.offsetTop,
    },
    zoomed,
  );
  const b = coords.canvasToPage(viaZoomed, page);
  check('zoom and pan do not change page coordinates of a point', near(a.x, b.x) && near(a.y, b.y));
  const m = coords.canvasToViewportMatrix(view);
  const viaMatrix = coords.apply(m, canvasPoint);
  check(
    'viewport matrix matches the direct conversion',
    near(viaMatrix.x, screen.x) && near(viaMatrix.y, screen.y),
  );
  check(
    'matrix inverse',
    (() => {
      const p = coords.apply(coords.invert(m), viaMatrix);
      return near(p.x, canvasPoint.x) && near(p.y, canvasPoint.y);
    })(),
  );

  // ── Nested transforms ──
  const outer = { x: 20, y: 30, width: 100, height: 60, rotation: Math.PI / 2 };
  const inner = { x: 10, y: 10, width: 40, height: 20, rotation: 0 };
  const p0 = coords.localToRoot({ x: 0, y: 0 }, [outer, inner]);
  // Outer rotated 90° about its centre (70, 60): local (10, 10) → parent (100, 30) → rotated.
  const cx = 70,
    cy = 60;
  const lx = 30,
    ly = 40; // inner origin in outer-unrotated parent space
  const expected = { x: cx - (ly - cy), y: cy + (lx - cx) };
  check(
    'nested rotated container maps local origin correctly',
    near(p0.x, expected.x) && near(p0.y, expected.y),
  );
  const r = coords.rootToLocal(p0, [outer, inner]);
  check('nested transform round trip', near(r.x, 0) && near(r.y, 0));
  const moved = coords.reparent(inner, [outer], []);
  const before = coords.localToRoot({ x: 5, y: 5 }, [outer, inner]);
  const after = coords.localToRoot({ x: 5, y: 5 }, [moved]);
  check(
    're-parenting keeps the global position and rotation',
    near(before.x, after.x) && near(before.y, after.y) && near(moved.rotation, Math.PI / 2),
  );
  const rb = coords.rotatedBounds({ x: 0, y: 0, width: 10, height: 20, rotation: Math.PI / 2 });
  check(
    'rotated bounds',
    near(rb.minX, -5) && near(rb.maxX, 15) && near(rb.minY, 5) && near(rb.maxY, 15),
  );

  // ── Schema and serialization ──
  const view0 = schema.normalizeView(undefined);
  check(
    'default view: grid, rulers, snapping on, mm',
    view0.grid && view0.rulers && view0.snap && view0.unit === 'mm',
  );
  const g0 = schema.normalizeGrid(undefined);
  check(
    'default grid matches the spec',
    g0.visible &&
      g0.type === 'square' &&
      g0.spacingX === 5 &&
      g0.spacingY === 5 &&
      g0.majorInterval === 5 &&
      g0.offsetX === 0 &&
      g0.snapEnabled &&
      g0.opacity === 0.2,
  );
  check(
    'default margins are 15 mm',
    JSON.stringify(schema.normalizeMargin()) ===
      JSON.stringify({ top: 15, right: 15, bottom: 15, left: 15 }),
  );
  check(
    'invalid grid values are repaired',
    schema.normalizeGrid({ spacingX: -3, type: 'bogus', opacity: 9 }).spacingX === 5 &&
      schema.normalizeGrid({ type: 'bogus' }).type === 'square' &&
      schema.normalizeGrid({ opacity: 9 }).opacity === 1,
  );
  assert.throws(() => schema.normalizeDocumentSettings({ version: 99 }), /newer InkDesk/);
  check('newer document versions are refused', true);
  let { elements, id: p1 } = ops.addPage([], { makeFrame, name: 'Cover' });
  const firstPage = schema.pagesOf(elements)[0];
  check(
    'new page is A4 portrait 210 × 297 mm',
    firstPage.paperSize === 'A4' &&
      near(firstPage.widthMm, 210) &&
      near(firstPage.heightMm, 297) &&
      firstPage.name === 'Cover',
  );
  const record = schema.createDocumentRecord({
    id: 'mn-test01',
    title: 'Guide',
    user: 'u',
    elements,
  });
  const json = JSON.parse(JSON.stringify(record));
  const restored = schema.normalizeDocumentRecord(json);
  check(
    'a document survives save and load',
    restored.kind === 'document' &&
      restored.chapters.length === 0 &&
      schema.pagesOf(restored.scene.elements)[0].id === p1 &&
      JSON.stringify(restored.document.view) === JSON.stringify(view0),
  );
  assert.throws(() => schema.normalizeDocumentRecord({ chapters: [] }), /Not a Document Builder/);
  check('manuals are not opened as builder documents', true);

  // ── Page operations ──
  ({ elements } = ops.addPage(elements, {
    makeFrame,
    settings: { paperSize: 'A3', orientation: 'landscape' },
  }));
  let p3;
  ({ elements, id: p3 } = ops.addPage(elements, { makeFrame, index: 0, name: 'Inserted' }));
  let pages = schema.pagesOf(elements);
  check('insert before puts the page first', pages[0].id === p3 && pages[1].id === p1);
  check(
    'pages keep independent sizes and orientations',
    pages[2].paperSize === 'A3' &&
      pages[2].orientation === 'landscape' &&
      near(pages[2].widthMm, 420),
  );
  elements = ops.reorderPage(elements, p3, 2);
  pages = schema.pagesOf(elements);
  check(
    'reordering changes document order',
    pages.map((p) => p.id).indexOf(p3) === 2 && pages[0].id === p1,
  );
  const positionsBefore = pages.map((p) => [p.x, p.y].join());
  check(
    'reordering does not move pages on the canvas',
    JSON.stringify(schema.pagesOf(elements).map((p) => [p.x, p.y].join())) ===
      JSON.stringify(positionsBefore),
  );
  // Content on page 1 keeps its page-local position when the page moves.
  elements = [
    ...elements,
    rect('r1', firstPage.x + 10 * K, firstPage.y + 20 * K, 30 * K, 15 * K, p1),
  ];
  elements = ops.movePage(elements, p1, 500, 700);
  const frame1 = elements.find((e) => e.id === p1);
  const r1 = elements.find((e) => e.id === 'r1');
  check(
    'moving a page keeps child page coordinates',
    near((r1.x - frame1.x) / K, 10) && near((r1.y - frame1.y) / K, 20),
  );
  check('changed elements get a new version', r1.version === 2);
  elements = ops.arrangePages(elements, { arrangement: 'vertical', pageGap: 20, gridColumns: 3 });
  pages = schema.pagesOf(elements);
  const overlaps = (a, b) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  check(
    'vertical arrangement leaves no overlapping pages',
    pages.every((pa, i) => pages.every((pb, j) => i === j || !overlaps(pa, pb))),
  );
  check(
    'vertical arrangement follows document order',
    pages[1].y > pages[0].y && pages[2].y > pages[1].y,
  );
  const gridArranged = schema.pagesOf(
    ops.arrangePages(elements, { arrangement: 'grid', pageGap: 10, gridColumns: 2 }),
  );
  check(
    'grid arrangement places two per row',
    near(gridArranged[0].y, gridArranged[1].y) && gridArranged[2].y > gridArranged[0].y,
  );
  elements = ops.updatePage(elements, p1, { orientation: 'landscape' });
  let page1 = schema.pagesOf(elements).find((p) => p.id === p1);
  check(
    'orientation switch swaps page size',
    near(page1.widthMm, 297) && near(page1.heightMm, 210) && page1.orientation === 'landscape',
  );
  elements = ops.updatePage(elements, p1, { widthMm: 150, heightMm: 150 });
  page1 = schema.pagesOf(elements).find((p) => p.id === p1);
  check('custom page size', page1.paperSize === 'custom' && near(page1.widthMm, 150));
  elements = ops.updatePage(elements, p1, {
    paperSize: 'Letter',
    orientation: 'portrait',
    margin: { top: 10, right: 12, bottom: 10, left: 12 },
  });
  page1 = schema.pagesOf(elements).find((p) => p.id === p1);
  check(
    'paper size, margins stored on the page',
    page1.paperSize === 'Letter' && near(page1.widthMm, 215.9) && page1.margin.right === 12,
  );
  let copyId;
  ({ elements, id: copyId } = ops.duplicatePage(elements, p1));
  pages = schema.pagesOf(elements);
  const copyChildren = ops.pageChildren(elements, copyId);
  check(
    'duplicate page follows the original and copies content with new ids',
    pages[pages.findIndex((p) => p.id === p1) + 1].id === copyId &&
      copyChildren.length === 1 &&
      copyChildren[0].id !== 'r1',
  );
  const copyFrame = elements.find((e) => e.id === copyId);
  check(
    'duplicate keeps page-local positions',
    near((copyChildren[0].x - copyFrame.x) / K, 10) &&
      near((copyChildren[0].y - copyFrame.y) / K, 20),
  );
  elements = ops.deletePage(elements, copyId);
  check(
    'deleting a page deletes its content',
    schema.pagesOf(elements).every((p) => p.id !== copyId) &&
      elements.find((e) => e.id === copyChildren[0].id).isDeleted,
  );
  check(
    'order is compact after delete',
    schema
      .pagesOf(elements)
      .map((p) => p.order)
      .join() === '0,1,2',
  );
  check(
    'pageAt finds the page under a point',
    ops.pageAt(schema.pagesOf(elements), { x: page1.x + 1, y: page1.y + 1 }).id === p1,
  );

  // ── Guides ──
  let gs = guides.addGuide([], 'x', 105);
  gs = guides.addGuide(gs, 'y', 50);
  gs = guides.duplicateGuide(gs, gs[0].id, 10);
  check('guides: add and duplicate', gs.length === 3 && gs[2].position === 115);
  gs = guides.setGuideLocked(gs, gs[1].id, true);
  gs = guides.moveGuide(gs, gs[1].id, 80);
  check('locked guides do not move', gs[1].position === 50);
  gs = guides.clearGuides(gs);
  check('clear removes unlocked guides only', gs.length === 1 && gs[0].locked);
  elements = ops.updatePage(elements, p1, { guides: guides.addGuide([], 'x', 33.3) });
  check(
    'guides are stored with the page',
    schema.pagesOf(elements).find((p) => p.id === p1).guides[0].position === 33.3,
  );

  // ── Grid ──
  const a4 = {
    widthMm: 210,
    heightMm: 297,
    margin: schema.normalizeMargin(),
    grid: schema.normalizeGrid(),
    guides: [],
  };
  check(
    'nearest square grid line',
    grid.nearestGridLine(a4, 'x', 12.4) === 10 && grid.nearestGridLine(a4, 'y', 13) === 15,
  );
  const offsetGrid = { ...a4, grid: schema.normalizeGrid({ offsetX: 1, spacingX: 2.5 }) };
  check('grid offset and spacing', near(grid.nearestGridLine(offsetGrid, 'x', 4.9), 6));
  const columns = { ...a4, grid: schema.normalizeGrid({ type: 'column', columns: 2, gutter: 10 }) };
  check(
    'column grid edges inside margins',
    JSON.stringify(grid.gridAxis(columns, 'x').lines) === JSON.stringify([15, 100, 110, 195]) &&
      grid.gridAxis(columns, 'y') === null,
  );
  const baseline = { ...a4, grid: schema.normalizeGrid({ type: 'baseline', spacingY: 4 }) };
  check(
    'baseline grid is horizontal only',
    grid.gridAxis(baseline, 'x') === null && grid.nearestGridLine(baseline, 'y', 16) === 15,
  );
  check(
    'subdivisions refine the snap step',
    grid.nearestGridLine({ ...a4, grid: schema.normalizeGrid({ subdivisions: 5 }) }, 'x', 1.2) ===
      1,
  );
  const dense = grid.visibleStep(1, 5, 0.5, 6);
  check('grid density drops when zoomed out', dense.step >= 12 && dense.step * 0.5 >= 6);
  check('grid keeps minor lines when zoomed in', grid.visibleStep(5, 5, 10, 6).step === 5);

  // ── Snapping ──
  const snapAll = { grid: true, guides: true, margins: true, page: true, objects: true };
  const page4 = { ...a4, guides: [{ id: 'g', axis: 'x', position: 101, locked: false }] };
  const t = snap.thresholdMm(6, 1);
  let s = snap.snapMove({ minX: 11.2, minY: 21.1, maxX: 41.2, maxY: 41.1 }, a4, {
    snapTo: snapAll,
    threshold: t,
  });
  check(
    'moving box snaps to the grid',
    near(s.dx, -1.2) && near(s.dy, -1.1, 1e-9) && s.lines.length === 2,
  );
  s = snap.snapMove({ minX: 85.5, minY: 0, maxX: 100.5, maxY: 10 }, page4, {
    snapTo: snapAll,
    threshold: t,
  });
  check('guides win over the grid', near(s.dx, 0.5) && s.lines[0].kind === 'guide');
  s = snap.snapMove({ minX: 14.2, minY: 50.3, maxX: 30.2, maxY: 60.3 }, a4, {
    snapTo: { ...snapAll, grid: false },
    threshold: t,
  });
  check('margins snap when the grid is off', near(s.dx, 0.8) && s.lines[0].kind === 'margin');
  s = snap.snapMove({ minX: 95.1, minY: 0, maxX: 115.1, maxY: 10 }, a4, {
    snapTo: { ...snapAll, grid: false, margins: false },
    threshold: t,
  });
  check('page centre snap', near(s.dx, -0.1));
  s = snap.snapMove({ minX: 11.2, minY: 21.1, maxX: 41.2, maxY: 41.1 }, a4, {
    snapTo: snapAll,
    threshold: snap.thresholdMm(6, 8),
  });
  check('threshold is in screen px: at 800% zoom far lines do not snap', s.dx === 0 && s.dy === 0);
  s = snap.snapMove(
    { minX: 11.2, minY: 21.1, maxX: 41.2, maxY: 41.1 },
    { ...a4, grid: schema.normalizeGrid({ snapEnabled: false }) },
    { snapTo: { ...snapAll, margins: false }, threshold: t },
  );
  check(
    'grid snapping can be off while the grid is visible',
    s.lines.every((l) => l.kind !== 'grid'),
  );
  const rs = snap.snapResize({ minX: 10, minY: 10, maxX: 48.7, maxY: 30 }, { right: true }, a4, {
    snapTo: snapAll,
    threshold: t,
  });
  check('resizing snaps the moving edge only', rs.box.maxX === 50 && rs.box.minX === 10);
  check(
    'restrict to page',
    JSON.stringify(snap.restrictToPage({ minX: -5, minY: 290, maxX: 20, maxY: 300 }, a4)) ===
      JSON.stringify({ dx: 5, dy: -3 }),
  );

  // ── Transforms ──
  const scene = [
    rect('c', 100, 100, 200, 100, 'pg', { boundElements: [{ id: 't', type: 'text' }] }),
    { ...rect('t', 150, 140, 100, 20, 'pg'), type: 'text', containerId: 'c', fontSize: 20 },
    {
      ...rect('l', 0, 0, 100, 50, 'pg'),
      type: 'line',
      points: [
        [0, 0],
        [100, 50],
      ],
    },
    rect('o', 400, 400, 10, 10, 'pg'),
  ];
  let next = tf.moveBy(scene, ['c'], 10, -5);
  check(
    'moving a container moves its bound text',
    next.find((e) => e.id === 't').x === 160 && next.find((e) => e.id === 't').y === 135,
  );
  next = tf.resizeTo(scene, 'c', { x: 100, y: 100, width: 300, height: 100 });
  check('resizing a container re-centres its text', next.find((e) => e.id === 't').x === 200);
  next = tf.resizeTo(scene, 'l', { x: 0, y: 0, width: 50, height: 100 });
  check(
    'resizing a line scales its points',
    JSON.stringify(next.find((e) => e.id === 'l').points) ===
      JSON.stringify([
        [0, 0],
        [50, 100],
      ]),
  );
  next = tf.resizeTo(scene, 't', { x: 150, y: 140, width: 200, height: 60 });
  check('resizing text scales the font uniformly', next.find((e) => e.id === 't').fontSize === 40);
  const box = tf.resizeAboutAnchor(
    { x: 0, y: 0, width: 100, height: 50 },
    'width',
    200,
    1,
    0.5,
    true,
  );
  check(
    'resize about the right-middle anchor with ratio',
    box.x === -100 && box.width === 200 && box.height === 100 && box.y === -25,
  );
  next = tf.rotateTo(scene, ['o'], Math.PI * 2 + 0.5);
  check('rotation is normalised', near(next.find((e) => e.id === 'o').angle, 0.5));
  next = tf.reorder(scene, ['c'], 'front');
  check('bring to front', next[next.length - 1].id === 'c');
  next = tf.reorder(scene, ['o'], 'back');
  check('send to back', next[0].id === 'o' && next[0].index === null);
  next = tf.reorder(scene, ['c'], 'forward');
  check('bring forward by one', next.map((e) => e.id).join() === 't,c,l,o');

  // ── Replacing a screenshot keeps the markers on the picture ──
  const RI = await load('replaceImage.js');
  const shot = [
    { id: 'bg', type: 'rectangle', x: 0, y: 0, width: 400, height: 300, frameId: 'p' },
    {
      id: 'img',
      type: 'image',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      fileId: 'old',
      frameId: 'p',
      crop: { x: 1 },
    },
    // A marker at 3/4 across, 1/2 down; its label is bound to it.
    { id: 'm', type: 'ellipse', x: 290, y: 90, width: 20, height: 20, frameId: 'p' },
    {
      id: 'mt',
      type: 'text',
      x: 295,
      y: 95,
      width: 10,
      height: 10,
      frameId: 'p',
      containerId: 'm',
    },
    // An arrow ending on the picture, a note below it, a marker on another page.
    {
      id: 'a',
      type: 'arrow',
      x: 40,
      y: 40,
      width: 20,
      height: 20,
      points: [
        [0, 0],
        [20, 20],
      ],
      frameId: 'p',
    },
    { id: 'below', type: 'text', x: 0, y: 220, width: 100, height: 20, frameId: 'p' },
    { id: 'other', type: 'ellipse', x: 290, y: 90, width: 20, height: 20, frameId: 'q' },
  ];
  const fitted = RI.fitBox({ x: 0, y: 0, width: 400, height: 200 }, { width: 1000, height: 1000 });
  check(
    'a taller picture fits the old box: top-aligned, centred across',
    near(fitted.width, 200) && near(fitted.height, 200) && near(fitted.x, 100) && fitted.y === 0,
  );
  check(
    'overlays are the items on top of the picture on the same page',
    RI.overlaysOf(shot, shot[1])
      .map((e) => e.id)
      .join() === 'm,a',
  );
  const swapped = RI.replaceImage(shot, 'img', {
    fileId: 'new',
    natural: { width: 1000, height: 1000 },
  });
  const byId = (id) => swapped.elements.find((e) => e.id === id);
  check(
    'the image shows the new file in the fitted box, uncropped',
    byId('img').fileId === 'new' &&
      near(byId('img').width, 200) &&
      byId('img').crop === null &&
      byId('img').status === 'pending' &&
      swapped.moved === 2,
  );
  check(
    'a marker keeps its spot on the picture (3/4 across, 1/2 down) and its size',
    near(byId('m').x + 10, 100 + 0.75 * 200) &&
      near(byId('m').y + 10, 100) &&
      byId('m').width === 20,
  );
  check(
    'bound text moves with its marker',
    near(byId('mt').x - byId('m').x, 5) && near(byId('mt').y - byId('m').y, 5),
  );
  check(
    'items off the picture and on other pages stay put',
    byId('below') === shot[5] && byId('other') === shot[6] && byId('bg') === shot[0],
  );
  const same = RI.replaceImage(shot, 'img', {
    fileId: 'new',
    natural: { width: 800, height: 400 },
  });
  check(
    'a picture of the same shape keeps every marker exactly where it was',
    same.elements.find((e) => e.id === 'm') === shot[2] &&
      same.elements.find((e) => e.id === 'img').width === 400,
  );
  check(
    'an unknown image or missing file changes nothing',
    RI.replaceImage(shot, 'nope', { fileId: 'x', natural: { width: 1, height: 1 } }).elements ===
      shot && RI.replaceImage(shot, 'img', { natural: { width: 1, height: 1 } }).elements === shot,
  );

  console.log(`\n${checks.length} document model checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
