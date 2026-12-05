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
    delete window.showOpenFilePicker;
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
    const extra = async (name) => {
      await page.getByRole('button', { name: 'Công cụ khác', exact: true }).click();
      await page.getByRole('button', { name, exact: true }).click();
      check(
        name + ' closes More after selection',
        (await page.locator('.panel-tools').count()) === 0,
      );
    };
    const scene = () => page.evaluate(() => window.__inkdeskAPI.getSceneElements());
    const draw = async (points) => {
      await page.mouse.move(...points[0]);
      await page.mouse.down();
      for (const p of points.slice(1)) await page.mouse.move(...p, { steps: 12 });
      await page.mouse.up();
      await page.waitForTimeout(200);
    };
    for (const [key, type] of [
      ['b', 'bucketfill'],
      ['k', 'laser'],
      ['f', 'frame'],
      ['Shift+X', 'autoshape'],
    ]) {
      await page.locator('.excalidraw').focus();
      await page.keyboard.press(key);
      await page.waitForTimeout(30);
      check(
        'Native shortcut ' + key,
        await page.evaluate((t) => window.__inkdeskAPI.getAppState().activeTool.type === t, type),
      );
    }
    await page.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await draw([
      [350, 250],
      [550, 400],
    ]);
    const before = (await scene()).length;
    await extra('Đổ màu');
    await panel.getByRole('button', { name: '#a5d8ff', exact: true }).click();
    await page.mouse.click(450, 325);
    await page.waitForTimeout(250);

    check(
      'Bucket fill creates or colors native editable fill',
      await page.evaluate(() =>
        window.__inkdeskAPI.getSceneElements().some((e) => e.backgroundColor === '#a5d8ff'),
      ),
    );
    await page.getByTitle('Hoàn tác · Ctrl+Z').click();
    await page.waitForTimeout(80);
    check(
      'Bucket fill undo',
      await page.evaluate(
        () => !window.__inkdeskAPI.getSceneElements().some((e) => e.backgroundColor === '#a5d8ff'),
      ),
    );
    await page.getByTitle('Làm lại · Ctrl+Shift+Z').click();
    await page.waitForTimeout(80);
    check(
      'Bucket fill redo',
      await page.evaluate(() =>
        window.__inkdeskAPI.getSceneElements().some((e) => e.backgroundColor === '#a5d8ff'),
      ),
    );
    await extra('Khung');
    await draw([
      [320, 220],
      [580, 430],
    ]);
    const framed = await scene();
    check(
      'Native frame contains enclosed shape',
      framed.some((e) => e.type === 'frame') &&
        framed.some((e) => e.type === 'rectangle' && e.frameId),
    );
    await extra('Bút laser');
    const count = (await scene()).length;
    await draw([
      [650, 300],
      [760, 340],
      [800, 280],
    ]);
    // The trail is a stroked (not filled) SVG path; it is removed when it expires.
    const laserVisible = () =>
      page.locator('.SVGLayer path').evaluateAll((paths) =>
        paths.some((p) => {
          const s = getComputedStyle(p);
          return p.getAttribute('d') && s.stroke !== 'none' && parseFloat(s.strokeWidth) > 0;
        }),
      );
    check('Laser renders a visible temporary trail', await laserVisible());
    check('Laser does not persist strokes', count === (await scene()).length);
    await page.waitForTimeout(850);
    check('Laser remains visible before the 1.5-second timeout', await laserVisible());
    await page.waitForTimeout(700);
    check('Laser trail fades away after 1.5 seconds', !(await laserVisible()));
    await extra('Vẽ thành hình');
    await draw([
      [700, 450],
      [880, 450],
      [880, 600],
      [700, 600],
      [700, 450],
    ]);
    await page.waitForTimeout(800);
    check(
      'Draw to shape recognizes a hand drawn rectangle',
      (await scene()).filter((e) => e.type === 'rectangle').length >= 2,
    );
    const chooserPromise = page.waitForEvent('filechooser');
    await extra('Chèn ảnh');
    const chooser = await chooserPromise;
    await chooser.setFiles('work/native-properties-panel.png');
    await page.mouse.move(1000, 480);
    await page.mouse.click(1000, 480);
    await page.waitForTimeout(500);
    check(
      'Image inserted with native embedded file',
      await page.evaluate(() => {
        const a = window.__inkdeskAPI;
        return a.getSceneElements().some((e) => e.type === 'image' && a.getFiles()[e.fileId]);
      }),
    );
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(150);
      check(
        'Compact toolbar and pinned controls fit ' + viewport.width,
        await page.evaluate(() => {
          const d = document.querySelector('.floating-dock').getBoundingClientRect(),
            p = document.querySelector('.selected-shape-actions').getBoundingClientRect(),
            c = document.querySelector('.canvas-host').getBoundingClientRect();
          return (
            d.right <= innerWidth &&
            d.height < 70 &&
            p.bottom <= innerHeight + 1 &&
            c.width === innerWidth &&
            c.height === innerHeight &&
            document.documentElement.scrollWidth === innerWidth
          );
        }),
      );
      await extra('Đổ màu');
      await page.screenshot({ path: 'work/inkdesk-tools-' + viewport.width + '.png' });
    }
    // Eight drawing tools plus Listing (before Eraser); the laser pointer sits
    // with the presentation tools after More.
    check(
      'Main toolbar contains the eight drawing tools plus Listing',
      (await page.locator('.drawing-tools .tool-shortcut').count()) === 9 &&
        (await page
          .locator('.drawing-tools')
          .getByRole('button', { name: 'Listing', exact: true })
          .count()) === 1,
    );
    await page.getByRole('button', { name: 'Công cụ khác', exact: true }).click();
    check(
      'All five extra tools have shortcut notes in More',
      (await page.locator('.extra-tools button kbd').count()) === 5,
    );
    check(
      'Extra tools stay out of the main toolbar',
      (await page
        .locator('.drawing-tools button')
        .filter({ hasText: /Đổ màu|Bút laser|Khung|Chèn ảnh|Vẽ thành hình/ })
        .count()) === 0,
    );
    await page
      .locator('.canvas-host canvas.interactive')
      .click({ button: 'right', position: { x: 600, y: 500 } });
    await page
      .locator('.context-menu')
      .getByRole('button', { name: 'Cài đặt', exact: true })
      .click();
    const settingsPanel = page.getByRole('region', { name: 'Cài đặt', exact: true });
    check(
      'Settings opens with the rulers and grid-lines switches and keyboard shortcuts',
      (await settingsPanel.isVisible()) &&
        (await settingsPanel.getByRole('switch', { name: /Thước tọa độ/ }).count()) === 1 &&
        (await settingsPanel.getByRole('switch', { name: /Đường lưới/ }).count()) === 1 &&
        (await settingsPanel.locator('dl dt').count()) > 5,
    );
    check(
      'Grid is no longer a dock button',
      (await page
        .locator('.floating-dock')
        .getByRole('button', { name: /Oxy|Grid/ })
        .count()) === 0,
    );
    await page
      .locator('.canvas-host canvas.interactive')
      .click({ button: 'right', position: { x: 600, y: 500 } });
    await page
      .locator('.context-menu')
      .getByRole('button', { name: 'Cài đặt', exact: true })
      .click();
    check(
      'Vertical More sits after eraser with separator before Screenshot',
      await page.evaluate(() => {
        const b = document.querySelector('.more-tools');
        return (
          b.previousElementSibling.lastElementChild.getAttribute('aria-label') === 'Tẩy' &&
          b.nextElementSibling.classList.contains('separator') &&
          b.nextElementSibling.nextElementSibling.getAttribute('aria-label') === 'Chụp màn hình'
        );
      }),
    );
    check('No runtime errors', errors.length === 0);
    await fs.writeFile('work/new-tools-tests.json', JSON.stringify({ checks, errors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
