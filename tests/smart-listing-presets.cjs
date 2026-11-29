// Every Smart Listing preset on the real canvas (renderer suite): place two
// nodes, click the top of the first (selects it, does not place), resize it
// with the editor's corner handle, release, renumber (delete the second) and
// compare shapes. Writes work/presets/report.json and screenshots.
// Needs a served build (npm run build; npx vite preview --host 127.0.0.1 --port 4174).
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const BROWSERS = [
  process.env.INKDESK_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
fs.mkdirSync('work/presets', { recursive: true });

(async () => {
  const b = await chromium.launch({
    executablePath: BROWSERS.find((f) => fs.existsSync(f)),
    headless: true,
  });
  const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    localStorage.clear();
    window.inkdesk = {
      isTest: true,
      readRecovery: async () => null,
      writeRecovery: async () => {},
      onBeforeClose: () => () => {},
      onMode: () => () => {},
      getMode: async () => ({ passThrough: false }),
      startDrawing: async () => {},
      setInteractiveRegions() {},
      setInteractionLock() {},
    };
  });
  await p.goto(process.env.INKDESK_URL || 'http://127.0.0.1:4174');
  await p.waitForFunction(() => window.__inkdeskAPI);
  await p.mouse.move(700, 450);
  await p.keyboard.press('n');
  for (let i = 0; i < 12; i++) await p.keyboard.press('BracketRight');
  await p.locator('.sl-preset-more').click();
  const count = await p.locator('.sl-thumb__pick').count();
  const names = await p.locator('.sl-thumb__pick').evaluateAll((n) => n.map((x) => x.title));
  await p.keyboard.press('Escape');

  // Geometry of node #order (all its elements), in page coordinates.
  const node = (order) =>
    p.evaluate((order) => {
      const api = window.__inkdeskAPI;
      const els = api.getSceneElements();
      const body = els
        .filter((e) => e.customData?.inkdesk?.kind === 'listing')
        .sort((a, b) => a.customData.inkdesk.order - b.customData.inkdesk.order)[order];
      if (!body) return null;
      const mine = els.filter(
        (e) => e.id === body.id || e.customData?.inkdesk?.markerId === body.id,
      );
      const label = mine.find((e) => e.customData?.inkdesk?.kind === 'listing-label');
      let x1 = Infinity,
        y1 = Infinity,
        x2 = -Infinity,
        y2 = -Infinity;
      for (const e of mine) {
        const xs = e.points ? e.points.map((q) => e.x + q[0]) : [e.x, e.x + e.width];
        const ys = e.points ? e.points.map((q) => e.y + q[1]) : [e.y, e.y + e.height];
        x1 = Math.min(x1, ...xs);
        y1 = Math.min(y1, ...ys);
        x2 = Math.max(x2, ...xs);
        y2 = Math.max(y2, ...ys);
      }
      const s = api.getAppState();
      const toPage = (x, y) => ({
        x: (x + s.scrollX) * s.zoom.value + s.offsetLeft,
        y: (y + s.scrollY) * s.zoom.value + s.offsetTop,
      });
      const a = toPage(x1, y1),
        c = toPage(x2, y2);
      const lc = label ? toPage(label.x + label.width / 2, label.y + label.height / 2) : null;
      return {
        id: body.id,
        type: body.type,
        parts: mine.length,
        x1: a.x,
        y1: a.y,
        x2: c.x,
        y2: c.y,
        w: c.x - a.x,
        h: c.y - a.y,
        font: label?.fontSize ?? 0,
        text: label?.text ?? '',
        // Label centre relative to the node box (0..1), to see if it drifts.
        lx: lc ? (lc.x - a.x) / (c.x - a.x) : null,
        ly: lc ? (lc.y - a.y) / (c.y - a.y) : null,
        connectors: els.filter((e) => e.customData?.inkdesk?.kind === 'listing-connector').length,
      };
    }, order);

  const rows = [];
  for (let i = 0; i < count; i++) {
    await p.evaluate(() => window.__inkdeskAPI.updateScene({ elements: [] }));
    await p.locator('.sl-preset-more').click();
    await p.locator('.sl-thumb__pick').nth(i).click();
    await p.mouse.click(560, 430);
    const placed = await node(0);
    // Click just inside the top of the node: Listing must select it, not place a new one.
    const top = await p.evaluate((id) => {
      const api = window.__inkdeskAPI;
      const e = api.getSceneElements().find((x) => x.id === id);
      const xs = e.points ? e.points.map((q) => e.x + q[0]) : [e.x, e.x + e.width];
      const ys = e.points ? e.points.map((q) => e.y + q[1]) : [e.y, e.y + e.height];
      const s = api.getAppState();
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
        y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.15;
      return {
        x: (cx + s.scrollX) * s.zoom.value + s.offsetLeft,
        y: (y + s.scrollY) * s.zoom.value + s.offsetTop,
      };
    }, placed.id);
    await p.mouse.click(top.x, top.y);
    const hitTop =
      (await p.evaluate(
        () =>
          window.__inkdeskAPI
            .getSceneElements()
            .filter((e) => e.customData?.inkdesk?.kind === 'listing').length,
      )) === 1;
    await p.mouse.click(900, 430);
    const second = await node(1);
    await p.screenshot({
      path: `work/presets/${String(i + 1).padStart(2, '0')}-a-placed.png`,
      clip: { x: 360, y: 250, width: 760, height: 380 },
    });
    // Select node 1 with the selection tool (click on its label), then drag
    // its group's top-right corner handle outwards.
    await p.keyboard.press('Escape');
    await p.keyboard.press('v');
    await p.evaluate((id) => {
      const api = window.__inkdeskAPI;
      const els = api.getSceneElements();
      const body = els.find((e) => e.id === id);
      const ids = Object.fromEntries(
        els
          .filter((e) => e.id === id || e.customData?.inkdesk?.markerId === id)
          .map((e) => [e.id, true]),
      );
      api.updateScene({
        appState: { selectedElementIds: ids, selectedGroupIds: { [body.groupIds[0]]: true } },
      });
    }, placed.id);
    await p.waitForTimeout(80);
    const hx = placed.x2 + 6,
      hy = placed.y1 - 5;
    await p.mouse.move(hx, hy);
    await p.mouse.down();
    await p.mouse.move(hx + 80, hy - 40, { steps: 8 });
    const dragging = await node(0);
    await p.mouse.up();
    await p.waitForTimeout(250);
    const released = await node(0);
    await p.screenshot({
      path: `work/presets/${String(i + 1).padStart(2, '0')}-b-resized.png`,
      clip: { x: 360, y: 150, width: 760, height: 480 },
    });
    // Renumber: delete the second node.
    await p.evaluate((id) => {
      const api = window.__inkdeskAPI;
      const els = api.getSceneElements();
      api.updateScene({
        elements: els.map((e) =>
          e.id === id || e.customData?.inkdesk?.markerId === id
            ? { ...e, isDeleted: true, version: e.version + 1 }
            : e,
        ),
      });
    }, second.id);
    await p.waitForTimeout(150);
    const renumbered = await node(0);
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    const resized = dragging.w > placed.w * 1.15;
    const ratio = (n) => n.w / n.h;
    const row = {
      n: i + 1,
      preset: names[i],
      type: placed.type,
      parts: placed.parts,
      label: placed.text,
      placedWH: `${placed.w.toFixed(0)}×${placed.h.toFixed(0)}`,
      dragWH: `${dragging.w.toFixed(0)}×${dragging.h.toFixed(0)}`,
      releasedWH: `${released.w.toFixed(0)}×${released.h.toFixed(0)}`,
      font: `${placed.font.toFixed(1)}→${dragging.font.toFixed(1)}→${released.font.toFixed(1)}`,
      resized,
      keepsDrag:
        near(released.w, dragging.w, Math.max(2, dragging.w * 0.04)) &&
        near(released.h, dragging.h, Math.max(2, dragging.h * 0.04)),
      keepsRatio: near(ratio(released), ratio(placed), ratio(placed) * 0.06),
      fontScales: released.font > placed.font * 1.15,
      labelStays: near(released.lx, placed.lx, 0.06) && near(released.ly, placed.ly, 0.06),
      renumbered: renumbered.text,
      keepsAfterRenumber:
        near(renumbered.w, released.w, 1.5) && near(renumbered.h, released.h, 1.5),
      connectorsBefore: placed.connectors,
      hitTop,
    };
    rows.push(row);
    await p.keyboard.press('n');
  }
  fs.writeFileSync('work/presets/report.json', JSON.stringify({ rows, errors }, null, 2));
  await b.close();
  const checks = [
    'resized',
    'keepsDrag',
    'keepsRatio',
    'fontScales',
    'labelStays',
    'keepsAfterRenumber',
    'hitTop',
  ];
  const failed = rows.filter((row) => checks.some((k) => !row[k]));
  for (const row of rows) {
    const bad = checks.filter((k) => !row[k]);
    console.log(
      (bad.length ? 'FAIL ' : 'PASS ') +
        `${row.n} ${row.preset}` +
        (bad.length ? ' — ' + bad.join(', ') : ''),
    );
  }
  if (rows.length !== 36) console.log('FAIL expected 36 presets, got ' + rows.length);
  if (errors.length) console.log('FAIL runtime errors: ' + errors.join(' | '));
  console.log(`smart-listing-presets: ${rows.length - failed.length}/${rows.length} presets pass`);
  if (failed.length || rows.length !== 36 || errors.length) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
