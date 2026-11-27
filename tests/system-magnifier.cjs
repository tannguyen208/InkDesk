const assert = require('node:assert/strict');
const create = require('../electron/system-magnifier.cjs');
const fs = require('node:fs/promises');
(async () => {
  const checks = [];
  let paths = [],
    mutations = 0;
  const native = {
    snapshot: () => ({ visual: { scale: 2, x: 40, y: 20 } }),
    setInput() {
      mutations++;
    },
    setVisual() {
      mutations++;
    },
  };
  const backend = create({
    windowsDirectory: 'C:\\Windows',
    native,
    exists: async () => {},
    openPath: async (path) => {
      paths.push(path);
      return '';
    },
  });
  const check = (name, condition) => {
    assert.ok(condition, name);
    checks.push(name);
    console.log('PASS ' + name);
  };
  check(
    'Local backend is available without an InkDesk UIAccess token',
    backend.state().capabilities.available && backend.state().backend === 'windows-magnifier',
  );
  await backend.enter('LIVE_ZOOM_INTERACT');
  check(
    'Activation opens the fixed Windows Magnifier executable',
    paths.length === 1 &&
      paths[0].endsWith('System32\\Magnify.exe') &&
      backend.state().mode === 'LIVE_ZOOM_INTERACT',
  );
  await backend.enter('LIVE_ZOOM_DRAW');
  await backend.enter('LIVE_ZOOM_INTERACT');
  check(
    'Drawing/interaction switches do not relaunch Magnifier or set transforms',
    paths.length === 1 && mutations === 0,
  );
  check(
    'Reported zoom is read-only native state rather than an invented 200% value',
    backend.state().view.scale === 2 && backend.state().controls === 'windows',
  );
  await assert.rejects(() => backend.enter('LIVE_ZOOM_PAN'), /Ctrl\+Alt/);
  check('Unsupported custom panning explains the Windows controls', mutations === 0);
  backend.leave();
  check(
    'Leaving preserves Windows ownership and explains Win+Esc',
    backend.state().mode === 'NORMAL' &&
      backend.state().notice.includes('Win+Esc') &&
      mutations === 0,
  );
  const failed = create({
    windowsDirectory: 'C:\\Windows',
    exists: async () => {},
    openPath: async () => 'Access denied',
  });
  await assert.rejects(() => failed.enter('LIVE_ZOOM_INTERACT'), /Access denied/);
  check('Launch failure does not report an active session', failed.state().mode === 'NORMAL');
  const missing = create({
    windowsDirectory: 'C:\\Windows',
    exists: async () => {
      throw new Error('ENOENT');
    },
    openPath: async () => {
      throw new Error('must not launch');
    },
  });
  await assert.rejects(() => missing.enter('LIVE_ZOOM_DRAW'), /ENOENT/);
  check('Missing Windows executable fails before launch', missing.state().mode === 'NORMAL');
  let release;
  const pending = create({
    windowsDirectory: 'C:\\Windows',
    exists: async () => {},
    openPath: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  });
  const entering = pending.enter('LIVE_ZOOM_INTERACT');
  await new Promise((resolve) => setImmediate(resolve));
  pending.leave();
  release('');
  await assert.rejects(() => entering, /hủy/);
  check('Exit during launch cannot reactivate the overlay', pending.state().mode === 'NORMAL');
  await fs.mkdir('work', { recursive: true });
  await fs.writeFile(
    'work/system-magnifier-tests.json',
    JSON.stringify(
      {
        checks,
        scope:
          'Service with mocked Windows launch. Actual Magnifier opening separately verified through Windows UI.',
      },
      null,
      2,
    ),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
