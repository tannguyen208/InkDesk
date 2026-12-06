// Document Builder data model.
//
// A builder document is stored in the Manual CMS store (one folder per
// document, `manual.json`) with `kind: 'document'`, so listing, duplicate and
// delete work as for manuals and existing manuals are untouched:
//
//   { schemaVersion, kind: 'document', id, title, …manual summary fields,
//     chapters: [],                       (kept empty: the store requires it)
//     document: { version, view },        editor settings (DocumentView)
//     scene: { elements, files } }        drawing (Excalidraw) elements
//
// A PAGE is a drawing *frame* element. Its geometry is the frame's (canvas
// units, px at 96 dpi); its document settings live in
// `frame.customData.inkdesk.page` (PageSettings). Content on a page is any
// existing drawing element whose `frameId` is the page id. Keeping pages in the
// scene means the drawing editor's own undo/redo, copy and drag-between-frames
// cover page operations too.
//
// Pure module (no DOM, no SDK), tested by tests/document-model.cjs.
import {
  PX_PER_MM,
  PAPER_NAMES,
  ORIENTATIONS,
  paperDimensions,
  detectPaper,
  round,
} from './units.js';
import { normalizeGuide } from './guides.js';
import { EXAMPLE_STYLES } from './manualStyles.js';

export const DOC_VERSION = 1;
export const DOC_KIND = 'document';

export const GRID_TYPES = [
  'line',
  'square',
  'dot',
  'column',
  'row',
  'baseline',
  'modular',
  'custom',
];
export const DEFAULT_MARGIN = { top: 15, right: 15, bottom: 15, left: 15 };
export const DEFAULT_GRID = {
  visible: true,
  type: 'square',
  spacingX: 5,
  spacingY: 5,
  majorInterval: 5,
  subdivisions: 1,
  offsetX: 0,
  offsetY: 0,
  majorColor: '#5b7bd6',
  minorColor: '#8fa6e3',
  opacity: 0.2,
  thickness: 1,
  snapEnabled: true,
  // Column / row / modular grids (inside the margins).
  columns: 12,
  rows: 8,
  gutter: 5,
};
export const PAGE_DEFAULTS = {
  paperSize: 'A4',
  orientation: 'portrait',
  background: '#FFFFFF',
  margin: DEFAULT_MARGIN,
  bleed: 0,
  gutter: 0,
  safeArea: 0,
  clipContent: true,
  rulerOrigin: { x: 0, y: 0 },
};

export const SNAP_KINDS = ['grid', 'guides', 'margins', 'page', 'objects'];
export const OVERFLOW_MODES = ['allow', 'restrict'];
export const ARRANGEMENTS = ['vertical', 'horizontal', 'grid', 'spread', 'free'];
export const DEFAULT_VIEW = {
  unit: 'mm',
  rulers: true,
  grid: true,
  guides: true,
  margins: true,
  snap: true,
  snapTo: { grid: true, guides: true, margins: true, page: true, objects: true },
  /** Snap distance in screen px (the same at every zoom). */
  snapThreshold: 6,
  /** Arrow-key movement in mm; with Shift. */
  nudge: 1,
  nudgeFast: 10,
  /** Dragging past a page edge: allow (leave the page) or restrict to the page. */
  overflow: 'allow',
  arrangement: 'vertical',
  /** Space between automatically arranged pages, mm. */
  pageGap: 20,
  gridColumns: 3,
  /** Hide content outside its page (editor and export). */
  clip: true,
  /** Preview mode: no grid, guides, margins or editor-only elements. */
  preview: false,
  /** Page isolation: other pages are dimmed. */
  focus: false,
};

const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);
const pos = (value, fallback) => (Number.isFinite(value) && value > 0 ? value : fallback);
const nonNeg = (value, fallback) => (Number.isFinite(value) && value >= 0 ? value : fallback);
const oneOf = (value, list, fallback = list[0]) => (list.includes(value) ? value : fallback);
const bool = (value, fallback) => (typeof value === 'boolean' ? value : fallback);
const color = (value, fallback) =>
  typeof value === 'string' && /^(#[0-9a-f]{3,8}|transparent)$/i.test(value) ? value : fallback;

export function normalizeMargin(m) {
  return {
    top: nonNeg(m?.top, DEFAULT_MARGIN.top),
    right: nonNeg(m?.right, DEFAULT_MARGIN.right),
    bottom: nonNeg(m?.bottom, DEFAULT_MARGIN.bottom),
    left: nonNeg(m?.left, DEFAULT_MARGIN.left),
  };
}

export function normalizeGrid(g) {
  const d = DEFAULT_GRID;
  return {
    visible: bool(g?.visible, d.visible),
    type: oneOf(g?.type, GRID_TYPES, d.type),
    spacingX: Math.max(0.1, pos(g?.spacingX, d.spacingX)),
    spacingY: Math.max(0.1, pos(g?.spacingY, d.spacingY)),
    majorInterval: Math.max(1, Math.round(pos(g?.majorInterval, d.majorInterval))),
    subdivisions: Math.max(1, Math.round(pos(g?.subdivisions, d.subdivisions))),
    offsetX: num(g?.offsetX, d.offsetX),
    offsetY: num(g?.offsetY, d.offsetY),
    majorColor: color(g?.majorColor, d.majorColor),
    minorColor: color(g?.minorColor, d.minorColor),
    opacity: Math.min(1, Math.max(0.02, num(g?.opacity, d.opacity))),
    thickness: Math.min(4, Math.max(0.25, num(g?.thickness, d.thickness))),
    snapEnabled: bool(g?.snapEnabled, d.snapEnabled),
    columns: Math.min(48, Math.max(1, Math.round(pos(g?.columns, d.columns)))),
    rows: Math.min(48, Math.max(1, Math.round(pos(g?.rows, d.rows)))),
    gutter: nonNeg(g?.gutter, d.gutter),
  };
}

/** Document settings of a page as stored on its frame (no geometry). */
export function normalizePageSettings(s) {
  const d = PAGE_DEFAULTS;
  return {
    paperSize: oneOf(s?.paperSize, PAPER_NAMES, d.paperSize),
    orientation: oneOf(s?.orientation, ORIENTATIONS, d.orientation),
    order: num(s?.order, 0),
    background: color(s?.background, d.background),
    margin: normalizeMargin(s?.margin),
    bleed: nonNeg(s?.bleed, d.bleed),
    gutter: nonNeg(s?.gutter, d.gutter),
    safeArea: nonNeg(s?.safeArea, d.safeArea),
    clipContent: bool(s?.clipContent, d.clipContent),
    grid: normalizeGrid(s?.grid),
    guides: (Array.isArray(s?.guides) ? s.guides : []).map(normalizeGuide).filter(Boolean),
    rulerOrigin: { x: num(s?.rulerOrigin?.x, 0), y: num(s?.rulerOrigin?.y, 0) },
    // Master pages: `master` marks a frame as a master page (not part of the
    // document order); `masterId` links a page to one; `inheritSettings` takes
    // margins, grid, background, bleed and guides from it.
    master:
      s?.master && typeof s.master === 'object'
        ? { type: oneOf(s.master.type, MASTER_TYPES, 'custom') }
        : null,
    masterId: typeof s?.masterId === 'string' && s.masterId ? s.masterId : null,
    inheritSettings: bool(s?.inheritSettings, true),
    variables: stringMap(s?.variables),
  };
}

export const MASTER_TYPES = [
  'default',
  'cover',
  'content',
  'chapter',
  'landscape',
  'odd',
  'even',
  'appendix',
  'custom',
];
function stringMap(v) {
  const out = {};
  if (v && typeof v === 'object')
    for (const [k, value] of Object.entries(v))
      if (/^[\w.-]+$/.test(k) && (typeof value === 'string' || typeof value === 'number'))
        out[k] = String(value);
  return out;
}

export function normalizeView(v) {
  const d = DEFAULT_VIEW;
  const snapTo = {};
  for (const kind of SNAP_KINDS) snapTo[kind] = bool(v?.snapTo?.[kind], d.snapTo[kind]);
  return {
    unit: oneOf(v?.unit, ['mm', 'cm', 'in', 'pt', 'px'], d.unit),
    rulers: bool(v?.rulers, d.rulers),
    grid: bool(v?.grid, d.grid),
    guides: bool(v?.guides, d.guides),
    margins: bool(v?.margins, d.margins),
    snap: bool(v?.snap, d.snap),
    snapTo,
    snapThreshold: Math.min(24, Math.max(1, num(v?.snapThreshold, d.snapThreshold))),
    nudge: Math.max(0.01, pos(v?.nudge, d.nudge)),
    nudgeFast: Math.max(0.01, pos(v?.nudgeFast, d.nudgeFast)),
    overflow: oneOf(v?.overflow, OVERFLOW_MODES, d.overflow),
    arrangement: oneOf(v?.arrangement, ARRANGEMENTS, d.arrangement),
    pageGap: nonNeg(v?.pageGap, d.pageGap),
    gridColumns: Math.min(12, Math.max(1, Math.round(pos(v?.gridColumns, d.gridColumns)))),
    clip: bool(v?.clip, d.clip),
    preview: bool(v?.preview, d.preview),
    focus: bool(v?.focus, d.focus),
  };
}

/** Is this drawing element a document page? */
export const isPageFrame = (element) => !!element && element.type === 'frame' && !element.isDeleted;

/**
 * A page as the editor uses it: frame geometry in canvas units and mm, plus
 * its settings. The paper size follows the frame: a frame resized on the
 * canvas becomes 'custom' unless it matches a named paper.
 */
export function pageFromFrame(frame) {
  const settings = normalizePageSettings(frame.customData?.inkdesk?.page);
  const widthMm = round(frame.width / PX_PER_MM, 4),
    heightMm = round(frame.height / PX_PER_MM, 4);
  const named = paperDimensions(settings.paperSize, settings.orientation);
  const matches =
    named && Math.abs(named.widthMm - widthMm) < 0.05 && Math.abs(named.heightMm - heightMm) < 0.05;
  const detected = matches ? null : detectPaper(widthMm, heightMm);
  return {
    ...settings,
    ...(detected || {}),
    id: frame.id,
    name: frame.name ?? '',
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    widthMm,
    heightMm,
    locked: !!frame.locked,
  };
}

/** Pages of a scene in document (export) order: settings.order, then canvas position. */
const INHERITED = ['margin', 'grid', 'background', 'bleed', 'gutter', 'safeArea'];

/** Master pages, in their own order. */
export function mastersOf(elements) {
  return elements
    .filter(isPageFrame)
    .map(pageFromFrame)
    .filter((p) => p.master)
    .sort((a, b) => a.order - b.order || a.y - b.y || a.x - b.x)
    .map((p) => ({ ...p, allGuides: p.guides }));
}

/**
 * Document pages in document (export) order: settings.order, then canvas
 * position. A page linked to a master page that inherits its settings gets
 * the master's margins, grid, background, bleed and guides (`allGuides` =
 * own + inherited guides).
 */
export function pagesOf(elements) {
  const frames = elements.filter(isPageFrame).map(pageFromFrame);
  const masters = new Map(frames.filter((p) => p.master).map((p) => [p.id, p]));
  return frames
    .filter((p) => !p.master)
    .map((p) => {
      const m = p.masterId && masters.get(p.masterId);
      if (!m) return { ...p, masterId: p.masterId && null, allGuides: p.guides };
      const inherited = p.inheritSettings
        ? Object.fromEntries(INHERITED.map((k) => [k, m[k]]))
        : {};
      const masterGuides = m.guides.map((g) => ({
        ...g,
        id: `${m.id}:${g.id}`,
        locked: true,
        inherited: true,
      }));
      return { ...p, ...inherited, allGuides: [...p.guides, ...masterGuides] };
    })
    .sort((a, b) => a.order - b.order || a.y - b.y || a.x - b.x);
}

/** Every drawing surface: document pages and master pages. */
export const surfacesOf = (elements) => [...pagesOf(elements), ...mastersOf(elements)];

/**
 * Starter page sets a new record may ask for ('manual' = the full Japanese
 * operation manual); the editor builds them on first open (MANUAL_STARTERS).
 */
export const MANUAL_STARTER_KINDS = ['manual', 'manual-compact', 'manual-quick'];

/**
 * Looks a manual's template pages are drawn in (MANUAL_STYLES in
 * model/templates.js: four base styles, then one per ppt-master example deck);
 * a record without one uses the default (editorial).
 */
export const MANUAL_STYLE_KINDS = [
  'editorial',
  'swiss',
  'blueprint',
  'soft',
  ...EXAMPLE_STYLES.map((s) => s.id),
];

/** A new builder record for the manual store; `elements` holds its first page(s). */
export function createDocumentRecord({
  id,
  title = '',
  user = '',
  language = 'ja',
  elements = [],
  starter = null,
  style = null,
}) {
  return {
    schemaVersion: 1,
    kind: DOC_KIND,
    id,
    title,
    subtitle: '',
    product: '',
    version: '',
    releaseDate: '',
    publisher: '',
    logoAssetId: null,
    introText: '',
    accentColor: '#2457D6',
    language,
    status: 'draft',
    createdBy: user,
    updatedBy: user,
    createdAt: '',
    updatedAt: '',
    chapters: [],
    support: { richText: [] },
    assets: {},
    document: {
      version: DOC_VERSION,
      view: normalizeView(null),
      components: [],
      ...(MANUAL_STARTER_KINDS.includes(starter) ? { starter } : {}),
      ...(MANUAL_STYLE_KINDS.includes(style) ? { style } : {}),
    },
    scene: { elements, files: {} },
  };
}

export const pageCustomData = (frame, settings) => ({
  ...(frame.customData || {}),
  inkdesk: { ...(frame.customData?.inkdesk || {}), page: normalizePageSettings(settings) },
});

/** Editor settings of a stored builder document (with migration). */
export function normalizeDocumentSettings(raw) {
  const version = num(raw?.version, DOC_VERSION);
  if (version > DOC_VERSION)
    throw new Error(`Document was saved by a newer InkDesk (document schema ${version})`);
  return {
    version: DOC_VERSION,
    view: normalizeView(raw?.view),
    // Saved custom components: [{ id, name, elements }] (elements relative to 0,0).
    components: (Array.isArray(raw?.components) ? raw.components : []).filter(
      (c) =>
        c && typeof c.id === 'string' && typeof c.name === 'string' && Array.isArray(c.elements),
    ),
    // The editor builds this starter page set on first open.
    ...(MANUAL_STARTER_KINDS.includes(raw?.starter) ? { starter: raw.starter } : {}),
    // The look of the manual's template pages.
    ...(MANUAL_STYLE_KINDS.includes(raw?.style) ? { style: raw.style } : {}),
    // A manual converted from the old chapter / page format keeps its source.
    ...(raw?.legacyManual && typeof raw.legacyManual === 'object'
      ? { legacyManual: raw.legacyManual }
      : {}),
  };
}

/** Normalizes a stored builder record (keeps the manual store fields). */
export function normalizeDocumentRecord(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Document is not an object');
  if (raw.kind !== DOC_KIND) throw new Error('Not a Document Builder document');
  const scene = raw.scene && typeof raw.scene === 'object' ? raw.scene : {};
  return {
    ...raw,
    kind: DOC_KIND,
    chapters: [],
    title: typeof raw.title === 'string' ? raw.title : '',
    document: normalizeDocumentSettings(raw.document),
    scene: {
      elements: (Array.isArray(scene.elements) ? scene.elements : []).filter(
        (e) => e && typeof e === 'object' && typeof e.id === 'string' && typeof e.type === 'string',
      ),
      files: scene.files && typeof scene.files === 'object' ? scene.files : {},
    },
  };
}
