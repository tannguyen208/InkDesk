// Document variables and dynamic text. Pure module.
//
// Any text element whose text contains {{…}} is DYNAMIC: its template is kept
// in customData.inkdesk.template and the text shown is the resolved value,
// recomputed whenever pages, structure or variables change (live preview and
// export use the same resolution). Editing the shown text replaces the
// template. Syntax: {{key}} or {{key|fallback}}.
//
// Keys: page.current page.total page.counter · chapter|section|subsection|
// part|volume|topic.number/.title · document.title/.version/.author/
// .company/.subtitle · software.name/.version · date.created/.updated/.today
// · figure.number table.number · toc list.figures list.tables index ·
// ref:<node id or title> ref.page:<…> · term:<word> · revision.version/
// .date/.note (the revision history, one line per release) · any custom
// variable (document-wide, master page or page level; the page wins).
import { withChanges } from './pageOps.js';
import { PX_PER_MM } from './units.js';
import { pageContexts, tocEntries } from './structure.js';
import { pageMarkers, stepsText } from './steps.js';

export const BUILTIN_VARIABLES = [
  'document.title',
  'document.subtitle',
  'document.version',
  'document.releaseDate',
  'document.author',
  'document.company',
  'software.name',
  'software.version',
];
export const EMPTY = '​';
const TOKEN = /\{\{\s*([^{}|]+?)\s*(?:\|([^{}]*))?\}\}/g;

/** Keys computed from the document (not set by the user as variables). */
const COMPUTED =
  /^(page\.(current|total|counter)|(volume|part|chapter|section|subsection|topic|subtopic)\.(number|title)|date\.(created|updated|today)|(figure|table)\.number|toc|steps|index|list\.(figures|tables)|revision\.(version|date|note)|ref(\.page)?:.+|term:.+)$/;
export const isComputedKey = (key) => COMPUTED.test(key);

/**
 * Variables the document's dynamic texts use, with the first fallback written
 * for each: [{ key, fallback }] in first-use order. Computed keys are left out.
 */
export function usedVariables(elements) {
  const out = new Map();
  for (const e of elements) {
    if (e.isDeleted) continue;
    const t = templateOf(e);
    if (!t) continue;
    for (const m of t.matchAll(TOKEN)) {
      const key = m[1].trim().replace(/^var:/, '');
      if (isComputedKey(key)) continue;
      const fallback = m[2] ?? '';
      if (!out.has(key)) out.set(key, fallback);
      else if (!out.get(key) && fallback) out.set(key, fallback);
    }
  }
  return [...out].map(([key, fallback]) => ({ key, fallback }));
}

/**
 * Data after releasing `version` on `date`: the revision is appended (or
 * replaces one with the same version) and document.version / releaseDate
 * follow it, so every page showing them updates.
 */
export function releaseVersion(data, { version, date, note = '' }) {
  const v = String(version).trim();
  if (!v) return data;
  const entry = { version: v, date: String(date), note: String(note) };
  const revisions = data.revisions || [];
  const at = revisions.findIndex((r) => r.version === v);
  return {
    ...data,
    revisions: at < 0 ? [...revisions, entry] : revisions.map((r, i) => (i === at ? entry : r)),
    variables: { ...data.variables, 'document.version': v, 'document.releaseDate': entry.date },
  };
}

/** The version after `v`: the last number goes up by one ('1.0' → '1.1', '2' → '3'). */
export function nextVersion(v) {
  const s = String(v || '').trim();
  const m = s.match(/^(.*?)(\d+)(\D*)$/);
  return m ? `${m[1]}${Number(m[2]) + 1}${m[3]}` : s ? `${s}.1` : '1.0';
}

export const isTemplate = (text) => typeof text === 'string' && /\{\{[^{}]+\}\}/.test(text);
export const templateOf = (e) =>
  e?.type === 'text'
    ? (e.customData?.inkdesk?.template ?? (isTemplate(e.text) ? e.text : null))
    : null;

const day = (iso) => (iso ? String(iso).slice(0, 10) : '');

/**
 * Everything needed to resolve templates on any page.
 * @param {{ elements, pages: {id, variables?, masterId?}[], masters: Map, data: {structure, variables}, record: {title, createdAt, updatedAt}, now?: Date }} input
 */
export function buildContext({
  elements,
  pages,
  masters = new Map(),
  data,
  record = {},
  now = new Date(),
}) {
  const pageIds = pages.map((p) => p.id);
  const pageIndex = new Map(pageIds.map((id, i) => [id, i]));
  const structureByPage = pageContexts(data.structure, pageIds);
  const toc = tocEntries(data.structure, pageIds);
  // Figures, tables and index terms in reading order (page, then top-down, left-right).
  const texts = elements
    .filter((e) => !e.isDeleted && e.type === 'text' && pageIndex.has(e.frameId) && templateOf(e))
    .sort((a, b) => pageIndex.get(a.frameId) - pageIndex.get(b.frameId) || a.y - b.y || a.x - b.x);
  const figures = new Map(),
    tables = new Map(),
    terms = new Map();
  for (const e of texts) {
    const t = templateOf(e);
    if (t.includes('figure.number')) figures.set(e.id, figures.size + 1);
    if (t.includes('table.number')) tables.set(e.id, tables.size + 1);
    for (const m of t.matchAll(/\{\{\s*term:([^{}|]+?)\s*\}\}/g)) {
      const term = m[1].trim();
      if (!terms.has(term)) terms.set(term, new Set());
      terms.get(term).add(pageIndex.get(e.frameId) + 1);
    }
  }
  return {
    elements,
    pages,
    pageIds,
    pageIndex,
    masters,
    structureByPage,
    toc,
    figures,
    tables,
    terms,
    texts,
    revisions: data.revisions || [],
    variables: {
      'document.title': record.title || '',
      ...data.variables,
    },
    dates: {
      created: day(record.createdAt),
      updated: day(record.updatedAt),
      today: day(now.toISOString()),
    },
  };
}

// TOC, list and index lines are "left<TAB>right"; resolveTexts turns the tab
// into a dot leader that ends the line at the page's right margin.
const LEADER = '\t';
const leader = (left, right) => `${left}${LEADER}${right}`;
const PLAIN_LEADER = '  ·····  ';
const DOT = '.';

/**
 * Fills the leaders of a resolved text so every right part (page number) ends
 * at the right margin of the element's page. Without a measure or a page with
 * geometry the leader is a fixed '  ·····  '.
 */
export function fillLeaders(text, e, page, measure) {
  if (!text.includes(LEADER)) return text;
  const limit =
    measure && page && Number.isFinite(page.x) && Number.isFinite(page.width)
      ? page.x + page.width - (page.margin?.right ?? 0) * PX_PER_MM - e.x
      : null;
  const lines = text.split('\n');
  // A text outside its page (or a page without geometry) gets the plain leader.
  if (!limit || limit <= 0 || limit > page.width)
    return lines.map((l) => l.replace(LEADER, PLAIN_LEADER)).join('\n');
  const width = (s) => measure(s, e).width;
  const dot = width(DOT.repeat(20)) / 20;
  return lines
    .map((line) => {
      const at = line.indexOf(LEADER);
      if (at < 0) return line;
      const left = line.slice(0, at) + ' ';
      const right = ' ' + line.slice(at + 1);
      const n = Math.floor((limit - width(left) - width(right)) / dot);
      return left + DOT.repeat(Math.max(3, n)) + right;
    })
    .join('\n');
}

/** Resolves one key on a page; undefined when unknown. */
function valueOf(key, ctx, pageId, elementId, resolving) {
  const index = ctx.pageIndex.get(pageId);
  const page = ctx.pages[index];
  const total = ctx.pageIds.length;
  if (key === 'page.current') return index === undefined ? undefined : String(index + 1);
  if (key === 'page.total') return String(total);
  // Numbered steps of the page (Listing markers' notes).
  if (key === 'steps') return stepsText(pageMarkers(ctx.elements, pageId));
  if (key === 'page.counter') return index === undefined ? undefined : `${index + 1} / ${total}`;
  const sm = key.match(/^(volume|part|chapter|section|subsection|topic|subtopic)\.(number|title)$/);
  if (sm) {
    const entry = ctx.structureByPage.get(pageId)?.[sm[1]];
    return entry ? entry[sm[2]] : undefined;
  }
  if (key === 'date.created') return ctx.dates.created || undefined;
  if (key === 'date.updated') return ctx.dates.updated || undefined;
  if (key === 'date.today') return ctx.dates.today;
  if (key === 'figure.number')
    return ctx.figures.has(elementId) ? String(ctx.figures.get(elementId)) : undefined;
  if (key === 'table.number')
    return ctx.tables.has(elementId) ? String(ctx.tables.get(elementId)) : undefined;
  // Revision history columns, one line per release (oldest first). Before
  // the first release the current version and release date stand in.
  const rv = key.match(/^revision\.(version|date|note)$/);
  if (rv) {
    if (ctx.revisions.length) return ctx.revisions.map((r) => r[rv[1]] || '').join('\n');
    if (rv[1] === 'note') return undefined;
    const name = rv[1] === 'version' ? 'document.version' : 'document.releaseDate';
    return valueOf(name, ctx, pageId, elementId, resolving);
  }
  if (key === 'toc')
    return ctx.toc
      .map((t) =>
        leader(
          `${'   '.repeat(t.depth)}${t.number ? t.number + '  ' : ''}${t.title}`,
          t.page ?? '–',
        ),
      )
      .join('\n');
  if (key === 'list.figures' || key === 'list.tables') {
    const map = key === 'list.figures' ? ctx.figures : ctx.tables;
    return ctx.texts
      .filter((e) => map.has(e.id) && !resolving.has(e.id))
      .map((e) => {
        const caption = resolveTemplate(
          templateOf(e),
          ctx,
          e.frameId,
          e.id,
          new Set([...resolving, e.id]),
        );
        return leader(caption.split('\n')[0], ctx.pageIndex.get(e.frameId) + 1);
      })
      .join('\n');
  }
  if (key === 'index')
    return [...ctx.terms.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([term, pages]) => leader(term, [...pages].sort((a, b) => a - b).join(', ')))
      .join('\n');
  const rm = key.match(/^ref(\.page)?:(.+)$/);
  if (rm) {
    const target = rm[2].trim();
    const entry = ctx.toc.find((t) => t.id === target) || ctx.toc.find((t) => t.title === target);
    if (!entry) return undefined;
    if (rm[1]) return entry.page ? String(entry.page) : undefined;
    return `${entry.number ? entry.number + ' ' : ''}${entry.title}${entry.page ? ` (p. ${entry.page})` : ''}`;
  }
  const tm = key.match(/^term:(.+)$/);
  if (tm) return tm[1].trim();
  // Variables: page, then its master page, then the document.
  const name = key.startsWith('var:') ? key.slice(4) : key;
  if (page?.variables && name in page.variables) return page.variables[name];
  const master = page?.masterId && ctx.masters.get(page.masterId);
  if (master?.variables && name in master.variables) return master.variables[name];
  if (name in ctx.variables && ctx.variables[name] !== '') return ctx.variables[name];
  return undefined;
}

/** Resolves a template on a page; unknown keys use their fallback (or nothing). */
export function resolveTemplate(template, ctx, pageId, elementId = null, resolving = new Set()) {
  return template.replace(TOKEN, (_, key, fallback) => {
    const value = valueOf(key.trim(), ctx, pageId, elementId, resolving);
    return value === undefined || value === null ? (fallback ?? '') : value;
  });
}

/**
 * Updates the shown text of every dynamic text element. `measure(text, e)`
 * returns { width, height } for free-standing text (bound text is sized by
 * its container). A text the user edited (shown text ≠ last resolved value)
 * becomes the new template.
 */
export function resolveTexts(elements, ctx, measure) {
  let changed = false;
  const out = elements.map((e) => {
    if (e.isDeleted || e.type !== 'text') return e;
    const stored = e.customData?.inkdesk;
    let template = stored?.template ?? null;
    if (template !== null && stored?.resolved !== undefined && e.text !== stored.resolved)
      template = isTemplate(e.text) ? e.text : null; // edited by hand
    if (template === null && isTemplate(e.text)) template = e.text;
    if (template === null) {
      if (stored?.template === undefined) return e;
      // No longer dynamic: drop the template.
      const { template: _t, resolved: _r, ...rest } = stored;
      changed = true;
      return withChanges(e, { customData: { ...e.customData, inkdesk: rest } });
    }
    const pageId = e.frameId;
    // On master pages (and off-page) the template itself is shown.
    const resolved = ctx.pageIndex.has(pageId)
      ? fillLeaders(
          resolveTemplate(template, ctx, pageId, e.id),
          e,
          !e.containerId && ctx.pages[ctx.pageIndex.get(pageId)],
          measure,
        )
      : template;
    // An empty value is shown as a zero-width space: the editor drops empty
    // text elements on load, which would lose the template.
    const text = resolved.trim() === '' ? EMPTY : resolved;
    if (text === e.text && stored?.template === template && stored?.resolved === text) return e;
    changed = true;
    const size = !e.containerId && measure ? measure(text, e) : null;
    return withChanges(e, {
      text,
      originalText: text,
      ...(size ? { width: size.width, height: size.height } : {}),
      customData: { ...e.customData, inkdesk: { ...(stored || {}), template, resolved: text } },
    });
  });
  return changed ? out : elements;
}
