// Manual spec → InkDesk manual (.toon) for the manual-master skill
// (.claude/skills/manual-master). The skill writes a short spec (JSON or TOON):
// chapters → pages → steps and notes in markup (**bold**, [UI label]), plus
// optional screenshots and marker positions. This script checks it and builds
// the file that Manual CMS → Import reads: the manual in the store's own
// format (src/features/manuals/model/schema.js) with the screenshots embedded.
//
//   node scripts/manual-spec.mjs check <spec>             report only
//   node scripts/manual-spec.mjs build <spec> [out.toon]  check, then write
//   node scripts/manual-spec.mjs styles [filter]          list manual styles
//   node scripts/manual-spec.mjs templates                list page templates
//
// The spec may also pick a style (one of 76: four base styles and one per
// ppt-master example deck) and a page plan (front / back matter templates,
// chapter openers, troubleshooting and specs rows, variables); the manual is
// drawn in that style when it is first opened (migrate/fromManual.js).
//
// Exit codes: 0 ok (warnings allowed), 1 errors in the spec, 2 usage.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_MANUAL_STYLE,
  MANUAL_STYLE_LIST,
  PAGE_TEMPLATES,
} from '../src/features/document/model/templates.js';
import { BACK_MATTER, COVERS, FRONT_MATTER } from '../src/features/document/model/manualBuild.js';
import {
  buildFromSpec,
  STEP_LIMIT,
  STEPS_PER_PAGE,
} from '../src/features/manuals/model/fromSpec.js';

export { STEP_LIMIT, STEPS_PER_PAGE, DEFAULT_MANUAL_STYLE };
const require = createRequire(import.meta.url);
const toon = require('../electron/toon.cjs');

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const MAX_IMAGE = 25 * 1024 * 1024;

/** Width/height of a PNG or JPEG from its header (no decoding). */
export function imageSize(bytes) {
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47)
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      const length = bytes.readUInt16BE(i + 2);
      // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC) carry the size.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) };
      i += 2 + length;
    }
  }
  return null;
}

export function readSpec(file) {
  const source = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  return /^\s*[{[]/.test(source) ? JSON.parse(source) : toon.decode(source);
}

/**
 * Spec → { manual, assetData, errors, warnings }. `baseDir` resolves
 * screenshot paths. Errors make the spec unusable; warnings are style issues.
 */
export function buildManual(spec, { baseDir = '.', now = new Date() } = {}) {
  const loadImage = (file) => {
    const full = path.resolve(baseDir, file);
    const mime = MIME[path.extname(full).toLowerCase()];
    if (!mime) return { error: `${file} is not a .png or .jpg file` };
    if (!fs.existsSync(full)) return { error: `${file} not found` };
    const bytes = fs.readFileSync(full);
    if (bytes.length > MAX_IMAGE) return { error: `${file} is over 25 MB` };
    const size = imageSize(bytes);
    if (!size) return { error: `${file} is not a readable PNG/JPEG` };
    return { mime, ...size, base64: bytes.toString('base64') };
  };
  return buildFromSpec(spec, { now, loadImage });
}

/** The file Manual CMS → Import reads (see importToon in electron/manual-export.cjs). */
export function toImportFile({ manual, assetData }, now = new Date()) {
  return (
    toon.encode({
      format: 'inkdesk-manual',
      formatVersion: 1,
      exportedAt: now.toISOString(),
      generator: 'manual-master',
      manual,
      assetData,
    }) + '\n'
  );
}

function report({ manual, errors, warnings }) {
  const pages = manual ? manual.chapters.reduce((n, c) => n + c.pages.length, 0) : 0;
  const steps = manual
    ? manual.chapters.reduce((n, c) => n + c.pages.reduce((m, p) => m + p.steps.length, 0), 0)
    : 0;
  console.log(
    `${manual?.chapters.length ?? 0} chapters, ${pages} pages, ${steps} steps, ` +
      `${Object.keys(manual?.assets ?? {}).length} images`,
  );
  for (const e of errors) console.log(`ERROR   ${e}`);
  for (const w of warnings) console.log(`WARNING ${w}`);
  console.log(errors.length ? `${errors.length} error(s): fix the spec` : 'OK');
}

/** The style list for agents: id, name, layout, main colours, source deck. */
export function styleRows(filter = '') {
  const q = filter.toLowerCase();
  return MANUAL_STYLE_LIST.filter(
    (s) => !q || `${s.id} ${s.name} ${s.layout}`.toLowerCase().includes(q),
  ).map((s) => ({
    id: s.id,
    name: s.name,
    layout: s.layout,
    paper: s.paper || '#ffffff',
    accent: s.accent,
    band: s.band,
    dark: s.dark,
    source: s.source || '',
  }));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [command, specFile, outFile] = process.argv.slice(2);
  if (command === 'styles') {
    for (const r of styleRows(specFile || ''))
      console.log(
        [
          r.id.padEnd(40),
          r.layout.padEnd(9),
          r.dark ? 'dark ' : 'light',
          r.paper,
          r.accent,
          r.name,
        ].join('  '),
      );
    process.exit(0);
  }
  if (command === 'templates') {
    const where = (id) =>
      COVERS.includes(id)
        ? 'cover'
        : FRONT_MATTER.includes(id)
          ? 'frontMatter'
          : BACK_MATTER.includes(id)
            ? 'backMatter'
            : id === 'jpChapter'
              ? 'chapterPages'
              : id === 'jpToc' || id === 'jpContent'
                ? 'always'
                : 'editor only';
    for (const id of Object.keys(PAGE_TEMPLATES).filter(
      (id) => PAGE_TEMPLATES[id].group === 'manual',
    ))
      console.log(`${id.padEnd(20)} ${where(id).padEnd(12)} ${PAGE_TEMPLATES[id].title || ''}`);
    process.exit(0);
  }
  if (!['check', 'build'].includes(command) || !specFile) {
    console.log(
      'usage: node scripts/manual-spec.mjs check|build <spec.json|spec.toon> [out.toon]\n' +
        '       node scripts/manual-spec.mjs styles [filter] | templates',
    );
    process.exit(2);
  }
  let result;
  try {
    result = buildManual(readSpec(specFile), { baseDir: path.dirname(path.resolve(specFile)) });
  } catch (error) {
    console.log(`ERROR   cannot read ${specFile}: ${error.message}`);
    process.exit(1);
  }
  report(result);
  if (result.errors.length) process.exit(1);
  if (command === 'build') {
    const out = outFile || specFile.replace(/(\.spec)?\.(json|toon)$/i, '') + '.toon';
    if (path.resolve(out) === path.resolve(specFile)) {
      console.log('ERROR   the output would overwrite the spec; pass an output path');
      process.exit(1);
    }
    fs.writeFileSync(out, toImportFile(result));
    console.log(`Wrote ${out} (${fs.statSync(out).size} bytes). Import it in Manual CMS → Import.`);
  }
}
