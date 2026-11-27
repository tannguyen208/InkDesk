const fs = require('node:fs');
const assert = require('node:assert/strict');
(async () => {
  const { pinProperties } = await import('../scripts/pinned-properties.mjs');
  const { parseSync } = await import('rolldown/utils');
  for (const flavor of ['dev', 'prod']) {
    let gate = 0,
      actions = 0;
    for (const pkg of ['excalidraw', 'element'])
      for (const file of fs.readdirSync('node_modules/@excalidraw/' + pkg + '/dist/' + flavor)) {
        if (!file.endsWith('.js')) continue;
        const source = fs.readFileSync(
            'node_modules/@excalidraw/' + pkg + '/dist/' + flavor + '/' + file,
            'utf8',
          ),
          result = pinProperties(source, file);
        if (result) {
          gate += result.gate;
          actions += result.actions;
          assert.equal(parseSync(file, result.code).errors.length, 0);
        }
      }
    assert.equal(gate, 1);
    assert.equal(actions, 1);
    console.log(
      'PASS ' +
        flavor +
        ' SDK preserves native actions with exactly one property-visibility adapter and one idle-tool presentation adapter',
    );
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
