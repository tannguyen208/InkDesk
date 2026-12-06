// Manual spec → InkDesk manual (the store's own format, model/schema.js).
// A spec is the short form an agent writes: chapters → pages → steps and
// notes in markup (**bold**, [UI label]), plus an optional style and page
// plan. Shared by scripts/manual-spec.mjs (the manual-master skill, with
// screenshots read from disk) and Manual CMS → Generate with AI (the reply
// is a spec in TOON, built here in the renderer). Pure: no fs, no DOM.
import {
  createManual,
  createChapter,
  createPage,
  createImage,
  newId,
  LAYOUTS,
  LANGUAGES,
  NOTE_KINDS,
  ANNOTATION_COLORS,
  DEFAULT_SUPPORT,
  text,
} from './schema.js';
import { fromMarkup, toPlain } from './richText.js';
import { validate } from './validate.js';
import {
  DEFAULT_MANUAL_STYLE,
  MAX_SPEC_ROWS,
  MAX_TROUBLE_ROWS,
  isManualStyle,
} from '../../document/model/templates.js';
import {
  BACK_MATTER,
  COVERS,
  FRONT_MATTER,
  VARIABLE_KEY,
  normalizeBuild,
} from '../../document/model/manualBuild.js';

export const STEP_LIMIT = { ja: 80, en: 160, vi: 160 };
export const STEPS_PER_PAGE = 8;

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

/**
 * Spec → { manual, assetData, errors, warnings }. Errors make the spec
 * unusable; warnings are style issues. `loadImage(file)` reads a screenshot:
 * → { mime, width, height, base64 } or { error }. Without it screenshots are
 * skipped with a warning (AI generate: the screenshots are captured later).
 */
export function buildFromSpec(spec, { now = new Date(), loadImage = null } = {}) {
  const errors = [],
    warnings = [];
  const where = (c, p, s) =>
    [c != null && `chapter ${c + 1}`, p != null && `page ${p + 1}`, s != null && `step ${s + 1}`]
      .filter(Boolean)
      .join(' › ');
  if (!spec || typeof spec !== 'object' || Array.isArray(spec))
    return { errors: ['The spec must be an object'], warnings, manual: null, assetData: {} };

  const language = LANGUAGES.includes(spec.language) ? spec.language : null;
  if (!language) errors.push(`language must be one of ${LANGUAGES.join(', ')}`);
  const lang = language || 'ja';
  const manual = createManual({ title: str(spec.title), language: lang, now });
  for (const key of ['subtitle', 'product', 'version', 'publisher', 'introText'])
    manual[key] = str(spec[key]);
  if (spec.releaseDate) manual.releaseDate = str(spec.releaseDate);
  if (/^#[0-9a-f]{6}$/i.test(str(spec.accentColor))) manual.accentColor = spec.accentColor;
  manual.support = {
    richText: spec.support ? fromMarkup(str(spec.support)) : text(DEFAULT_SUPPORT[lang]),
  };
  manual.createdBy = manual.updatedBy = 'manual-master';

  // Style and page plan (Document Builder templates).
  if (spec.style != null) {
    if (isManualStyle(spec.style)) manual.style = spec.style;
    else
      errors.push(
        `style: unknown style "${str(spec.style)}" (list them: node scripts/manual-spec.mjs styles)`,
      );
  }
  const checkPages = (key, allowed) => {
    for (const id of list(spec[key]))
      if (!allowed.includes(id))
        errors.push(`${key}: "${str(id)}" must be one of ${allowed.join(', ')}`);
  };
  if (spec.cover != null && !COVERS.includes(spec.cover))
    errors.push(`cover must be one of ${COVERS.join(', ')}`);
  checkPages('frontMatter', FRONT_MATTER);
  checkPages('backMatter', BACK_MATTER);
  if (spec.chapterPages != null && typeof spec.chapterPages !== 'boolean')
    errors.push('chapterPages must be true or false');
  const checkRows = (key, n, max, page) => {
    const rows = list(spec[key]);
    rows.forEach((row, i) => {
      if (!Array.isArray(row) || row.length !== n || row.some((c) => !str(c).trim()))
        errors.push(`${key} row ${i + 1}: ${n} non-empty texts expected`);
    });
    if (rows.length > max)
      warnings.push(`${key}: ${rows.length} rows; the page shows the first ${max}`);
    if (rows.length && !list(spec.backMatter).includes(page))
      warnings.push(`${key}: rows given, but backMatter has no ${page} page`);
  };
  checkRows('troubleshooting', 3, MAX_TROUBLE_ROWS, 'jpTroubleshooting');
  checkRows('specs', 2, MAX_SPEC_ROWS, 'jpSpecs');
  if (spec.variables != null) {
    if (typeof spec.variables !== 'object' || Array.isArray(spec.variables))
      errors.push('variables must be an object of "name.key": "text"');
    else
      for (const key of Object.keys(spec.variables))
        if (!VARIABLE_KEY.test(key))
          errors.push(`variables: "${key}" is not a name like support.url`);
  }
  const planned = [
    'cover',
    'frontMatter',
    'backMatter',
    'chapterPages',
    'troubleshooting',
    'specs',
    'variables',
  ].some((key) => spec[key] != null);
  if (planned) {
    manual.documentBuild = normalizeBuild(spec);
    if (!manual.style) manual.style = DEFAULT_MANUAL_STYLE;
  }

  const assetData = {};
  const addImage = (file, label) => {
    if (!loadImage)
      return void warnings.push(`${label}: ${str(file)} skipped (no screenshots here)`);
    const loaded = loadImage(str(file));
    if (loaded?.error) return void errors.push(`${label}: ${loaded.error}`);
    const { mime, width, height, base64 } = loaded;
    const id = newId('as');
    manual.assets[id] = {
      id,
      mime,
      width,
      height,
      file: `${id}${mime === 'image/png' ? '.png' : '.jpg'}`,
    };
    assetData[id] = base64;
    return { id, width, height };
  };
  if (spec.logo) manual.logoAssetId = addImage(spec.logo, 'logo')?.id ?? null;

  const limit = STEP_LIMIT[lang];
  const chapters = list(spec.chapters);
  if (!chapters.length) errors.push('chapters: at least one chapter is needed');
  chapters.forEach((c, ci) => {
    const chapter = createChapter(str(c?.title), str(c?.sectionGroup));
    if (!chapter.title.trim()) errors.push(`${where(ci)}: title is empty`);
    const pages = list(c?.pages);
    if (!pages.length) warnings.push(`${where(ci)}: no pages`);
    pages.forEach((p, pi) => {
      const page = createPage(str(p?.title));
      const at = where(ci, pi);
      if (!page.title.trim()) errors.push(`${at}: title is empty`);
      page.intro = str(p?.intro);
      const shots = list(p?.screenshots);
      const layout = p?.layout ?? (shots.length > 1 ? 'two_images' : 'image_top');
      if (!LAYOUTS.includes(layout))
        errors.push(`${at}: layout must be one of ${LAYOUTS.join(', ')}`);
      page.layout = LAYOUTS.includes(layout) ? layout : 'image_top';
      const slots = page.layout === 'two_images' ? 2 : 1;
      if (shots.length > slots)
        errors.push(`${at}: ${shots.length} screenshots, but layout ${page.layout} shows ${slots}`);
      page.images = Array.from({ length: slots }, (_, slot) => {
        const image = createImage(slot);
        if (shots[slot]) {
          const added = addImage(shots[slot], `${at} screenshot ${slot + 1}`);
          if (added) {
            image.assetId = added.id;
            image.naturalWidth = added.width;
            image.naturalHeight = added.height;
          }
        }
        return image;
      });
      if (!shots.length) warnings.push(`${at}: no screenshot (capture it later in InkDesk)`);

      const steps = list(p?.steps);
      if (steps.length > STEPS_PER_PAGE)
        warnings.push(`${at}: ${steps.length} steps; split pages over ${STEPS_PER_PAGE} steps`);
      page.steps = steps.map((s, si) => {
        const markup = typeof s === 'string' ? s : str(s?.text);
        const richText = fromMarkup(markup);
        const plain = toPlain(richText);
        const label = where(ci, pi, si);
        if (!plain.trim()) errors.push(`${label}: text is empty`);
        if (plain.length > limit)
          warnings.push(`${label}: ${plain.length} characters (keep steps under ${limit})`);
        const sentences = plain
          .split(lang === 'ja' ? /。/ : /[.!?](?:\s|$)/)
          .filter((x) => x.trim());
        if (sentences.length > 2)
          warnings.push(`${label}: ${sentences.length} sentences; one action per step`);
        let markerId = null;
        const marker = s && typeof s === 'object' ? s.marker : null;
        if (marker != null) {
          const [x, y] = Array.isArray(marker) ? marker : [];
          const slot = Number(s.image ?? 1) - 1;
          const image = page.images[slot];
          if (![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
            errors.push(`${label}: marker must be [x, y] between 0 and 1`);
          else if (!image?.assetId)
            errors.push(`${label}: marker on screenshot ${slot + 1}, which the page does not have`);
          else {
            markerId = newId('an');
            image.annotations.push({
              id: markerId,
              type: 'marker',
              x,
              y,
              color: ANNOTATION_COLORS.red,
              size: 22,
            });
          }
        }
        return { id: newId('st'), markerId, richText };
      });
      page.notes = list(p?.notes).map((n, ni) => {
        const kind = NOTE_KINDS.includes(n?.kind) ? n.kind : null;
        if (!kind) errors.push(`${at} › note ${ni + 1}: kind must be ${NOTE_KINDS.join(', ')}`);
        if (!str(n?.text).trim()) errors.push(`${at} › note ${ni + 1}: text is empty`);
        return { id: newId('nt'), kind: kind || 'note', richText: fromMarkup(str(n?.text)) };
      });
      chapter.pages.push(page);
    });
    manual.chapters.push(chapter);
  });

  // The app's own checks (Issues panel): cover fields, missing images, steps
  // without markers on pages that have a screenshot.
  for (const issue of validate(manual)) {
    if (issue.code === 'imageMissing') continue; // reported above per page
    const page = issue.target.pageId
      ? manual.chapters.flatMap((c) => c.pages).find((p) => p.id === issue.target.pageId)
      : null;
    const n = issue.params.n ? ` step ${issue.params.n}` : '';
    warnings.push(`${page ? `“${page.title}”` : 'cover'}${n}: ${issue.code}`);
  }
  return { manual, assetData, errors, warnings };
}

/**
 * One page from Generate page with AI (document editor → Page tab):
 * { title, intro, steps: [markup], notes: [{ kind, text }] } → the same
 * checks as a spec page. → { page, errors, warnings }; `page.steps` and
 * note texts stay in markup ([UI label], **bold**) for the canvas text.
 */
export function buildPageFromSpec(spec, { language = 'ja' } = {}) {
  const errors = [],
    warnings = [];
  if (!spec || typeof spec !== 'object' || Array.isArray(spec))
    return { page: null, errors: ['The page must be an object'], warnings };
  const lang = LANGUAGES.includes(language) ? language : 'ja';
  const title = str(spec.title).trim();
  if (!title) errors.push('title is empty');
  const steps = list(spec.steps).map((s) => (typeof s === 'string' ? s : str(s?.text)).trim());
  if (!steps.length) errors.push('steps: at least one step is needed');
  if (steps.length > STEPS_PER_PAGE)
    errors.push(`steps: ${steps.length} steps; a page holds at most ${STEPS_PER_PAGE}`);
  steps.forEach((markup, i) => {
    const plain = toPlain(fromMarkup(markup));
    if (!plain.trim()) errors.push(`step ${i + 1}: text is empty`);
    if (plain.length > STEP_LIMIT[lang])
      warnings.push(
        `step ${i + 1}: ${plain.length} characters (keep steps under ${STEP_LIMIT[lang]})`,
      );
  });
  const notes = list(spec.notes).map((n, i) => {
    if (!NOTE_KINDS.includes(n?.kind))
      errors.push(`note ${i + 1}: kind must be ${NOTE_KINDS.join(', ')}`);
    if (!str(n?.text).trim()) errors.push(`note ${i + 1}: text is empty`);
    return { kind: NOTE_KINDS.includes(n?.kind) ? n.kind : 'note', text: str(n?.text).trim() };
  });
  return {
    page: { title, intro: str(spec.intro).trim(), steps, notes },
    errors,
    warnings,
  };
}
