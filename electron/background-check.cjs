// Retest native F1 registration after the approved DemoPepper hotkey change.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
module.exports = async function ({ win, visibility, globalShortcut }) {
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  const read = (code) => win.webContents.executeJavaScript(code, true);
  try {
    for (let i = 0; i < 100; i++) {
      if (await read('!!window.__inkdeskAPI')) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const original = await read('JSON.stringify(window.__inkdeskAPI.getSceneElements())'),
      renderer = win.webContents.id;
    await visibility.hide();
    check(
      'Actual Electron window is hidden and renderer survives',
      !win.isVisible() && !win.isDestroyed() && win.webContents.id === renderer,
    );
    console.log(
      'Background shortcut state',
      JSON.stringify({
        F1: globalShortcut.isRegistered('F1'),
        Escape: globalShortcut.isRegistered('Escape'),
      }),
    );
    check(
      'F1 is globally registered while hidden and Escape is released',
      globalShortcut.isRegistered('F1') && !globalShortcut.isRegistered('Escape'),
    );
    await visibility.show();
    check(
      'Actual Electron window reappears with same renderer',
      win.isVisible() && win.webContents.id === renderer,
    );
    check(
      'Native F1/visible Escape bindings are registered',
      globalShortcut.isRegistered('F1') && globalShortcut.isRegistered('Escape'),
    );
    check(
      'Existing vector annotations survive hide/show',
      (await read('JSON.stringify(window.__inkdeskAPI.getSceneElements())')) === original,
    );
    await fs.writeFile(
      path.join(__dirname, '../work/background-check.json'),
      JSON.stringify(
        {
          passed: true,
          checks,
          scope:
            'Actual Electron BrowserWindow visibility and native shortcut registration; physical key presses not injected.',
        },
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(error);
    await fs.writeFile(
      path.join(__dirname, '../work/background-check.json'),
      JSON.stringify({ passed: false, checks, error: error.message }, null, 2),
    );
    await visibility.show();
  }
};
