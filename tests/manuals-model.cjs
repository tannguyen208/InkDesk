// Manual CMS document model: schema normalization, rich text, numbering,
// edit ops (marker ⇄ step renumbering), sample manual.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const load = (file) =>
  import(pathToFileURL(path.resolve(__dirname, '../src/features/manuals/', file)).href);
(async () => {
  const schema = await load('model/schema.js');
  const rich = await load('model/richText.js');
  const num = await load('model/numbering.js');
  const ops = await load('model/ops.js');
  const { buildSampleManual } = await load('seed/sampleManual.js');
  const hist = await load('model/history.js');
  const outline = await load('model/outline.js');
  const labels = await load('templates/labels.js');
  const geo = await load('model/geometry.js');
  const pag = await load('model/paginate.js');
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const numbersOf = (page) => {
    const n = num.markerNumbers(page);
    return page.images[0].annotations.filter((a) => a.type === 'marker').map((a) => n.get(a.id));
  };
  const stepTexts = (page) => page.steps.map((s) => rich.toPlain(s.richText));

  // ── Rich text ──
  const segments = rich.fromMarkup('配置するイラストをクリックし、[OK] をクリックします。**注意**');
  check(
    'markup parses UI labels and bold',
    JSON.stringify(segments) ===
      JSON.stringify([
        { t: 'text', v: '配置するイラストをクリックし、' },
        { t: 'ui', v: 'OK' },
        { t: 'text', v: ' をクリックします。' },
        { t: 'bold', v: '注意' },
      ]),
  );
  check(
    'markup round-trips',
    rich.toMarkup(rich.fromMarkup('a **b** [保存] c')) === 'a **b** [保存] c',
  );
  check('plain text keeps the [ ] notation', rich.toPlain(segments).includes('[OK]'));
  check('empty rich text detected', rich.isEmpty([{ t: 'text', v: '  ' }]) && rich.isEmpty([]));

  check(
    'typed [label] and **bold** become formatting; existing bold is kept',
    JSON.stringify(
      rich.normalizeTyped([
        { t: 'text', v: '[保存] を' },
        { t: 'bold', v: '[x]' },
        { t: 'text', v: '**注意**です' },
      ]),
    ) ===
      JSON.stringify([
        { t: 'ui', v: '保存' },
        { t: 'text', v: ' を' },
        { t: 'bold', v: '[x]注意' },
        { t: 'text', v: 'です' },
      ]),
  );
  check(
    'normalizing twice changes nothing',
    rich.sameRichText(
      rich.normalizeTyped(rich.fromMarkup('a [OK] **b**')),
      rich.fromMarkup('a [OK] **b**'),
    ),
  );
  // ── Schema ──
  const fresh = schema.createManual({ title: 'T', language: 'vi', user: 'u' });
  check('new manual id matches the storage id pattern', schema.ID_PATTERN.test(fresh.id));
  check(
    'new manual is a draft with support text in its language',
    fresh.status === 'draft' && rich.toPlain(fresh.support.richText).startsWith('Để'),
  );
  const normalized = schema.normalizeManual({
    id: 'mn-abcdef',
    status: 'bogus',
    accentColor: 'red',
    chapters: [
      {
        title: 'C',
        pages: [
          {
            images: [
              {
                annotations: [
                  { id: 'm1', type: 'marker', x: 2, y: -1 },
                  { id: 'm2', type: 'marker', x: 0.5, y: 0.5 },
                ],
              },
            ],
            steps: [
              { id: 's1', markerId: 'm1', richText: 'one' },
              { id: 's2', markerId: 'm1', richText: [] },
              { id: 's3', markerId: 'gone', richText: [] },
            ],
          },
        ],
      },
    ],
  });
  const np = normalized.chapters[0].pages[0];
  check(
    'normalize clamps coordinates to 0..1',
    np.images[0].annotations[0].x === 1 && np.images[0].annotations[0].y === 0,
  );
  check(
    'normalize repairs status and accent color',
    normalized.status === 'draft' && normalized.accentColor === schema.DEFAULT_ACCENT,
  );
  check(
    'normalize drops duplicate and dangling marker links',
    np.steps[1].markerId === null && np.steps[2].markerId === null,
  );
  check(
    'normalize gives an orphan marker its own step',
    np.steps.length === 4 && np.steps[3].markerId === 'm2',
  );
  check('normalize converts string rich text', rich.toPlain(np.steps[0].richText) === 'one');
  assert.throws(() => schema.normalizeManual({ id: 'mn-abcdef', schemaVersion: 99 }), /newer/);
  check('normalize refuses a newer schema', true);

  // ── Chapters / pages / numbering ──
  let m = schema.createManual({ title: 'M' });
  let r = ops.addChapter(m, { title: 'A', sectionGroup: 'G1' });
  m = r.manual;
  const chA = r.id;
  r = ops.addChapter(m, { title: 'B' });
  m = r.manual;
  const chB = r.id;
  check('a new chapter inherits the previous section group', m.chapters[1].sectionGroup === 'G1');
  r = ops.addPage(m, chA, { title: 'a1' });
  m = r.manual;
  const a1 = r.id;
  m = ops.addPage(m, chA, { title: 'a2' }).manual;
  r = ops.addPage(m, chB, { title: 'b1' });
  m = r.manual;
  const b1 = r.id;
  let n = num.pageNumbers(m);
  check(
    'content pages start at p.3 and Support is last',
    n.pages.get(a1) === 3 && n.pages.get(b1) === 5 && n.support === 6,
  );
  check('chapter numbers are zero-padded', num.chapterNo(0) === '01' && num.chapterNo(11) === '12');
  const before = m;
  m = ops.moveChapter(m, chB, 0);
  n = num.pageNumbers(m);
  check('moving a chapter renumbers pages', n.pages.get(b1) === 3 && n.pages.get(a1) === 4);
  check('ops never mutate their input', before.chapters[0].id === chA);
  m = ops.movePage(m, a1, chB, 0);
  check('a page moves across chapters', m.chapters[0].pages.map((p) => p.title).join() === 'a1,b1');
  n = num.pageNumbers(m, { tocPages: 2, physicalPages: new Map([[a1, 3]]) });
  check(
    'pagination overflow and TOC length shift page numbers',
    n.pages.get(a1) === 4 && n.pages.get(b1) === 7 && n.support === 9,
  );
  r = ops.duplicateChapter(m, chB);
  check(
    'duplicating a chapter gives fresh page ids',
    r.manual.chapters[1].pages[0].id !== m.chapters[0].pages[0].id &&
      r.manual.chapters.length === 3,
  );
  m = ops.deleteChapter(r.manual, r.id);
  check('deleting a chapter removes its pages', num.contentPageCount(m) === 3);
  m = ops.updatePage(m, a1, { layout: 'two_images' });
  check('two-image layout adds slot 1', ops.findPage(m, a1).page.images.length === 2);
  m = ops.updatePage(m, a1, { layout: 'image_top' });
  check('switching layouts keeps the second image', ops.findPage(m, a1).page.images.length === 2);

  // ── Markers ⇄ steps ──
  const image = ops.findPage(m, a1).page.images[0].id;
  const markers = [];
  for (const [x, y] of [
    [0.1, 0.1],
    [0.2, 0.2],
    [0.3, 0.3],
    [0.4, 0.4],
  ]) {
    r = ops.addMarker(m, a1, image, { x, y });
    m = r.manual;
    markers.push(r);
  }
  let page = () => ops.findPage(m, a1).page;
  check(
    'each marker creates a linked step with the next number',
    numbersOf(page()).join() === '1,2,3,4' && page().steps.length === 4,
  );
  for (let i = 0; i < 4; i++)
    m = ops.updateStep(m, a1, markers[i].stepId, rich.fromMarkup('s' + (i + 1)));
  m = ops.deleteAnnotation(m, a1, markers[1].id);
  check(
    'deleting marker 2 renumbers markers and steps',
    numbersOf(page()).join() === '1,2,3' && stepTexts(page()).join() === 's1,s3,s4',
  );
  m = ops.moveStep(m, a1, markers[3].stepId, 0);
  check(
    'reordering steps renumbers their markers',
    numbersOf(page()).join() === '2,3,1' && stepTexts(page()).join() === 's4,s1,s3',
  );
  m = ops.deleteAnnotation(m, a1, markers[0].id, { deleteStep: false });
  check(
    'deleting a marker can keep its step, unlinked',
    page().steps.length === 3 &&
      page().steps[1].markerId === null &&
      numbersOf(page()).join() === '3,1',
  );
  m = ops.deleteStep(m, a1, markers[2].stepId);
  check(
    'deleting a step deletes its marker',
    numbersOf(page()).join() === '1' && page().images[0].annotations.length === 1,
  );
  m = ops.deleteStep(m, a1, markers[3].stepId, { keepMarker: true });
  check(
    'deleting a step can keep its marker, which keeps its number',
    page().steps[0].markerId === markers[3].id &&
      numbersOf(page()).join() === '1' &&
      rich.isEmpty(page().steps[0].richText),
  );
  m = ops.updateAnnotation(m, a1, markers[3].id, { x: 1.5, y: 0.25, type: 'box' });
  const moved = page().images[0].annotations[0];
  check(
    'dragging clamps to the image and keeps the type',
    moved.x === 1 && moved.y === 0.25 && moved.type === 'marker',
  );
  r = ops.addAnnotation(m, a1, image, {
    type: 'box',
    x: 0.1,
    y: 0.1,
    w: 0.3,
    h: 0.2,
    color: '#D92D20',
    strokeWidth: 2,
  });
  m = r.manual;
  check(
    'boxes do not take a step or a number',
    page().steps.length === 2 && numbersOf(page()).join() === '1',
  );
  r = ops.duplicatePage(m, a1);
  const copy = ops.findPage(r.manual, r.id).page;
  const copyMarker = copy.images[0].annotations.find((a) => a.type === 'marker');
  check(
    'duplicating a page remaps step → marker links to the new ids',
    copyMarker.id !== markers[3].id && copy.steps[0].markerId === copyMarker.id,
  );

  // ── Undo / redo history ──
  {
    let h = hist.createHistory('a');
    h = hist.push(h, 'b', { now: 0 });
    h = hist.push(h, 'c', { coalesce: 'title', now: 100 });
    h = hist.push(h, 'd', { coalesce: 'title', now: 600 });
    h = hist.push(h, 'e', { coalesce: 'title', now: 2000 });
    check('typing in one field is one undo step until a 1 s pause', h.past.join() === 'a,b,d');
    h = hist.undo(h);
    check('undo restores the previous step', h.present === 'd' && hist.canRedo(h));
    h = hist.redo(h);
    check('redo re-applies it', h.present === 'e' && !hist.canRedo(h));
    h = hist.undo(hist.undo(h));
    h = hist.push(h, 'x', { now: 3000 });
    check('a new edit after undo clears redo', h.present === 'x' && !hist.canRedo(h));
    h = hist.push(h, 'y', { coalesce: 'title', now: 3100 });
    check(
      'an edit after undo never merges into the undone step',
      h.past[h.past.length - 1] === 'x',
    );
    let big = hist.createHistory(0);
    for (let i = 1; i <= 130; i++) big = hist.push(big, i, { now: i * 5000 });
    check(
      'history keeps at least 50 (up to 100) steps',
      big.past.length === hist.HISTORY_LIMIT && hist.HISTORY_LIMIT >= 50 && big.past[0] === 30,
    );
    check(
      'replacePresent does not add an undo step',
      hist.replacePresent(big, 'z').past.length === 100,
    );
  }

  // ── Outline reordering (drag & drop / Alt+Arrow) ──
  {
    let o = schema.createManual({ title: 'O' });
    const ids = {};
    for (const [chapter, pages] of [
      ['A', ['a1', 'a2', 'a3']],
      ['B', ['b1']],
      ['C', []],
    ]) {
      const c = ops.addChapter(o, { title: chapter });
      o = c.manual;
      ids[chapter] = c.id;
      for (const title of pages) {
        const p = ops.addPage(o, c.id, { title });
        o = p.manual;
        ids[title] = p.id;
      }
    }
    const order = (m) =>
      m.chapters.map((c) => c.title + ':' + c.pages.map((p) => p.title).join('')).join(' ');
    const drop = (pageId, target) => order(outline.applyPageDrop(o, pageId, target));
    check(
      'drop a page after a later sibling',
      drop(ids.a1, { type: 'page', pageId: ids.a2, after: true }) === 'A:a2a1a3 B:b1 C:',
    );
    check(
      'drop a page before an earlier sibling',
      drop(ids.a3, { type: 'page', pageId: ids.a1, after: false }) === 'A:a3a1a2 B:b1 C:',
    );
    check(
      'drop a page into another chapter',
      drop(ids.a2, { type: 'page', pageId: ids.b1, after: true }) === 'A:a1a3 B:b1a2 C:',
    );
    check(
      'drop a page on a chapter header makes it the first page',
      drop(ids.b1, { type: 'chapter', chapterId: ids.A }) === 'A:b1a1a2a3 B: C:',
    );
    check(
      'drop a page into an empty chapter',
      drop(ids.a1, { type: 'chapter', chapterId: ids.C }) === 'A:a2a3 B:b1 C:a1',
    );
    check(
      'dropping a page where it already is changes nothing',
      outline.resolvePageDrop(o, ids.a2, { type: 'page', pageId: ids.a1, after: true }) === null &&
        outline.resolvePageDrop(o, ids.a2, { type: 'page', pageId: ids.a2, after: false }) ===
          null &&
        outline.applyPageDrop(o, ids.a2, { type: 'page', pageId: ids.a3, after: false }) === o,
    );
    check(
      'drop a chapter after the last one',
      order(outline.applyChapterDrop(o, ids.A, ids.C, true)) === 'B:b1 C: A:a1a2a3',
    );
    check(
      'drop a chapter before the first one',
      order(outline.applyChapterDrop(o, ids.C, ids.A, false)) === 'C: A:a1a2a3 B:b1',
    );
    check(
      'a chapter dropped next to itself does not move',
      outline.resolveChapterDrop(o, ids.B, ids.A, true) === null,
    );
    check(
      'Alt+Down moves a page down',
      order(outline.nudgePage(o, ids.a1, 1)) === 'A:a2a1a3 B:b1 C:',
    );
    check(
      'Alt+Down at a chapter end crosses into the next chapter',
      order(outline.nudgePage(o, ids.a3, 1)) === 'A:a1a2 B:a3b1 C:',
    );
    check(
      'Alt+Up at a chapter start crosses into the previous chapter',
      order(outline.nudgePage(o, ids.b1, -1)) === 'A:a1a2a3b1 B: C:',
    );
    check('Alt+Up on the very first page is a no-op', outline.nudgePage(o, ids.a1, -1) === o);
    check(
      'Alt+Up moves a chapter up',
      order(outline.nudgeChapter(o, ids.B, -1)) === 'B:b1 A:a1a2a3 C:',
    );
    const moved = outline.applyPageDrop(o, ids.a1, { type: 'chapter', chapterId: ids.C });
    const numbersAfter = num.pageNumbers(moved);
    check(
      'page numbers recompute after a move',
      numbersAfter.pages.get(ids.a1) === 6 && numbersAfter.pages.get(ids.a2) === 3,
    );
  }

  // ── Annotation geometry ──
  {
    const box = { type: 'box', x: 0.7, y: 0.1, w: 0.2, h: 0.3 };
    check(
      'moving a box keeps it on the image',
      JSON.stringify(geo.translate(box, 0.5, -0.5)) === JSON.stringify({ x: 0.8, y: 0 }),
    );
    const arrow = { type: 'arrow', x: 0.1, y: 0.5, x2: 0.9, y2: 0.6 };
    const moved = geo.translate(arrow, 0.3, 0);
    check(
      'moving an arrow keeps both ends on the image and its shape',
      moved.x2 === 1 && Math.abs(moved.x - 0.2) < 1e-9 && moved.y === 0.5,
    );
    check(
      'a marker moves freely but stays on the image',
      JSON.stringify(geo.translate({ type: 'marker', x: 0.5, y: 0.5 }, 0.7, 0.1)) ===
        JSON.stringify({ x: 1, y: 0.6 }),
    );
    check(
      'drawing a box in any direction gives a positive rectangle',
      JSON.stringify(geo.rectFromPoints(0.6, 0.5, 0.2, 0.1)) ===
        JSON.stringify({ x: 0.2, y: 0.1, w: 0.4, h: 0.4 }),
    );
    check(
      'resizing from the top-left corner keeps the bottom-right corner',
      JSON.stringify(geo.resizeBox(box, 'nw', 0.6, 0)) ===
        JSON.stringify({ x: 0.6, y: 0, w: 0.3, h: 0.4 }),
    );
    check(
      'dragging a corner past the opposite one flips the box',
      JSON.stringify(geo.resizeBox(box, 'se', 0.5, 0.05)) ===
        JSON.stringify({ x: 0.5, y: 0.05, w: 0.2, h: 0.05 }),
    );
    check(
      'a box never collapses below the minimum size',
      geo.resizeBox(box, 'se', 0.7, 0.1).w === geo.MIN_BOX,
    );
    check(
      'arrow ends move independently',
      JSON.stringify(geo.moveArrowEnd(arrow, 'end', 1.2, 0.2)) ===
        JSON.stringify({ x2: 1, y2: 0.2 }),
    );
    check(
      'a click without a drag is not a usable box or arrow',
      !geo.isUsableBox({ w: 0.002, h: 0.3 }) &&
        !geo.isUsableArrow({ x: 0.5, y: 0.5, x2: 0.505, y2: 0.5 }),
    );
  }

  // ── Marker placement linking an existing step ──
  {
    let lm = schema.createManual({ title: 'L' });
    const c = ops.addChapter(lm, { title: 'C' });
    const pg = ops.addPage(c.manual, c.id, { title: 'P' });
    lm = pg.manual;
    const img = ops.findPage(lm, pg.id).page.images[0].id;
    const s1 = ops.addStep(lm, pg.id, { richText: rich.fromMarkup('one') });
    lm = s1.manual;
    const s2 = ops.addStep(lm, pg.id, { richText: rich.fromMarkup('two') });
    lm = s2.manual;
    const placed = ops.addMarker(lm, pg.id, img, { x: 0.5, y: 0.5, linkStepId: s2.id });
    let lp = ops.findPage(placed.manual, pg.id).page;
    check(
      'placing a marker with an unlinked step selected links that step (numbered by its position)',
      placed.stepId === s2.id &&
        lp.steps.length === 2 &&
        num.markerNumbers(lp).get(placed.id) === 2,
    );
    const again = ops.addMarker(placed.manual, pg.id, img, { x: 0.2, y: 0.2, linkStepId: s2.id });
    lp = ops.findPage(again.manual, pg.id).page;
    check(
      'a step that already has a marker is not relinked; a new step is added',
      again.stepId !== s2.id && lp.steps.length === 3 && num.markerNumbers(lp).get(again.id) === 3,
    );
  }

  // ── Pagination ──
  {
    const b = (key, top, bottom) => ({ key, top, bottom });
    const fits = pag.splitBlocks(
      [b('head', 60, 160), b('shots', 180, 600), b('step:a', 620, 660)],
      { contTop: 120, limit: 1000 },
    );
    check(
      'a page that fits stays one sheet',
      fits.parts.length === 1 && fits.parts[0].length === 3 && !fits.tooTall.length,
    );
    const over = pag.splitBlocks(
      [
        b('head', 60, 160),
        b('shots', 180, 700),
        b('step:a', 720, 900),
        b('step:b', 912, 1100),
        b('note:n', 1114, 1300),
      ],
      { contTop: 120, limit: 1000 },
    );
    check(
      'overflowing blocks move to a continuation sheet in order, shifted to its top',
      JSON.stringify(over.parts) ===
        JSON.stringify([
          ['head', 'shots', 'step:a'],
          ['step:b', 'note:n'],
        ]),
    );
    const tall = pag.splitBlocks(
      [b('head', 60, 160), b('shots', 180, 1400), b('step:a', 1420, 1460)],
      { contTop: 120, limit: 1000 },
    );
    check(
      'a block taller than a sheet gets a sheet of its own and is reported',
      JSON.stringify(tall.parts) === JSON.stringify([['head'], ['shots'], ['step:a']]) &&
        tall.tooTall.join() === 'shots',
    );
  }

  // ── Page labels ──
  check(
    'release dates print per manual language',
    labels.formatReleaseDate('2026-11-29', 'ja') === '2026.11.29' &&
      labels.formatReleaseDate('2026-11-29', 'vi') === '29/11/2026' &&
      labels.formatReleaseDate('2026-11-29', 'en') === 'Nov 29, 2026',
  );
  check(
    'page labels follow the manual language',
    labels.pageLabels('ja').contents === '目次' && labels.pageLabels('en').contents === 'Contents',
  );

  // ── Sample manual ──
  const assets = [];
  let created;
  const sample = await buildSampleManual({
    user: 'tester',
    create: async (doc) => (created = structuredClone(doc)),
    addAsset: async (manualId, asset) => {
      assets.push(asset);
      return {
        id: 'as-' + 'x'.repeat(6) + assets.length,
        mime: asset.mime,
        width: asset.width,
        height: asset.height,
        file: `as-xxxxxx${assets.length}.svg`,
      };
    },
  });
  const sn = num.pageNumbers(sample);
  check(
    'sample manual is created before its assets are added',
    created && created.id === sample.id,
  );
  check(
    'sample manual has chapters 01–05 with the design titles',
    sample.chapters.map((c) => c.title).join('|') ===
      '施工計画書での利用|サイガードでの利用|イラストの選択|可動部の編集|画像の変更',
  );
  check(
    'sample manual paginates like the design TOC (05 → p.9, Support → p.10)',
    sn.pages.get(sample.chapters[4].pages[0].id) === 9 && sn.support === 10,
  );
  check(
    'sample manual survives normalization unchanged',
    JSON.stringify(schema.normalizeManual(sample)) === JSON.stringify(sample),
  );
  const selectPage = sample.chapters[2].pages[0];
  check(
    'sample steps match the design and every marker is numbered',
    stepTexts(selectPage)[2] ===
      '配置するイラストをクリックし、[OK] をクリックします。プレビュー画面が表示されます。' &&
      numbersOf(selectPage).join() === '1,2,3',
  );
  check(
    'sample screenshots are stored as assets',
    assets.length > 0 &&
      Object.keys(sample.assets).length === assets.length &&
      assets[0].mime === 'image/svg+xml',
  );

  // ── Pagination of the sample manual ──
  {
    const keysOk =
      JSON.stringify(pag.contentBlockKeys(selectPage)) ===
        JSON.stringify([
          'head',
          'shots',
          ...selectPage.steps.map((st) => `step:${st.id}`),
          ...selectPage.notes.map((n) => `note:${n.id}`),
        ]) &&
      pag.tocBlockKeys(sample).join(',') ===
        [
          'g:0',
          `i:${sample.chapters[0].id}`,
          `i:${sample.chapters[1].id}`,
          'g:1',
          `i:${sample.chapters[2].id}`,
          `i:${sample.chapters[3].id}`,
          `i:${sample.chapters[4].id}`,
          'g:2',
          'i:support',
        ].join(',');
    check('block keys follow the page and TOC structure', keysOk);
    const unmeasured = pag.planDocument(sample);
    check(
      'without measurements every page is one sheet (cover, TOC, 7 pages, support = 10)',
      unmeasured.pages.length === 10 && unmeasured.numbers.support === 10 && !unmeasured.complete,
    );
    const measure = (keys, overflowAfter = Infinity) =>
      keys.map((key, i) => ({
        key,
        top: 100 + i * 100,
        bottom: 180 + i * 100 + (i >= overflowAfter ? 2000 : 0),
      }));
    const pages = new Map();
    for (const chapter of sample.chapters)
      for (const page of chapter.pages)
        pages.set(page.id, {
          blocks: measure(pag.contentBlockKeys(page)),
          contTop: 150,
          limit: 1000,
        });
    const longPage = sample.chapters[2].pages[0];
    // Make chapter 03's first page overflow after its first step.
    pages.set(longPage.id, {
      blocks: pag
        .contentBlockKeys(longPage)
        .map((key, i) => ({ key, top: 100 + i * 300, bottom: 380 + i * 300 })),
      contTop: 150,
      limit: 1100,
    });
    const toc = { blocks: measure(pag.tocBlockKeys(sample)), contTop: 200, limit: 1100 };
    const plan = pag.planDocument(sample, { toc, pages });
    const content = plan.pages.filter((pg) => pg.pageId === longPage.id);
    check(
      'an overflowing page takes two sheets and later page numbers shift',
      plan.complete &&
        content.length === 2 &&
        content[1].part === 1 &&
        !content[1].firstOfChapter &&
        plan.numbers.pages.get(sample.chapters[2].pages[1].id) === 7 &&
        plan.numbers.support === 11 &&
        plan.overflow.get(longPage.id).parts === 2,
    );
    check(
      'every block of the page is on exactly one of its sheets',
      JSON.stringify(content.flatMap((pg) => pg.blocks)) ===
        JSON.stringify(pag.contentBlockKeys(longPage)),
    );
    const longToc = {
      blocks: pag
        .tocBlockKeys(sample)
        .map((key, i) => ({ key, top: 200 + i * 150, bottom: 260 + i * 150 })),
      contTop: 200,
      limit: 1100,
    };
    const tocPlan = pag.planDocument(sample, { toc: longToc, pages });
    const tocPages = tocPlan.pages.filter((pg) => pg.kind === 'toc');
    check(
      'a long contents list continues on a second TOC page and shifts the content numbers',
      tocPages.length === 2 &&
        tocPages[1].last &&
        !tocPages[0].last &&
        tocPlan.numbers.pages.get(sample.chapters[0].pages[0].id) === 4,
    );
    // A measurement taken before a step was added is not used for that page.
    const added = ops.addStep(sample, longPage.id).manual;
    const stalePlan = pag.planDocument(added, { toc, pages });
    check(
      'a stale measurement is ignored (no step can be dropped) and the plan is marked incomplete',
      !stalePlan.complete &&
        stalePlan.pages.filter((pg) => pg.pageId === longPage.id).length === 1 &&
        stalePlan.pages.find((pg) => pg.pageId === longPage.id).blocks === null,
    );
  }

  console.log(`\nmanuals-model: ${checks.length} checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
