// manual-master skill: spec → manual (scripts/manual-spec.mjs), and the
// built file imported into a real manual store (electron/manuals.cjs) with
// its screenshots (electron/manual-export.cjs importToon).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { createManualStore } = require('../electron/manuals.cjs');
const createExporter = require('../electron/manual-export.cjs');
const { decode } = require('../electron/toon.cjs');

const checks = [];
const check = (label, value) => {
  assert.ok(value, label);
  checks.push(label);
  console.log('PASS: ' + label);
};

(async () => {
  const S = await import(pathToFileURL(path.resolve(__dirname, '../scripts/manual-spec.mjs')).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkdesk-spec-'));
  fs.mkdirSync(path.join(dir, 'screenshots'));
  const png = fs.readFileSync(path.resolve(__dirname, '../assets/icon.png'));
  fs.writeFileSync(path.join(dir, 'screenshots', 'a.png'), png);
  fs.writeFileSync(path.join(dir, 'screenshots', 'b.png'), png);

  check('PNG sizes are read from the header', S.imageSize(png)?.width === 256);
  const jpeg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x02,
    0x58, 0x03, 0x01, 0x22, 0x00,
  ]);
  check('JPEG sizes are read from the frame header', S.imageSize(jpeg)?.width === 600);

  const spec = {
    title: '3Dイラスト',
    subtitle: '基本操作マニュアル',
    version: '1.0',
    releaseDate: '2026-12-06',
    language: 'ja',
    logo: 'screenshots/b.png',
    chapters: [
      {
        title: '起動と配置',
        sectionGroup: '基本操作',
        pages: [
          {
            title: 'イラストを配置する',
            intro: '書類にイラストを配置します。',
            screenshots: ['screenshots/a.png'],
            steps: [
              { text: 'ツールバーの [3Dイラスト] をクリックします。', marker: [0.3, 0.2] },
              { text: '[OK] をクリックします。', marker: [0.7, 0.6] },
              'イラストが貼り付けられます。',
            ],
            notes: [{ kind: 'warning', text: '保存前に閉じると変更は失われます。' }],
          },
          {
            title: '比較する',
            screenshots: ['screenshots/a.png', 'screenshots/b.png'],
            steps: [{ text: '右の画面で [適用] をクリックします。', marker: [0.5, 0.5], image: 2 }],
          },
        ],
      },
    ],
  };
  const built = S.buildManual(spec, { baseDir: dir });
  const pages = built.manual.chapters[0].pages;
  const first = pages[0];
  check('a valid spec builds without errors', built.errors.length === 0);
  check(
    'pages, steps, notes and markup become the manual format',
    first.layout === 'image_top' &&
      first.steps.length === 3 &&
      first.steps[0].richText.some((s) => s.t === 'ui' && s.v === '3Dイラスト') &&
      first.notes[0].kind === 'warning' &&
      built.manual.chapters[0].sectionGroup === '基本操作',
  );
  const markers = first.images[0].annotations;
  check(
    'markers land on the screenshot and are linked to their steps',
    markers.length === 2 &&
      markers[0].x === 0.3 &&
      first.steps[0].markerId === markers[0].id &&
      first.steps[2].markerId === null,
  );
  check(
    'two screenshots choose the two-image layout; image: 2 puts the marker on the second',
    pages[1].layout === 'two_images' &&
      pages[1].images[1].annotations.length === 1 &&
      pages[1].images[0].annotations.length === 0,
  );
  check(
    'screenshots and the logo are embedded with their sizes',
    Object.keys(built.assetData).length === 4 &&
      first.images[0].naturalWidth === 256 &&
      built.manual.assets[built.manual.logoAssetId].mime === 'image/png',
  );
  check(
    'an unmarked result step on a page with a screenshot is reported',
    built.warnings.some((w) => w.includes('step 3: stepNoMarker')),
  );

  const bad = S.buildManual(
    {
      language: 'xx',
      chapters: [
        {
          title: '',
          pages: [
            {
              title: 'P',
              layout: 'image_top',
              screenshots: ['screenshots/a.png', 'screenshots/missing.png'],
              steps: [{ text: '' }, { text: 'x', marker: [2, 0] }],
              notes: [{ kind: 'danger', text: 't' }],
            },
          ],
        },
      ],
    },
    { baseDir: dir },
  );
  const errorText = bad.errors.join('\n');
  check(
    'broken specs report every problem as an error',
    /language/.test(errorText) &&
      /chapter 1: title is empty/.test(errorText) &&
      /2 screenshots, but layout image_top shows 1/.test(errorText) &&
      /step 1: text is empty/.test(errorText) &&
      /marker must be/.test(errorText) &&
      /kind must be/.test(errorText),
  );
  const long = S.buildManual(
    {
      language: 'ja',
      title: 'T',
      chapters: [
        {
          title: 'C',
          pages: [
            {
              title: 'P',
              steps: [
                'あ'.repeat(90) + '。',
                '一。二。三。',
                ...Array.from({ length: 7 }, () => '[OK] をクリックします。'),
              ],
            },
          ],
        },
      ],
    },
    { baseDir: dir },
  );
  check(
    'style warnings: long steps, several sentences, too many steps, no screenshot',
    long.errors.length === 0 &&
      long.warnings.some((w) => /91 characters/.test(w)) &&
      long.warnings.some((w) => /3 sentences/.test(w)) &&
      long.warnings.some((w) => /9 steps/.test(w)) &&
      long.warnings.some((w) => /no screenshot/.test(w)),
  );

  // Style and page plan.
  const planned = S.buildManual(
    {
      ...spec,
      style: 'swiss-grid-systems',
      cover: 'jpCoverMinimal',
      frontMatter: ['jpReadingGuide'],
      chapterPages: true,
      backMatter: ['jpTroubleshooting', 'jpBackCover'],
      troubleshooting: [['表示されない', '倍率が小さい', '倍率を上げます。']],
      specs: [['OS', 'Windows 11']],
      variables: { 'support.url': 'https://example.com' },
    },
    { baseDir: dir },
  );
  check(
    'a style and page plan go into the manual for the document builder',
    planned.errors.length === 0 &&
      planned.manual.style === 'swiss-grid-systems' &&
      planned.manual.documentBuild.cover === 'jpCoverMinimal' &&
      planned.manual.documentBuild.chapterPages === true &&
      planned.manual.documentBuild.troubleshooting.length === 1 &&
      planned.manual.documentBuild.variables['support.url'] === 'https://example.com' &&
      planned.warnings.some((w) => /specs: rows given, but backMatter has no jpSpecs/.test(w)) &&
      !('style' in built.manual) &&
      !('documentBuild' in built.manual),
  );
  const wrongPlan = S.buildManual(
    {
      ...spec,
      style: 'navy',
      cover: 'jpToc',
      frontMatter: ['jpContent'],
      troubleshooting: [['only two', 'cells']],
      variables: { 'no-dot': 'x' },
    },
    { baseDir: dir },
  );
  const planErrors = wrongPlan.errors.join('\n');
  check(
    'unknown styles, covers, pages, bad rows and variable names are errors',
    /style: unknown style "navy"/.test(planErrors) &&
      /cover must be one of/.test(planErrors) &&
      /frontMatter: "jpContent"/.test(planErrors) &&
      /troubleshooting row 1/.test(planErrors) &&
      /variables: "no-dot"/.test(planErrors),
  );
  check(
    'agents can list the styles',
    S.styleRows().length === 76 &&
      S.styleRows('blueprint').every((r) => /blueprint/i.test(`${r.id} ${r.name} ${r.layout}`)),
  );

  // CLI: check, then build next to the spec.
  const specFile = path.join(dir, 'manual.spec.json');
  fs.writeFileSync(specFile, JSON.stringify(spec, null, 2));
  const script = path.resolve(__dirname, '../scripts/manual-spec.mjs');
  const out = execFileSync(process.execPath, [script, 'build', specFile], { encoding: 'utf8' });
  const toonFile = path.join(dir, 'manual.toon');
  const file = decode(fs.readFileSync(toonFile, 'utf8'));
  check(
    'the CLI builds manual.toon next to the spec',
    /OK/.test(out) &&
      file.format === 'inkdesk-manual' &&
      file.generator === 'manual-master' &&
      file.manual.chapters[0].pages.length === 2,
  );
  let failed = null;
  try {
    execFileSync(process.execPath, [script, 'check', path.join(dir, 'nope.json')], {
      encoding: 'utf8',
    });
  } catch (error) {
    failed = error.status;
  }
  check('the CLI exits with 1 when the spec cannot be used', failed === 1);
  const listed = execFileSync(process.execPath, [script, 'styles', 'swiss'], { encoding: 'utf8' });
  const pagesListed = execFileSync(process.execPath, [script, 'templates'], { encoding: 'utf8' });
  check(
    'the CLI lists styles and templates',
    /swiss-grid-systems/.test(listed) &&
      /jpTroubleshooting\s+backMatter/.test(pagesListed) &&
      /jpCoverBand\s+cover/.test(pagesListed),
  );

  // Import into a real store: screenshots become assets of the new manual.
  const root = path.join(dir, 'store');
  const store = createManualStore({ root, user: 'tester', trash: async () => {} });
  const exporter = createExporter({
    BrowserWindow: function () {},
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [toonFile] }) },
    shell: {},
    app: { getPath: () => dir },
    store,
    distDir: '.',
  });
  const imported = await exporter.importToon();
  const saved = await store.get(imported.id);
  const page = saved.chapters[0].pages[0];
  const asset = saved.assets[page.images[0].assetId];
  check(
    'importing stores each screenshot as an asset and relinks pages and logo',
    imported.images === 4 &&
      Object.keys(saved.assets).length === 4 &&
      asset &&
      fs.readFileSync(store.assetPath(saved.id, asset.file)).equals(png) &&
      saved.assets[saved.logoAssetId] &&
      page.images[0].annotations.length === 2 &&
      page.steps[0].markerId === page.images[0].annotations[0].id,
  );
  check(
    'the imported manual appears in the list',
    (await store.list()).some((m) => m.id === imported.id),
  );

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\n${checks.length} manual spec checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
