const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { zoomAt, panBy, clampView, inputRectangles } = require('../electron/zoom-geometry.cjs');
const create = require('../electron/live-zoom.cjs');
const checks = [];
const check = (name, fn) => {
  fn();
  checks.push(name);
  console.log('PASS ' + name);
};
const clone = (value) => JSON.parse(JSON.stringify(value));
const bounds = { x: 0, y: 0, width: 2560, height: 1440 };
const initial = {
  visual: { scale: 1, x: 0, y: 0 },
  input: {
    enabled: false,
    source: { left: 0, top: 0, right: 0, bottom: 0 },
    destination: { left: 0, top: 0, right: 0, bottom: 0 },
  },
};
function fixture(options = {}) {
  let current = clone(initial),
    calls = [],
    disarmed = false;
  const native = {
    capability: () => ({ uiAccess: options.uiAccess ?? true, bounds }),
    snapshot: () => clone(current),
    setInput: (input) => {
      calls.push('input');
      if (options.failInput && input.enabled) throw new Error('input failed');
      current.input = clone(input);
    },
    setVisual: (view) => {
      calls.push('visual');
      if (options.failVisual && view.scale > 1) throw new Error('visual failed');
      current.visual = clone(view);
    },
    cursor: () => options.cursor || { x: 1280, y: 720 },
    foreground: () => 123,
    restoreForeground: () => {
      calls.push('foreground');
      return true;
    },
    dispose: () => calls.push('dispose'),
  };
  const controller = create({
    native,
    displayCount: () => options.displays || 1,
    watchdog:
      options.watchdog ||
      (async () => ({
        disarm: () => {
          disarmed = true;
        },
      })),
  });
  return {
    controller,
    native,
    calls,
    get current() {
      return current;
    },
    get disarmed() {
      return disarmed;
    },
  };
}
(async () => {
  check('Zoom around cursor preserves source point', () => {
    const p = { x: 800, y: 500 },
      a = { scale: 2, x: 300, y: 100 },
      b = zoomAt(a, 4, p, bounds);
    assert.equal(a.x + p.x / a.scale, b.x + p.x / b.scale);
    assert.equal(a.y + p.y / a.scale, b.y + p.y / b.scale);
  });
  check('Pan preserves scale and divides physical deltas by zoom', () =>
    assert.deepEqual(panBy({ scale: 2, x: 500, y: 300 }, 100, 80, bounds), {
      scale: 2,
      x: 450,
      y: 260,
    }),
  );
  check('Negative virtual origins clamp without unsigned conversion', () =>
    assert.deepEqual(
      clampView({ scale: 2, x: -5000, y: -5000 }, { x: -1920, y: -200, width: 4480, height: 1640 }),
      { scale: 2, x: -1920, y: -200 },
    ),
  );
  check('Input source and destination use physical coordinates', () =>
    assert.deepEqual(inputRectangles({ scale: 2, x: 100, y: 80 }, bounds), {
      source: { left: 100, top: 80, right: 1380, bottom: 800 },
      destination: { left: 0, top: 0, right: 2560, bottom: 1440 },
    }),
  );
  check('Invalid numeric input cannot reach native API', () =>
    assert.throws(() => zoomAt({ scale: 1, x: 0, y: 0 }, NaN, { x: 1, y: 1 }, bounds)),
  );
  const denied = fixture({ uiAccess: false });
  await assert.rejects(() => denied.controller.enter(), /UIAccess/);
  check('Missing UIAccess performs zero native mutations', () =>
    assert.equal(denied.calls.length, 0),
  );
  const multi = fixture({ displays: 2 });
  await assert.rejects(() => multi.controller.enter(), /one monitor/);
  check('Uncertified multi-monitor mapping is refused before mutation', () =>
    assert.equal(multi.calls.length, 0),
  );
  const f = fixture();
  await f.controller.enter();
  check('Live interaction starts at 200% with input and visual transforms', () => {
    assert.equal(f.controller.state().mode, 'LIVE_ZOOM_INTERACT');
    assert.equal(f.current.visual.scale, 2);
    assert.deepEqual(f.calls, ['input', 'visual']);
  });
  await f.controller.enter('LIVE_ZOOM_DRAW');
  f.controller.zoom(3);
  await f.controller.enter('LIVE_ZOOM_PAN');
  f.controller.panStart();
  f.controller.panTick();
  f.controller.panEnd();
  await f.controller.enter('LIVE_ZOOM_INTERACT');
  check('Draw, pan and interaction transitions retain session and zoom', () => {
    assert.equal(f.current.visual.scale, 3);
    assert.equal(f.controller.state().mode, 'LIVE_ZOOM_INTERACT');
    assert.ok(f.calls.includes('foreground'));
  });
  f.controller.exit();
  check('Exit restores exact previous visual and input transforms and disarms watchdog', () => {
    assert.deepEqual(f.current, initial);
    assert.equal(f.disarmed, true);
    assert.equal(f.controller.state().mode, 'NORMAL');
  });
  const broken = fixture({ failVisual: true });
  await assert.rejects(() => broken.controller.enter(), /visual failed/);
  check('Visual activation failure rolls back previously enabled input', () => {
    assert.deepEqual(broken.current, initial);
    assert.ok(broken.disarmed);
  });
  const input = fixture({ failInput: true });
  await assert.rejects(() => input.controller.enter(), /input failed/);
  check('Input permission failure never leaves visual magnification on', () =>
    assert.deepEqual(input.current, initial),
  );
  const external = fixture();
  external.native.snapshot = () => ({ ...clone(initial), visual: { scale: 2, x: 0, y: 0 } });
  await assert.rejects(() => external.controller.enter(), /Another/);
  check('Existing magnifier is not overwritten', () => assert.equal(external.calls.length, 0));
  const noGuard = fixture({
    watchdog: async () => {
      throw new Error('watchdog unavailable');
    },
  });
  await assert.rejects(() => noGuard.controller.enter(), /watchdog/);
  check('Watchdog is mandatory before any native mutation', () =>
    assert.equal(noGuard.calls.length, 0),
  );
  let release;
  const cancelled = fixture({
    watchdog: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  });
  const entering = cancelled.controller.enter();
  cancelled.controller.exit();
  release({ disarm() {} });
  await assert.rejects(() => entering, /cancelled/);
  check('Display/exit during pending activation cancels later native mutations', () =>
    assert.equal(cancelled.calls.length, 0),
  );
  const badReadback = fixture();
  const original = badReadback.native.snapshot;
  let reads = 0;
  badReadback.native.snapshot = () => {
    const value = original();
    if (reads++ > 0) value.input.source.right++;
    return value;
  };
  await assert.rejects(() => badReadback.controller.enter(), /read-back/);
  check('Mismatched input read-back causes rollback', () =>
    assert.deepEqual(badReadback.current, initial),
  );
  let lost;
  const guardLoss = fixture({
    watchdog: async (_snapshot, onLost) => {
      lost = onLost;
      return { disarm() {} };
    },
  });
  await guardLoss.controller.enter();
  lost();
  check('Watchdog loss causes owner to restore immediately', () => {
    assert.deepEqual(guardLoss.current, initial);
    assert.equal(guardLoss.controller.state().mode, 'NORMAL');
  });
  const restoreFailure = fixture();
  await restoreFailure.controller.enter();
  restoreFailure.native.setVisual = () => {
    throw new Error('restore denied');
  };
  assert.throws(() => restoreFailure.controller.exit(), /restore failed/);
  check(
    'Failed visual restoration still attempts input restoration and retains armed recovery',
    () => {
      assert.equal(restoreFailure.current.input.enabled, false);
      assert.equal(restoreFailure.disarmed, false);
      assert.match(restoreFailure.controller.state().error, /restore denied/);
    },
  );
  await fs.mkdir('work', { recursive: true });
  await fs.writeFile(
    'work/live-zoom-unit.json',
    JSON.stringify(
      { checks, scope: 'Pure geometry and native-adapter simulation; not Windows UI acceptance' },
      null,
      2,
    ),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
