// The page plan of a generated manual (manual-master skill → .toon import →
// first open, migrate/fromManual.js). Pure module, shared with
// scripts/manual-spec.mjs: which template pages go before the contents and
// after the chapters, chapter openers, the rows of the data pages and
// variables ({{support.url}}, {{document.code}}, …).

/** Cover designs a generated manual may pick (default jpCover). */
export const COVERS = ['jpCover', 'jpCoverBand', 'jpCoverMinimal'];
/** Pages a generated manual may add before the contents / after the chapters. */
export const FRONT_MATTER = ['jpReadingGuide', 'jpSafety', 'jpPartNames', 'jpQuickStart'];
export const BACK_MATTER = [
  'jpTroubleshooting',
  'jpSpecs',
  'jpRevision',
  'jpSupport',
  'jpBackCover',
];
export const BACK_STRUCTURE = { jpTroubleshooting: 'chapter', jpSpecs: 'appendix' };
export const VARIABLE_KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/;
const rows = (list, n) =>
  (Array.isArray(list) ? list : [])
    .filter((r) => Array.isArray(r) && r.length >= n)
    .map((r) => r.slice(0, n).map((c) => String(c ?? '')));

/** The documentBuild of a generated manual, cleaned (unknown values dropped). */
export function normalizeBuild(raw) {
  const b = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const pick = (list, allowed) =>
    (Array.isArray(list) ? list : []).filter(
      (id, i, all) => allowed.includes(id) && all.indexOf(id) === i,
    );
  const variables = {};
  if (b.variables && typeof b.variables === 'object')
    for (const [k, v] of Object.entries(b.variables))
      if (VARIABLE_KEY.test(k) && (typeof v === 'string' || typeof v === 'number'))
        variables[k] = String(v);
  return {
    cover: COVERS.includes(b.cover) ? b.cover : 'jpCover',
    frontMatter: pick(b.frontMatter, FRONT_MATTER),
    backMatter: Array.isArray(b.backMatter) ? pick(b.backMatter, BACK_MATTER) : null,
    chapterPages: b.chapterPages === true,
    troubleshooting: rows(b.troubleshooting, 3),
    specs: rows(b.specs, 2),
    variables,
  };
}
