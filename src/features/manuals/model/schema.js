// Manual CMS document model. One manual is one JSON document (stored by
// electron/manuals.cjs as manual.json); chapters, pages, images, annotations,
// steps and notes are nested arrays whose array order IS the `order` of the
// handoff data model. Derived values (chapter number, marker number, page
// number) are never stored, so they cannot drift out of sync.
//
// @typedef {{ t: 'text'|'bold'|'ui', v: string }} RichSegment
// @typedef {RichSegment[]} RichText
// @typedef {{ id: string, type: 'marker'|'box'|'arrow'|'text', x: number, y: number,
//   w?: number, h?: number, x2?: number, y2?: number, color: string,
//   strokeWidth?: number, size?: number, text?: string }} Annotation
//   Coordinates are relative (0..1) to the image.
// @typedef {{ id: string, slot: 0|1, assetId: string|null, naturalWidth: number,
//   naturalHeight: number, scene: { frame: { width, height }, elements: object[],
//   files: object } | null, annotations: Annotation[] }} ImageBlock
//   `scene` holds InkDesk drawing elements (Listing markers are the numbered
//   markers); `annotations` is the pre-scene format, converted on open.
// @typedef {{ id: string, markerId: string|null, richText: RichText }} Step
// @typedef {{ id: string, kind: 'hint'|'warning'|'note', richText: RichText }} NoteBlock
// @typedef {{ id: string, title: string, intro: string,
//   layout: 'image_top'|'image_left'|'two_images', sourceScreenId: string|null,
//   images: ImageBlock[], steps: Step[], notes: NoteBlock[] }} Page
// @typedef {{ id: string, title: string, sectionGroup: string, pages: Page[] }} Chapter
// @typedef {{ id: string, mime: string, width: number, height: number, file: string }} Asset
// @typedef {{ schemaVersion: number, id: string, title: string, subtitle: string,
//   product: string, version: string, releaseDate: string, publisher: string,
//   logoAssetId: string|null, introText: string, accentColor: string,
//   language: 'ja'|'en'|'vi', status: 'draft'|'in_review'|'published',
//   createdBy: string, updatedBy: string, createdAt: string, updatedAt: string,
//   chapters: Chapter[], support: { richText: RichText },
//   assets: Record<string, Asset> }} Manual

export const SCHEMA_VERSION = 1;
export const LAYOUTS = ['image_top', 'image_left', 'two_images'];
export const STATUSES = ['draft', 'in_review', 'published'];
export const LANGUAGES = ['ja', 'en', 'vi'];
export const NOTE_KINDS = ['hint', 'warning', 'note'];
export const ANNOTATION_TYPES = ['marker', 'box', 'arrow', 'text'];
export const ANNOTATION_COLORS = { red: '#D92D20', orange: '#E8720C', blue: '#2457D6' };
export const DEFAULT_ACCENT = '#2457D6';

// Ids are filesystem- and URL-safe; electron/manuals.cjs enforces the same pattern.
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{5,63}$/;
let counter = 0;
export function newId(prefix = 'x') {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  counter = (counter + 1) % 1296;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${random}`;
}

export const text = (v) => [{ t: 'text', v: String(v ?? '') }];

export function createImage(slot = 0) {
  return {
    id: newId('img'),
    slot,
    assetId: null,
    naturalWidth: 0,
    naturalHeight: 0,
    scene: null,
    annotations: [],
  };
}

export function createPage(title = '') {
  return {
    id: newId('pg'),
    title,
    intro: '',
    layout: 'image_top',
    sourceScreenId: null,
    images: [createImage(0)],
    steps: [],
    notes: [],
  };
}

export function createChapter(title = '', sectionGroup = '') {
  return { id: newId('ch'), title, sectionGroup, pages: [] };
}

export const DEFAULT_SUPPORT = {
  ja: '本製品に関するお問い合わせは、販売元のサポート窓口までご連絡ください。\n記載されている会社名・製品名は、各社の商標または登録商標です。\n本書の内容は、予告なく変更することがあります。本書の内容の一部または全部を無断で転載することを禁止します。',
  en: 'For product support, contact your vendor’s support desk.\nCompany and product names are trademarks or registered trademarks of their respective owners.\nThe contents of this manual are subject to change without notice. Reproduction in whole or in part without permission is prohibited.',
  vi: 'Để được hỗ trợ về sản phẩm, vui lòng liên hệ bộ phận hỗ trợ của nhà cung cấp.\nTên công ty và tên sản phẩm là nhãn hiệu hoặc nhãn hiệu đã đăng ký của chủ sở hữu tương ứng.\nNội dung tài liệu có thể thay đổi mà không cần báo trước. Nghiêm cấm sao chép một phần hoặc toàn bộ khi chưa được phép.',
};

/** @returns {Manual} */
export function createManual({ title = '', language = 'ja', user = '', now = new Date() } = {}) {
  const at = now.toISOString();
  const lang = LANGUAGES.includes(language) ? language : 'ja';
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('mn'),
    title,
    subtitle: '',
    product: '',
    version: '',
    releaseDate: at.slice(0, 10),
    publisher: '',
    logoAssetId: null,
    introText: '',
    accentColor: DEFAULT_ACCENT,
    language: lang,
    status: 'draft',
    createdBy: user,
    updatedBy: user,
    createdAt: at,
    updatedAt: at,
    chapters: [],
    support: { richText: text(DEFAULT_SUPPORT[lang]) },
    assets: {},
  };
}

const str = (value, fallback = '') => (typeof value === 'string' ? value : fallback);
const num = (value, fallback = 0) => (Number.isFinite(value) ? value : fallback);
const oneOf = (value, list) => (list.includes(value) ? value : list[0]);
const unit = (value) => Math.min(1, Math.max(0, num(value)));
const arr = (value) => (Array.isArray(value) ? value : []);
const id = (value, prefix) => (typeof value === 'string' && value ? value : newId(prefix));

export function normalizeRichText(value) {
  if (typeof value === 'string') return text(value);
  return arr(value)
    .filter((s) => s && typeof s.v === 'string')
    .map((s) => ({ t: oneOf(s.t, ['text', 'bold', 'ui']), v: s.v }));
}

function normalizeAnnotation(a) {
  const out = {
    id: id(a?.id, 'an'),
    type: oneOf(a?.type, ANNOTATION_TYPES),
    x: unit(a?.x),
    y: unit(a?.y),
    color: str(a?.color, ANNOTATION_COLORS.red),
  };
  if (out.type === 'box') Object.assign(out, { w: unit(a.w), h: unit(a.h) });
  if (out.type === 'arrow') Object.assign(out, { x2: unit(a.x2), y2: unit(a.y2) });
  if (out.type === 'box' || out.type === 'arrow') out.strokeWidth = num(a.strokeWidth, 2);
  if (out.type === 'marker') out.size = num(a.size, 22);
  if (out.type === 'text') Object.assign(out, { text: str(a.text), size: num(a.size, 13) });
  return out;
}

/**
 * Drawing elements of a screenshot (see model/sceneSync.js). Elements are
 * InkDesk drawing (Excalidraw) elements and are kept as they are.
 */
function normalizeScene(scene) {
  if (!scene || typeof scene !== 'object') return null;
  const width = num(scene.frame?.width),
    height = num(scene.frame?.height);
  if (!(width > 0 && height > 0)) return null;
  return {
    frame: { width, height },
    elements: arr(scene.elements).filter(
      (e) => e && typeof e === 'object' && typeof e.id === 'string',
    ),
    files: scene.files && typeof scene.files === 'object' ? scene.files : {},
  };
}

function normalizePage(p) {
  const page = {
    id: id(p?.id, 'pg'),
    title: str(p?.title),
    intro: str(p?.intro),
    layout: oneOf(p?.layout, LAYOUTS),
    sourceScreenId: typeof p?.sourceScreenId === 'string' ? p.sourceScreenId : null,
    images: arr(p?.images).map((img, i) => ({
      id: id(img?.id, 'img'),
      slot: i === 1 ? 1 : 0,
      assetId: typeof img?.assetId === 'string' ? img.assetId : null,
      naturalWidth: num(img?.naturalWidth),
      naturalHeight: num(img?.naturalHeight),
      scene: normalizeScene(img?.scene),
      // Pre-scene annotations (converted to drawing elements on open).
      annotations: arr(img?.annotations).map(normalizeAnnotation),
    })),
    steps: arr(p?.steps).map((s) => ({
      id: id(s?.id, 'st'),
      markerId: typeof s?.markerId === 'string' ? s.markerId : null,
      richText: normalizeRichText(s?.richText),
    })),
    notes: arr(p?.notes).map((n) => ({
      id: id(n?.id, 'nt'),
      kind: oneOf(n?.kind, NOTE_KINDS),
      richText: normalizeRichText(n?.richText),
    })),
  };
  if (!page.images.length) page.images.push(createImage(0));
  // A step may only link to a marker that exists on this page, at most once.
  // Markers are Listing elements of the image scenes (or, before conversion,
  // legacy marker annotations).
  const markers = new Set(
    page.images.flatMap((img) => [
      ...img.annotations.filter((a) => a.type === 'marker').map((a) => a.id),
      ...(img.scene?.elements || [])
        .filter((e) => !e.isDeleted && e.customData?.inkdesk?.kind === 'listing')
        .map((e) => e.id),
    ]),
  );
  const used = new Set();
  for (const step of page.steps) {
    if (!markers.has(step.markerId) || used.has(step.markerId)) step.markerId = null;
    else used.add(step.markerId);
  }
  // Every marker owns exactly one step (its number is that step's position):
  // an orphan marker gets an empty step appended.
  for (const markerId of markers)
    if (!used.has(markerId)) page.steps.push({ id: newId('st'), markerId, richText: [] });
  return page;
}

/**
 * Normalizes any stored document (older schema, hand-edited, partially
 * corrupt) into a valid current Manual. This replaces DB migrations.
 * @returns {Manual}
 */
export function normalizeManual(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Manual document is not an object');
  const version = num(raw.schemaVersion, 1);
  if (version > SCHEMA_VERSION)
    throw new Error(`Manual was saved by a newer InkDesk (schema ${version})`);
  const lang = oneOf(raw.language, LANGUAGES);
  const assets = {};
  for (const [key, a] of Object.entries(
    raw.assets && typeof raw.assets === 'object' ? raw.assets : {},
  ))
    if (a && typeof a.file === 'string')
      assets[key] = {
        id: key,
        mime: str(a.mime),
        width: num(a.width),
        height: num(a.height),
        file: a.file,
      };
  return {
    schemaVersion: SCHEMA_VERSION,
    id: str(raw.id),
    title: str(raw.title),
    subtitle: str(raw.subtitle),
    product: str(raw.product),
    version: str(raw.version),
    releaseDate: str(raw.releaseDate),
    publisher: str(raw.publisher),
    logoAssetId: typeof raw.logoAssetId === 'string' ? raw.logoAssetId : null,
    introText: str(raw.introText),
    accentColor: /^#[0-9a-f]{6}$/i.test(raw.accentColor) ? raw.accentColor : DEFAULT_ACCENT,
    language: lang,
    status: oneOf(raw.status, STATUSES),
    createdBy: str(raw.createdBy),
    updatedBy: str(raw.updatedBy),
    createdAt: str(raw.createdAt),
    updatedAt: str(raw.updatedAt),
    chapters: arr(raw.chapters).map((c) => ({
      id: id(c?.id, 'ch'),
      title: str(c?.title),
      sectionGroup: str(c?.sectionGroup),
      pages: arr(c?.pages).map(normalizePage),
    })),
    support: {
      richText: raw.support ? normalizeRichText(raw.support.richText) : text(DEFAULT_SUPPORT[lang]),
    },
    assets,
  };
}
