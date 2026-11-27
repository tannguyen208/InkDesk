const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const captureRegion = require('./capture.cjs');
module.exports = async ({ app, win, screen, desktopCapturer, nativeCapture }) => {
  const out = path.resolve(__dirname, '../work/native-benchmark');
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (code) => {
    for (let i = 0; i < 300; i++) {
      if (await js(code)) return;
      await wait(20);
    }
    throw new Error('Benchmark UI timeout');
  };
  try {
    await fs.mkdir(out, { recursive: true });
    assert.ok(nativeCapture, 'Windows GDI backend must load');
    await until('!!window.__inkdeskAPI');
    const bounds = win.getBounds(),
      results = [];
    for (const [w, h] of [
      [160, 120],
      [600, 400],
      [1000, 700],
    ]) {
      const region = {
        x: 80,
        y: 130,
        width: Math.min(w, bounds.width - 100),
        height: Math.min(h, bounds.height - 160),
      };
      const sample = { region, native: [], previous: [] };
      for (let i = 0; i < 3; i++) {
        const image = await captureRegion({ win, screen, desktopCapturer, nativeCapture }, region);
        assert.equal(image.rgba.length, image.pixelWidth * image.pixelHeight * 4);
        sample.native.push(image.captureMs);
        sample.pixelWidth = image.pixelWidth;
        sample.pixelHeight = image.pixelHeight;
      }
      for (let i = 0; i < 3; i++) {
        const image = await captureRegion({ win, screen, desktopCapturer }, region);
        sample.previous.push(image.captureMs);
        sample.previousPixelWidth = image.pixelWidth;
        sample.previousPixelHeight = image.pixelHeight;
      }
      console.log(JSON.stringify(sample));
      results.push(sample);
    }
    await js(
      'window.__inkdeskAPI.resetScene();document.querySelector(\'[aria-label="Zoom vùng"]\').click()',
    );
    await until('!!document.querySelector(".region-selector")');
    const x = 120,
      y = 180,
      width = Math.min(600, bounds.width - 150),
      height = Math.min(400, bounds.height - 210);
    win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
    win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseMove', x: x + width, y: y + height });
    await wait(30);
    await js(
      `window.__zoomStart=performance.now();new MutationObserver(function(_m,observer){const c=document.querySelector('[data-native-zoom]');if(c?.dataset.render==='native-pixels'){window.__zoomTiming={totalMs:performance.now()-window.__zoomStart,renderMs:+c.dataset.renderMs,pixelWidth:c.width,pixelHeight:c.height};observer.disconnect()}}).observe(document.getElementById('root'),{subtree:true,childList:true,attributes:true,attributeFilter:['data-render']})`,
    );
    win.webContents.sendInputEvent({
      type: 'mouseUp',
      x: x + width,
      y: y + height,
      button: 'left',
      clickCount: 1,
    });
    await until('!!window.__zoomTiming');
    const popup = await js('window.__zoomTiming');
    await js('document.querySelector(\'[aria-label="Đóng zoom"]\').click()');
    const report = {
      passed: true,
      scope:
        'Actual Windows Electron/GDI capture and actual popup. Comparison is the previous InkDesk capture path, not Microsoft Snipping Tool.',
      results,
      popup,
    };
    await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    console.log('POPUP ' + JSON.stringify(popup));
    app.exit(0);
  } catch (error) {
    console.error(error);
    await fs.writeFile(path.join(out, 'error.txt'), error.stack);
    app.exit(1);
  }
};
