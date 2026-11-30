// Document Builder in a real browser (Playwright) against the built app.
// Needs `npm run build` first; starts its own `vite preview` on port 4176.
// Covers the phase 1 acceptance criteria: A4 page size, grid and rulers,
// free placement, numeric positioning, grid snapping on move and resize,
// zoom independence, drag between pages, page management, different page
// sizes, guides, undo / redo, persistence.
const { chromium } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const PORT = 4176;
const K = 96 / 25.4;
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

/** A blank document straight in the browser store (no starter pages): the editor adds one A4 page. */
async function openBlankDocument(page, port, title = 'Untitled document') {
  const id = await page.evaluate((t) => {
    const KEY = 'inkdesk.manuals.dev';
    const st = JSON.parse(localStorage.getItem(KEY)) || { manuals: {}, assets: {}, seeded: true };
    const docId = 'mn-' + Date.now().toString(36) + 'blank';
    const at = new Date().toISOString();
    st.manuals[docId] = {
      schemaVersion: 1,
      kind: 'document',
      id: docId,
      title: t,
      language: 'en',
      status: 'draft',
      createdBy: 'browser',
      updatedBy: 'browser',
      createdAt: at,
      updatedAt: at,
      chapters: [],
      assets: {},
      document: { version: 1, view: {} },
      scene: { elements: [], files: {} },
    };
    localStorage.setItem(KEY, JSON.stringify(st));
    return docId;
  }, title);
  await page.goto(`http://127.0.0.1:${port}/manuals.html#/documents/${id}`);
  return id;
}

async function startPreview() {
  const root = path.resolve(__dirname, '..');
  const server = spawn(
    process.execPath,
    [
      path.join(root, 'node_modules/vite/bin/vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(PORT),
      '--strictPort',
    ],
    { cwd: root, windowsHide: true, stdio: 'pipe' },
  );
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/manuals.html`)).ok) return server;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  server.kill();
  throw new Error('vite preview did not start (run npm run build first)');
}

(async () => {
  const output = path.resolve(__dirname, '../work/document-ui');
  await fs.mkdir(output, { recursive: true });
  const server = await startPreview();
  const executablePath = BROWSERS.find((file) => existsSync(file));
  const browser = await chromium.launch({ executablePath, headless: true });
  const checks = [],
    errors = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => localStorage.setItem('inkdesk.language', 'en'));
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on(
      'console',
      (m) =>
        m.type() === 'error' &&
        // Chromium reports the drawing SDK's unload listener under the preview's policy.
        !m.text().includes('unload is not allowed') &&
        // The SDK falls back from its font-subsetting worker to the main thread.
        !m.text().includes('Failed to use workers for subsetting') &&
        // The page CSP blocks the SDK's WebAssembly font subsetter: whole fonts are embedded.
        !m.text().includes('Skipped glyph subsetting') &&
        errors.push(m.text()),
    );
    await page.goto(`http://127.0.0.1:${PORT}/manuals.html#/manuals`);
    await page.locator('.mc-table tbody tr').first().waitFor();
    await openBlankDocument(page, PORT);
    await page.waitForFunction(() => window.__inkdeskDocumentAPI);
    await page.waitForFunction(() =>
      window.__inkdeskDocumentAPI.getSceneElements().some((e) => e.type === 'frame'),
    );
    await page.waitForTimeout(400);

    // Scene helpers (page mm from the drawing editor's own elements).
    const scene = () =>
      page.evaluate(() => {
        const api = window.__inkdeskDocumentAPI;
        const s = api.getAppState();
        return {
          elements: api
            .getSceneElements()
            .filter((e) => e.id !== 'inkdesk-document-data')
            .map((e) => ({
              id: e.id,
              type: e.type,
              x: e.x,
              y: e.y,
              width: e.width,
              height: e.height,
              frameId: e.frameId,
              name: e.name,
              page: e.customData?.inkdesk?.page,
            })),
          zoom: s.zoom.value,
          scrollX: s.scrollX,
          scrollY: s.scrollY,
          selected: Object.keys(s.selectedElementIds).filter((k) => s.selectedElementIds[k]),
        };
      });
    const frames = (s) =>
      s.elements
        .filter((e) => e.type === 'frame')
        .sort((a, b) => (a.page?.order ?? 0) - (b.page?.order ?? 0));
    const local = (e, f) => ({
      x: (e.x - f.x) / K,
      y: (e.y - f.y) / K,
      right: (e.x + e.width - f.x) / K,
      bottom: (e.y + e.height - f.y) / K,
    });
    const area = await page.locator('.doc-area').boundingBox();
    const toScreen = (s, x, y) => ({
      x: area.x + (x + s.scrollX) * s.zoom,
      y: area.y + (y + s.scrollY) * s.zoom,
    });
    const drag = async (from, to, { ctrl = false, steps = 14 } = {}) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      if (ctrl) await page.keyboard.down('Control');
      await page.mouse.move(to.x, to.y, { steps });
      await page.mouse.up();
      if (ctrl) await page.keyboard.up('Control');
      await page.waitForTimeout(150);
    };

    // 1. A4 page.
    let s = await scene();
    let [p1] = frames(s);
    check(
      'a new document has an A4 page of exactly 210 × 297 mm',
      near(p1.width / K, 210) && near(p1.height / K, 297) && p1.page.paperSize === 'A4',
    );
    await page.screenshot({ path: path.join(output, 'a4-page.png') });

    // 2. Grid and rulers.
    check(
      'rulers and grid are shown',
      (await page.locator('.doc-ruler--x').count()) === 1 &&
        (await page.locator('.doc-ruler--y').count()) === 1 &&
        (await page
          .getByRole('button', { name: 'Grid', exact: true })
          .getAttribute('aria-pressed')) === 'true',
    );
    const rulerInk = await page.evaluate(() => {
      const c = document.querySelector('.doc-ruler--x');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let dark = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 120) dark++;
      return dark;
    });
    check('the ruler has ticks and numbers', rulerInk > 50);

    // 3. Free placement: draw a rectangle with the existing rectangle tool.
    await page.locator('.doc-editor').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('r');
    const a = toScreen(s, p1.x + 40 * K, p1.y + 60 * K);
    const b = toScreen(s, p1.x + 90 * K, p1.y + 100 * K);
    await drag(a, b);
    s = await scene();
    let rect = s.elements.find((e) => e.type === 'rectangle');
    check(
      'a rectangle drawn with the existing tool lands on the page',
      rect && rect.frameId === p1.id,
    );

    // 4. Precise numeric position.
    await page.keyboard.press('Escape');
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), rect.id);
    await page.getByRole('tab', { name: 'Transform' }).click();
    const x = page.locator('.doc-transform .doc-field').nth(0).locator('input');
    const y = page.locator('.doc-transform .doc-field').nth(1).locator('input');
    await x.fill('12.34');
    await x.press('Enter');
    await y.fill('56.78');
    await y.press('Enter');
    const w = page.getByLabel('W', { exact: true });
    await w.fill('40');
    await w.press('Enter');
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    let l = local(rect, p1);
    check(
      'X / Y / W typed in mm place the rectangle exactly',
      near(l.x, 12.34) && near(l.y, 56.78) && near(l.right - l.x, 40),
    );

    // 5. Grid snapping while moving (5 mm grid): drag by 3.2 / 2.1 mm.
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    let from = toScreen(s, rect.x + 2, rect.y + rect.height / 2);
    await drag(from, { x: from.x + 3.2 * K * s.zoom, y: from.y + 2.1 * K * s.zoom });
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    l = local(rect, p1);
    const onGrid = (v) => near(v / 5, Math.round(v / 5), 0.002);
    check(
      'moving snaps an edge or centre to the grid',
      [l.x, l.right, (l.x + l.right) / 2].some(onGrid) &&
        [l.y, l.bottom, (l.y + l.bottom) / 2].some(onGrid),
    );
    const snappedX = l.x;
    // Ctrl moves freely.
    from = toScreen(s, rect.x + 2, rect.y + rect.height / 2);
    await drag(from, { x: from.x + 1.3 * K * s.zoom, y: from.y }, { ctrl: true });
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    check('holding Ctrl moves without snapping', near(local(rect, p1).x - snappedX, 1.3, 0.15));

    // 6. Grid snapping while resizing (bottom-right handle).
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), rect.id);
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    const corner = toScreen(s, rect.x + rect.width, rect.y + rect.height);
    await drag(
      { x: corner.x + 4, y: corner.y + 4 },
      { x: corner.x + 4 + 2.6 * K * s.zoom, y: corner.y + 4 + 1.9 * K * s.zoom },
    );
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    l = local(rect, p1);
    check('resizing snaps the moving edges to the grid', onGrid(l.right) && onGrid(l.bottom));

    // 7. Zoom and pan do not change geometry.
    const before = local(rect, p1);
    await page.evaluate(() =>
      window.__inkdeskDocumentAPI.updateScene({
        appState: { zoom: { value: 2.3 }, scrollX: -123, scrollY: 77 },
      }),
    );
    await page.waitForTimeout(100);
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    [p1] = frames(s);
    const after = local(rect, p1);
    check(
      'zooming and panning keep page coordinates',
      near(before.x, after.x, 1e-9) && near(before.y, after.y, 1e-9),
    );
    await page.getByRole('button', { name: 'Fit page' }).click();
    await page.waitForTimeout(500);

    // 8. Pages: add, different size and orientation.
    await page.getByRole('button', { name: 'Add page' }).first().click();
    await page.waitForTimeout(300);
    s = await scene();
    let fs2 = frames(s);
    check('add page creates a second page after the first', fs2.length === 2);
    await page.getByRole('tab', { name: 'Page', exact: true }).click();
    await page.getByLabel('Size', { exact: true }).selectOption('A5');
    await page.getByRole('radio', { name: 'Landscape' }).click();
    await page.waitForTimeout(200);
    s = await scene();
    fs2 = frames(s);
    check(
      'pages can have different sizes and orientations',
      near(fs2[1].width / K, 210) &&
        near(fs2[1].height / K, 148) &&
        near(fs2[0].width / K, 210) &&
        near(fs2[0].height / K, 297),
    );
    const overlaps = (a, b) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    check('automatic arrangement keeps pages apart', !overlaps(fs2[0], fs2[1]));

    // 9. Drag the rectangle from page 1 to page 2.
    await page.getByRole('button', { name: 'Fit all pages' }).click();
    await page.waitForTimeout(600);
    s = await scene();
    [p1] = frames(s);
    const p2 = frames(s)[1];
    rect = s.elements.find((e) => e.type === 'rectangle');
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), rect.id);
    from = toScreen(s, rect.x + 2, rect.y + rect.height / 2);
    const target = toScreen(s, p2.x + 30 * K + 2, p2.y + 40 * K + rect.height / 2);
    await drag(from, target, { steps: 30 });
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    l = local(rect, p2);
    check(
      'a component can be dragged onto another page',
      rect.frameId === p2.id && l.x > 0 && l.x < 210,
    );

    // 10. Guides: drag from the ruler, snap to the grid, drag back to delete.
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), p2.id);
    await page.waitForTimeout(100);
    s = await scene();
    const ruler = await page.locator('.doc-ruler--x').boundingBox();
    const guideY = toScreen(s, p2.x, p2.y + 51.2 * K).y;
    await drag({ x: ruler.x + 200, y: ruler.y + 10 }, { x: ruler.x + 200, y: guideY });
    s = await scene();
    let guides = frames(s)[1].page.guides;
    check(
      'a guide dragged from the ruler snaps to the grid',
      guides.length === 1 && guides[0].axis === 'y' && near(guides[0].position, 50, 1e-6),
    );
    await page.getByRole('tab', { name: 'Grid & guides' }).click();
    await page.locator('.doc-guideadd select').selectOption('x');
    const pos = page.locator('.doc-guideadd input');
    await pos.fill('105');
    await pos.press('Enter');
    await page.locator('.doc-guideadd').getByRole('button', { name: 'Add' }).click();
    s = await scene();
    guides = frames(s)[1].page.guides;
    check(
      'a guide can be added at an exact coordinate',
      guides.some((g) => g.axis === 'x' && g.position === 105),
    );
    const hit = page.locator('.doc-guidehit--y').first();
    const hb = await hit.boundingBox();
    await drag({ x: hb.x + 40, y: hb.y + 3 }, { x: hb.x + 40, y: ruler.y + 8 });
    s = await scene();
    check('dragging a guide back onto the ruler deletes it', frames(s)[1].page.guides.length === 1);

    // 11. Undo / redo across page operations.
    const undo = () =>
      page.locator('.doc-area .capture-dock').getByRole('button', { name: 'Undo' }).click();
    const redo = () =>
      page.locator('.doc-area .capture-dock').getByRole('button', { name: 'Redo' }).click();
    await undo();
    await page.waitForTimeout(100);
    s = await scene();
    check('undo restores the deleted guide', frames(s)[1].page.guides.length === 2);
    await redo();
    await page.waitForTimeout(100);
    s = await scene();
    check('redo removes it again', frames(s)[1].page.guides.length === 1);

    // 12. Page operations: duplicate, reorder, delete.
    await page.getByRole('button', { name: 'Duplicate page' }).click();
    await page.waitForTimeout(200);
    s = await scene();
    check(
      'duplicate page copies the page and its content',
      frames(s).length === 3 && s.elements.filter((e) => e.type === 'rectangle').length === 2,
    );
    await page.getByRole('button', { name: 'Move up' }).click();
    await page.waitForTimeout(200);
    const names = await page.locator('.doc-pagerow__name').allInnerTexts();
    check('reordering pages updates the page list', names.length === 3 && names[1].includes('(2)'));
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Delete page' }).click();
    await page.waitForTimeout(200);
    s = await scene();
    check(
      'deleting a page removes it and its content',
      frames(s).length === 2 && s.elements.filter((e) => e.type === 'rectangle').length === 1,
    );

    // 13. Arrow keys move by the configured mm step.
    rect = s.elements.find((e) => e.type === 'rectangle');
    const pageOfRect = frames(s).find((f) => f.id === rect.frameId);
    const start = local(rect, pageOfRect);
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), rect.id);
    await page.locator('.doc-editor .excalidraw').press('ArrowRight');
    await page.locator('.doc-editor .excalidraw').press('Shift+ArrowDown');
    s = await scene();
    rect = s.elements.find((e) => e.type === 'rectangle');
    const moved = local(
      rect,
      frames(s).find((f) => f.id === rect.frameId),
    );
    check(
      'arrow keys move 1 mm, Shift + arrow 10 mm',
      near(moved.x - start.x, 1, 1e-6) && near(moved.y - start.y, 10, 1e-6),
    );

    // ── Phase 2: layout containers ──
    const inkdesk = (id) =>
      page.evaluate((i) => {
        const e = window.__inkdeskDocumentAPI.getSceneElements().find((x) => x.id === i);
        return (
          e && {
            x: e.x,
            y: e.y,
            width: e.width,
            height: e.height,
            frameId: e.frameId,
            ...e.customData?.inkdesk,
          }
        );
      }, id);
    const childrenOf = (s2, id) =>
      s2.elements.filter((e) => e.item?.parentId === id).sort((a, b) => a.x - b.x || a.y - b.y);
    const sceneL = () =>
      page.evaluate(() =>
        window.__inkdeskDocumentAPI
          .getSceneElements()
          .filter((e) => e.id !== 'inkdesk-document-data')
          .map((e) => ({
            id: e.id,
            type: e.type,
            x: e.x,
            y: e.y,
            width: e.width,
            height: e.height,
            frameId: e.frameId,
            item: e.customData?.inkdesk?.item,
            layout: e.customData?.inkdesk?.layout,
          })),
      );
    await page.getByRole('tab', { name: 'Layout', exact: true }).first().click();
    await page.locator('.doc-library').waitFor();
    check(
      'the layout library lists column, grid and composite presets',
      (await page.locator('.doc-preset').count()) >= 50,
    );
    await page.locator('.doc-library input[type=search]').fill('30/70');
    check('library search filters presets', (await page.locator('.doc-preset').count()) === 1);
    await page.locator('.doc-preset', { hasText: 'Two columns 30/70' }).click();
    await page.waitForTimeout(300);
    let ls = await sceneL();
    const cols = ls.find(
      (e) => e.layout?.mode === 'grid' && JSON.stringify(e.layout.columnSizes) === '[3,7]',
    );
    const colKids = ls.filter((e) => e.item?.parentId === cols?.id).sort((a, b) => a.x - b.x);
    check(
      'a column preset is a grid container whose columns follow its 30/70 weights',
      cols && colKids.length === 2 && Math.abs(colKids[0].width / colKids[1].width - 3 / 7) < 0.01,
    );
    // Column boundary drag on the canvas.
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), cols.id);
    await page.waitForTimeout(150);
    const handle = page.locator('.doc-colhandle').first();
    const hb2 = await handle.boundingBox();
    await drag({ x: hb2.x + 4, y: hb2.y + 20 }, { x: hb2.x + 4 + 40, y: hb2.y + 20 });
    ls = await sceneL();
    const colsAfter = ls.find((e) => e.id === cols.id);
    const kidsAfter = ls.filter((e) => e.item?.parentId === cols.id).sort((a, b) => a.x - b.x);
    check(
      'dragging a column line on the canvas resizes the columns',
      colsAfter.layout.columnSizes[0] > 3 * (colsAfter.layout.columnSizes[1] / 7) &&
        kidsAfter[0].width > colKids[0].width + 5,
    );
    // Switch layout mode: children are kept.
    await page.getByRole('tab', { name: 'Layout', exact: true }).last().click();
    await page.getByLabel('Layout mode').selectOption('vertical');
    await page.waitForTimeout(200);
    ls = await sceneL();
    const stacked = ls.filter((e) => e.item?.parentId === cols.id).sort((a, b) => a.y - b.y);
    check(
      'changing a grid into a vertical stack keeps and re-stacks its children',
      stacked.length === 2 &&
        stacked[1].y >= stacked[0].y + stacked[0].height - 0.01 &&
        Math.abs(stacked[0].x - stacked[1].x) < 0.01,
    );
    // Drag a new rectangle into the stack: it joins and is laid out.
    s = await scene();
    const contFrame = frames(s).find((f) => f.id === colsAfter.frameId);
    const idsBefore = new Set((await sceneL()).map((e) => e.id));
    await page.evaluate(() => window.__inkdeskDocumentAPI.setActiveTool({ type: 'rectangle' }));
    const cNow = (await sceneL()).find((e) => e.id === cols.id);
    // Drawn on the other page, then dragged across into the stack.
    const otherPage = frames(s).find((f) => f.id !== contFrame.id);
    const free1 = toScreen(s, otherPage.x + 30 * K, otherPage.y + 60 * K);
    await drag(free1, { x: free1.x + 30, y: free1.y + 20 });
    ls = await sceneL();
    const newcomer = ls.find((e) => !idsBefore.has(e.id) && e.type === 'rectangle');
    check(
      'a rectangle drawn outside the stack stays free',
      newcomer && !newcomer.item?.parentId && newcomer.frameId === otherPage.id,
    );
    s = await scene();
    const st = s; // camera
    const c2 = ls.find((e) => e.id === cols.id);
    await page.keyboard.press('Escape');
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), newcomer.id);
    const nFrom = toScreen(st, newcomer.x + 1, newcomer.y + newcomer.height / 2);
    const nTo = toScreen(st, c2.x + c2.width / 2, c2.y + c2.height - 3);
    // Ctrl: no snapping, so the drop lands exactly in the stack's bottom padding.
    await drag(nFrom, nTo, { steps: 25, ctrl: true });
    ls = await sceneL();
    const joined = ls.find((e) => e.id === newcomer.id);
    const stack3 = ls.filter((e) => e.item?.parentId === cols.id).sort((a, b) => a.y - b.y);
    check(
      'dropping an element on a stack makes it a laid-out child',
      joined.item?.parentId === cols.id && stack3.length === 3 && stack3[2].id === newcomer.id,
    );
    // Moving the container moves its children with it.
    const before3 = stack3.map((e) => [e.x, e.y]);
    const c3 = ls.find((e) => e.id === cols.id);
    await page.evaluate((id) => window.__inkdeskDocumentAPI.selection.select(id), cols.id);
    const cFrom = toScreen(st, c3.x + 0.5, c3.y + c3.height / 2);
    await drag(cFrom, { x: cFrom.x + 0, y: cFrom.y + 60 }, { ctrl: true });
    ls = await sceneL();
    const c4 = ls.find((e) => e.id === cols.id);
    const after3 = stack3.map((e) => ls.find((x) => x.id === e.id)).map((e) => [e.x, e.y]);
    const dy = c4.y - c3.y;
    check(
      'dragging a container carries its contents',
      dy > 10 &&
        after3.every(
          (p, i) =>
            Math.abs(p[1] - before3[i][1] - dy) < 0.01 && Math.abs(p[0] - before3[i][0]) < 0.01,
        ),
    );
    // Undo the move: everything returns together.
    await page.locator('.doc-area .capture-dock').getByRole('button', { name: 'Undo' }).click();
    await page.waitForTimeout(150);
    ls = await sceneL();
    check(
      'undo returns the container and its contents together',
      Math.abs(ls.find((e) => e.id === cols.id).y - c3.y) < 0.01 &&
        stack3.every((e, i) => Math.abs(ls.find((x) => x.id === e.id).y - before3[i][1]) < 0.01),
    );
    await page.getByRole('tab', { name: 'Pages', exact: true }).click();

    // ── Phase 3: templates, structure, dynamic fields, master pages ──
    const texts = () =>
      page.evaluate(() =>
        window.__inkdeskDocumentAPI
          .getSceneElements()
          .filter((e) => e.type === 'text')
          .map((e) => ({
            id: e.id,
            text: e.text,
            frameId: e.frameId,
            template: e.customData?.inkdesk?.template,
            inherited: !!e.customData?.inkdesk?.inherited,
          })),
      );
    const docData = () =>
      page.evaluate(
        () =>
          window.__inkdeskDocumentAPI
            .getSceneElements()
            .find((e) => e.id === 'inkdesk-document-data')?.customData?.inkdesk?.documentData,
      );
    const sideTab = (name) =>
      page.locator('.doc-tabs--side').getByRole('tab', { name, exact: true }).click();
    await sideTab('Templates');
    await page.locator('.doc-templates .doc-preset', { hasText: 'Cover page' }).click();
    await page.waitForTimeout(400);
    s = await scene();
    const cover = frames(s).find((f) => f.name === 'Cover page');
    let tx = await texts();
    check(
      'a cover page from a template shows the document title through its field',
      cover &&
        tx.some(
          (t) =>
            t.frameId === cover.id &&
            t.template?.includes('document.title') &&
            t.text === 'Untitled document',
        ),
    );
    // Structure: a chapter on the cover page, then a contents page that lists it.
    await sideTab('Structure');
    await page.locator('.doc-structure__add select').selectOption('chapter');
    await page
      .locator('.doc-structure__add')
      .getByRole('button', { name: 'Add', exact: true })
      .click();
    await page.waitForTimeout(200);
    let data = await docData();
    check(
      'adding a chapter stores it in the document structure, linked to the current page',
      data.structure.length === 1 &&
        data.structure[0].type === 'chapter' &&
        data.structure[0].pageId === cover.id,
    );
    const titleInput = page.locator('.doc-treetitle').first();
    await titleInput.fill('Getting started');
    await titleInput.press('Enter');
    await page.waitForTimeout(200);
    await sideTab('Templates');
    await page.locator('.doc-templates .doc-preset', { hasText: 'Table of contents' }).click();
    await page.waitForTimeout(500);
    tx = await texts();
    s = await scene();
    const tocPage = frames(s).find((f) => f.name === 'Table of contents');
    const coverNumber = frames(s).findIndex((f) => f.id === cover.id) + 1;
    const tocText = tx.find((t) => t.frameId === tocPage.id && t.template === '{{toc}}');
    check(
      'the table of contents lists the chapter with its page number',
      tocText &&
        tocText.text.includes('1  Getting started') &&
        tocText.text.trim().endsWith(String(coverNumber)),
    );
    // Undo / redo of a structure change.
    await page.locator('.doc-area .capture-dock').getByRole('button', { name: 'Undo' }).click(); // the TOC page
    await page.locator('.doc-area .capture-dock').getByRole('button', { name: 'Undo' }).click(); // the title
    await page.waitForTimeout(200);
    data = await docData();
    check('undo reverts a structure change', data.structure[0].title === 'Chapter');
    await page.locator('.doc-area .capture-dock').getByRole('button', { name: 'Redo' }).click();
    await page.locator('.doc-area .capture-dock').getByRole('button', { name: 'Redo' }).click();
    await page.waitForTimeout(300);
    data = await docData();
    check('redo restores it', data.structure[0].title === 'Getting started');
    // Master page with a page number on it, applied to all pages.
    await sideTab('Masters');
    await page.locator('.doc-masters').getByRole('button', { name: 'Create master' }).click();
    await page.waitForTimeout(400);
    await sideTab('Structure');
    await page.locator('.doc-comp', { hasText: 'Page counter' }).click();
    await page.waitForTimeout(200);
    tx = await texts();
    s = await scene();
    const masterFrame = s.elements.find((e) => e.type === 'frame' && e.page?.master);
    check(
      'a field on a master page shows the field itself',
      tx.some(
        (t) => t.frameId === masterFrame.id && t.text === '{{page.current}} / {{page.total}}',
      ),
    );
    await sideTab('Masters');
    await page.locator('.doc-masterapply select').selectOption('all');
    await page.locator('.doc-masterapply').getByRole('button', { name: 'Apply master' }).click();
    await page.waitForTimeout(500);
    s = await scene();
    tx = await texts();
    const docPages = frames(s).filter((f) => !f.page?.master);
    const counters = docPages.map((f) => tx.find((t) => t.frameId === f.id && t.inherited)?.text);
    check(
      'every page shows its own number from the master page',
      counters.every((t, i) => t === `${i + 1} / ${docPages.length}`),
    );
    // Reordering pages renumbers them.
    await sideTab('Pages');
    await page
      .locator('.doc-pagerow')
      .nth(docPages.length - 1)
      .click();
    await page.getByRole('button', { name: 'Move up' }).click();
    await page.waitForTimeout(500);
    s = await scene();
    tx = await texts();
    const reordered = frames(s).filter((f) => !f.page?.master);
    check(
      'page numbers follow the new order',
      reordered.every(
        (f, i) =>
          tx.find((t) => t.frameId === f.id && t.inherited)?.text ===
          `${i + 1} / ${reordered.length}`,
      ) && reordered[reordered.length - 2].id === docPages[docPages.length - 1].id,
    );

    // 14. Persistence.
    await page.waitForTimeout(1200);
    const saved = await scene();
    await page.reload();
    await page.waitForFunction(() =>
      window.__inkdeskDocumentAPI?.getSceneElements().some((e) => e.type === 'frame'),
    );
    await page.waitForTimeout(300);
    s = await scene();
    const same = (u, v) =>
      u.length === v.length &&
      u.every((e) =>
        v.some(
          (o) =>
            o.id === e.id &&
            near(o.x, e.x, 1e-6) &&
            near(o.y, e.y, 1e-6) &&
            near(o.width, e.width, 1e-6),
        ),
      );
    check(
      'the document reloads with the same pages, guides and content',
      same(saved.elements, s.elements) &&
        frames(s)[0].page.guides.length + frames(s)[1].page.guides.length ===
          frames(saved)[0].page.guides.length + frames(saved)[1].page.guides.length,
    );
    await page.screenshot({ path: path.join(output, 'document.png') });

    // 15. The list shows the document; manuals still open as manuals.
    await page.goto(`http://127.0.0.1:${PORT}/manuals.html#/manuals`);
    await page.locator('.mc-table').waitFor();
    check(
      'the list shows the document with its page count',
      (await page
        .locator('.mc-table tbody tr', { hasText: 'Untitled document' })
        .locator('td')
        .nth(2)
        .innerText()) === String(frames(s).filter((f) => !f.page?.master).length),
    );
    check('no page errors', errors.length === 0);
  } finally {
    if (errors.length) console.error(errors);
    await browser.close();
    server.kill();
  }
  console.log(`\ndocument-ui: ${checks.length} checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
