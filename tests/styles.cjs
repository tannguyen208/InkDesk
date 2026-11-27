const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict'),
  fs = require('node:fs/promises');
(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } }),
    checks = [],
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const check = (name, v) => {
    assert.ok(v, name);
    checks.push(name);
    console.log('PASS ' + name);
  };
  await page.addInitScript(() => {
    window.inkdesk = {
      isTest: true,
      readRecovery: async () => null,
      writeRecovery: async () => true,
      onBeforeClose: () => () => {},
      onMode: () => () => {},
      getMode: async () => ({ passThrough: false }),
      startDrawing: async () => {},
      setInteractiveRegions(regions) {
        window.__regions = regions;
      },
      setInteractionLock() {},
    };
  });
  try {
    await page.goto('http://127.0.0.1:5173');
    await page.waitForFunction(() => window.__inkdeskAPI);
    const panel = page.locator('.canvas-host .selected-shape-actions');
    const group = (name) =>
      panel
        .locator('fieldset')
        .filter({ has: page.locator('legend', { hasText: new RegExp('^' + name + '$') }) });
    await panel.waitFor({ state: 'visible' });
    check(
      'Native Excalidraw property panel is visible without opening a menu',
      await panel.isVisible(),
    );
    await page.getByRole('button', { name: 'Chọn', exact: true }).click();
    check(
      'Property panel stays pinned with empty selection',
      (await panel.isVisible()) && (await group('Độ dày').count()) === 1,
    );
    await page.getByRole('button', { name: 'Tẩy', exact: true }).click();
    check('Eraser does not hide persistent configuration', await panel.isVisible());
    await page.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await panel.getByRole('button', { name: '#1971c2', exact: true }).click();
    await panel.getByRole('button', { name: '#a5d8ff', exact: true }).click();
    check(
      'Native background selection reveals all three fill options',
      (await group('Kiểu tô').locator('button').count()) === 3,
    );
    await group('Kiểu tô').locator('button').nth(0).click();
    await group('Độ dày').locator('button').nth(2).click();
    await group('Kiểu nét').locator('button').nth(1).click();
    await group('Độ phác').locator('button').nth(2).click();
    await group('Góc').locator('button').nth(1).click();
    await panel.getByRole('slider', { name: 'Độ đục', exact: true }).fill('60');
    await page.mouse.move(400, 300);
    await page.mouse.down();
    await page.mouse.move(650, 470, { steps: 12 });
    await page.mouse.up();
    check(
      'New shape uses original SDK colors, hatch, thickness, dashes, roughness, edges and opacity',
      await page.evaluate(() => {
        const e = window.__inkdeskAPI.getSceneElements()[0];
        return (
          e.strokeColor === '#1971c2' &&
          e.backgroundColor === '#a5d8ff' &&
          e.fillStyle === 'hachure' &&
          e.strokeWidth === 4 &&
          e.strokeStyle === 'dashed' &&
          e.roughness === 2 &&
          e.roundness &&
          e.opacity === 60
        );
      }),
    );
    await page.getByRole('button', { name: 'Chọn', exact: true }).click();
    await page.mouse.click(500, 370);
    await group('Kiểu tô').locator('button').nth(1).click();
    check(
      'Cross-hatch updates selected existing shape using SDK action',
      await page.evaluate(
        () => window.__inkdeskAPI.getSceneElements()[0].fillStyle === 'cross-hatch',
      ),
    );
    await group('Kiểu tô').locator('button').nth(2).click();
    await group('Kiểu nét').locator('button').nth(2).click();
    await group('Độ phác').locator('button').nth(0).click();
    await group('Góc').locator('button').nth(0).click();
    check(
      'Solid fill, dotted stroke, architect sloppiness and sharp edges apply immediately',
      await page.evaluate(() => {
        const e = window.__inkdeskAPI.getSceneElements()[0];
        return (
          e.fillStyle === 'solid' &&
          e.strokeStyle === 'dotted' &&
          e.roughness === 0 &&
          e.roundness === null
        );
      }),
    );
    await panel.getByRole('button', { name: 'Trong suốt', exact: true }).click();
    check(
      'Transparent background works',
      await page.evaluate(
        () => window.__inkdeskAPI.getSceneElements()[0].backgroundColor === 'transparent',
      ),
    );
    await page.getByTitle('Hoàn tác · Ctrl+Z').click();
    await page.waitForTimeout(80);
    check(
      'Native style action has undo support',
      await page.evaluate(
        () => window.__inkdeskAPI.getSceneElements()[0].backgroundColor === '#a5d8ff',
      ),
    );
    await page.getByTitle('Làm lại · Ctrl+Shift+Z').click();
    await page.waitForTimeout(80);
    check(
      'Native style action has redo support',
      await page.evaluate(
        () => window.__inkdeskAPI.getSceneElements()[0].backgroundColor === 'transparent',
      ),
    );
    await panel.getByRole('button', { name: 'Thêm Màu nét', exact: true }).click();
    const colorPopup = page.getByRole('dialog', { name: 'Màu nét', exact: true });
    check(
      'Stroke color popup opens with a custom color input',
      (await colorPopup.isVisible()) &&
        (await colorPopup.getByLabel('Màu nét tùy chỉnh', { exact: true }).count()) === 1,
    );
    // Esc is owned globally by the app (stash + hide), so close via the popup button.
    await colorPopup.getByRole('button', { name: 'Đóng tùy chọn', exact: true }).click();
    const state = await page.evaluate(() => window.__inkdeskAPI.getAppState());
    await page.getByRole('button', { name: 'Bút', exact: true }).click();
    await page.mouse.move(700, 500);
    await page.mouse.down();
    await page.mouse.move(850, 550, { steps: 12 });
    await page.mouse.up();
    check(
      'Freehand renderer retains native settings when switching tools',
      // Selected width key is 2 px; pen strokes are scaled by PEN_WIDTH_FACTOR.
      await page.evaluate(() => {
        const pen = window.__inkdeskAPI.getSceneElements().find((e) => e.type === 'freedraw'),
          factor = window.__INKDESK_PEN_WIDTH_FACTOR;
        return (
          pen.customData?.inkdesk?.stroke?.baselineWidth === 2 &&
          Math.abs(pen.strokeWidth - 2 * factor) < 1e-9
        );
      }),
    );
    await page.getByRole('button', { name: 'Văn bản', exact: true }).click();
    await page.mouse.click(750, 650);
    await page.keyboard.type('InkDesk 14px');
    await page.keyboard.press('Escape');
    check(
      'Text still uses actual 14px font size',
      await page.evaluate(
        () => window.__inkdeskAPI.getSceneElements().find((e) => e.type === 'text').fontSize === 14,
      ),
    );
    await page.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await panel.getByRole('button', { name: '#a5d8ff', exact: true }).click();
    await page.screenshot({ path: 'work/native-properties-preview.png' });
    await panel.screenshot({ path: 'work/native-properties-panel.png' });
    check(
      'SDK property bounds are included in desktop click-through hit regions',
      await page.evaluate(() => {
        const r = document.querySelector('.selected-shape-actions').getBoundingClientRect();
        return window.__regions.some(
          (b) => b.x <= r.x && b.y <= r.y && b.x + b.width >= r.right && b.y + b.height >= r.bottom,
        );
      }),
    );
    const originalId = await page.evaluate(() => window.__inkdeskAPI.getSceneElements()[0].id);
    await page.evaluate(
      (id) => window.__inkdeskAPI.updateScene({ appState: { selectedElementIds: { [id]: true } } }),
      originalId,
    );
    await panel
      .getByRole('group', { name: 'Lớp', exact: true })
      .getByRole('button', { name: 'Lên trên cùng', exact: true })
      .click();
    check(
      'Layers action reorders selected vectors through native SDK history',
      await page.evaluate(
        (id) => window.__inkdeskAPI.getSceneElements().at(-1).id === id,
        originalId,
      ),
    );
    await page.reload();
    await page.waitForFunction(() => window.__inkdeskAPI);
    check(
      'Stroke style and other native defaults survive reload',
      await page.evaluate(() => {
        const s = window.__inkdeskAPI.getAppState();
        return (
          s.currentItemStrokeStyle === 'dotted' &&
          s.currentItemStrokeWidthKey === 'bold' &&
          s.currentItemRoughness === 0
        );
      }),
    );
    const visibleScene = await page.evaluate(() =>
      JSON.stringify(window.__inkdeskAPI.getSceneElements()),
    );
    await page.getByRole('button', { name: 'Ẩn bảng nét', exact: true }).click();
    check(
      'Properties can hide without changing annotations',
      !(await panel.isVisible()) &&
        (await page.evaluate(
          (scene) => JSON.stringify(window.__inkdeskAPI.getSceneElements()) === scene,
          visibleScene,
        )),
    );
    await page.waitForTimeout(80);
    check(
      'Reveal button remains in desktop interactive regions',
      await page.evaluate(() => {
        const b = document.querySelector('.property-panel-toggle').getBoundingClientRect();
        return window.__regions.some(
          (r) => r.x <= b.x && r.y <= b.y && r.x + r.width >= b.right && r.y + r.height >= b.bottom,
        );
      }),
    );
    await page.reload();
    await page.waitForFunction(() => window.__inkdeskAPI);
    check('Hidden property preference survives reload', !(await panel.isVisible()));
    await page.getByRole('button', { name: 'Hiện bảng nét', exact: true }).click();
    check(
      'Properties can reopen with style settings intact',
      (await panel.isVisible()) &&
        (await page.evaluate(
          () => window.__inkdeskAPI.getAppState().currentItemStrokeWidthKey === 'bold',
        )),
    );
    check('No runtime errors', errors.length === 0);
    await fs.writeFile(
      'work/native-property-tests.json',
      JSON.stringify({ checks, errors }, null, 2),
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
