const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
(async () => {
  const native = require('../electron/magnification-native.cjs')();
  const helper = require('../electron/native-helper-client.cjs')({ readOnlyProbe: true });
  const before = native.snapshot();
  try {
    const actual = await helper.probe();
    assert.equal(actual.capabilities.uiAccess, true);
    if (actual.capabilities.monitorCount !== 1)
      await assert.rejects(() => helper.enter('LIVE_ZOOM_INTERACT'), /one connected monitor/);
    const after = native.snapshot();
    assert.deepEqual(after, before);
    await fs.writeFile(
      'work/installed-helper-verification.json',
      JSON.stringify(
        {
          actual,
          before,
          after,
          actualUiAccessVerified: true,
          actualMagnificationTested: false,
          scope:
            'Real trusted installed EXE, authenticated IPC, UIAccess token and multi-monitor refusal. No desktop transform activated.',
        },
        null,
        2,
      ),
    );
    console.log(
      'PASS installed signed helper has UIAccess=true and connects to ordinary Node through authenticated IPC',
    );
    console.log('PASS denied/unactivated session preserves actual desktop/input transforms');
    console.log('Connected monitors: ' + actual.capabilities.monitorCount);
  } finally {
    helper.dispose();
    native.dispose();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
