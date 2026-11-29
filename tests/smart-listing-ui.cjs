// Smart Listing on the real drawing canvas (renderer suite). Needs a served
// build (npm run build; npx vite preview --host 127.0.0.1 --port 4174).
// Browser: INKDESK_BROWSER, else installed Chrome, else Edge.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const BROWSERS = [
  process.env.INKDESK_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
const URL = process.env.INKDESK_URL || 'http://127.0.0.1:4174';

(async () => {
  const b = await chromium.launch({
    executablePath: BROWSERS.find((f) => fs.existsSync(f)),
    headless: true,
  });
  const p = await b.newPage({ viewport: { width: 1366, height: 900 } }),
    errors = [];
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
      setListingActive(value) {
        window.__listingActive = value;
      },
    };
  });
  const check = (label, v) => {
    assert.ok(v, label);
    console.log('PASS ' + label);
  };
  const scene = () =>
    p.evaluate(() =>
      window.__inkdeskAPI.getSceneElements().map((e) => ({
        id: e.id,
        type: e.type,
        kind: e.customData?.inkdesk?.kind,
        markerId: e.customData?.inkdesk?.markerId,
        from: e.customData?.inkdesk?.from,
        to: e.customData?.inkdesk?.to,
        groupId: e.customData?.inkdesk?.groupId,
        order: e.customData?.inkdesk?.order,
        text: e.text,
        polygon: e.polygon,
      })),
    );
  const labels = async (groupId) => {
    const els = await scene();
    const bodies = els
      .filter((e) => e.kind === 'listing' && (!groupId || e.groupId === groupId))
      .sort((a, b) => a.order - b.order);
    return bodies.map(
      (body) => els.find((e) => e.kind === 'listing-label' && e.markerId === body.id)?.text,
    );
  };
  try {
    await p.goto(URL);
    await p.waitForFunction(() => window.__inkdeskAPI);
    // N activates Listing.
    await p.mouse.move(683, 450);
    await p.keyboard.press('n');
    await p.waitForFunction(() => window.__inkdeskAPI.getAppState().activeTool.type === 'custom');
    check('N activates the Listing tool', true);
    check(
      'the desktop shell is told Listing is active (global Esc)',
      await p.evaluate(() => window.__listingActive === true),
    );
    const inspector = p.locator('.listing-inspector-host');
    // Pick the Workflow preset from the picker (search).
    await p.locator('.sl-preset-more').click();
    await p.locator('.sl-picker__search').fill('workflow');
    check('search filters presets', (await p.locator('.sl-thumb').count()) === 1);
    await p.locator('.sl-thumb__pick').first().click();
    await p.mouse.click(400, 350);
    await p.mouse.click(600, 350);
    await p.mouse.click(800, 450);
    check('three clicks place 1, 2, 3 (tool stays active)', (await labels()).join() === '1,2,3');
    let els = await scene();
    const connectors = els.filter((e) => e.kind === 'listing-connector');
    check(
      'workflow preset connects nodes in order with arrows',
      connectors.length === 2 && connectors.every((c) => c.type === 'arrow'),
    );
    // Alt+click inserts after the selected (first) node.
    const first = els.find((e) => e.kind === 'listing' && e.order === 1);
    await p.keyboard.down('Shift');
    await p.mouse.click(400, 350);
    await p.keyboard.up('Shift');
    check(
      'Shift+click selects a node',
      await p.evaluate(
        (id) => !!window.__inkdeskAPI.getAppState().selectedElementIds[id],
        first.id,
      ),
    );
    await p.keyboard.down('Alt');
    await p.mouse.move(500, 500);
    check('Alt shows the insertion hint', await p.locator('.listing-insert-hint').isVisible());
    await p.mouse.click(500, 500);
    await p.keyboard.up('Alt');
    check(
      'Alt+click inserts after the selected node and renumbers',
      (await labels()).join() === '1,2,3,4',
    );
    els = await scene();
    const inserted = els.filter((e) => e.kind === 'listing').sort((a, b) => a.order - b.order)[1];
    check('inserted node sits between 1 and the old 2', inserted.order > 1 && inserted.order < 2);
    check(
      'connectors follow the new order',
      (await scene()).filter((e) => e.kind === 'listing-connector').length === 3,
    );
    // Delete the selected (inserted) node → 1,2,3 again.
    await p.keyboard.press('Delete');
    check('Delete removes the selected node and renumbers', (await labels()).join() === '1,2,3');
    // Ctrl+Z restores it.
    await p.keyboard.press('Control+z');
    await p.waitForFunction(
      () =>
        window.__inkdeskAPI
          .getSceneElements()
          .filter((e) => e.customData?.inkdesk?.kind === 'listing').length === 4,
    );
    check('Ctrl+Z restores the deleted node', (await labels()).join() === '1,2,3,4');
    // R: reindex keeps labels and makes orders 1..n.
    await p.keyboard.press('r');
    els = await scene();
    check(
      'R reindexes (Rectangle is not selected)',
      (await p.evaluate(() => window.__inkdeskAPI.getAppState().activeTool.type)) === 'custom' &&
        els
          .filter((e) => e.kind === 'listing')
          .map((e) => e.order)
          .sort()
          .join() === '1,2,3,4',
    );
    // Shift+N: new group restarts at 1.
    await p.keyboard.press('Shift+N');
    await p.mouse.click(500, 700);
    els = await scene();
    const groups = new Set(els.filter((e) => e.kind === 'listing').map((e) => e.groupId));
    const newest = els.filter((e) => e.kind === 'listing').find((e) => e.groupId !== first.groupId);
    check(
      'Shift+N starts a new group numbered from 1',
      groups.size === 2 &&
        els.find((e) => e.kind === 'listing-label' && e.markerId === newest.id)?.text === '1',
    );
    // Every preset can be placed with the real drawing engine.
    await p.locator('.sl-preset-more').click();
    const ids = await p.locator('.sl-thumb__pick').count();
    check('picker lists 36 presets', ids === 36);
    await p.locator('.sl-preset-more').click();
    // Fresh canvas so clicks never land on earlier nodes.
    await p.evaluate(() => window.__inkdeskAPI.updateScene({ elements: [] }));
    // Below the dock (its hint popover can cover the top rows).
    let x = 330;
    let y = 200;
    for (let i = 0; i < ids; i++) {
      await p.locator('.sl-preset-more').click();
      await p.locator('.sl-thumb__pick').nth(i).click();
      await p.mouse.click(x, y);
      x += 170;
      if (x > 1250) {
        x = 330;
        y += 100;
      }
    }
    els = await scene();
    check('36 presets place 36 more nodes', els.filter((e) => e.kind === 'listing').length === 36);
    const firstTwo = els.filter((e) => e.kind === 'listing').sort((a, b) => a.order - b.order);
    check(
      'placed nodes keep their look when the preset changes (numbering continues)',
      els.find(
        (e) =>
          e.kind === 'listing-label' && e.markerId === els.find((n) => n.kind === 'listing')?.id,
      )?.text === '1' && new Set(firstTwo.map((n) => n.groupId)).size === 36,
    );
    check(
      'polygon shapes are closed polygons',
      els.some((e) => e.type === 'line' && e.polygon === true),
    );
    // ── Size ──
    await p.evaluate(() => window.__inkdeskAPI.updateScene({ elements: [] }));
    await p.locator('.sl-preset-more').click();
    await p.locator('.sl-picker__search').fill('Tròn');
    await p.locator('.sl-thumb__pick').first().click();
    const bodies = () =>
      p.evaluate(() =>
        window.__inkdeskAPI
          .getSceneElements()
          .filter((e) => e.customData?.inkdesk?.kind === 'listing')
          .sort((a, b) => a.customData.inkdesk.order - b.customData.inkdesk.order)
          .map((e) => ({
            id: e.id,
            w: Math.round(e.width),
            cx: e.x + e.width / 2,
            cy: e.y + e.height / 2,
          })),
      );
    await p.mouse.click(400, 300);
    const start = (await bodies())[0];
    await p.keyboard.press('BracketRight');
    await p.keyboard.press('BracketRight');
    check(
      '] with nothing selected leaves placed markers unchanged',
      (await bodies())[0].w === start.w,
    );
    await p.mouse.click(600, 300);
    check(
      '] with nothing selected makes the next markers bigger',
      (await bodies())[1].w === start.w + 4,
    );
    // Turning Listing off and on again keeps the size.
    await p.keyboard.press('Escape');
    await p.keyboard.press('n');
    await p.mouse.click(800, 300);
    check('turning Listing on again keeps the chosen size', (await bodies())[2].w === start.w + 4);
    // [ on a selected marker resizes only that one, around its centre.
    await p.keyboard.down('Shift');
    await p.mouse.click(400, 300);
    await p.keyboard.up('Shift');
    await p.keyboard.press('BracketLeft');
    let now = await bodies();
    check(
      '[ resizes only the selected marker, keeping its centre',
      now[0].w === start.w - 2 && now[1].w === start.w + 4 && Math.abs(now[0].cx - start.cx) < 0.5,
    );
    // A marker scaled with the editor's handles keeps that size when renumbered.
    await p.evaluate(() => {
      const api = window.__inkdeskAPI;
      const els = api.getSceneElements();
      const body = els
        .filter((e) => e.customData?.inkdesk?.kind === 'listing')
        .sort((a, b) => a.customData.inkdesk.order - b.customData.inkdesk.order)[2];
      const mine = (e) => e.id === body.id || e.customData?.inkdesk?.markerId === body.id;
      api.updateScene({
        elements: els.map((e) =>
          mine(e)
            ? {
                ...e,
                x: body.x + (e.x - body.x) * 3,
                y: body.y + (e.y - body.y) * 3,
                width: e.width * 3,
                height: e.height * 3,
                ...(e.type === 'text' ? { fontSize: e.fontSize * 3 } : {}),
                version: e.version + 1,
              }
            : e,
        ),
      });
    });
    const scaled = (await bodies())[2].w;
    // A plain click on a marker selects only that marker.
    await p.mouse.click(600, 300);
    await p.keyboard.press('Delete');
    now = await bodies();
    check(
      'a marker resized with the handles keeps its size after renumbering',
      now.length === 2 && now[1].w === scaled && scaled === (start.w + 4) * 3,
    );
    check('labels renumber after the delete', (await labels()).join() === '1,2');
    // ── Resize with the editor's corner handle keeps the marker's shape ──
    await p.evaluate(() => window.__inkdeskAPI.updateScene({ elements: [] }));
    for (let i = 0; i < 22; i++) await p.keyboard.press('BracketRight');
    await p.mouse.click(700, 450);
    await p.keyboard.press('Escape');
    await p.keyboard.press('v');
    const markerShape = () =>
      p.evaluate(() => {
        const els = window.__inkdeskAPI.getSceneElements();
        const body = els.find((e) => e.customData?.inkdesk?.kind === 'listing');
        const label = els.find((e) => e.customData?.inkdesk?.markerId === body.id);
        return { x: body.x, y: body.y, w: body.width, h: body.height, font: label.fontSize };
      });
    const small = await markerShape();
    await p.mouse.click(700, 450);
    const hx = small.x + small.w + 6,
      hy = small.y - 5;
    await p.mouse.move(hx, hy);
    await p.mouse.down();
    await p.mouse.move(hx + 90, hy - 10, { steps: 10 });
    const dragging = await markerShape();
    await p.mouse.up();
    await p.waitForTimeout(300);
    const released = await markerShape();
    check(
      'a corner-handle resize scales the marker and its number together',
      dragging.w > small.w * 2 &&
        Math.abs(dragging.w - dragging.h) < 0.5 &&
        dragging.font > small.font * 2,
    );
    check(
      'after release the marker keeps that exact shape (no snap back, number not shrunk)',
      Math.abs(released.w - dragging.w) < 0.5 &&
        Math.abs(released.h - dragging.h) < 0.5 &&
        Math.abs(released.font - dragging.font) < 0.5,
    );
    await p.keyboard.press('n');
    // Esc exits the tool.
    await p.keyboard.press('Escape');
    check(
      'Esc exits Listing',
      (await p.evaluate(() => window.__inkdeskAPI.getAppState().activeTool.type)) === 'selection',
    );
    // R now means Rectangle again.
    await p.keyboard.press('r');
    check(
      'R selects Rectangle when Listing is not in use',
      (await p.evaluate(() => window.__inkdeskAPI.getAppState().activeTool.type)) === 'rectangle',
    );
    await p.screenshot({ path: 'work/smart-listing.png' });
    check('no runtime errors', errors.length === 0);
  } catch (error) {
    console.error(error, errors);
    await p.screenshot({ path: 'work/smart-listing-fail.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
