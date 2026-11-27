const assert = require('node:assert/strict');
const createUiScale = require('../electron/ui-scale.cjs');
const { physicalFactor } = createUiScale;
const checks = [];
const check = (label, value) => {
  assert.ok(value, label);
  checks.push(label);
  console.log('PASS ' + label);
};
check('96 DPI monitor at Windows 100% keeps factor 1', physicalFactor(96, 1) === 1);
check('27" 4K (163 DPI) at 150% grows the UI slightly', physicalFactor(163, 1.5) === 1.13);
check('Lower resolution on the same monitor is compensated', physicalFactor(81.5, 1) < 1);
check(
  'Missing or bogus EDID (projector/TV) keeps Windows scale',
  physicalFactor(null, 1.5) === 1 && physicalFactor(40, 1) === 1,
);
check(
  'Factor is clamped to a usable range',
  physicalFactor(600, 1) === 1.75 && physicalFactor(96, 3) === 0.75,
);

let sent = null;
const handlers = new Map();
const win = {
  isDestroyed: () => false,
  getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }),
  webContents: { send: (channel, value) => (sent = { channel, value }) },
  on() {},
};
const screen = {
  getDisplayMatching: () => ({
    bounds: { x: 0, y: 0, width: 3840, height: 2160 },
    scaleFactor: 1.5,
  }),
  on() {},
};
const scale = createUiScale({
  win,
  screen,
  ipcMain: { handle: (name, fn) => handlers.set(name, fn) },
  readRawDpi: () => 163,
});
check(
  'Renderer receives the factor and can ask for it',
  sent?.channel === 'ui:scale' &&
    sent.value.factor === 1.13 &&
    handlers.get('ui:scale')().factor === 1.13,
);
const broken = createUiScale({
  win,
  screen,
  readRawDpi: () => {
    throw new Error('no shcore');
  },
});
check('A failing native read falls back to factor 1', broken.state().factor === 1);
void scale;
