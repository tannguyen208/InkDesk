const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { patchContextMenu } = await import(
    pathToFileURL(path.resolve(__dirname, '../scripts/context-menu.mjs')).href
  );
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  for (const flavor of ['dev', 'prod']) {
    const file = path.resolve(
      __dirname,
      `../node_modules/@excalidraw/excalidraw/dist/${flavor}/index.js`,
    );
    const out = patchContextMenu(fs.readFileSync(file, 'utf8'), file);
    check(
      `SDK ${flavor} build: right-click items pass through InkDesk once`,
      out.split('window.__INKDESK_CONTEXT_MENU?.(').length === 2,
    );
    check(
      `SDK ${flavor} build: InkDesk rows can render themselves`,
      out.split('.inkdeskRender)return ').length === 2,
    );
  }
  check('Files without the context menu are left alone', patchContextMenu('let a = 1;') === null);
  assert.throws(() => patchContextMenu('const x = "context-menu-popover";'), /pinned SDK changed/);
  check('A changed SDK fails the build loudly', true);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
