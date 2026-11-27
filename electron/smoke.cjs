const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { dialog } = require('electron');
module.exports = async ({ app, win, setPassThrough, mode }) => {
  const output = path.resolve(__dirname, '../work/test-results', String(Date.now()));
  const checks = [];
  const errors = [];
  const captureTimings = [];
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const until = async (code, label) => {
    for (let n = 0; n < 100; n++) {
      if (await js(code)) return;
      await wait(100);
    }
    throw new Error('Timed out: ' + label);
  };
  const clickText = (text) =>
    js(
      `Array.from(document.querySelectorAll('.menu-grid button')).find(e => e.textContent.trim().startsWith(${JSON.stringify(text)}))?.click()`,
    );
  const more = () =>
    js('document.querySelector(' + JSON.stringify('button[aria-label="Tùy chọn"]') + ').click()');
  const fileReady = async (extension) => {
    for (let i = 0; i < 150; i++) {
      try {
        await fs.access(path.join(output, 'drawing.' + extension));
        return;
      } catch {}
      await wait(100);
    }
    throw new Error('Export timed out: ' + extension);
  };
  win.webContents.on('console-message', (_event, details) => {
    if (details.level === 'error') errors.push(details.message);
  });
  win.webContents.on('render-process-gone', (_event, details) =>
    errors.push(JSON.stringify(details)),
  );
  try {
    await fs.mkdir(output, { recursive: true });
    await until('!!window.__inkdeskAPI && !!document.querySelector("canvas")', 'editor ready');
    check('Offline editor mounts from local files', (await js('location.protocol')) === 'file:');
    check(
      'Starts directly as a desktop overlay',
      mode().overlay &&
        win.isAlwaysOnTop() &&
        (await js('window.__inkdeskAPI.getAppState().viewBackgroundColor === "transparent"')),
    );
    for (let i = 0; i < 5; i++) {
      const sample = await js('window.inkdesk.captureRegion({x:80,y:120,width:120,height:80})');
      check(
        'Native region capture ' + (i + 1) + ' returns full-resolution pixels',
        sample.backend === 'windows-region' &&
          sample.rgba?.length === sample.pixelWidth * sample.pixelHeight * 4,
      );
      captureTimings.push(sample.captureMs);
    }
    console.log('Native capture timings (ms): ' + JSON.stringify(captureTimings));
    await js('window.__inkdeskAPI.resetScene()');
    await wait(500);
    await fs.writeFile(
      path.join(output, 'welcome.png'),
      (await win.webContents.capturePage()).toPNG(),
    );
    await js('window.__inkdeskAPI.setActiveTool({type:"rectangle"})');
    win.webContents.sendInputEvent({ type: 'mouseMove', x: 400, y: 330 });
    win.webContents.sendInputEvent({
      type: 'mouseDown',
      x: 400,
      y: 330,
      button: 'left',
      clickCount: 1,
    });
    for (let i = 1; i <= 20; i++) {
      win.webContents.sendInputEvent({
        type: 'mouseMove',
        x: 400 + i * 13,
        y: 330 + i * 7,
        movementX: 13,
        movementY: 7,
      });
      await wait(8);
    }
    win.webContents.sendInputEvent({
      type: 'mouseUp',
      x: 660,
      y: 470,
      button: 'left',
      clickCount: 1,
    });
    await wait(400);
    check(
      'Real pointer drag creates a rectangle',
      await js(
        'window.__inkdeskAPI.getSceneElements().some(e => e.type === "rectangle" && e.width > 100 && e.height > 50)',
      ),
    );
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Z', modifiers: ['control'] });
    await wait(300);
    check(
      'Undo removes the drawn rectangle',
      await js('window.__inkdeskAPI.getSceneElements().length === 0'),
    );
    win.webContents.sendInputEvent({
      type: 'keyDown',
      keyCode: 'Z',
      modifiers: ['control', 'shift'],
    });
    win.webContents.sendInputEvent({
      type: 'keyUp',
      keyCode: 'Z',
      modifiers: ['control', 'shift'],
    });
    await wait(300);
    check(
      'Redo restores the drawn rectangle',
      await js('window.__inkdeskAPI.getSceneElements().length === 1'),
    );
    await wait(900);
    const recovery = await js('window.inkdesk.readRecovery()');
    check(
      'Autosave writes an Excalidraw scene',
      JSON.parse(recovery).elements.some((e) => e.type === 'rectangle'),
    );
    let ext = 'excalidraw';
    dialog.showSaveDialog = async () => ({
      canceled: false,
      filePath: path.join(output, 'drawing.' + ext),
    });
    await more();
    await clickText('Lưu file');
    await fileReady('excalidraw');
    check(
      'Native Save writes a valid .excalidraw file',
      JSON.parse(await fs.readFile(path.join(output, 'drawing.excalidraw'), 'utf8')).type ===
        'excalidraw',
    );
    ext = 'png';
    await clickText('Xuất PNG');
    await fileReady('png');
    await wait(100);
    check(
      'PNG export writes a real PNG',
      (await fs.readFile(path.join(output, 'drawing.png'))).subarray(1, 4).toString() === 'PNG',
    );
    await more();
    ext = 'svg';
    await clickText('Xuất SVG');
    await fileReady('svg');
    await wait(100);
    check(
      'SVG export contains a vector drawing',
      (await fs.readFile(path.join(output, 'drawing.svg'), 'utf8')).includes('<svg'),
    );
    check(
      'Desktop mode is always on top and transparent',
      win.isAlwaysOnTop() &&
        mode().overlay &&
        (await js('window.__inkdeskAPI.getAppState().viewBackgroundColor === "transparent"')),
    );
    const overlayImage = await win.webContents.capturePage();
    await fs.writeFile(path.join(output, 'overlay.png'), overlayImage.toPNG());
    const bitmap = overlayImage.toBitmap();
    const size = overlayImage.getSize();
    check(
      'Desktop canvas pixels have zero alpha',
      bitmap[
        (Math.floor(size.height * 0.75) * size.width + Math.floor(size.width * 0.75)) * 4 + 3
      ] === 0,
    );
    setPassThrough(true);
    await wait(100);
    check('Click-through mode enables desktop interaction', mode().passThrough);
    setPassThrough(false);
    await wait(200);
    check(
      'Drawing resumes while remaining transparent',
      mode().overlay &&
        !mode().passThrough &&
        (await js('window.__inkdeskAPI.getAppState().viewBackgroundColor === "transparent"')),
    );
    await js('window.__inkdeskAPI.resetScene()');
    await wait(200);
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [path.join(output, 'drawing.excalidraw')],
    });
    await more();
    await clickText('Mở file');
    await wait(500);
    check(
      'Open restores saved drawing',
      await js('window.__inkdeskAPI.getSceneElements().some(e=>e.type === "rectangle")'),
    );
    await wait(900);
    await win.webContents.reload();
    await until(
      '!!window.__inkdeskAPI && window.__inkdeskAPI.getSceneElements().length > 0',
      'recovery after reload',
    );
    check('Reload recovers autosaved drawing', true);
    check('No renderer errors', errors.length === 0);
    await fs.writeFile(
      path.join(output, 'report.json'),
      JSON.stringify({ passed: true, checks, errors, captureTimings }, null, 2),
    );
    console.log('ALL ' + checks.length + ' CHECKS PASSED');
    app.exit(0);
  } catch (error) {
    console.error(error);
    await fs.writeFile(
      path.join(output, 'failure.png'),
      (await win.webContents.capturePage()).toPNG(),
    );
    await fs.writeFile(
      path.join(output, 'report.json'),
      JSON.stringify({ passed: false, checks, error: error.stack, errors }, null, 2),
    );
    app.exit(1);
  }
};
