const { chromium } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const output = path.resolve(__dirname, '../work/overlay-tests');
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await context.newPage();
  const errors = [],
    checks = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (req) => {
    if (!/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(req.url())) requests.push(req.url());
  });
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  let recovery = null,
    saved = {},
    opened = null,
    regions = [],
    captures = [],
    lock = false,
    failCapture = false;
  const waitSaved = async (ext) => {
    for (let i = 0; i < 150; i++) {
      if (saved[ext]) return;
      await page.waitForTimeout(100);
    }
    throw new Error('Export timed out: ' + ext);
  };
  await page.exposeFunction('testIO', async ({ action, content, extension, value }) => {
    if (action === 'read') return recovery;
    if (action === 'write') {
      recovery = content;
      return true;
    }
    if (action === 'save') {
      saved[extension] = content;
      await fs.writeFile(
        path.join(output, 'drawing.' + extension),
        extension === 'png' ? Buffer.from(content, 'base64') : content,
      );
      return 'drawing.' + extension;
    }
    if (action === 'open') return opened;
    if (action === 'regions') regions = value;
    if (action === 'lock') lock = value;
    if (action === 'capture') {
      captures.push(value);
      if (failCapture) throw new Error('Không được cấp quyền chụp màn hình');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${value.width}" height="${value.height}"><rect width="100%" height="100%" fill="#f3f5fc"/><rect x="15" y="15" width="110" height="26" rx="5" fill="#7160ce"/><text x="25" y="33" font-size="13" fill="white">Desktop sample</text><text x="18" y="80" font-size="18" fill="#292941">Selected region</text><path d="M18 100h180m-180 20h140" stroke="#a6adc9" stroke-width="5"/></svg>`;
      return {
        dataUrl: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'),
        width: value.width,
        height: value.height,
        pixelWidth: value.width * 2,
        pixelHeight: value.height * 2,
      };
    }
  });
  await context.addInitScript(() => {
    let mode = { overlay: true, passThrough: false },
      callback;
    window.inkdesk = {
      isTest: true,
      getMode: async () => mode,
      togglePassThrough: async () => {
        mode = { ...mode, passThrough: !mode.passThrough };
        callback?.(mode);
        return mode;
      },
      startDrawing: async () => {
        mode = { ...mode, passThrough: false };
        callback?.(mode);
        return mode;
      },
      onMode: (fn) => {
        callback = fn;
        return () => {
          callback = null;
        };
      },
      onBeforeClose: () => () => {},
      setInteractiveRegions: (value) => window.testIO({ action: 'regions', value }),
      setInteractionLock: (value) => window.testIO({ action: 'lock', value }),
      captureRegion: async (value) => {
        const capture = await window.testIO({ action: 'capture', value });
        // NativeImage delivers PNG pixels; rasterize the synthetic fixture accordingly.
        const image = new Image();
        image.src = capture.dataUrl;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = capture.pixelWidth;
        canvas.height = capture.pixelHeight;
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        if (window.__testPngFallback) return { ...capture, dataUrl: canvas.toDataURL('image/png') };
        return {
          ...capture,
          dataUrl: undefined,
          rgba: new Uint8Array(
            canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.buffer,
          ),
        };
      },
      readRecovery: () => window.testIO({ action: 'read' }),
      writeRecovery: (content) => window.testIO({ action: 'write', content }),
      save: (content, name, extension) => window.testIO({ action: 'save', content, extension }),
      open: () => window.testIO({ action: 'open' }),
      close() {},
    };
  });
  try {
    await page.goto(process.env.INKDESK_TEST_URL || 'http://127.0.0.1:4174/');
    await page.waitForFunction(() => window.__inkdeskAPI && document.querySelector('canvas'));
    check(
      'Starts immediately with transparent desktop canvas',
      await page.evaluate(
        () => window.__inkdeskAPI.getAppState().viewBackgroundColor === 'transparent',
      ),
    );
    check(
      'Pen is active on startup',
      await page.evaluate(() => window.__inkdeskAPI.getAppState().activeTool.type === 'freedraw'),
    );
    check(
      'Desktop overlay shows pinned native properties with compact drawing toolbar',
      (await page.locator('.titlebar,.statusbar,.mode-switch').count()) === 0 &&
        (await page.locator('.selected-shape-actions .Island').isVisible()),
    );
    check(
      'Floating controls use the compact dock scale (at most 70 percent)',
      await page.locator('.floating-dock').evaluate((e) => {
        const style = getComputedStyle(e),
          scale = Number(style.getPropertyValue('--inkdesk-dock-scale'));
        return scale > 0 && scale <= 0.7 && Math.abs(Number(style.zoom) - scale) < 0.001;
      }),
    );
    const dock = await page.locator('.floating-dock').boundingBox();
    check('Dock occupies a small part of the display', dock.width < 700 && dock.height < 85);
    await page.screenshot({ path: path.join(output, 'overlay.png'), omitBackground: true });
    await page.getByRole('button', { name: 'Chữ nhật', exact: true }).click();
    await page.mouse.move(350, 300);
    await page.mouse.down();
    await page.mouse.move(650, 470, { steps: 20 });
    await page.mouse.up();
    check(
      'Custom toolbar draws a rectangle at actual screen coordinates',
      await page.evaluate(() =>
        window.__inkdeskAPI
          .getSceneElements()
          .some((e) => e.type === 'rectangle' && Math.abs(e.x - 350) < 3 && e.width > 250),
      ),
    );
    await page.getByRole('button', { name: 'Xóa hết', exact: true }).click();
    await page.waitForTimeout(150);
    check(
      'Clear all is directly accessible and clears all annotations',
      await page.evaluate(() => window.__inkdeskAPI.getSceneElements().length === 0),
    );
    await page.getByTitle('Hoàn tác · Ctrl+Z').click();
    await page.waitForTimeout(150);
    check(
      'Undo restores drawings after Clear all',
      await page.evaluate(() => window.__inkdeskAPI.getSceneElements().length === 1),
    );
    await page.getByTitle('Hoàn tác · Ctrl+Z').click();
    await page.waitForTimeout(200);
    check(
      'Floating Undo button works',
      await page.evaluate(() => window.__inkdeskAPI.getSceneElements().length === 0),
    );
    await page.getByTitle('Làm lại · Ctrl+Shift+Z').click();
    await page.waitForTimeout(200);
    check(
      'Floating Redo button works',
      await page.evaluate(() => window.__inkdeskAPI.getSceneElements().length === 1),
    );
    await page
      .locator('.selected-shape-actions')
      .getByRole('button', { name: '#1971c2', exact: true })
      .click();
    await page.getByRole('button', { name: 'Bút', exact: true }).click();
    await page.mouse.move(750, 350);
    await page.mouse.down();
    await page.mouse.move(780, 300, { steps: 10 });
    await page.mouse.move(820, 350, { steps: 10 });
    await page.mouse.up();
    check(
      'Color swatches affect freehand strokes',
      await page.evaluate(() =>
        window.__inkdeskAPI
          .getSceneElements()
          .some((e) => e.type === 'freedraw' && e.strokeColor === '#1971c2'),
      ),
    );

    await page
      .locator('.selected-shape-actions')
      .getByRole('button', { name: 'Nét 4 px', exact: true })
      .click();
    // The panel sends the SDK width key; for the pen, SDK "bold" is 2 px
    // (FREEDRAW_STROKE_WIDTH), so verify the key and the stroke actually drawn.
    await page.mouse.move(750, 450);
    await page.mouse.down();
    await page.mouse.move(820, 470, { steps: 10 });
    await page.mouse.up();
    const strokeDiag = await page.evaluate(() => {
      const api = window.__inkdeskAPI,
        pen = api
          .getSceneElements()
          .filter((e) => e.type === 'freedraw')
          .at(-1);
      return {
        key: api.getAppState().currentItemStrokeWidthKey,
        width: pen.strokeWidth,
        stroke: pen.customData?.inkdesk?.stroke,
        penFactor: window.__INKDESK_PEN_WIDTH_FACTOR,
      };
    });
    // SDK "bold" is 2 px for the pen; new pen strokes are scaled by the app's
    // PEN_WIDTH_FACTOR so they render as thick as lines/shapes of the same key.
    check(
      'Compact settings change stroke width',
      strokeDiag.key === 'bold' &&
        strokeDiag.stroke?.baselineWidth === 2 &&
        strokeDiag.stroke?.pen === strokeDiag.penFactor &&
        Math.abs(strokeDiag.width - 2 * strokeDiag.penFactor) < 1e-9,
    );
    await page.getByRole('button', { name: 'Văn bản', exact: true }).click();
    await page.mouse.click(380, 350);
    await page.keyboard.insertText('Vẽ trực tiếp trên desktop');
    await page.keyboard.press('Escape');
    check(
      'Vietnamese text works without editor chrome',
      await page.evaluate(() =>
        window.__inkdeskAPI
          .getSceneElements()
          .some((e) => e.type === 'text' && e.text.includes('trực tiếp')),
      ),
    );
    const handle = await page.getByRole('button', { name: 'Kéo thanh công cụ' }).boundingBox();
    await page.mouse.move(handle.x + 30, handle.y + 15);
    await page.mouse.down();
    await page.mouse.move(handle.x + 120, handle.y + 140, { steps: 10 });
    await page.mouse.up();
    const moved = await page.locator('.floating-dock').boundingBox();
    check('Dock drags independently of canvas', moved.x > dock.x + 70 && moved.y > dock.y + 100);
    check(
      'Native interactive region follows dragged dock',
      regions.some((r) => Math.abs(r.x - (moved.x - 3)) < 3),
    );
    await page.getByTitle('Thu gọn').click();
    check(
      'Dock collapses into a thin control strip',
      !(await page.locator('.tool-row').count()) &&
        (await page.locator('.floating-dock').boundingBox()).height < 40,
    );
    await page.getByTitle('Mở rộng').click();
    await page.getByTitle('Vẽ ↔ dùng desktop · Ctrl + Alt + T').click();
    check(
      'Click-through has a visible recovery control',
      (await page.getByRole('button', { name: /Bật vẽ/ }).isVisible()) &&
        (await page.locator('.pass-hint').isVisible()),
    );
    await page.getByRole('button', { name: 'Bút', exact: true }).click();
    check(
      'Choosing a drawing tool reactivates drawing',
      !(await page.locator('.pass-hint').count()),
    );
    await page.waitForTimeout(900);
    check(
      'Autosave retains transparent overlay scene',
      JSON.parse(recovery).appState.viewBackgroundColor === 'transparent',
    );
    // The options menu was removed; save/open are the Ctrl+S / Ctrl+O shortcuts.
    // PNG/SVG ink export has no UI entry point any more, so it is not tested here.
    await page.keyboard.press('Control+s');
    await waitSaved('excalidraw');
    check(
      'Scene save (Ctrl+S) keeps transparent background',
      JSON.parse(saved.excalidraw).appState.viewBackgroundColor === 'transparent',
    );
    opened = { name: 'restored.excalidraw', content: saved.excalidraw };
    await page.evaluate(() => window.__inkdeskAPI.resetScene());
    await page.keyboard.press('Control+o');
    await page.waitForTimeout(500);
    check(
      'Opening files cannot switch to a whiteboard background',
      await page.evaluate(
        () =>
          window.__inkdeskAPI.getSceneElements().length > 0 &&
          window.__inkdeskAPI.getAppState().viewBackgroundColor === 'transparent',
      ),
    );
    await page.waitForTimeout(900);
    await page.reload();
    await page.waitForFunction(() => window.__inkdeskAPI?.getSceneElements().length > 0);
    check(
      'Reload recovers drawings and dock position',
      Math.abs((await page.locator('.floating-dock').boundingBox()).x - moved.x) < 3,
    );
    // The "Zoom vùng" popup was replaced by Screenshot -> Static Capture, which
    // screenshot.cjs and static-capture.cjs cover. Only the capture-failure path
    // is kept here, exercised through the Screenshot tool.
    failCapture = true;
    await page.getByRole('button', { name: 'Chụp màn hình', exact: true }).click();
    await page.getByLabel('Kéo chọn vùng để chụp').waitFor();
    await page.mouse.move(200, 200);
    await page.mouse.down();
    await page.mouse.move(400, 400, { steps: 8 });
    await page.mouse.up();
    await page.getByRole('alert').waitFor();
    check(
      'Capture failure shows error and restores toolbar',
      (await page.getByRole('alert').innerText()) === 'Không được cấp quyền chụp màn hình' &&
        (await page.getByRole('navigation', { name: 'Công cụ vẽ desktop' }).isVisible()) &&
        !lock,
    );
    await page.getByRole('button', { name: 'Đóng thông báo', exact: true }).click();
    failCapture = false;
    await page.screenshot({ path: path.join(output, 'drawing.png'), omitBackground: true });
    // Settings lives in the canvas right-click menu (the dock has no header).
    await page
      .locator('.canvas-host canvas.interactive')
      .click({ button: 'right', position: { x: 600, y: 500 } });
    await page
      .locator('.context-menu')
      .getByRole('button', { name: 'Cài đặt', exact: true })
      .click();
    check(
      'Compact help opens',
      await page.getByRole('region', { name: 'Cài đặt', exact: true }).isVisible(),
    );
    await page.screenshot({ path: path.join(output, 'help.png'), omitBackground: true });
    await page.keyboard.press('Escape');
    const edgeHandle = await page.getByRole('button', { name: 'Kéo thanh công cụ' }).boundingBox();
    await page.mouse.move(edgeHandle.x + 30, edgeHandle.y + 15);
    await page.mouse.down();
    await page.mouse.move(1350, 890, { steps: 15 });
    await page.mouse.up();

    const edgePanel = await page.locator('.selected-shape-actions .Island').boundingBox();
    check(
      'Native properties remain pinned when dock moves near screen bottom',
      edgePanel.y > 0 && edgePanel.y + edgePanel.height < 900,
    );
    await page.screenshot({ path: path.join(output, 'settings.png'), omitBackground: true });
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 760, height: 600 });
    await page.waitForTimeout(100);
    const smallDock = await page.locator('.floating-dock').boundingBox();
    check(
      'Toolbar remains visible after display size changes',
      smallDock.x >= 0 &&
        smallDock.x + smallDock.width <= 761 &&
        smallDock.y + smallDock.height <= 601,
    );
    check('No renderer errors', errors.length === 0);
    check('No remote requests', requests.length === 0);
    await fs.writeFile(
      path.join(output, 'report.json'),
      JSON.stringify(
        {
          passed: true,
          checks,
          errors,
          requests,
          scope:
            'Production renderer in Chrome; native effects require a machine allowing Electron',
        },
        null,
        2,
      ),
    );
    console.log('ALL ' + checks.length + ' CHECKS PASSED');
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') });
    await fs.writeFile(
      path.join(output, 'report.json'),
      JSON.stringify({ passed: false, checks, errors, requests, error: error.stack }, null, 2),
    );
    throw error;
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
