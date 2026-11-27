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
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  await page.addInitScript(() => {
    const state = {
      mode: 'NORMAL',
      view: { scale: 1, x: 0, y: 0 },
      capabilities: { available: false, reason: 'UIAccess is unavailable in this test' },
      shortcuts: {
        live: 'CommandOrControl+4',
        draw: 'CommandOrControl+Shift+4',
        panModifier: 'Space',
      },
      conflicts: [],
    };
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
      getLiveZoom: async () => state,
      onLiveZoom: () => () => {},
      onLiveError: () => () => {},
      liveZoom: async (action) => {
        if (action === 'exit') return state;
        throw new Error('UIAccess is unavailable in this test');
      },
      setLiveShortcuts: async () => state,
      captureRegion: async () => {
        const c = document.createElement('canvas');
        c.width = 1600;
        c.height = 1200;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#164080';
        ctx.fillRect(0, 0, c.width, c.height);
        return {
          dataUrl: c.toDataURL(),
          pixelWidth: 1600,
          pixelHeight: 1200,
          width: 800,
          height: 600,
        };
      },
      save: async (content, name, extension) => {
        window.__savedCapture = { content, name, extension };
        return name;
      },
    };
  });
  try {
    await page.goto('http://127.0.0.1:5173');
    await page.waitForFunction(() => !!window.__inkdeskAPI);
    await page.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await page.mouse.move(350, 300);
    await page.mouse.down();
    await page.mouse.move(550, 450, { steps: 10 });
    await page.mouse.up();
    const original = await page.evaluate(() =>
      JSON.stringify(window.__inkdeskAPI.getSceneElements()),
    );
    await page.getByRole('button', { name: 'Chụp màn hình', exact: true }).click();
    await page.mouse.move(300, 250);
    await page.mouse.down();
    await page.mouse.move(1100, 850, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(() =>
      window.__inkdeskStaticAPI?.getSceneElements().some((e) => e.type === 'image'),
    );
    check(
      'Frozen capture uses a separate Excalidraw scene',
      await page.evaluate(
        () =>
          window.__inkdeskStaticAPI !== window.__inkdeskAPI &&
          window.__inkdeskStaticAPI.getSceneElements()[0].locked,
      ),
    );
    check(
      'Full drawing controls visible in static mode',
      await page.locator('.static-capture-editor .layer-ui__wrapper').isVisible(),
    );
    await page.mouse.click(850, 700);
    await page.keyboard.press('p');
    await page.mouse.move(250, 350);
    await page.mouse.down();
    await page.mouse.move(500, 450, { steps: 15 });
    await page.mouse.up();
    await page.waitForFunction(() =>
      window.__inkdeskStaticAPI.getSceneElements().some((e) => e.type === 'freedraw'),
    );
    const annotations = await page.evaluate(() =>
      JSON.stringify(window.__inkdeskStaticAPI.getSceneElements()),
    );
    await page.getByRole('button', { name: '+', exact: true }).click();
    check(
      'Static zoom changes viewport',
      await page.evaluate(() => window.__inkdeskStaticAPI.getAppState().zoom.value > 1),
    );
    await page.getByRole('button', { name: 'Di chuyển', exact: true }).click();
    await page.mouse.move(600, 500);
    await page.mouse.down();
    await page.mouse.move(700, 550, { steps: 8 });
    await page.mouse.up();
    check(
      'Static pan changes viewport without moving annotations',
      await page.evaluate(
        (before) =>
          JSON.stringify(window.__inkdeskStaticAPI.getSceneElements()) === before &&
          window.__inkdeskStaticAPI.getAppState().scrollX !== 0,
        annotations,
      ),
    );
    await page.getByRole('button', { name: 'Lưu PNG', exact: true }).click();
    await page.waitForFunction(() => window.__savedCapture, { timeout: 15000 });
    const pixels = await page.evaluate(async () => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + window.__savedCapture.content;
      await image.decode();
      const c = document.createElement('canvas');
      c.width = image.width;
      c.height = image.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let red = 0,
        blue = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 150 && data[i + 1] < 100 && data[i + 2] < 100) red++;
        if (data[i] === 22 && data[i + 1] === 64 && data[i + 2] === 128) blue++;
      }
      return { width: image.width, height: image.height, red, blue };
    });
    check(
      'PNG composites original-resolution screenshot and vector annotation',
      pixels.width === 1600 &&
        pixels.height === 1200 &&
        pixels.red > 100 &&
        pixels.blue > 1_000_000,
    );
    await page.screenshot({ path: 'work/static-capture-preview.png' });
    await page.evaluate(() => {
      window.inkdesk.hide = async () => {
        window.__hiddenByEscape = true;
      };
    });
    await page.locator('.capture-toolbar strong').click();
    await page.keyboard.press('Escape');
    check(
      'Escape suspends without discarding the frozen capture or its annotations',
      await page.evaluate(
        () =>
          window.__hiddenByEscape &&
          !!document.querySelector('.static-capture') &&
          window.__inkdeskStaticAPI.getSceneElements().some((e) => e.type === 'freedraw'),
      ),
    );
    await page.getByRole('button', { name: 'Đóng ảnh', exact: true }).click();
    check(
      'Closing frozen capture restores original desktop annotation scene',
      await page.evaluate(
        (original) => JSON.stringify(window.__inkdeskAPI.getSceneElements()) === original,
        original,
      ),
    );
    check('No renderer runtime errors', errors.length === 0);
    await fs.writeFile(
      'work/static-capture-tests.json',
      JSON.stringify({ checks, errors, exportPixels: pixels }, null, 2),
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
