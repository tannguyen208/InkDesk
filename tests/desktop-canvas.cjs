const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } }),
    checks = [],
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  await page.addInitScript(() => {
    const recovery = JSON.stringify({
      type: 'excalidraw',
      version: 2,
      source: 'test',
      elements: [],
      appState: { scrollX: 400, scrollY: -250, zoom: { value: 2 } },
      files: {},
    });
    window.inkdesk = {
      isTest: true,
      readRecovery: async () => recovery,
      writeRecovery: async (data) => {
        window.__desktopSaved = JSON.parse(data);
        return true;
      },
      onBeforeClose: () => () => {},
      onMode: () => () => {},
      getMode: async () => ({ overlay: true, passThrough: false }),
      startDrawing: async () => {},
      setInteractiveRegions() {},
      setInteractionLock() {},
      close() {},
    };
  });
  const fixed = () =>
    page.evaluate(() => {
      const s = window.__inkdeskAPI.getAppState();
      return s.scrollX === 0 && s.scrollY === 0 && s.zoom.value === 1;
    });
  const size = (width, height) =>
    page.evaluate(
      ({ width, height }) => {
        const host = document.querySelector('.canvas-host'),
          root = host.querySelector('.excalidraw'),
          state = window.__inkdeskAPI.getAppState();
        return (
          [host, root, ...host.querySelectorAll('canvas')].every((e) => {
            const r = e.getBoundingClientRect();
            return r.x === 0 && r.y === 0 && r.width === width && r.height === height;
          }) &&
          state.width === width &&
          state.height === height
        );
      },
      { width, height },
    );
  try {
    await page.goto('http://127.0.0.1:5173/');
    await page.waitForFunction(
      () => !!window.__inkdeskAPI && document.querySelector('.canvas-host canvas'),
    );
    check(
      'Main drawing canvas, engine viewport and canvas layers equal desktop dimensions',
      await size(1360, 900),
    );
    check(
      'Recovered drawings cannot restore an infinite scrolled or zoomed viewport',
      await fixed(),
    );
    check(
      'Checks target the main drawing canvas with no zoom popup open',
      (await page.locator('.zoom-modal').count()) === 0,
    );
    await page.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await page.mouse.move(350, 300);
    await page.mouse.down();
    await page.mouse.move(650, 470, { steps: 15 });
    await page.mouse.up();
    check(
      'Drawing coordinates map directly to desktop pixels',
      await page.evaluate(() => {
        const r = window.__inkdeskAPI.getSceneElements()[0];
        return (
          r.type === 'rectangle' &&
          Math.abs(r.x - 350) < 1 &&
          Math.abs(r.y - 300) < 1 &&
          Math.abs(r.width - 300) < 1
        );
      }),
    );
    const before = await page.evaluate(() =>
      JSON.stringify(window.__inkdeskAPI.getSceneElements()),
    );
    await page.mouse.move(800, 600);
    await page.mouse.wheel(350, 500);
    await page.waitForTimeout(100);
    check('Mouse wheel cannot scroll or pan the main canvas', await fixed());
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -500);
    await page.keyboard.up('Control');
    await page.waitForTimeout(100);
    check(
      'Ctrl+wheel cannot change desktop drawing scale',
      (await fixed()) && (await size(1360, 900)),
    );
    await page.mouse.move(800, 450);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(950, 550, { steps: 8 });
    await page.mouse.up({ button: 'middle' });
    check('Middle-button dragging cannot pan the canvas', await fixed());
    await page.keyboard.down('Space');
    await page.mouse.move(800, 450);
    await page.mouse.down();
    await page.mouse.move(950, 550, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.up('Space');
    check(
      'Space+drag neither pans nor creates unwanted annotations',
      (await fixed()) &&
        (await page.evaluate(() => JSON.stringify(window.__inkdeskAPI.getSceneElements()))) ===
          before,
    );
    await page.keyboard.press('h');
    check(
      'Hand-tool shortcut cannot enable infinite canvas panning',
      await page.evaluate(() => window.__inkdeskAPI.getAppState().activeTool.type !== 'hand'),
    );
    await page.evaluate(async () => {
      window.__inkdeskAPI.updateScene({
        appState: { scrollX: 800, scrollY: -400, zoom: { value: 2 } },
      });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.waitForFunction(() => {
      const s = window.__inkdeskAPI.getAppState();
      return s.scrollX === 0 && s.scrollY === 0 && s.zoom.value === 1;
    });
    check('Viewport remains screen-locked after internal fit/zoom state changes', await fixed());
    await page.setViewportSize({ width: 960, height: 640 });
    await page.waitForFunction(() => window.__inkdeskAPI.getAppState().width === 960);
    check(
      'Main canvas follows desktop width/height changes without shifting drawings',
      (await size(960, 640)) &&
        (await fixed()) &&
        (await page.evaluate(() => JSON.stringify(window.__inkdeskAPI.getSceneElements()))) ===
          before,
    );
    check(
      'Main surface has no horizontal or vertical scrolling',
      await page.evaluate(() => {
        const h = document.querySelector('.canvas-host');
        h.scrollTo(100, 100);
        return (
          getComputedStyle(h).overflow === 'clip' &&
          !h.scrollTop &&
          !h.scrollLeft &&
          h.clientWidth === h.scrollWidth &&
          h.clientHeight === h.scrollHeight &&
          !window.scrollX &&
          !window.scrollY
        );
      }),
    );
    await page.waitForTimeout(800);
    check(
      'Autosave cannot retain a scrolled or zoomed viewport',
      await page.evaluate(() => {
        const s = window.__desktopSaved.appState;
        return (s.scrollX ?? 0) === 0 && (s.scrollY ?? 0) === 0 && (s.zoom?.value ?? 1) === 1;
      }),
    );
    await page.getByTitle('Hoàn tác · Ctrl+Z').click();
    await page.waitForTimeout(100);
    check(
      'Blocked pan/zoom gestures do not pollute drawing undo history',
      await page.evaluate(() => window.__inkdeskAPI.getSceneElements().length === 0),
    );
    check('No runtime errors', errors.length === 0);
    await fs.writeFile(
      path.resolve(__dirname, '../work/desktop-canvas-tests.json'),
      JSON.stringify({ passed: true, checks, errors }, null, 2),
    );
    console.log('ALL ' + checks.length + ' CHECKS PASSED');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
