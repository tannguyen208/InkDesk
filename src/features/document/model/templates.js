// Page templates and document-structure components. Pure module: templates
// are data (items placed in mm on an A4 portrait page and scaled to the
// target page); the editor turns items into drawing elements.
//
// Item kinds: text (a template string, so dynamic fields work), rect,
// placeholder (labelled box), preset (a layout preset, model/presets.js).

const T = (x, y, text, extra = {}) => ({ kind: 'text', x, y, text, fontSize: 14, ...extra });
const H = (x, y, text, size = 28) => T(x, y, text, { fontSize: size, bold: true });
const header = [
  T(15, 8, '{{document.title}}', { fontSize: 9, color: '#64748b' }),
  T(150, 8, '{{chapter.title}}', { fontSize: 9, color: '#64748b' }),
];
const footer = [
  T(15, 287, '{{document.title}} · {{document.version|v1.0}}', { fontSize: 9, color: '#64748b' }),
  T(185, 287, '{{page.current}} / {{page.total}}', { fontSize: 9, color: '#64748b' }),
];

/** id → { structure?: node type, items: [] } */
export const PAGE_TEMPLATES = {
  blank: { items: [] },
  cover: {
    structure: null,
    items: [
      { kind: 'rect', x: 0, y: 0, w: 210, h: 110, fill: '#1f3a8a' },
      H(20, 40, '{{document.title|Document title}}', 34),
      T(20, 62, '{{document.subtitle|Subtitle}}', { fontSize: 16 }),
      { kind: 'placeholder', x: 20, y: 130, w: 170, h: 100, label: 'image' },
      T(20, 250, '{{software.name|Product}} {{software.version}}', { fontSize: 14 }),
      T(20, 262, '{{document.version|Version 1.0}} · {{date.updated}}', {
        fontSize: 11,
        color: '#64748b',
      }),
      T(20, 274, '{{document.company}}', { fontSize: 11, color: '#64748b' }),
    ],
  },
  backCover: {
    items: [
      { kind: 'rect', x: 0, y: 197, w: 210, h: 100, fill: '#1f3a8a' },
      T(20, 220, '{{document.company|Company}}', { fontSize: 16 }),
      T(20, 235, '{{document.title}} · {{document.version}}', { fontSize: 11 }),
    ],
  },
  introduction: {
    structure: 'chapter',
    title: 'Introduction',
    items: [
      ...header,
      H(15, 25, 'Introduction'),
      T(15, 45, 'Who this guide is for and how to use it.'),
      { kind: 'placeholder', x: 15, y: 60, w: 180, h: 200, label: 'text' },
      ...footer,
    ],
  },
  chapterCover: {
    structure: 'chapter',
    title: 'Chapter',
    items: [
      { kind: 'rect', x: 0, y: 0, w: 210, h: 297, fill: '#eef2ff' },
      T(20, 110, 'Chapter {{chapter.number}}', { fontSize: 18, color: '#1f3a8a' }),
      H(20, 125, '{{chapter.title}}', 36),
    ],
  },
  toc: {
    items: [...header, H(15, 25, 'Contents'), T(15, 45, '{{toc}}', { fontSize: 12 }), ...footer],
  },
  featureOverview: {
    structure: 'section',
    title: 'Feature overview',
    items: [
      ...header,
      H(15, 25, 'Feature overview', 24),
      { kind: 'preset', id: 'featureShowcase', x: 15, y: 45 },
      ...footer,
    ],
  },
  instruction: {
    structure: 'section',
    title: 'Instructions',
    items: [
      ...header,
      H(15, 25, '{{section.number}} {{section.title}}', 22),
      { kind: 'placeholder', x: 15, y: 42, w: 180, h: 110, label: 'screenshot' },
      T(15, 158, 'Figure {{figure.number}}: Screenshot', { fontSize: 10, color: '#64748b' }),
      T(15, 172, '1. First step\n2. Second step\n3. Third step', { fontSize: 13 }),
      ...footer,
    ],
  },
  reference: {
    structure: 'section',
    title: 'Reference',
    items: [
      ...header,
      H(15, 25, 'Reference', 24),
      { kind: 'preset', id: 'col30_70', x: 15, y: 45 },
      ...footer,
    ],
  },
  fullImage: { items: [{ kind: 'placeholder', x: 0, y: 0, w: 210, h: 297, label: 'image' }] },
  summary: {
    structure: 'section',
    title: 'Summary',
    items: [
      ...header,
      H(15, 25, 'Summary', 24),
      T(15, 45, '• Key point\n• Key point\n• Key point', { fontSize: 14 }),
      ...footer,
    ],
  },
  faq: {
    structure: 'chapter',
    title: 'FAQ',
    items: [
      ...header,
      H(15, 25, 'Frequently asked questions', 24),
      T(15, 45, 'Q: Question?\nA: Answer.\n\nQ: Question?\nA: Answer.', { fontSize: 13 }),
      ...footer,
    ],
  },
  glossary: {
    structure: 'chapter',
    title: 'Glossary',
    items: [
      ...header,
      H(15, 25, 'Glossary', 24),
      T(15, 45, '{{index}}', { fontSize: 12 }),
      ...footer,
    ],
  },
  appendix: {
    structure: 'appendix',
    title: 'Appendix',
    items: [
      ...header,
      H(15, 25, 'Appendix {{chapter.number}}: {{chapter.title}}', 22),
      { kind: 'placeholder', x: 15, y: 45, w: 180, h: 220, label: 'text' },
      ...footer,
    ],
  },
  revisionHistory: {
    items: [
      ...header,
      H(15, 25, 'Revision history', 24),
      { kind: 'preset', id: 'grid3x3', x: 15, y: 45 },
      T(15, 180, 'Version · Date · Changes', { fontSize: 11, color: '#64748b' }),
      ...footer,
    ],
  },
  copyright: {
    items: [
      T(15, 240, '© {{document.company|Company}}. All rights reserved.', { fontSize: 10 }),
      T(15, 252, '{{document.title}} {{document.version}} · {{date.updated}}', {
        fontSize: 10,
        color: '#64748b',
      }),
      T(15, 264, 'Trademarks belong to their respective owners.', {
        fontSize: 9,
        color: '#64748b',
      }),
    ],
  },
  custom: { items: [] },
};

// ── Japanese operation-manual set (the Manual CMS design) ──
// Sizes: pt × 4/3 = canvas px; positions in mm on A4 portrait.
const ACCENT = '#2457D6';
const MUTED = '#5b6470';
const pt = (v) => Math.round((v * 4) / 3);
const jpHeader = [
  T(20, 10, '{{document.title}}', { fontSize: pt(9), color: MUTED }),
  T(150, 10, '{{chapter.title}}', { fontSize: pt(9), color: MUTED }),
  { kind: 'rect', x: 20, y: 15, w: 170, h: 0.3, fill: '#d5dae1' },
];
const jpFooter = [T(100, 283, '— {{page.current}} —', { fontSize: pt(9), color: MUTED })];
Object.assign(PAGE_TEMPLATES, {
  jpCover: {
    group: 'manual',
    items: [
      { kind: 'rect', x: 0, y: 0, w: 210, h: 3.5, fill: ACCENT },
      T(20, 17, '{{document.company|InkDesk}}', { fontSize: pt(13) }),
      T(20, 92, '{{software.name}}', { fontSize: pt(13), color: MUTED }),
      T(20, 102, '{{document.title|操作マニュアル}}', { fontSize: pt(36) }),
      { kind: 'rect', x: 20, y: 124, w: 17, h: 1, fill: ACCENT },
      T(20, 130, '{{document.subtitle}}', { fontSize: pt(20), color: '#3a414a' }),
      { kind: 'rect', x: 20, y: 238, w: 170, h: 0.3, fill: '#d5dae1' },
      T(20, 243, 'バージョン\n{{document.version|1.0}}', { fontSize: pt(10) }),
      T(80, 243, '発行日\n{{document.releaseDate}}', { fontSize: pt(10) }),
      T(140, 243, '発行元\n{{document.company}}', { fontSize: pt(10) }),
      T(20, 268, '© {{document.company}} All rights reserved.', { fontSize: pt(9), color: MUTED }),
    ],
  },
  jpToc: {
    group: 'manual',
    items: [
      ...jpHeader,
      T(20, 24, '目次', { fontSize: pt(24) }),
      T(20, 42, '{{toc}}', { fontSize: pt(12) }),
      T(20, 262, '画面上の番号は手順の番号に対応しています。', { fontSize: pt(9), color: MUTED }),
      ...jpFooter,
    ],
  },
  jpContent: {
    group: 'manual',
    structure: 'section',
    title: 'ページタイトル',
    items: [
      ...jpHeader,
      T(20, 21, '{{chapter.number}}', { fontSize: pt(20), color: ACCENT }),
      T(32, 22, '{{chapter.title}}', { fontSize: pt(16) }),
      T(20, 34, '{{section.title}}', { fontSize: pt(14) }),
      { kind: 'placeholder', x: 20, y: 46, w: 170, h: 100, label: 'screenshot' },
      T(20, 152, '{{steps}}', { fontSize: pt(11) }),
      ...jpFooter,
    ],
  },
  jpSupport: {
    group: 'manual',
    items: [
      ...jpHeader,
      T(20, 24, 'サポート・商標・免責事項', { fontSize: pt(20) }),
      T(20, 40, 'お問い合わせ先、商標、免責事項を記載します。', { fontSize: pt(11) }),
      ...jpFooter,
    ],
  },
});
/** The pages a new manual starts with. */
export const MANUAL_STARTER = ['jpCover', 'jpToc', 'jpContent', 'jpSupport'];

export const TEMPLATE_IDS = Object.keys(PAGE_TEMPLATES);

/** Items scaled from A4 portrait to a page of widthMm × heightMm. */
export function templateItems(id, widthMm = 210, heightMm = 297) {
  const t = PAGE_TEMPLATES[id];
  if (!t) throw new Error(`Unknown page template: ${id}`);
  const sx = widthMm / 210,
    sy = heightMm / 297;
  return t.items.map((it) => ({
    ...it,
    x: it.x * sx,
    y: it.y * sy,
    ...(it.w !== undefined ? { w: it.w * sx } : {}),
    ...(it.h !== undefined ? { h: it.h * sy } : {}),
  }));
}

/**
 * Document-structure components for the library: dynamic elements and page
 * elements. { id, kind: 'text' | 'preset' | 'watermark' | 'slot', text?, preset?, place }
 * `place` picks the default spot: 'top' | 'bottom' | 'content' | 'page' | 'centre'.
 */
export const STRUCTURE_COMPONENTS = [
  // Dynamic elements
  { id: 'pageNumber', kind: 'text', text: '{{page.current}}', place: 'bottom-right' },
  { id: 'totalPages', kind: 'text', text: '{{page.total}}', place: 'bottom-right' },
  {
    id: 'pageCounter',
    kind: 'text',
    text: '{{page.current}} / {{page.total}}',
    place: 'bottom-right',
  },
  { id: 'chapterNumber', kind: 'text', text: '{{chapter.number}}', place: 'top' },
  { id: 'chapterTitle', kind: 'text', text: '{{chapter.title}}', place: 'top' },
  { id: 'sectionNumber', kind: 'text', text: '{{section.number}}', place: 'top' },
  { id: 'sectionTitle', kind: 'text', text: '{{section.title}}', place: 'top' },
  {
    id: 'runningHeader',
    kind: 'text',
    text: '{{document.title}} — {{chapter.title}}',
    place: 'top',
  },
  {
    id: 'runningFooter',
    kind: 'text',
    text: '{{document.title}} · {{page.current}} / {{page.total}}',
    place: 'bottom',
  },
  { id: 'tableOfContents', kind: 'text', text: '{{toc}}', place: 'content' },
  { id: 'listOfFigures', kind: 'text', text: '{{list.figures}}', place: 'content' },
  { id: 'listOfTables', kind: 'text', text: '{{list.tables}}', place: 'content' },
  { id: 'figureNumber', kind: 'text', text: 'Figure {{figure.number}}: ', place: 'content' },
  { id: 'tableNumber', kind: 'text', text: 'Table {{table.number}}: ', place: 'content' },
  { id: 'index', kind: 'text', text: '{{index}}', place: 'content' },
  { id: 'crossReference', kind: 'text', text: 'see {{ref:Title|…}}', place: 'content' },
  { id: 'documentTitle', kind: 'text', text: '{{document.title}}', place: 'content' },
  { id: 'documentVersion', kind: 'text', text: '{{document.version}}', place: 'content' },
  {
    id: 'softwareVersion',
    kind: 'text',
    text: '{{software.name}} {{software.version}}',
    place: 'content',
  },
  { id: 'author', kind: 'text', text: '{{document.author}}', place: 'content' },
  { id: 'createdDate', kind: 'text', text: '{{date.created}}', place: 'content' },
  { id: 'updatedDate', kind: 'text', text: '{{date.updated}}', place: 'content' },
  { id: 'customVariable', kind: 'text', text: '{{my.variable|value}}', place: 'content' },
  // Manual steps
  { id: 'screenshotSteps', kind: 'screenshotSteps', place: 'content' },
  { id: 'stepsList', kind: 'text', text: '{{steps}}', place: 'content' },
  // Page elements
  { id: 'header', kind: 'preset', preset: 'headerFrame', place: 'top' },
  { id: 'footer', kind: 'preset', preset: 'footerFrame', place: 'bottom' },
  { id: 'body', kind: 'preset', preset: 'contentFrame', place: 'content' },
  { id: 'sidebar', kind: 'preset', preset: 'sidebarFrame', place: 'content' },
  { id: 'footnote', kind: 'text', text: '¹ Footnote text', place: 'bottom', fontSize: 9 },
  { id: 'endnote', kind: 'text', text: 'Notes\n1. Endnote text', place: 'content', fontSize: 10 },
  { id: 'backgroundLayer', kind: 'preset', preset: 'backgroundFrame', place: 'page' },
  { id: 'watermark', kind: 'watermark', text: 'DRAFT', place: 'centre' },
  { id: 'overlayLayer', kind: 'preset', preset: 'overlayFrame', place: 'content' },
  { id: 'contentPlaceholder', kind: 'preset', preset: 'placeholder', place: 'content' },
  { id: 'contentSlot', kind: 'slot', place: 'content' },
];
