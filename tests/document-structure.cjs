// Document Builder phase 3 model: structure tree and numbering, page
// contexts, variables and dynamic text (page numbers after reordering, TOC,
// figures, index, cross references, fallbacks), master pages (inheritance,
// sync, overrides, reset, detach), page templates, two-page spreads.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const load = (file) =>
  import(pathToFileURL(path.resolve(__dirname, '../src/features/document/model/', file)).href);

(async () => {
  const S = await load('structure.js');
  const V = await load('variables.js');
  const M = await load('masters.js');
  const schema = await load('schema.js');
  const ops = await load('pageOps.js');
  const T = await load('templates.js');
  const units = await load('units.js');
  const K = units.PX_PER_MM;
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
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
  });
  const text = (id, frameId, value, x = 0, y = 0) => ({
    id,
    type: 'text',
    x,
    y,
    width: 10,
    height: 10,
    text: value,
    originalText: value,
    angle: 0,
    version: 1,
    isDeleted: false,
    frameId,
    groupIds: [],
    containerId: null,
  });

  // ── Structure tree ──
  let tree = [];
  const ch1 = { id: 'c1', type: 'chapter', title: 'Getting started', pageId: 'p2', children: [] };
  const ch2 = { id: 'c2', type: 'chapter', title: 'Editing', pageId: 'p4', children: [] };
  tree = S.addChild(tree, null, S.normalizeNode(ch1));
  tree = S.addChild(tree, null, S.normalizeNode(ch2));
  tree = S.addChild(
    tree,
    'c1',
    S.normalizeNode({ id: 's1', type: 'section', title: 'Install', pageId: 'p2' }),
  );
  tree = S.addChild(
    tree,
    'c1',
    S.normalizeNode({ id: 's2', type: 'section', title: 'First run', pageId: 'p3' }),
  );
  tree = S.addChild(
    tree,
    null,
    S.normalizeNode({ id: 'a1', type: 'appendix', title: 'Shortcuts', pageId: 'p4' }),
  );
  let numbers = S.numberNodes(tree);
  check(
    'chapters, sections and appendices are numbered',
    numbers.get('c1').number === '1' &&
      numbers.get('s2').number === '1.2' &&
      numbers.get('c2').number === '2' &&
      numbers.get('a1').number === 'A',
  );
  tree = S.moveNode(tree, 'c2', -1);
  numbers = S.numberNodes(tree);
  check(
    'reordering the tree renumbers it',
    numbers.get('c2').number === '1' &&
      numbers.get('c1').number === '2' &&
      numbers.get('s1').number === '2.1',
  );
  tree = S.moveNode(tree, 'c2', 1);
  tree = S.indentNode(tree, 'c2');
  check(
    'indent makes a node a child of its previous sibling',
    S.findNode(tree, 'c2').parent?.id === 'c1',
  );
  tree = S.outdentNode(tree, 'c2');
  check('outdent moves it back after its parent', tree.map((n) => n.id).join() === 'c1,c2,a1');
  const dup = S.duplicateNode(tree, 'c1');
  check(
    'duplicating a node copies its subtree with new ids',
    dup.length === 4 && dup[1].children.length === 2 && dup[1].id !== 'c1',
  );
  check(
    'drag-and-drop move refuses to move a node into its own subtree',
    S.moveNodeAfter(tree, 'c1', 's1') === tree,
  );
  check('roman numerals for parts', S.roman(4) === 'IV' && S.roman(1994) === 'MCMXCIV');

  // ── Page contexts and dynamic text ──
  const pageIds = ['p1', 'p2', 'p3', 'p4'];
  const ctxs = S.pageContexts(tree, pageIds);
  check(
    'page contexts follow chapters and sections',
    ctxs.get('p1').chapter === undefined &&
      ctxs.get('p2').chapter.title === 'Getting started' &&
      ctxs.get('p3').section.title === 'First run' &&
      ctxs.get('p4').chapter.number === 'A' &&
      !ctxs.get('p4').section,
  );
  const pages = pageIds.map((id) => ({
    id,
    variables: id === 'p3' ? { 'software.version': '9.9' } : {},
    masterId: null,
  }));
  const elements = [
    text('t1', 'p1', '{{page.current}} / {{page.total}}'),
    text('t2', 'p3', 'Ch {{chapter.number}} {{chapter.title}} · {{section.number}}'),
    text('t3', 'p2', 'Figure {{figure.number}}: Install dialog', 0, 50),
    text('t4', 'p3', 'Figure {{figure.number}}: Main window'),
    text('t5', 'p4', '{{list.figures}}'),
    text('t6', 'p4', '{{toc}}'),
    text('t7', 'p2', 'Use the {{term:Toolbar}} and {{term:Canvas}}'),
    text('t8', 'p3', 'The {{term:Toolbar}} again'),
    text('t9', 'p4', '{{index}}'),
    text(
      't10',
      'p2',
      'See {{ref:First run}} · {{missing|n/a}} · {{software.name}} {{software.version}}',
    ),
    text('t11', 'p3', '{{software.version}} {{document.title}} {{date.created}}'),
    text('plain', 'p1', 'Plain text'),
  ];
  const data = {
    structure: tree,
    variables: { 'software.name': 'InkDesk', 'software.version': '1.1' },
  };
  const record = {
    title: 'User guide',
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-30T10:00:00Z',
  };
  let ctx = V.buildContext({ elements, pages, data, record });
  let out = V.resolveTexts(elements, ctx, (t) => ({ width: t.length * 5, height: 10 }));
  const shown = (id) => out.find((e) => e.id === id).text;
  check('page numbers resolve', shown('t1') === '1 / 4');
  check(
    'chapter and section fields resolve per page',
    shown('t2') === 'Ch 1 Getting started · 1.2',
  );
  check(
    'figures are numbered in reading order',
    shown('t3') === 'Figure 1: Install dialog' && shown('t4') === 'Figure 2: Main window',
  );
  check(
    'list of figures lists captions with pages',
    shown('t5').split('\n').length === 2 &&
      shown('t5').includes('Figure 2: Main window') &&
      shown('t5').endsWith('3'),
  );
  check(
    'the TOC reflects the structure with page numbers',
    shown('t6').split('\n')[0].startsWith('1  Getting started') &&
      shown('t6').includes('A  Shortcuts  ·····  4'),
  );
  check(
    'the index lists terms with their pages',
    shown('t9').includes('Canvas  ·····  2') && shown('t9').includes('Toolbar  ·····  2, 3'),
  );
  check(
    'cross references, fallbacks and variables',
    shown('t10') === 'See 1.2 First run (p. 3) · n/a · InkDesk 1.1',
  );
  check(
    'page variables win over document variables; title and dates',
    shown('t11') === '9.9 User guide 2026-11-01',
  );
  check(
    'the template is kept for later',
    out.find((e) => e.id === 't1').customData.inkdesk.template ===
      '{{page.current}} / {{page.total}}',
  );
  check(
    'plain text is left alone',
    out.find((e) => e.id === 'plain') === elements.find((e) => e.id === 'plain'),
  );
  check('free text is re-measured', out.find((e) => e.id === 't1').width === 25);
  // With page geometry, leaders end every line at the page's right margin.
  const linesOf = (id) => geo.find((e) => e.id === id).text.split('\n');
  const wide = (t) => ({
    width: Math.max(...t.split('\n').map((l) => l.length)) * 5,
    height: 10,
  });
  // Pages share x 0 here because the test texts sit at x 0.
  const geoPages = pages.map((p) => ({
    ...p,
    x: 0,
    width: 800,
    margin: { top: 10, right: 20, bottom: 10, left: 10 },
  }));
  const geoCtx = V.buildContext({ elements, pages: geoPages, data, record });
  const geo = V.resolveTexts(elements, geoCtx, wide);
  const tocLines = linesOf('t6');
  const right = 800 - 20 * K;
  check(
    'TOC page numbers line up at the right margin',
    tocLines.length > 2 &&
      tocLines.every(
        (l) => / \.{3,} \d+$/.test(l) && right - l.length * 5 >= 0 && right - l.length * 5 < 5,
      ) &&
      tocLines[0].startsWith('1  Getting started '),
  );
  check(
    'index and figure lists use the same leaders',
    / \.{3,} 2, 3$/.test(linesOf('t9').find((l) => l.startsWith('Toolbar'))) &&
      / \.{3,} 3$/.test(linesOf('t5')[1]),
  );
  check(
    'leaders are recomputed stably (no change on a second pass)',
    V.resolveTexts(geo, geoCtx, wide) === geo,
  );
  check(
    'resolving again changes nothing',
    V.resolveTexts(out, ctx, (t) => ({ width: t.length * 5, height: 10 })) === out,
  );

  // ── Shared variables and the revision history ──
  const usedEls = [
    text('u1', 'p1', '{{support.url|https://example.com}} {{page.current}} {{toc}}'),
    text('u2', 'p2', '{{document.code}} {{support.url}} {{var:my.key|x}} {{revision.date}}'),
  ];
  const used = V.usedVariables(usedEls);
  check(
    'used variables are listed once with their fallback; computed keys are left out',
    used.map((u) => u.key).join() === 'support.url,document.code,my.key' &&
      used[0].fallback === 'https://example.com',
  );
  check(
    'next version bumps the last number',
    V.nextVersion('1.0') === '1.1' &&
      V.nextVersion('2') === '3' &&
      V.nextVersion('v1.9') === 'v1.10' &&
      V.nextVersion('') === '1.0',
  );
  let revData = { ...data, revisions: [] };
  const revEls = [
    text('r1', 'p1', '{{revision.version|1.0}}'),
    text('r2', 'p1', '{{revision.date}}'),
    text('r3', 'p1', '{{revision.note|初版発行}}'),
    text('r4', 'p2', 'Ver. {{document.version}} {{document.releaseDate}}'),
  ];
  const revShown = (d) => {
    const c = V.buildContext({ elements: revEls, pages, data: d, record });
    const r = V.resolveTexts(revEls, c, null);
    return (id) => r.find((e) => e.id === id).text;
  };
  let rs = revShown(revData);
  check(
    'before any release the revision page shows its fallbacks',
    rs('r1') === '1.0' && rs('r3') === '初版発行',
  );
  revData = V.releaseVersion(revData, { version: '1.0', date: '2026-12-01', note: 'First' });
  revData = V.releaseVersion(revData, { version: '1.1', date: '2026-12-05', note: 'Fixes' });
  rs = revShown(revData);
  check(
    'releasing versions fills the revision columns, one line per release',
    rs('r1') === '1.0\n1.1' && rs('r2') === '2026-12-01\n2026-12-05' && rs('r3') === 'First\nFixes',
  );
  check(
    'the latest release sets the version and release date on every page',
    rs('r4') === 'Ver. 1.1 2026-12-05',
  );
  revData = V.releaseVersion(revData, { version: '1.1', date: '2026-12-06', note: 'Fixes 2' });
  check(
    're-releasing a version replaces its row',
    revData.revisions.length === 2 && revData.revisions[1].note === 'Fixes 2',
  );
  check(
    'revisions survive the document data round trip',
    S.normalizeData(JSON.parse(JSON.stringify(revData))).revisions.length === 2 &&
      S.normalizeData({}).revisions.length === 0,
  );
  const revItems = T.templateItems('jpRevision');
  check(
    'the revision page uses the revision columns with one table row per line',
    ['{{revision.version|1.0}}', '{{revision.date}}', '{{revision.note|初版発行}}'].every((t) =>
      revItems.some(
        (it) => it.text === t && Math.abs((it.lineHeight * it.fontSize) / K - 10) < 0.01,
      ),
    ),
  );
  // Reordering pages updates numbers.
  ctx = V.buildContext({
    elements: out,
    pages: [pages[3], pages[0], pages[1], pages[2]],
    data,
    record,
  });
  out = V.resolveTexts(out, ctx, null);
  check('dynamic page numbers update after reordering pages', shown('t1') === '2 / 4');
  // Editing the shown text replaces the template.
  out = out.map((e) => (e.id === 't1' ? { ...e, text: 'Page {{page.current}}' } : e));
  out = V.resolveTexts(out, ctx, null);
  check(
    'editing a dynamic text replaces its template',
    shown('t1') === 'Page 2' &&
      out.find((e) => e.id === 't1').customData.inkdesk.template === 'Page {{page.current}}',
  );
  out = out.map((e) => (e.id === 't1' ? { ...e, text: 'Static now' } : e));
  out = V.resolveTexts(out, ctx, null);
  check(
    'text without fields stops being dynamic',
    shown('t1') === 'Static now' &&
      out.find((e) => e.id === 't1').customData.inkdesk.template === undefined,
  );

  // ── Document data element ──
  const dataEl = () => ({
    id: S.DATA_ID,
    type: 'rectangle',
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    version: 1,
    isDeleted: false,
    locked: true,
  });
  let scene = S.setDocumentData([], { structure: tree, variables: { a: 'b' } }, dataEl);
  check(
    'structure and variables are stored in the scene',
    S.documentData(scene).structure.length === 3 && S.documentData(scene).variables.a === 'b',
  );
  scene = S.setDocumentData(scene, { ...S.documentData(scene), variables: {} }, dataEl);
  check(
    'updating the data keeps one data element',
    scene.filter((e) => e.id === S.DATA_ID).length === 1 &&
      Object.keys(S.documentData(scene).variables).length === 0,
  );

  // ── Master pages ──
  let els = [];
  let master, page1, page2;
  ({ elements: els, id: page1 } = ops.addPage(els, { makeFrame, name: 'P1' }));
  ({ elements: els, id: page2 } = ops.addPage(els, { makeFrame, name: 'P2' }));
  master = 'master-1';
  els = [
    ...els,
    {
      ...makeFrame({ id: master, x: -1000, y: 0, width: 210 * K, height: 297 * K, name: 'Master' }),
      customData: {
        inkdesk: {
          page: schema.normalizePageSettings({
            master: { type: 'content' },
            margin: { top: 20, right: 20, bottom: 20, left: 20 },
            guides: [{ axis: 'x', position: 105 }],
          }),
        },
      },
    },
  ];
  check(
    'master pages are not document pages',
    schema.pagesOf(els).length === 2 && schema.mastersOf(els).length === 1,
  );
  const footerText = {
    ...text('mt', master, '{{page.current}}', -1000 + 100 * K, 280 * K),
    version: 3,
  };
  els = [
    ...els,
    footerText,
    {
      id: 'mr',
      type: 'rectangle',
      x: -1000,
      y: 0,
      width: 50,
      height: 20,
      angle: 0,
      version: 1,
      isDeleted: false,
      frameId: master,
      groupIds: [],
    },
  ];
  els = M.assignMaster(els, M.masterTargets(schema.pagesOf(els), 'all'), master);
  els = M.syncMasters(els);
  const instances = (pid) =>
    els.filter((e) => !e.isDeleted && e.frameId === pid && e.customData?.inkdesk?.inherited);
  check(
    'linked pages inherit the master content',
    instances(page1).length === 2 && instances(page2).length === 2,
  );
  const p1 = schema.pagesOf(els)[0];
  const inst = instances(page1).find((e) => e.customData.inkdesk.inherited.sourceId === 'mt');
  check(
    'instances sit at the same page-local place and are locked',
    Math.abs(inst.x - p1.x - 100 * K) < 1e-6 && inst.locked,
  );
  check(
    'pages inherit master margins and guides',
    p1.margin.top === 20 && p1.allGuides.some((g) => g.inherited && g.position === 105),
  );
  check('sync is stable', M.syncMasters(els) === els);
  // Edit the master: instances follow.
  els = els.map((e) => (e.id === 'mr' ? { ...e, width: 80, version: 2 } : e));
  els = M.syncMasters(els);
  check(
    'editing a master page updates linked pages',
    instances(page2).find((e) => e.customData.inkdesk.inherited.sourceId === 'mr').width === 80,
  );
  // Local override survives master edits; reset brings it back.
  const instRect = instances(page1).find((e) => e.customData.inkdesk.inherited.sourceId === 'mr');
  els = M.overrideElements(els, [instRect.id]);
  els = els.map((e) => (e.id === instRect.id ? { ...e, width: 33, version: e.version + 1 } : e));
  els = els.map((e) => (e.id === 'mr' ? { ...e, width: 90, version: 3 } : e));
  els = M.syncMasters(els);
  check(
    'local overrides are kept when the master changes',
    els.find((e) => e.id === instRect.id).width === 33 &&
      instances(page2).find((e) => e.customData.inkdesk.inherited.sourceId === 'mr').width === 90,
  );
  els = M.syncMasters(M.resetOverrides(els, page1));
  check(
    'reset overrides restores the master version',
    instances(page1).find((e) => e.customData.inkdesk.inherited.sourceId === 'mr').width === 90,
  );
  // Master page numbers resolve per page.
  ctx = V.buildContext({
    elements: els,
    pages: schema.pagesOf(els),
    masters: new Map(schema.mastersOf(els).map((m) => [m.id, m])),
    data: { structure: [], variables: {} },
    record,
  });
  const resolved = V.resolveTexts(els, ctx, null);
  const nums = schema
    .pagesOf(els)
    .map((p) => resolved.find((e) => !e.isDeleted && e.frameId === p.id && e.type === 'text').text);
  check('an inherited page number shows each page its own number', nums.join() === '1,2');
  check(
    'the master shows the field itself',
    resolved.find((e) => e.id === 'mt').text === '{{page.current}}',
  );
  // Detach.
  els = M.detachPage(els, page2);
  els = M.syncMasters(els);
  check(
    'detaching keeps the content as ordinary elements',
    instances(page2).length === 0 &&
      els.filter((e) => !e.isDeleted && e.frameId === page2).length === 2 &&
      schema.pagesOf(els)[1].masterId === null,
  );
  // Deleting the master content removes it from linked pages.
  els = els.map((e) => (e.id === 'mr' ? { ...e, isDeleted: true } : e));
  els = M.syncMasters(els);
  check('content removed from the master leaves linked pages', instances(page1).length === 1);
  check(
    'odd / even / range targets',
    M.masterTargets([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 'odd').join() === 'a,c' &&
      M.masterTargets([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 'even').join() === 'b' &&
      M.masterTargets([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 'range', {
        from: 2,
        to: 3,
      }).join() === 'b,c',
  );

  // ── Templates and spreads ──
  check(
    'every page template is defined',
    T.TEMPLATE_IDS.length >= 17 &&
      ['cover', 'backCover', 'toc', 'chapterCover', 'revisionHistory', 'copyright', 'custom'].every(
        (id) => T.PAGE_TEMPLATES[id],
      ),
  );
  const landscape = T.templateItems('cover', 297, 210);
  check(
    'templates scale to the page size',
    landscape[0].w === 297 && Math.abs(landscape[0].h - (110 * 210) / 297) < 1e-9,
  );
  check(
    'the library has the document structure components',
    [
      'pageNumber',
      'tableOfContents',
      'runningHeader',
      'watermark',
      'contentSlot',
      'footnote',
      'index',
    ].every((id) => T.STRUCTURE_COMPONENTS.some((c) => c.id === id)),
  );
  let spread = [];
  for (let i = 0; i < 5; i++) ({ elements: spread } = ops.addPage(spread, { makeFrame }));
  spread = ops.arrangePages(spread, { arrangement: 'spread', pageGap: 20, gridColumns: 3 });
  const sp = schema.pagesOf(spread);
  check(
    'two-page spreads put page 1 on the right, then pairs',
    sp[0].x > sp[1].x &&
      Math.abs(sp[1].y - sp[2].y) < 1e-6 &&
      sp[2].x > sp[1].x &&
      sp[3].y > sp[1].y,
  );

  // ── Numbered steps (Listing markers ⇄ {{steps}}) ──
  const ST = await load('steps.js');
  const marker = (id, frameId, number, note, x = 10) => ({
    id,
    type: 'ellipse',
    x,
    y: 10,
    width: 20,
    height: 20,
    version: 1,
    isDeleted: false,
    frameId,
    groupIds: [],
    customData: { inkdesk: { kind: 'listing', number, order: number, note } },
  });
  let st = [
    {
      ...makeFrame({ id: 'pg1', x: 0, y: 0, width: 800, height: 1100 }),
      customData: { inkdesk: { page: { order: 0 } } },
    },
    marker('m2', 'pg1', 2, 'Click OK'),
    marker('m1', 'pg1', 1, 'Open the menu'),
    marker('mx', 'other', 1, 'elsewhere'),
    {
      ...text('steps', 'pg1', '{{steps}}', 0, 200),
      customData: { inkdesk: { template: '{{steps}}' } },
    },
  ];
  check(
    'steps list the page markers in order',
    ST.stepsText(ST.pageMarkers(st, 'pg1')) === '1. Open the menu\n2. Click OK',
  );
  check(
    'step lines parse back (continuation lines join)',
    JSON.stringify([...ST.parseSteps('1. A\n  more\n2) B')]) ===
      JSON.stringify([
        [1, 'A more'],
        [2, 'B'],
      ]),
  );
  let stCtx = V.buildContext({
    elements: st,
    pages: schema.pagesOf(st),
    data: { structure: [], variables: {} },
    record: {},
  });
  st = V.resolveTexts(st, stCtx, null);
  check(
    '{{steps}} shows the steps of its page',
    st.find((e) => e.id === 'steps').text === '1. Open the menu\n2. Click OK',
  );
  st = st.map((e) => (e.id === 'steps' ? { ...e, text: '1. Open the File menu\n2. Click OK' } : e));
  st = ST.applyStepEdits(st);
  check(
    'editing the steps text writes the notes back to the markers',
    st.find((e) => e.id === 'm1').customData.inkdesk.note === 'Open the File menu' &&
      st.find((e) => e.id === 'mx').customData.inkdesk.note === 'elsewhere',
  );
  stCtx = V.buildContext({
    elements: st,
    pages: schema.pagesOf(st),
    data: { structure: [], variables: {} },
    record: {},
  });
  st = V.resolveTexts(st, stCtx, null);
  check(
    'the steps text stays dynamic after an edit',
    st.find((e) => e.id === 'steps').customData.inkdesk.template === '{{steps}}' &&
      st.find((e) => e.id === 'steps').text.startsWith('1. Open the File menu'),
  );
  const loose = [
    {
      id: 'm9',
      type: 'ellipse',
      x: 100,
      y: 100,
      width: 10,
      height: 10,
      version: 1,
      isDeleted: false,
      frameId: null,
      customData: { inkdesk: { kind: 'listing' } },
    },
    {
      id: 'l9',
      type: 'text',
      x: 5000,
      y: 5000,
      width: 10,
      height: 10,
      version: 1,
      isDeleted: false,
      frameId: null,
      customData: { inkdesk: { kind: 'listing-label' } },
    },
  ];
  const placed = ST.assignListingPages(loose, [
    { id: 'pgA', x: 0, y: 0, width: 800, height: 1100 },
  ]);
  check(
    'Listing parts join the page under them (and only those)',
    placed[0].frameId === 'pgA' && placed[1].frameId === null,
  );
  check(
    'manual templates and the starter set exist',
    ['jpCover', 'jpToc', 'jpContent', 'jpSupport'].every(
      (id) => T.PAGE_TEMPLATES[id]?.group === 'manual',
    ) &&
      T.MANUAL_STARTER.length === 12 &&
      T.MANUAL_STARTER.every(({ id }) => T.PAGE_TEMPLATES[id]?.group === 'manual') &&
      new Set(T.MANUAL_STARTER.map(({ id }) => id)).size === 12 &&
      T.MANUAL_STARTER.filter(({ chapterTitle }) => chapterTitle).length === 1 &&
      T.templateItems('jpContent').some((it) => it.text === '{{steps}}'),
  );
  check(
    'every starter page set is known to the schema and uses manual templates',
    schema.MANUAL_STARTER_KINDS.join() === Object.keys(T.MANUAL_STARTERS).join() &&
      T.MANUAL_STARTERS.manual === T.MANUAL_STARTER &&
      Object.values(T.MANUAL_STARTERS).every(
        (set) => set.length >= 4 && set.every(({ id }) => T.PAGE_TEMPLATES[id]?.group === 'manual'),
      ),
  );
  check(
    'a record keeps a known starter and drops an unknown one',
    schema.MANUAL_STARTER_KINDS.every(
      (starter) =>
        schema.normalizeDocumentSettings(
          schema.createDocumentRecord({ id: 'mn-s', starter }).document,
        ).starter === starter,
    ) &&
      !('starter' in schema.createDocumentRecord({ id: 'mn-s', starter: 'nope' }).document) &&
      !('starter' in schema.normalizeDocumentSettings({ starter: 'nope' })),
  );
  const jpSet = [
    'jpCoverBand',
    'jpCoverMinimal',
    'jpChapter',
    'jpReadingGuide',
    'jpSafety',
    'jpPartNames',
    'jpStepsSplit',
    'jpTroubleshooting',
    'jpSpecs',
    'jpRevision',
    'jpQuickStart',
    'jpBackCover',
  ];
  check(
    'the Japanese manual set is in the manual group',
    jpSet.every(
      (id) => T.PAGE_TEMPLATES[id]?.group === 'manual' && T.PAGE_TEMPLATES[id].items.length,
    ),
  );
  check(
    'every manual template item stays on the A4 page',
    T.TEMPLATE_IDS.filter((id) => T.PAGE_TEMPLATES[id].group === 'manual').every((id) =>
      T.PAGE_TEMPLATES[id].items.every(
        (it) =>
          it.x >= 0 &&
          it.y >= 0 &&
          it.x + (it.w ?? 0) <= 210.01 &&
          it.y + (it.h ?? 0) <= 297.01 &&
          (it.kind !== 'text' || it.text),
      ),
    ),
  );
  {
    const i18n = await import(
      pathToFileURL(path.resolve(__dirname, '../src/features/document/i18n-structure.js')).href
    );
    const catalogs = Object.values(i18n).filter((v) => v && typeof v === 'object');
    check(
      'the Japanese manual set has a label in every language',
      catalogs.length >= 3 &&
        catalogs.every((cat) => jpSet.every((id) => typeof cat['tpl.' + id] === 'string')),
    );
  }
  {
    const hex = /^#[0-9a-fA-F]{6}$/;
    const manualIds = T.TEMPLATE_IDS.filter((id) => T.PAGE_TEMPLATES[id].group === 'manual');
    check(
      'every manual style draws every manual template, on the page, in valid colours',
      T.MANUAL_STYLES.join() === schema.MANUAL_STYLE_KINDS.join() &&
        T.MANUAL_STYLES.includes(T.DEFAULT_MANUAL_STYLE) &&
        T.MANUAL_STYLES.every((style) =>
          manualIds.every((id) => {
            const tpl = T.manualTemplateSet(style)[id];
            return (
              tpl &&
              tpl.group === 'manual' &&
              tpl.structure === T.PAGE_TEMPLATES[id].structure &&
              tpl.items.length &&
              tpl.items.every(
                (it) =>
                  it.x >= 0 &&
                  it.y >= 0 &&
                  it.x + (it.w ?? 0) <= 210.01 &&
                  it.y + (it.h ?? 0) <= 297.01 &&
                  (it.kind !== 'text' || (it.text && hex.test(it.color))) &&
                  (it.kind !== 'rect' ||
                    ((!it.fill || hex.test(it.fill)) && (!it.stroke || hex.test(it.stroke)))),
              )
            );
          }),
        ),
    );
    check(
      'the plain template ids draw the default style; the styles differ',
      manualIds.every(
        (id) => T.PAGE_TEMPLATES[id] === T.manualTemplateSet(T.DEFAULT_MANUAL_STYLE)[id],
      ) &&
        new Set(
          ['editorial', 'swiss', 'blueprint', 'soft'].map((style) =>
            JSON.stringify(T.templateItems('jpCover', 210, 297, style)),
          ),
        ).size === 4 &&
        T.templateItems('jpCover', 210, 297, 'nope').length ===
          T.PAGE_TEMPLATES.jpCover.items.length &&
        T.templateItems('cover', 210, 297, 'swiss').length === T.PAGE_TEMPLATES.cover.items.length,
    );
    check(
      'styles use their own shapes: rounded Soft panels, Swiss circles, locked Blueprint grid',
      T.templateItems('jpCover', 210, 297, 'soft').some((it) => it.round) &&
        T.templateItems('jpCover', 210, 297, 'swiss').some((it) => it.shape === 'ellipse') &&
        T.templateItems('jpCover', 210, 297, 'blueprint').filter((it) => it.locked).length > 20 &&
        T.templateItems('jpContent', 210, 297, 'swiss').every(
          (it) => it.kind !== 'text' || it.font,
        ),
    );
    check(
      'styled pages keep the revision rows and the legacy content area',
      T.MANUAL_STYLES.every(
        (style) =>
          T.templateItems('jpRevision', 210, 297, style).some(
            (it) => it.text === '{{revision.note|初版発行}}' && it.lineHeight,
          ) &&
          T.templateItems('jpContent', 210, 297, style).every(
            (it) =>
              it.kind === 'placeholder' ||
              it.text === '{{steps}}' ||
              it.y < 40 ||
              it.y > 270 ||
              it.locked,
          ),
      ),
    );
    const lum = (h) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(h.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    check(
      '76 styles: four base styles and one per ppt-master example deck, with readable ink',
      T.MANUAL_STYLES.length === 76 &&
        T.MANUAL_STYLE_LIST.filter((st) => st.source).length === 72 &&
        new Set(T.MANUAL_STYLES).size === 76 &&
        new Set(T.MANUAL_STYLE_LIST.map((st) => st.name)).size === 76 &&
        T.MANUAL_STYLE_LIST.every(
          (st) =>
            T.MANUAL_LAYOUTS.includes(st.layout) &&
            contrast(st.ink, st.paper || '#ffffff') >= 4.5 &&
            contrast(st.onBand, st.band) >= 3,
        ),
    );
    {
      // The step number's text box (digit advance × digits, one line tall) is
      // centred on its circle / square / ring (jpStepsSplit: marks of 10 mm at x 20).
      const METRICS = { sans: [0.556, 1.15], mono: [0.586, 1.2], display: [0.53, 1.15] };
      const centred = T.MANUAL_STYLES.every((style) => {
        const theme = T.MANUAL_THEMES[style];
        if (!['square', 'circle', 'outline', 'ring'].includes(theme.marker)) return true;
        const items = T.templateItems('jpStepsSplit', 210, 297, style);
        return [1, 2, 3].every((n, i) => {
          const it = items.find((x) => x.kind === 'text' && x.text === String(n));
          const [adv, lh] = METRICS[it.font] || METRICS.sans;
          const em = it.fontSize / (96 / 25.4);
          const cx = it.x + (adv * em) / 2,
            cy = it.y + (lh * em) / 2;
          return Math.abs(cx - 25) < 0.05 && Math.abs(cy - (46 + i * 70 + 5)) < 0.05;
        });
      });
      check('step numbers sit in the middle of their marks', centred);
    }
    check(
      'numbers and labels on coloured marks stay readable in every style',
      T.MANUAL_STYLES.every((style) => {
        const items = T.templateItems('jpStepsSplit', 210, 297, style);
        const theme = T.MANUAL_THEMES[style];
        // Filled marks carry the number on their fill; the others on the page.
        const fill =
          theme.marker === 'circle'
            ? theme.highlight
            : ['square', 'pill'].includes(theme.marker)
              ? theme.accent
              : theme.paper || '#ffffff';
        return items
          .filter((it) => it.kind === 'text' && /^0?[123]$/.test(it.text))
          .every((it) => contrast(it.color, fill) >= 2.5);
      }),
    );
    {
      const rows = Array.from({ length: 12 }, (_, i) => ['症状' + i, '原因', '対処']);
      const trouble = T.templateItems('jpTroubleshooting', 210, 297, 'soft', {
        troubleshooting: rows,
      });
      const specs = T.templateItems('jpSpecs', 210, 297, 'swiss', {
        specs: [['OS', 'Windows 11']],
      });
      check(
        'data pages show the given rows (cut to what fits) and keep samples otherwise',
        trouble.some((it) => it.text === '症状8') &&
          !trouble.some((it) => it.text === '症状9') &&
          trouble.every((it) => it.y + (it.h ?? 0) <= 297.01) &&
          specs.some((it) => it.text === 'Windows 11') &&
          !specs.some((it) => it.text === 'CPU') &&
          T.templateItems('jpSpecs', 210, 297, 'swiss').some((it) => it.text === 'CPU'),
      );
    }
    {
      const B = await import(
        pathToFileURL(path.resolve(__dirname, '../src/features/document/model/manualBuild.js')).href
      );
      const build = B.normalizeBuild({
        cover: 'jpCoverBand',
        frontMatter: ['jpSafety', 'jpContent', 'jpSafety'],
        backMatter: ['jpSpecs', 'nope'],
        chapterPages: 'yes',
        specs: [['OS', 'Win'], ['only one']],
        variables: { 'support.url': 'https://x', 'bad key': 'x', 'document.code': 7 },
      });
      check(
        'a generated page plan keeps only known pages, rows and variable names',
        build.cover === 'jpCoverBand' &&
          build.frontMatter.join() === 'jpSafety' &&
          build.backMatter.join() === 'jpSpecs' &&
          build.chapterPages === false &&
          build.specs.length === 1 &&
          build.variables['support.url'] === 'https://x' &&
          build.variables['document.code'] === '7' &&
          !('bad key' in build.variables) &&
          B.normalizeBuild(null).backMatter === null &&
          B.normalizeBuild({ cover: 'x' }).cover === 'jpCover' &&
          [...B.COVERS, ...B.FRONT_MATTER, ...B.BACK_MATTER].every(
            (id) => T.PAGE_TEMPLATES[id]?.group === 'manual',
          ),
      );
    }
    {
      // Shape of a page without its colours: styles must differ in layout, not only in colour.
      const shapeOf = (id, style) =>
        JSON.stringify(
          T.templateItems(id, 210, 297, style).map(({ color, fill, stroke, ...rest }) => rest),
        );
      const examples = T.MANUAL_STYLE_LIST.filter((st) => st.source).map((st) => st.id);
      const covers = new Set(examples.map((st) => shapeOf('jpCover', st)));
      const chapters = new Set(examples.map((st) => shapeOf('jpChapter', st)));
      const steps = new Set(examples.map((st) => shapeOf('jpStepsSplit', st)));
      const valid = T.MANUAL_STYLE_LIST.every(
        (st) =>
          Object.entries(st.motif).every(([key, value]) => T.MANUAL_MOTIFS[key].includes(value)) &&
          T.MANUAL_MOTIFS.marker.includes(st.marker),
      );
      const onPage = T.MANUAL_STYLES.every((st) =>
        Object.keys(T.manualTemplateSet(st)).every((id) =>
          T.templateItems(id, 210, 297, st).every(
            (it) =>
              it.x >= -0.01 &&
              it.y >= -0.01 &&
              it.x + (it.w ?? 0) <= 210.01 &&
              it.y + (it.h ?? 0) <= 297.01,
          ),
        ),
      );
      check(
        'example styles differ in composition (cover, chapter, steps), with known motifs, all on the page',
        valid && onPage && covers.size >= 40 && chapters.size >= 30 && steps.size >= 25,
      );
    }
    check(
      'a record keeps a known style and drops an unknown one',
      schema.normalizeDocumentSettings(
        schema.createDocumentRecord({ id: 'mn-s', style: 'blueprint' }).document,
      ).style === 'blueprint' &&
        !('style' in schema.createDocumentRecord({ id: 'mn-s', style: 'navy' }).document) &&
        !('style' in schema.normalizeDocumentSettings({ style: 'navy' })) &&
        schema.normalizeDocumentSettings({ style: 'swiss-grid-systems' }).style ===
          'swiss-grid-systems',
    );
  }
  check(
    'outlined callouts keep their stroke when scaled',
    T.templateItems('jpSafety', 297, 210).some((it) => it.stroke && it.w === 170 * (297 / 210)),
  );

  console.log(`\n${checks.length} document structure checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
