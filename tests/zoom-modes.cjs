const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const createZoomModes = require('../electron/zoom-modes.cjs');
// Live Zoom is "coming soon": snapshot is the only selectable zoom mode.
(async () => {
  const root = path.resolve('work/zoom-modes-fixture');
  await fs.mkdir(root, { recursive: true });
  const file = path.join(root, 'zoom-mode.json');
  const sent = [];
  const win = {
    isDestroyed: () => false,
    webContents: { send: (_channel, command) => sent.push(command) },
  };
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  const make = () => createZoomModes({ app: { getPath: () => root }, win, file });

  check('Live Zoom is disabled by the feature flag', createZoomModes.LIVE_ZOOM_ENABLED === false);

  await fs.rm(file, { force: true });
  let modes = await make();
  check(
    'Fresh install starts in snapshot mode and reports Live Zoom as coming soon',
    modes.state().mode === 'snapshot' && modes.state().comingSoon.includes('live'),
  );

  await fs.writeFile(file, JSON.stringify({ mode: 'live' }));
  modes = await make();
  check(
    'A previously saved Live Zoom choice falls back to snapshot',
    modes.state().mode === 'snapshot',
  );

  await assert.rejects(() => modes.set('live'), /coming soon/);
  check(
    'Selecting Live Zoom is refused and nothing is persisted',
    modes.state().mode === 'snapshot' &&
      JSON.parse(await fs.readFile(file, 'utf8')).mode === 'live',
  );

  sent.length = 0;
  check(
    'Ctrl+4 (toggle) is routed to snapshot zoom, never to Live Zoom',
    modes.intercept('toggle') === true &&
      sent[0]?.type === 'zoom-mode-command' &&
      sent[0]?.mode === 'snapshot',
  );
  await fs.writeFile('work/zoom-modes-tests.json', JSON.stringify({ checks }, null, 2));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
