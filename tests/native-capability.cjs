const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
(async () => {
  const native = require('../electron/magnification-native.cjs')();
  try {
    const capability = native.capability(),
      before = native.snapshot();
    const controller = require('../electron/live-zoom.cjs')({ native });
    if (!capability.uiAccess) await assert.rejects(() => controller.enter(), /UIAccess/);
    // Never activate a native transform as part of this read-only probe.
    const after = native.snapshot();
    assert.deepEqual(after, before);
    const report = {
      capability,
      before,
      after,
      denialVerified: !capability.uiAccess,
      scope:
        'Actual Windows API read-only probe. No visual/input setters invoked; interactive acceptance not tested.',
    };
    await fs.mkdir('work', { recursive: true });
    await fs.writeFile('work/native-capability.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    native.dispose();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
