// TOON encoding (electron/toon.cjs) and the manual TOON export
// (electron/manual-export.cjs exportToon, used by the export dialog) with fake Electron APIs.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { encode, decode, formatNumber } = require('../electron/toon.cjs');
const createExporter = require('../electron/manual-export.cjs');

const checks = [];
const check = (label, value) => {
  assert.ok(value, label);
  checks.push(label);
  console.log('PASS: ' + label);
};
const same = (value) => {
  const back = decode(encode(value));
  assert.deepStrictEqual(back, JSON.parse(JSON.stringify(value ?? null)));
  return true;
};

(async () => {
  // ── Format ──
  check(
    'objects use indentation, primitive arrays are inline',
    encode({ a: 1, b: { c: 'x' }, tags: ['p', 'q'] }) === 'a: 1\nb:\n  c: x\ntags[2]: p,q',
  );
  check(
    'uniform arrays of objects become tables',
    encode({
      rows: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ],
    }) === 'rows[2]{id,name}:\n  1,A\n  2,B',
  );
  check(
    'other arrays are lists; an object item starts on the "- " line',
    encode({ items: [{ id: 1, sub: [{ x: 1 }, { y: 2 }] }, 'text', [1, 2], {}] }) ===
      [
        'items[4]:',
        '  - id: 1',
        '    sub[2]:',
        '      - x: 1',
        '      - y: 2',
        '  - text',
        '  - [2]: 1,2',
        '  -',
      ].join('\n'),
  );
  check(
    'empty arrays and objects',
    encode({ list: [], obj: {} }) === 'list[0]:\nobj:' && same({ list: [], obj: {} }),
  );
  check(
    'strings are quoted only when needed',
    encode({
      plain: 'Hello world',
      ja: '取扱説明書',
      empty: '',
      padded: ' x',
      bool: 'true',
      num: '12',
      zero: '05',
      colon: 'a:b',
      comma: 'a,b',
      dash: '-x',
      line: 'a\nb',
      quote: 'say "hi"',
    }) ===
      [
        'plain: Hello world',
        'ja: 取扱説明書',
        'empty: ""',
        'padded: " x"',
        'bool: "true"',
        'num: "12"',
        'zero: "05"',
        'colon: "a:b"',
        'comma: "a,b"',
        'dash: "-x"',
        'line: "a\\nb"',
        'quote: "say \\"hi\\""',
      ].join('\n'),
  );
  check(
    'keys that are not identifiers are quoted',
    encode({ 'a b': 1, '': 2, 'x.y': 3, 1: 4 }) === '"1": 4\n"a b": 1\n"": 2\nx.y: 3',
  );
  check(
    'numbers are plain decimals',
    formatNumber(1e21) === '1000000000000000000000' &&
      formatNumber(1.5e-7) === '0.00000015' &&
      formatNumber(-2.5e-8) === '-0.000000025' &&
      formatNumber(-0) === '0' &&
      formatNumber(NaN) === 'null' &&
      formatNumber(0.1 + 0.2) === '0.30000000000000004',
  );
  check(
    'root arrays and primitives',
    encode([1, 2]) === '[2]: 1,2' && same([{ a: 1 }, { a: [1] }]) && same('x') && same(null),
  );

  // ── Nothing is lost ──
  check(
    'awkward values survive a round trip',
    same({
      s: ['', ' ', '-', '- a', 'a: b', '[x]', '{y}', '"', '\\', '\t', 'null', '1e5', '-1'],
      n: [0, -1, 1.5, 1e-7, 1e21, 123456789.123],
      mixed: [1, 'a', null, true, { k: 'v' }, [], [[]], [{}], { '': { '': [] } }],
      table: [
        { a: '', b: null },
        { a: 'x,y', b: false },
      ],
      notTable: [{ a: 1 }, { a: { b: 1 } }],
      partial: [{ a: 1 }, { b: 1 }],
      deep: { a: { b: { c: { d: [{ e: [{ f: 1 }] }] } } } },
    }),
  );

  // Random JSON trees.
  let seed = 7;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const strings = ['', 'a', 'a b', ' a', 'x:y', '-', 'é', '日本', '1', 'true', 'a,b', '"q"', 'k\n'];
  function tree(depth) {
    const r = rand();
    if (depth > 4 || r < 0.35)
      return pick([null, true, false, 0, -3, 2.75, 1e-9, pick(strings), pick(strings)]);
    if (r < 0.65) {
      const n = Math.floor(rand() * 4);
      if (rand() < 0.3) {
        const keys = ['id', 'x', pick(strings)];
        return Array.from({ length: n + 1 }, () =>
          Object.fromEntries(keys.map((k) => [k, pick([1, 'v', null, pick(strings)])])),
        );
      }
      return Array.from({ length: n }, () => tree(depth + 1));
    }
    const n = Math.floor(rand() * 4);
    return Object.fromEntries(
      Array.from({ length: n }, () => [pick(strings) + rand(), tree(depth + 1)]),
    );
  }
  for (let i = 0; i < 400; i += 1) same(tree(0));
  check('400 random JSON trees survive a round trip', true);

  const { buildSampleManual } = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/manuals/seed/sampleManual.js')).href
  );
  let sample;
  await buildSampleManual({
    user: 'tester',
    create: async (doc) => (sample = doc),
    addAsset: async (_id, asset) => ({
      id: 'as-1',
      mime: asset.mime,
      width: 1,
      height: 1,
      file: 'a.svg',
    }),
  });
  const sampleToon = encode(sample);
  check(
    'the sample manual survives a round trip and is smaller than its stored JSON',
    same(sample) &&
      Buffer.byteLength(sampleToon) < Buffer.byteLength(JSON.stringify(sample, null, 1)),
  );

  // ── Export dialog → one manual as TOON ──
  const written = new Map();
  const created = new Map();
  let dialogOptions, opening;
  const stored = { id: 'mn-aaaaaa', title: 'Guide A', chapters: [], assets: {} };
  const exporter = createExporter({
    BrowserWindow: function () {},
    dialog: {
      showSaveDialog: async (_w, options) => {
        dialogOptions = options;
        return { canceled: false, filePath: 'C:\\Docs\\out' };
      },
      showOpenDialog: async (_w, options) => {
        dialogOptions = options;
        return opening ? { canceled: false, filePaths: [opening] } : { canceled: true };
      },
    },
    shell: { openPath: async () => '', showItemInFolder: () => {} },
    app: { getPath: () => 'C:\\Docs' },
    fs: {
      writeFile: async (file, data) => written.set(file, data),
      stat: async (file) => ({ size: Buffer.byteLength(written.get(file)) }),
      readFile: async (file) => written.get(file),
    },
    store: {
      get: async (id) => (id === stored.id ? stored : null),
      create: async (doc) => {
        if (created.has(doc.id)) throw new Error('Manual already exists');
        created.set(doc.id, doc);
        return doc;
      },
    },
    distDir: '.',
    now: () => new Date('2026-12-06T10:00:00Z'),
  });
  const saved = await exporter.exportToon({ manual: sample, fileName: 'User guide' });
  const file = written.get(saved.filePath);
  const data = decode(file);
  check(
    'the edited document is written to one .toon file named after it',
    saved.status === 'saved' &&
      saved.format === 'toon' &&
      saved.filePath.endsWith('out.toon') &&
      dialogOptions.defaultPath.endsWith('User guide.toon') &&
      dialogOptions.filters[0].extensions[0] === 'toon' &&
      data.format === 'inkdesk-manual' &&
      data.formatVersion === 1 &&
      data.exportedAt === '2026-12-06T10:00:00.000Z',
  );
  assert.deepStrictEqual(data.manual, JSON.parse(JSON.stringify(sample)));
  checks.push('the exported manual decodes back to the same data');
  check(
    'the result reports the TOON size and the JSON size it replaces',
    saved.bytes === Buffer.byteLength(file) && saved.bytes < saved.jsonBytes,
  );
  const byId = await exporter.exportToon({ manualId: 'mn-aaaaaa' });
  check(
    'a stored manual can be exported by id, named after its title',
    decode(written.get(byId.filePath)).manual.title === 'Guide A' &&
      dialogOptions.defaultPath.endsWith('Guide A.toon'),
  );
  await assert.rejects(exporter.exportToon({ manualId: 'mn-missing' }), /Invalid manual/);
  checks.push('an unknown manual is refused');
  await exporter.open(saved.filePath, true);
  checks.push('an exported .toon file can be shown in its folder');

  // ── Import (manual list) ──
  // (out.toon was overwritten by the by-id export; keep the sample's export apart.)
  written.set('C:\\Docs\\sample.toon', file);
  opening = 'C:\\Docs\\sample.toon';
  const imported = await exporter.importToon();
  const copy = created.get(imported.id);
  const { id: _a, ...copyRest } = copy;
  const { id: _b, ...sampleRest } = JSON.parse(JSON.stringify(sample));
  check(
    'an exported .toon file comes back as a new manual with a new id',
    imported.status === 'imported' &&
      imported.title === sample.title &&
      imported.id !== sample.id &&
      /^mn-[a-z0-9]+$/.test(imported.id) &&
      dialogOptions.filters[0].extensions.join() === 'toon,json',
  );
  assert.deepStrictEqual(copyRest, sampleRest);
  checks.push('the imported manual has the same content as the exported one');
  const again = await exporter.importToon();
  check('importing the same file twice gives two copies', again.id !== imported.id);

  written.set('C:\\Docs\\manual.json', JSON.stringify(stored, null, 1));
  opening = 'C:\\Docs\\manual.json';
  check(
    'a plain manual.json can be imported too',
    created.get((await exporter.importToon()).id).title === 'Guide A',
  );
  const refuse = async (content, pattern) => {
    written.set('C:\\Docs\\bad.toon', content);
    opening = 'C:\\Docs\\bad.toon';
    await assert.rejects(exporter.importToon(), pattern);
  };
  await refuse('title: x\nchapters: 3', /does not contain an InkDesk manual/);
  await refuse('format: something-else\nmanual:\n  title: x', /Unknown file format/);
  await refuse(
    'format: inkdesk-manual\nformatVersion: 2\nmanual:\n  chapters[0]:',
    /newer InkDesk/,
  );
  await refuse('a[3]: 1,2', /Not a TOON or JSON file|does not contain/);
  await refuse('{ broken json', /Not a TOON or JSON file/);
  checks.push('files that are not InkDesk manuals are refused with a reason');
  opening = null;
  check(
    'closing the open dialog imports nothing',
    (await exporter.importToon()).status === 'canceled',
  );

  console.log(`\n${checks.length} TOON checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
