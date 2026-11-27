const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.inkdesk = {
      isTest: true,
      readRecovery: async () => null,
      writeRecovery: async () => {},
      onCommand: (callback) => {
        window.__sendCommand = callback;
        return () => {};
      },
      onBeforeClose: () => () => {},
      onMode: () => () => {},
      getMode: async () => ({ passThrough: false }),
      startDrawing: async () => {},
      setInteractiveRegions() {},
      setInteractionLock() {},
      captureRegion: async (r) => {
        window.__captureRect = r;
        if (window.__failCapture) throw Error('Capture test error');
        const c = document.createElement('canvas');
        c.width = r.width * 2;
        c.height = r.height * 2;
        const x = c.getContext('2d');
        x.fillStyle = '#164080';
        x.fillRect(0, 0, c.width, c.height);
        return {
          dataUrl: c.toDataURL(),
          width: r.width,
          height: r.height,
          pixelWidth: c.width,
          pixelHeight: c.height,
        };
      },
      save: async (content) => {
        window.__saved = content;
        return 'test.png';
      },
    };
  });
  try {
    await p.goto('http://127.0.0.1:5173');
    await p.waitForFunction(() => window.__inkdeskAPI);
    const clear = p.getByRole('button', { name: 'Xóa hết', exact: true });
    assert.equal(await clear.innerText(), '');
    assert.equal(await clear.locator('svg').count(), 1);
    console.log('PASS Clear all icon only with accessible name');
    await p.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await p.mouse.move(400, 350);
    await p.mouse.down();
    await p.mouse.move(550, 450, { steps: 5 });
    await p.mouse.up();
    await clear.click();
    assert.equal(await p.evaluate(() => window.__inkdeskAPI.getSceneElements().length), 0);
    await p.getByTitle('Hoàn tác · Ctrl+Z').click();
    await p.waitForTimeout(80);
    assert.equal(await p.evaluate(() => window.__inkdeskAPI.getSceneElements().length), 1);
    console.log('PASS Clear and undo retained');
    await p.keyboard.press('Control+F11');
    await p.waitForTimeout(80);
    assert.equal(await p.evaluate(() => window.__inkdeskAPI.getSceneElements().length), 0);
    await p.getByTitle('Hoàn tác · Ctrl+Z').click();
    await p.waitForTimeout(80);
    assert.equal(await p.evaluate(() => window.__inkdeskAPI.getSceneElements().length), 1);
    await p.evaluate(() => window.__sendCommand({ type: 'clear-all' }));
    await p.waitForTimeout(80);
    assert.equal(await p.evaluate(() => window.__inkdeskAPI.getSceneElements().length), 0);
    await p.getByTitle('Hoàn tác · Ctrl+Z').click();
    await p.waitForTimeout(80);
    assert.equal(await p.evaluate(() => window.__inkdeskAPI.getSceneElements().length), 1);
    console.log('PASS Ctrl+F11 and global clear command retain undo');
    const original = await p.evaluate(() => JSON.stringify(window.__inkdeskAPI.getSceneElements()));
    await p.getByRole('button', { name: 'Chụp màn hình', exact: true }).click();
    await p.getByLabel('Kéo chọn vùng để chụp').waitFor();
    await p.mouse.move(650, 500);
    await p.mouse.down();
    await p.mouse.move(350, 300, { steps: 10 });
    await p.mouse.up();
    await p.waitForFunction(() =>
      window.__inkdeskStaticAPI?.getSceneElements().some((e) => e.type === 'image'),
    );
    assert.deepEqual(await p.evaluate(() => window.__captureRect), {
      x: 350,
      y: 300,
      width: 300,
      height: 200,
    });
    assert.equal(await p.getByRole('dialog', { name: 'Phóng to vùng desktop' }).count(), 0);
    assert.equal(
      await p.evaluate(() => window.__inkdeskStaticAPI.getAppState().activeTool.type),
      'freedraw',
    );
    console.log('PASS Screenshot opens annotation editor directly');
    const assertFit = async () => {
      await p.waitForFunction(
        () => {
          const a = window.__inkdeskStaticAPI;
          if (!a) return false;
          const s = a.getAppState(),
            e = a.getSceneElements().find((e) => e.type === 'image'),
            o = a.getViewportOffsets();
          if (!e) return false;
          const z = s.zoom.value,
            left = (e.x + s.scrollX) * z,
            top = (e.y + s.scrollY) * z,
            w = e.width * z,
            h = e.height * z;
          return (
            Math.abs(left + w / 2 - (o.left + s.width - o.right) / 2) < 2 &&
            Math.abs(top + h / 2 - (o.top + s.height - o.bottom) / 2) < 2 &&
            left >= o.left - 1 &&
            top >= o.top - 1 &&
            left + w <= s.width - o.right + 1 &&
            top + h <= s.height - o.bottom + 1
          );
        },
        { timeout: 10000 },
      );
    };
    await assertFit();
    console.log('PASS Captured image is centered and fits the usable popup area');
    const beforeToggle = await p.evaluate(() =>
      JSON.stringify(window.__inkdeskStaticAPI.getSceneElements()),
    );
    await p.getByRole('button', { name: 'Ẩn bảng nét', exact: true }).click();
    await p.locator('.static-capture .selected-shape-actions .Island').waitFor({ state: 'hidden' });
    await assertFit();
    await p.getByRole('button', { name: 'Hiện bảng nét', exact: true }).click();
    await p
      .locator('.static-capture .selected-shape-actions .Island')
      .waitFor({ state: 'visible', timeout: 5000 });
    await assertFit();
    assert.equal(
      await p.evaluate(() => JSON.stringify(window.__inkdeskStaticAPI.getSceneElements())),
      beforeToggle,
    );
    console.log('PASS Capture properties hide/show and refit without changing the image');
    await p.setViewportSize({ width: 900, height: 650 });
    await assertFit();
    await p.setViewportSize({ width: 1280, height: 720 });
    await assertFit();
    console.log('PASS Fit adapts to popup size changes');
    await p.getByRole('button', { name: '100%', exact: true }).click();
    await p.getByRole('button', { name: 'Vừa cửa sổ', exact: true }).click();
    await assertFit();
    console.log('PASS Fit button restores centered image after manual zoom');
    await p.screenshot({ path: 'work/screenshot-centered-fit.png' });

    await p.mouse.move(350, 350);
    await p.mouse.down();
    await p.mouse.move(450, 400, { steps: 8 });
    await p.mouse.up();
    await p.waitForFunction(() =>
      window.__inkdeskStaticAPI.getSceneElements().some((e) => e.type === 'freedraw'),
    );
    console.log('PASS Can draw immediately on captured image');
    await p.getByRole('button', { name: 'Lưu PNG', exact: true }).click();
    await p.waitForFunction(() => window.__saved);
    const size = await p.evaluate(async () => {
      const i = new Image();
      i.src = 'data:image/png;base64,' + window.__saved;
      await i.decode();
      return [i.width, i.height];
    });
    assert.deepEqual(size, [600, 400]);
    console.log('PASS Export retains original capture resolution');
    await p.getByRole('button', { name: 'Đóng ảnh', exact: true }).click();
    assert.equal(
      await p.evaluate(() => JSON.stringify(window.__inkdeskAPI.getSceneElements())),
      original,
    );
    console.log('PASS Closing capture preserves desktop annotations');
    await p.evaluate(() => {
      window.__failCapture = true;
      window.__inkdeskAPI.updateScene({ appState: { selectedElementIds: {} } });
    });
    await p.waitForTimeout(80);
    await p.getByRole('button', { name: 'Chụp màn hình', exact: true }).click();
    await p.mouse.move(350, 300);
    await p.mouse.down();
    await p.mouse.move(650, 500, { steps: 5 });
    await p.mouse.up();
    await p.getByRole('alert').waitFor();
    assert.ok((await p.getByRole('alert').innerText()).includes('Capture test error'));
    assert.equal(await p.locator('.static-capture').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS Capture errors recover cleanly; no runtime errors');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
