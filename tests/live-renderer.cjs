const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } }),
    checks = [],
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const check = (name, value) => {
    assert.ok(value, name);
    checks.push(name);
    console.log('PASS ' + name);
  };
  await page.addInitScript(() => {
    let receive = () => {};
    const state = {
      mode: 'NORMAL',
      view: { scale: 1, x: 0, y: 0 },
      capabilities: { available: true },
      shortcuts: { live: 'Ctrl+4', draw: 'Ctrl+Shift+4', panModifier: 'Space' },
      conflicts: [],
    };
    window.__liveCommands = [];
    window.__saved = 0;
    window.inkdesk = {
      isTest: true,
      readRecovery: async () => null,
      writeRecovery: async () => true,
      onBeforeClose: () => () => {},
      onMode: () => () => {},
      getMode: async () => ({ passThrough: false }),
      startDrawing: async () => {},
      setInteractiveRegions() {},
      setInteractionLock() {},
      getLiveZoom: async () => ({ ...state }),
      onLiveZoom: (callback) => {
        receive = callback;
        return () => {};
      },
      onLiveError: () => () => {},
      save: async () => {
        window.__saved++;
      },
      liveZoom: async (action, value) => {
        window.__liveCommands.push({ action, value });
        if (action === 'mode') state.mode = value;
        if (action === 'zoom') state.view = { ...state.view, scale: value };
        if (action === 'toggle')
          state.mode = state.mode === 'NORMAL' ? 'LIVE_ZOOM_INTERACT' : 'NORMAL';
        if (action === 'exit') state.mode = 'NORMAL';
        receive({ ...state });
        return { ...state };
      },
    };
  });
  try {
    await page.goto('http://127.0.0.1:5173');
    await page.waitForFunction(() => window.__inkdeskAPI);
    await page.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await page.mouse.move(300, 300);
    await page.mouse.down();
    await page.mouse.move(500, 450, { steps: 8 });
    await page.mouse.up();
    const original = await page.evaluate(() =>
      JSON.stringify(window.__inkdeskAPI.getSceneElements()),
    );
    await page.evaluate(() => window.inkdesk.liveZoom('mode', 'LIVE_ZOOM_DRAW'));
    await page.mouse.move(800, 500);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -150);
    await page.keyboard.up('Control');
    await page.waitForTimeout(80);
    check(
      'Owned Ctrl+wheel requests native zoom without scaling annotation canvas',
      await page.evaluate(
        () =>
          window.__liveCommands.some((c) => c.action === 'zoom') &&
          window.__inkdeskAPI.getAppState().zoom.value === 1,
      ),
    );
    await page.keyboard.down('Space');
    await page.waitForSelector('.live-pan-surface');
    await page.mouse.move(800, 500);
    await page.mouse.down();
    await page.mouse.move(850, 550, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up('Space');
    await page.waitForFunction(() => !document.querySelector('.live-pan-surface'));
    check(
      'Temporary pan routes drag to native controller and returns to drawing',
      await page.evaluate(
        () =>
          window.__liveCommands.some((c) => c.action === 'pan-start') &&
          window.__liveCommands.some((c) => c.action === 'pan-end') &&
          window.__liveCommands.at(-1).value === 'LIVE_ZOOM_DRAW',
      ),
    );
    check(
      'Pan mode does not create or move vectors',
      await page.evaluate(
        (original) => JSON.stringify(window.__inkdeskAPI.getSceneElements()) === original,
        original,
      ),
    );
    await page.evaluate(() => window.inkdesk.liveZoom('mode', 'LIVE_ZOOM_INTERACT'));
    await page.evaluate(() => {
      const input = document.createElement('textarea');
      input.id = 'target-input';
      input.style = 'position:fixed;left:20px;top:700px;z-index:100';
      document.body.appendChild(input);
      input.focus();
    });
    const before = await page.evaluate(() => window.__liveCommands.length);
    await page.keyboard.type('typing with spaces');
    await page.keyboard.press('Control+s');
    check(
      'Interaction mode does not intercept typing, Space or Ctrl+S',
      (await page.locator('#target-input').inputValue()) === 'typing with spaces' &&
        (await page.evaluate(
          (before) => window.__saved === 0 && window.__liveCommands.length === before,
          before,
        )),
    );
    await page.evaluate(() => window.inkdesk.liveZoom('mode', 'LIVE_ZOOM_DRAW'));
    await page.locator('#target-input').fill('');
    await page.keyboard.type('text with spaces');
    check(
      'Text entry also preserves Space while drawing',
      (await page.locator('#target-input').inputValue()) === 'text with spaces',
    );
    await page.evaluate(() => {
      document.querySelector('#target-input').remove();
      document.querySelector('.excalidraw').focus();
    });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__liveCommands.some((c) => c.action === 'exit'));
    check(
      'Exit leaves original annotation scene and fixed viewport intact',
      await page.evaluate(
        (original) =>
          JSON.stringify(window.__inkdeskAPI.getSceneElements()) === original &&
          window.__inkdeskAPI.getAppState().scrollX === 0 &&
          window.__inkdeskAPI.getAppState().zoom.value === 1,
        original,
      ),
    );
    await page.evaluate(() => window.inkdesk.liveZoom('mode', 'LIVE_ZOOM_DRAW'));
    await page.keyboard.down('Space');
    await page.waitForSelector('.live-pan-surface');
    await page.keyboard.press('Escape');
    const afterEscape = await page.evaluate(() => window.__liveCommands.length);
    await page.keyboard.up('Space');
    await page.waitForTimeout(120);
    check(
      'Escape during temporary pan does not reactivate zoom on modifier release',
      (await page.locator('.live-pan-surface').count()) === 0 &&
        (await page.evaluate((count) => window.__liveCommands.length === count, afterEscape)),
    );
    check(
      'Escape reset preserves annotation geometry',
      await page.evaluate(
        (original) => JSON.stringify(window.__inkdeskAPI.getSceneElements()) === original,
        original,
      ),
    );
    await page.evaluate(() => {
      window.inkdesk.hide = async () => {
        window.__hiddenByEscape = true;
        return window.inkdesk.liveZoom('exit');
      };
    });
    await page.evaluate(() => window.inkdesk.liveZoom('mode', 'LIVE_ZOOM_DRAW'));
    await page.keyboard.press('Escape');
    check(
      'Escape calls background-hide IPC and retains vectors',
      await page.evaluate(
        (original) =>
          window.__hiddenByEscape &&
          JSON.stringify(window.__inkdeskAPI.getSceneElements()) === original,
        original,
      ),
    );
    check('No renderer errors', errors.length === 0);
    await fs.writeFile(
      'work/live-renderer-tests.json',
      JSON.stringify(
        {
          checks,
          errors,
          scope:
            'Real renderer with mocked native bridge. This is not a test of Notepad or OS input mapping.',
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
