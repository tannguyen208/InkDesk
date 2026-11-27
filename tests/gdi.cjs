const assert = require('node:assert/strict');
const createCapture = require('../electron/gdi-capture.cjs');
let fail = false,
  blit,
  header,
  deleted = [],
  selected = [];
const funcs = {
  GetDC: () => 1n,
  ReleaseDC: () => {
    deleted.push('screen');
    return 1;
  },
  CreateCompatibleDC: () => 2n,
  DeleteDC: () => {
    deleted.push('memory');
    return 1;
  },
  CreateCompatibleBitmap: (_dc, w, h) => {
    assert.equal(w, 2);
    assert.equal(h, 1);
    return 3n;
  },
  SelectObject: (_dc, object) => {
    selected.push(object);
    return object === 3n ? 4n : 3n;
  },
  DeleteObject: () => {
    deleted.push('bitmap');
    return 1;
  },
  BitBlt: (...args) => {
    blit = args;
    return fail ? 0 : 1;
  },
  GetDIBits: (_dc, _bm, _first, lines, pixels, info) => {
    header = Buffer.from(info);
    pixels.set([10, 20, 30, 0, 40, 50, 60, 0]);
    return lines;
  },
  DwmFlush: () => 0,
  GdiFlush: () => 1,
};
const mock = { load: () => ({ func: (prototype) => funcs[prototype.match(/(\w+)\(/)[1]] }) };
const api = createCapture(mock);
api.flush();
const result = api.capture({ x: -100, y: 50, width: 2, height: 1 });
assert.deepEqual([...result.rgba], [30, 20, 10, 255, 60, 50, 40, 255]);
assert.deepEqual(blit.slice(3, 8), [2, 1, 1n, -100, 50]);
assert.equal(header.readInt32LE(8), -1);
assert.deepEqual(deleted, ['bitmap', 'memory', 'screen']);
assert.deepEqual(selected, [3n, 4n]);
deleted = [];
selected = [];
fail = true;
assert.throws(() => api.capture({ x: 0, y: 0, width: 2, height: 1 }));
assert.deepEqual(deleted, ['bitmap', 'memory', 'screen']);
assert.deepEqual(selected, [3n, 4n]);
assert.throws(() => api.capture({ x: 0, y: 0, width: 100000, height: 100000 }));
console.log(
  'PASS: GDI copies exact RGBA pixels, uses top-down bitmap, preserves physical coordinates, and releases all native resources on success/failure',
);
