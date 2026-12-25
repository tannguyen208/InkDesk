// Manuals merged into documents (Playwright, built app): one "new" button
// that starts a document with the Japanese operation-manual pages; the old
// sample manual converted into a document on open (screenshots, numbered
// markers on their pages, {{steps}} lists, structure, variables); the editor
// toolbar is the shared dock of Static Capture (the drawing SDK's own toolbar
// hidden); Listing markers placed with the dock become steps and editing the
// steps text writes back to the markers.
// Needs `npm run build`; starts `vite preview` on port 4178.
const { chromium } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const PORT = 4178;
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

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
  const output = path.resolve(__dirname, '../work/document-manual');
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
        !m.text().includes('Failed to use workers for subsetting') &&
        !m.text().includes('Skipped glyph subsetting') &&
        errors.push(m.text()),
    );
    const scene = () =>
      page.evaluate(() => {
        const els = window.__inkdeskDocumentAPI.getSceneElements();
        const data = els.find((e) => e.id === 'inkdesk-document-data')?.customData?.inkdesk
          ?.documentData;
        return {
          frames: els
            .filter((e) => e.type === 'frame')
            .map((f) => ({ id: f.id, name: f.name, order: f.customData?.inkdesk?.page?.order }))
            .sort((a, b) => a.order - b.order),
          images: els
            .filter((e) => e.type === 'image')
            .map((e) => ({ id: e.id, frameId: e.frameId })),
          markers: els
            .filter((e) => e.customData?.inkdesk?.kind === 'listing')
            .map((e) => ({
              id: e.id,
              frameId: e.frameId,
              note: e.customData.inkdesk.note,
              number: e.customData.inkdesk.number,
            })),
          steps: els
            .filter((e) => e.type === 'text' && e.customData?.inkdesk?.template === '{{steps}}')
            .map((e) => ({ id: e.id, frameId: e.frameId, text: e.text })),
          texts: els
            .filter((e) => e.type === 'text')
            .map((e) => ({
              frameId: e.frameId,
              text: e.text,
              template: e.customData?.inkdesk?.template,
            })),
          data,
        };
      });
    const ready = async (pages) => {
      await page.waitForFunction(
        (n) =>
          window.__inkdeskDocumentAPI?.getSceneElements().filter((e) => e.type === 'frame')
            .length >= n,
        pages,
        { timeout: 60000 },
      );
      await page.waitForTimeout(800);
    };

    // ── The list: one button for new documents ──
    await page.goto(`http://127.0.0.1:${PORT}/manuals.html#/manuals`);
    await page.locator('.mc-table tbody tr').first().waitFor();
    const headButtons = await page.locator('.mc-pagehead button').allInnerTexts();
    check(
      'the list has a single "new" button',
      headButtons.filter((t) => /new/i.test(t)).length === 1 &&
        !headButtons.some((t) => /new document/i.test(t)),
    );

    // ── The sample (old-format) manual converts into a document ──
    await page.locator('.mc-table tbody tr').first().locator('a').first().click();
    await ready(10);
    let s = await scene();
    check(
      'the old manual opens as a document: cover, contents, 7 content pages, support',
      s.frames.length === 10 && s.frames[1].name === '目次' && s.frames[9].name === 'サポート',
    );
    check(
      'its screenshots are images on their pages',
      s.images.length === 7 && s.images.every((i) => i.frameId),
    );
    check(
      'numbered markers keep their step texts and sit on their pages',
      s.markers.length === 21 && s.markers.every((m) => m.frameId && m.note),
    );
    const firstSteps = s.steps.find((st) => st.frameId === s.frames[2].id);
    check(
      'each content page lists its steps from the markers',
      firstSteps && firstSteps.text.startsWith('1. ') && firstSteps.text.split('\n').length === 3,
    );
    check(
      'chapters and pages become the document structure',
      s.data.structure.length === 5 &&
        s.data.structure.every((n) => n.type === 'chapter' && n.children.length >= 1),
    );
    const toc = s.texts.find((t) => t.template === '{{toc}}');
    check(
      'the contents page lists the chapters with page numbers',
      toc && toc.text.includes('1  施工計画書での利用') && /·····\s+3/.test(toc.text),
    );
    check(
      'manual metadata became document variables',
      s.data.variables['document.version'] === '1.20.00' &&
        s.data.variables['software.name'] === 'InkDesk 3D Illustration',
    );
    await page.waitForTimeout(1200); // autosave
    const stored = await page.evaluate(() =>
      Object.values(JSON.parse(localStorage.getItem('inkdesk.manuals.dev')).manuals).map((d) => ({
        kind: d.kind,
        legacy: !!d.document?.legacyManual,
      })),
    );
    check(
      'the converted document is stored, keeping the source manual',
      stored.every((d) => d.kind === 'document') && stored.some((d) => d.legacy),
    );
    await page.screenshot({ path: path.join(output, 'converted.png') });

    // ── One toolbar: the shared dock ──
    check(
      'the editor shows the shared dock (as in Static Capture)',
      (await page.locator('.doc-area .floating-dock.capture-dock').count()) === 1,
    );
    check(
      "the drawing SDK's own shapes toolbar is hidden",
      await page.evaluate(() => {
        const el = document.querySelector('.doc-editor .excalidraw .App-menu_top .shapes-section');
        return !el || getComputedStyle(el).display === 'none';
      }),
    );
    await page
      .locator('.doc-area .capture-dock')
      .getByRole('button', { name: 'Rectangle' })
      .click();
    check(
      'dock tools drive the editor',
      (await page.evaluate(() => window.__inkdeskDocumentAPI.getAppState().activeTool.type)) ===
        'rectangle',
    );
    await page.keyboard.press('Escape');

    // ── New document = operation manual starter ──
    await page.goto(`http://127.0.0.1:${PORT}/manuals.html#/manuals`);
    await page.locator('.mc-table tbody tr').first().waitFor();
    await page.locator('.mc-pagehead button', { hasText: /new/i }).click();
    // The starter dialog opens with the full manual picked by default.
    await page.locator('.mc-dialog .mc-btn--primary').click();
    await ready(12);
    s = await scene();
    check(
      'a new document starts with the Japanese manual starter set',
      s.frames.length === 12 &&
        s.data.structure.map((n) => n.type).join() === 'chapter,chapter,appendix' &&
        s.data.structure[0].children.length === 3,
    );
    const content = s.frames[6];
    check(
      'the content page has a screenshot area and a steps list',
      s.steps.some((st) => st.frameId === content.id) &&
        s.texts.some((t) => t.frameId === content.id && t.template === '{{section.title}}'),
    );

    // Listing markers placed with the dock become the steps.
    await page.evaluate((id) => {
      const api = window.__inkdeskDocumentAPI;
      const f = api.getSceneElements().find((e) => e.id === id);
      api.setViewport({ target: f, fit: 'contain' });
    }, content.id);
    await page.waitForTimeout(400);
    await page.locator('.doc-area .capture-dock .listing-tool').click();
    const area = await page.locator('.doc-area').boundingBox();
    const at = await page.evaluate((id) => {
      const api = window.__inkdeskDocumentAPI;
      const f = api.getSceneElements().find((e) => e.id === id);
      const st = api.getAppState();
      const K = 96 / 25.4;
      const p = (x, y) => ({
        x: (f.x + x * K + st.scrollX) * st.zoom.value,
        y: (f.y + y * K + st.scrollY) * st.zoom.value,
      });
      return [p(60, 80), p(120, 100)];
    }, content.id);
    for (const p of at) {
      await page.mouse.click(area.x + p.x, area.y + p.y);
      await page.waitForTimeout(250);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    s = await scene();
    const placed = s.markers.filter((m) => m.frameId === content.id);
    check('markers placed with the Listing tool belong to the page', placed.length === 2);
    let steps = s.steps.find((st) => st.frameId === content.id);
    check(
      'the steps list numbers the new markers',
      /^1\. ?\n2\. ?$/.test(steps.text.replace(/\u200b/g, '').trim()) ||
        steps.text.split('\n').length === 2,
    );
    // Editing the steps text writes the notes back.
    await page.evaluate((id) => {
      const api = window.__inkdeskDocumentAPI;
      api.updateScene({
        elements: api.getSceneElementsIncludingDeleted().map((e) =>
          e.id === id
            ? {
                ...e,
                text: '1. Click Start\n2. Choose Settings',
                originalText: '1. Click Start\n2. Choose Settings',
                version: e.version + 1,
              }
            : e,
        ),
      });
    }, steps.id);
    await page.waitForTimeout(800);
    s = await scene();
    const notes = s.markers
      .filter((m) => m.frameId === content.id)
      .sort((a, b) => a.number - b.number)
      .map((m) => m.note);
    steps = s.steps.find((st) => st.frameId === content.id);
    check(
      'editing the steps text updates the markers (two-way)',
      notes.join('|') === 'Click Start|Choose Settings' &&
        steps.text === '1. Click Start\n2. Choose Settings',
    );
    await page.screenshot({ path: path.join(output, 'starter.png') });
    check('no page errors', errors.length === 0);
  } finally {
    if (errors.length) console.error(errors);
    await browser.close();
    server.kill();
  }
  console.log(`\ndocument-manual: ${checks.length} checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
