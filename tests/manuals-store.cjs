// Manual CMS storage (electron/manuals.cjs) against a real temp folder, plus
// the IPC/protocol wiring with fake Electron objects.
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const {
  createManualStore,
  registerManualIpc,
  registerAssetScheme,
} = require('../electron/manuals.cjs');
(async () => {
  const work = path.resolve(__dirname, '../work/manuals-store');
  await fs.rm(work, { recursive: true, force: true });
  const root = path.join(work, 'manuals'),
    bin = path.join(work, 'recycle-bin');
  await fs.mkdir(bin, { recursive: true });
  const trashed = [];
  let clock = Date.parse('2026-11-29T00:00:00Z');
  const store = createManualStore({
    root,
    user: 'tester',
    now: () => new Date((clock += 1000)),
    trash: async (folder) => {
      trashed.push(folder);
      await fs.rename(folder, path.join(bin, path.basename(folder)));
    },
  });
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const rejects = async (label, promise, pattern) => {
    await assert.rejects(promise, pattern, label);
    check(label, true);
  };

  check('empty store lists nothing', (await store.list()).length === 0);
  check('store starts unseeded', (await store.isSeeded()) === false);
  const doc = {
    id: 'mn-test01',
    title: 'One',
    chapters: [{ id: 'ch-1', pages: [{}, {}] }],
    createdBy: 'spoofed',
  };
  const created = await store.create(doc);
  check(
    'create stamps author and time (renderer values ignored)',
    created.createdBy === 'tester' && created.createdAt === created.updatedAt,
  );
  await rejects('create refuses an existing id', store.create(doc), /exists/);
  await rejects('create refuses an unsafe id', store.create({ ...doc, id: '../evil' }), /Invalid/);
  await rejects('get refuses path traversal', store.get('..\\..\\x'), /Invalid/);
  const saved = await store.save({ ...created, title: 'One v2', createdAt: 'spoofed' });
  const reread = await store.get('mn-test01');
  check(
    'save keeps creation stamps and bumps updatedAt',
    reread.title === 'One v2' &&
      reread.createdAt === created.createdAt &&
      saved.updatedAt > created.updatedAt,
  );
  await rejects(
    'save refuses an unknown manual',
    store.save({ ...doc, id: 'mn-nothere' }),
    /ENOENT/,
  );
  await rejects(
    'save refuses a non-array chapters field',
    store.save({ ...doc, chapters: 'x' }),
    /array/,
  );
  // Concurrent autosaves land in order.
  await Promise.all([1, 2, 3, 4, 5].map((i) => store.save({ ...reread, title: 'v' + i })));
  check(
    'concurrent saves are serialized (last wins)',
    (await store.get('mn-test01')).title === 'v5',
  );

  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const asset = await store.addAsset('mn-test01', {
    bytes: new Uint8Array(png),
    mime: 'image/png',
    width: 10.4,
    height: 20,
  });
  check(
    'asset is copied into the manual folder',
    asset.file.endsWith('.png') &&
      asset.width === 10 &&
      (await fs.readFile(store.assetPath('mn-test01', asset.file))).equals(png),
  );
  await rejects(
    'asset refuses non-image types',
    store.addAsset('mn-test01', { bytes: png, mime: 'text/html' }),
    /Unsupported/,
  );
  await rejects(
    'asset refuses empty data',
    store.addAsset('mn-test01', { bytes: new Uint8Array(), mime: 'image/png' }),
    /empty/,
  );
  check(
    'asset paths only resolve validated names',
    store.assetPath('mn-test01', '../manual.json') === null &&
      store.assetPath('../x', asset.file) === null,
  );

  const list = await store.list();
  check(
    'list summarizes pages (cover + contents + content + support)',
    list.length === 1 && list[0].pages === 5 && list[0].chapters === 1,
  );
  const dup = await store.duplicate('mn-test01', { title: 'Copy' });
  const dupDoc = await store.get(dup.id);
  check(
    'duplicate copies the document and assets under a new id as a draft',
    dup.id !== 'mn-test01' &&
      dupDoc.title === 'Copy' &&
      dupDoc.status === 'draft' &&
      !!(await fs.stat(store.assetPath(dup.id, asset.file))),
  );
  check('list is sorted by most recently updated', (await store.list())[0].id === dup.id);
  await fs.mkdir(path.join(root, 'mn-broken1'));
  await fs.writeFile(path.join(root, 'mn-broken1', 'manual.json'), '{nope');
  check(
    'a corrupt manual is listed as broken, not fatal',
    (await store.list()).some((s) => s.id === 'mn-broken1' && s.broken),
  );
  check(
    'remove moves the folder to the Recycle Bin',
    (await store.remove('mn-test01')) === true && trashed.length === 1,
  );
  check('remove of a missing manual is a no-op', (await store.remove('mn-test01')) === false);
  await store.markSeeded();
  check('seeded flag persists', (await store.isSeeded()) === true);

  // ── IPC and protocol wiring ──
  const handlers = new Map();
  let protocolHandler,
    schemes,
    opened = 0;
  const ipcMain = { handle: (channel, fn) => handlers.set(channel, fn) };
  const protocol = {
    registerSchemesAsPrivileged: (list) => (schemes = list),
    handle: (scheme, fn) => (protocolHandler = { scheme, fn }),
  };
  registerAssetScheme(protocol);
  check(
    'asset scheme is privileged (secure, fetchable)',
    schemes[0].scheme === 'inkdesk-asset' && schemes[0].privileges.secure,
  );
  registerManualIpc({
    ipcMain,
    protocol,
    store,
    isTrusted: (event) => event.trusted === true,
    openWindow: () => ++opened,
  });
  const trusted = { trusted: true },
    untrusted = { trusted: false };
  check(
    'manual channels answer the CMS window',
    (await handlers.get('manuals:list')(trusted)).length === 2,
  );
  await rejects(
    'manual channels refuse other windows',
    handlers.get('manuals:list')(untrusted),
    /Not allowed/,
  );
  await handlers.get('manuals:open-window')(untrusted);
  check('the overlay may open the CMS window', opened === 1);
  const response = await protocolHandler.fn({ url: `inkdesk-asset://m/${dup.id}/${asset.file}` });
  check(
    'protocol serves an asset with its type and a locked-down CSP',
    response.status === 200 &&
      response.headers.get('content-type') === 'image/png' &&
      response.headers.get('content-security-policy').includes("default-src 'none'") &&
      Buffer.from(await response.arrayBuffer()).equals(png),
  );
  check(
    'protocol refuses traversal',
    (await protocolHandler.fn({ url: `inkdesk-asset://m/${dup.id}/..%2Fmanual.json` })).status ===
      400,
  );
  check(
    'protocol 404s a missing asset',
    (await protocolHandler.fn({ url: `inkdesk-asset://m/${dup.id}/as-missing0.png` })).status ===
      404,
  );

  console.log(`\nmanuals-store: ${checks.length} checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
