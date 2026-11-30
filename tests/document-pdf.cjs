// Document Builder PDF export (phase 4) in a real browser: builds a document
// with mixed page sizes, a structure and a TOC, renders the print view (the
// same component the desktop export prints) and prints it with Chromium's PDF
// engine, then checks the PDF itself: page count and physical sizes per page,
// vector text with embedded fonts, internal TOC links, bookmarks, metadata
// title, and that editor overlays are absent. Also the export page plan
// (ranges, chapters) and option sanitizing as pure functions.
// Needs `npm run build`; starts `vite preview` on port 4177.
const { chromium } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');

const PORT = 4177;
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const load = (file) =>
  import(pathToFileURL(path.resolve(__dirname, '../src/features/document/model/', file)).href);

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
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const near = (a, b, eps = 0.6) => Math.abs(a - b) <= eps;

  // ── Pure: export plan ──
  const X = await load('exportPlan.js');
  const pages = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  const structure = [
    {
      id: 'c1',
      type: 'chapter',
      title: 'One',
      pageId: 'b',
      children: [{ id: 's1', type: 'section', title: 'S', pageId: 'c', children: [] }],
    },
    { id: 'c2', type: 'chapter', title: 'Two', pageId: 'e', children: [] },
  ];
  check(
    'export all / current / selected / range',
    X.exportPageIds(pages, structure, {}).join('') === 'abcde' &&
      X.exportPageIds(pages, structure, { range: 'current' }, { activeId: 'c' }).join('') === 'c' &&
      X.exportPageIds(pages, structure, { range: 'selected', pageIds: ['d', 'a'] }).join('') ===
        'ad' &&
      X.exportPageIds(pages, structure, { range: 'range', from: 2, to: 4 }).join('') === 'bcd',
  );
  check(
    'export a chapter or a section',
    X.exportPageIds(pages, structure, { range: 'chapter', nodeId: 'c1' }).join('') === 'bcd' &&
      X.exportPageIds(pages, structure, { range: 'section', nodeId: 's1' }).join('') === 'cd' &&
      X.exportPageIds(pages, structure, { range: 'chapter', nodeId: 'c2' }).join('') === 'e',
  );
  check(
    'export options are sanitized',
    JSON.stringify(X.normalizeExportOptions({ dpi: 1234, range: 'x' })) ===
      JSON.stringify({
        range: 'all',
        from: 1,
        to: 9999,
        pageIds: [],
        nodeId: null,
        dpi: 300,
        watermark: '',
        bookmarks: true,
      }),
  );
  check(
    'images are sized for the chosen DPI',
    X.targetPixels(96, 300) === 300 && X.targetPixels(192, 150) === 300,
  );

  // ── Browser: build a document, print it, read the PDF ──
  const output = path.resolve(__dirname, '../work/document-pdf');
  await fs.mkdir(output, { recursive: true });
  const server = await startPreview();
  const executablePath = BROWSERS.find((file) => existsSync(file));
  const browser = await chromium.launch({ executablePath, headless: true });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => localStorage.setItem('inkdesk.language', 'en'));
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on(
      'console',
      (m) =>
        m.type() === 'error' &&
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
    await page.waitForFunction(() =>
      window.__inkdeskDocumentAPI?.getSceneElements().some((e) => e.type === 'frame'),
    );
    await page.waitForTimeout(400);
    await page.locator('.doc-title').fill('PDF test guide');
    const side = (name) =>
      page.locator('.doc-tabs--side').getByRole('tab', { name, exact: true }).click();
    // Page 2: an A5 landscape page, page 3: cover template, chapter on it, page 4: TOC.
    await page.getByRole('button', { name: 'Add page' }).first().click();
    await page.waitForTimeout(250);
    await page.getByRole('tab', { name: 'Page', exact: true }).click();
    await page.getByLabel('Size', { exact: true }).selectOption('A5');
    await page.getByRole('radio', { name: 'Landscape' }).click();
    await side('Templates');
    await page.locator('.doc-templates .doc-preset', { hasText: 'Chapter cover' }).click();
    await page.waitForTimeout(300);
    await page.locator('.doc-templates .doc-preset', { hasText: 'Table of contents' }).click();
    await page.waitForTimeout(600);
    // Grid, guides and margins are on in the editor (they must not print).
    await page.waitForTimeout(1200); // autosave
    const id = await page.evaluate(() => location.hash.split('/').pop());
    const opts = Buffer.from(JSON.stringify({ range: 'all', dpi: 150, bookmarks: true })).toString(
      'base64',
    );
    const print = await context.newPage();
    print.on('pageerror', (error) => errors.push(error.message));
    await print.goto(`http://127.0.0.1:${PORT}/manuals.html#/docprint/${id}?o=${opts}&noprint`);
    await print.waitForFunction(() => window.__docPrintReady || window.__docPrintFailed, null, {
      timeout: 60000,
    });
    const ready = await print.evaluate(() => window.__docPrintReady);
    check('the print view renders every page', ready && ready.pages === 4);
    check(
      'the print view has no editor overlays',
      (await print.locator('.doc-layer, .doc-ruler, .doc-guidehit').count()) === 0,
    );
    const pdf = await print.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      outline: true,
      tagged: true,
    });
    await fs.writeFile(path.join(output, 'export.pdf'), pdf);
    const text = pdf.toString('latin1');
    const boxes = [
      ...text.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g),
    ].map((m) => [Number(m[3]) - Number(m[1]), Number(m[4]) - Number(m[2])]);
    const pt = (mm) => (mm * 72) / 25.4;
    check('the PDF has one page per document page', boxes.length === 4);
    check(
      'page 1 is A4 portrait (595 × 842 pt)',
      near(boxes[0][0], pt(210)) && near(boxes[0][1], pt(297)),
    );
    check(
      'page 2 is A5 landscape (595 × 420 pt): independent page sizes',
      near(boxes[1][0], pt(210)) && near(boxes[1][1], pt(148)),
    );
    check(
      'text is real text with embedded fonts',
      /\/FontFile2|\/FontFile3|\/FontFile\b/.test(text) && /\/Font\b/.test(text),
    );
    check('the TOC links to pages inside the PDF', /\/Dest|\/GoTo/.test(text));
    check('the PDF has bookmarks from the document structure', /\/Outlines/.test(text));
    check(
      'the PDF title is the document title',
      text.includes('PDF test guide') || /\/Title\s*<FEFF/.test(text),
    );
    // Chapter-only export.
    const chapterNode = await page.evaluate(
      () =>
        window.__inkdeskDocumentAPI.getSceneElements().find((e) => e.id === 'inkdesk-document-data')
          .customData.inkdesk.documentData.structure[0].id,
    );
    const opts2 = Buffer.from(JSON.stringify({ range: 'chapter', nodeId: chapterNode })).toString(
      'base64',
    );
    await print.goto(`http://127.0.0.1:${PORT}/manuals.html#/docprint/${id}?o=${opts2}&noprint`);
    await print.reload();
    await print.waitForFunction(() => window.__docPrintReady || window.__docPrintFailed, null, {
      timeout: 60000,
    });
    const ready2 = await print.evaluate(() => window.__docPrintReady);
    check('a chapter exports from its page to the next chapter', ready2.pages === 2);
    await print.screenshot({ path: path.join(output, 'print-view.png'), fullPage: false });
    check('no page errors', errors.length === 0);
  } finally {
    if (errors.length) console.error(errors);
    await browser.close();
    server.kill();
  }
  console.log(`\ndocument-pdf: ${checks.length} checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
