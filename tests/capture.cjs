const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const captureRegion = require('../electron/capture.cjs');
(async () => {
  const checks = [];
  let crop,
    options,
    hidden = false,
    shows = 0,
    fail = false;
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const win = {
    getBounds: () => ({ x: -1920, y: 0, width: 1920, height: 1080 }),
    hide: () => {
      hidden = true;
    },
    show: () => {
      hidden = false;
      shows++;
    },
    focus() {},
    isDestroyed: () => false,
  };
  const screen = {
    getDisplayMatching: (bounds) => {
      assert.equal(bounds.x, -1920);
      return { id: 42, bounds, scaleFactor: 2 };
    },
  };
  const thumbnail = {
    isEmpty: () => false,
    getSize: () => ({ width: 3840, height: 2160 }),
    crop: (rect) => {
      crop = rect;
      return { toDataURL: () => 'data:image/png;base64,LOCAL' };
    },
  };
  const desktopCapturer = {
    getSources: async (opts) => {
      options = opts;
      assert.ok(hidden, 'overlay must be hidden during screen capture');
      if (fail) throw new Error('Screen permission denied');
      return [
        { display_id: '1', thumbnail: { isEmpty: () => true } },
        { display_id: '42', thumbnail },
      ];
    },
  };
  const image = await captureRegion(
    { win, screen, desktopCapturer },
    { x: 100, y: 50, width: 300, height: 200 },
  );
  check(
    'Matches correct monitor including negative desktop coordinates',
    image.dataUrl === 'data:image/png;base64,LOCAL',
  );
  check(
    'Converts DIP region to high-DPI thumbnail pixels',
    JSON.stringify(crop) === JSON.stringify({ x: 200, y: 100, width: 600, height: 400 }),
  );
  check(
    'Returns logical dimensions and actual image pixel dimensions',
    image.width === 300 &&
      image.height === 200 &&
      image.pixelWidth === 600 &&
      image.pixelHeight === 400,
  );
  check(
    'Requests a full-size screen thumbnail without window icons',
    options.types[0] === 'screen' &&
      options.thumbnailSize.width === 3840 &&
      options.thumbnailSize.height === 2160 &&
      !options.fetchWindowIcons,
  );
  check('Overlay is restored after capture', !hidden && shows === 1);
  await captureRegion({ win, screen, desktopCapturer }, { x: -10, y: -10, width: 40, height: 60 });
  check(
    'Clips a partially off-screen rectangle safely',
    crop.x === 0 && crop.y === 0 && crop.width === 60 && crop.height === 100,
  );
  await assert.rejects(() =>
    captureRegion({ win, screen, desktopCapturer }, { x: 0, y: 0, width: 5, height: 5 }),
  );
  await assert.rejects(() =>
    captureRegion({ win, screen, desktopCapturer }, { x: NaN, y: 0, width: 100, height: 100 }),
  );
  check('Rejects tiny and invalid regions before hiding the overlay', !hidden && shows === 2);
  fail = true;
  await assert.rejects(
    () => captureRegion({ win, screen, desktopCapturer }, { x: 0, y: 0, width: 100, height: 100 }),
    /permission denied/,
  );
  check('Screen capture failure still restores overlay', !hidden && shows === 3);
  const missing = { getSources: async () => [] };
  await assert.rejects(() =>
    captureRegion(
      { win, screen, desktopCapturer: missing },
      { x: 0, y: 0, width: 100, height: 100 },
    ),
  );
  check('Missing monitor produces a recoverable error', !hidden && shows === 4);
  fail = false;
  const wideScreen = {
    getDisplayMatching: () => ({ id: 42, bounds: { width: 10000, height: 2000 }, scaleFactor: 1 }),
  };
  await captureRegion(
    { win, screen: wideScreen, desktopCapturer },
    { x: 0, y: 0, width: 100, height: 100 },
  );
  check(
    'Native capture is not downsampled on displays wider than 8192 pixels',
    options.thumbnailSize.width === 10000 && options.thumbnailSize.height === 2000,
  );
  let nativeRect,
    flushed = false;
  const nativeScreen = {
    ...screen,
    dipToScreenRect: (_win, r) => ({
      x: r.x * 2,
      y: r.y * 2,
      width: r.width * 2,
      height: r.height * 2,
    }),
  };
  const direct = {
    flush: () => {
      assert.ok(hidden);
      flushed = true;
    },
    capture: (r) => {
      assert.ok(flushed);
      nativeRect = r;
      return {
        rgba: Buffer.alloc(r.width * r.height * 4),
        pixelWidth: r.width,
        pixelHeight: r.height,
      };
    },
  };
  const fast = await captureRegion(
    {
      win,
      screen: nativeScreen,
      desktopCapturer: {
        getSources: () => {
          throw new Error('Must not enumerate screens');
        },
      },
      nativeCapture: direct,
    },
    { x: 100, y: 50, width: 300, height: 200 },
  );
  check(
    'Fast path captures only selected physical pixels on negative-coordinate HiDPI monitor',
    JSON.stringify(nativeRect) === JSON.stringify({ x: -3640, y: 100, width: 600, height: 400 }),
  );
  check(
    'Fast path avoids PNG/base64 encoding and thumbnail enumeration',
    fast.rgba.length === 600 * 400 * 4 && !fast.dataUrl && fast.backend === 'windows-region',
  );
  check(
    'Fast path restores overlay and reports measured capture latency',
    !hidden && Number.isFinite(fast.captureMs),
  );
  const shownBeforeSuspend = shows;
  await captureRegion(
    { win, screen: nativeScreen, nativeCapture: direct, shouldRestoreOverlay: () => false },
    { x: 100, y: 50, width: 300, height: 200 },
  );
  check(
    'Late capture completion cannot reopen a suspended overlay',
    hidden && shows === shownBeforeSuspend,
  );
  const output = path.resolve(__dirname, '../work/capture-tests');
  await fs.mkdir(output, { recursive: true });
  await fs.writeFile(
    path.join(output, 'report.json'),
    JSON.stringify(
      {
        passed: true,
        checks,
        scope:
          'Native capture logic with mocked desktopCapturer and NativeImage; real Windows capture is unverified',
      },
      null,
      2,
    ),
  );
  console.log('ALL ' + checks.length + ' CHECKS PASSED');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
