const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const store = new Map();
  global.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
  const load = (file) => import(pathToFileURL(path.resolve(__dirname, '..', file)).href);
  const grid = await load('src/features/drawing/gridSnap.js');
  const { patchGridAnchor } = await load('scripts/grid-anchor.mjs');
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  const box = [100, 200, 160, 290]; // 60 wide, 90 tall
  const at = (x, y) => grid.gridAnchor(box, { x, y }).slice(0, 2).join();
  check('Grabbing the left third snaps the left edge', at(105, 210) === '100,200');
  check('Grabbing the right third snaps the right edge', at(158, 210) === '160,200');
  check('Grabbing the middle snaps the center', at(130, 245) === '130,245');
  check('Grabbing the bottom third snaps the bottom edge', at(130, 285) === '130,290');
  check('Corners combine both axes', at(158, 288) === '160,290');
  check('No drag origin keeps the SDK default', grid.gridAnchor(box, null) === null);
  check(
    'Zero-width selections fall back to their position',
    grid.gridAnchor([5, 5, 5, 40], { x: 5, y: 39 }).join() === '5,40,5,40',
  );

  check(
    'Grid is off by default with 20 px cells',
    JSON.stringify(grid.readGrid()) === '{"on":false,"size":20}',
  );
  grid.storeGrid({ on: true, size: 40 });
  check('Grid choice is saved', JSON.stringify(grid.readGrid()) === '{"on":true,"size":40}');
  store.set('inkdesk.grid', '{"on":true,"size":13}');
  check('Unknown cell sizes fall back to 20 px', grid.readGrid().size === 20);

  for (const flavor of ['dev', 'prod']) {
    const file = path.resolve(
      __dirname,
      `../node_modules/@excalidraw/element/dist/${flavor}/index.js`,
    );
    const out = patchGridAnchor(fs.readFileSync(file, 'utf8'));
    check(
      `SDK ${flavor} build: grid offset reads the InkDesk anchor exactly once`,
      out.split('__INKDESK_GRID_ANCHOR').length === 2,
    );
  }
  check('Unrelated code is left alone', patchGridAnchor('const a = 1;') === null);
  assert.throws(
    () => patchGridAnchor('if(n.x===0||n.y===0){}'),
    /pinned SDK changed/,
    'A changed SDK fails the build loudly',
  );
  check('A changed SDK fails the build loudly', true);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
