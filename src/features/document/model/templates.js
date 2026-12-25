// Page templates and document-structure components. Pure module: templates
// are data (items placed in mm on an A4 portrait page and scaled to the
// target page); the editor turns items into drawing elements.
//
// Item kinds: text (a template string, so dynamic fields work), rect,
// placeholder (labelled box), preset (a layout preset, model/presets.js).
import { EXAMPLE_STYLES } from './manualStyles.js';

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

// ── Japanese operation-manual set (取扱説明書 / 操作マニュアル) ──
// The same 16 page types drawn in many looks taken from the ppt-master
// example decks (github.com/hugohe3/ppt-master-examples, MIT): four curated
// base styles (Editorial Training, Swiss Minimal, Blueprint, Municipal /
// Soft) and one style per example deck (model/manualStyles.js). Every style
// uses one of four page layouts — editorial (dark slabs, ghost numbers),
// swiss (white, heavy rules, circles, big numbers), blueprint (drafting
// sheets, grid, title block) and soft (rounded panels, circle numbers) — in
// its own colours and fonts. A manual picks its style when it is created
// (record.document.style); templateItems(id, w, h, style) draws a page in it.
//
// Sizes: pt × 4/3 = canvas px; positions in mm on A4 portrait. Extra item
// fields: rect `stroke` / `strokeWidth` (outline), `round` (rounded corners),
// `shape: 'ellipse'`, `locked` (page backgrounds); text `font` ('sans' |
// 'display' | 'mono', default the document font).
const pt = (v) => Math.round((v * 4) / 3);
const PX_MM = 96 / 25.4;
// JIS-style signal colours, the same in every style.
const DANGER = '#c62828';
const WARNING = '#e8710a';
const CAUTION = '#f2b705';
const ON_CAUTION = '#1a1a1a';
const HINT = '#2e7d32';
const WHITE = '#ffffff';
// Digit advance (em) and line height of the number fonts (Liberation Sans,
// Cascadia, Lilita One), to centre numbers in their marks.
const DIGIT_METRICS = { sans: [0.556, 1.15], mono: [0.586, 1.2], display: [0.53, 1.15] };

// Colour helpers (#rrggbb).
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hexOf = (a) =>
  '#' +
  a
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
/** a blended towards b by t (0..1). */
export const mixColour = (a, b, t) => {
  const x = rgbOf(a),
    y = rgbOf(b);
  return hexOf(x.map((v, i) => v * (1 - t) + y[i] * t));
};
/** Relative luminance (0 black .. 1 white). */
export const luminance = (h) => {
  const [r, g, b] = rgbOf(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * The four curated styles. Colour roles: band / onBand: dark slabs and the
 * text on them; accent: headings and numbers; highlight: the second, warmer
 * mark; tint: note boxes; warm: the point box; zebra: alternate table rows.
 */
const BASE_STYLES = [
  {
    id: 'editorial',
    name: 'Editorial',
    layout: 'editorial',
    paper: '#F7F4EE',
    ink: '#1F2A37',
    ink2: '#454D57',
    muted: '#8A8478',
    line: '#D5CEC2',
    accent: '#C0392B',
    highlight: '#C0392B',
    band: '#1F2A37',
    onBand: '#F7F4EE',
    onBandMuted: '#A9A296',
    ghost: '#2A3646',
    tint: '#EFE8DC',
    warm: '#F8E6E1',
    zebra: '#F0EAE0',
  },
  {
    id: 'swiss',
    name: 'Swiss',
    layout: 'swiss',
    paper: WHITE,
    ink: '#1A1A1A',
    ink2: '#333333',
    muted: '#666666',
    line: '#D9D9D9',
    accent: '#D9251D',
    highlight: '#D9251D',
    band: '#1A1A1A',
    onBand: WHITE,
    onBandMuted: '#999999',
    tint: '#F2F2F2',
    warm: '#F2F2F2',
    zebra: '#F5F5F5',
    font: 'sans',
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    layout: 'blueprint',
    paper: WHITE,
    ink: '#0B1F3A',
    ink2: '#2D4C74',
    muted: '#6B85A3',
    line: '#C3D3E4',
    accent: '#2D6CA8',
    highlight: '#E8A33D',
    band: '#0B1F3A',
    onBand: '#EAF2FB',
    onBandMuted: '#8CC4EE',
    ghost: '#16305A',
    grid: '#16305A',
    tint: '#EAF2FB',
    warm: '#FFF4E0',
    zebra: '#F2F7FC',
    headFill: '#11294B',
  },
  {
    id: 'soft',
    name: 'Soft',
    layout: 'soft',
    paper: '#FAF8F4',
    ink: '#1C1C1A',
    ink2: '#57574F',
    muted: '#8A8A82',
    line: '#D8D3C8',
    accent: '#12525C',
    highlight: '#E07A3F',
    band: '#12525C',
    onBand: WHITE,
    onBandMuted: '#BFD9DC',
    ghost: '#1B6370',
    tint: '#E5EFEE',
    warm: '#FCEBDD',
    zebra: '#F2EFE9',
  },
];

const LAYOUT_DEFAULTS = {
  editorial: { numFont: 'sans', marker: 'square', round: false, heavy: 0.8 },
  swiss: { numFont: 'sans', marker: 'plain', round: false, heavy: 1.4 },
  blueprint: { numFont: 'mono', marker: 'outline', round: false, heavy: 0.6 },
  soft: { numFont: 'display', marker: 'circle', round: true, heavy: 0.6 },
};
export const MANUAL_LAYOUTS = Object.keys(LAYOUT_DEFAULTS);

/**
 * The design language of a style, on top of its layout: how the cover and
 * chapter opener are composed, the running header / footer, section
 * headings and a decoration. A style's `motif` overrides these per key.
 */
const MOTIF_DEFAULTS = {
  editorial: { cover: 'slab', chapter: 'dark', header: 'rule', heading: 'rule', deco: 'none' },
  swiss: { cover: 'slab', chapter: 'giant', header: 'heavy', heading: 'heavy', deco: 'none' },
  blueprint: { cover: 'slab', chapter: 'dark', header: 'sheet', heading: 'sheet', deco: 'none' },
  soft: { cover: 'slab', chapter: 'disc', header: 'pill', heading: 'pill', deco: 'none' },
};
/** The values each motif key takes. */
export const MANUAL_MOTIFS = {
  cover: [
    'slab',
    'photo',
    'disc',
    'split',
    'frame',
    'giant',
    'grid',
    'memo',
    'arch',
    'cards',
    'poster',
  ],
  chapter: ['dark', 'giant', 'disc', 'split', 'centered', 'photo'],
  header: ['rule', 'heavy', 'pill', 'sheet', 'tabs', 'band', 'kicker', 'dots'],
  heading: ['rule', 'heavy', 'pill', 'sheet', 'kicker', 'number', 'double', 'tab'],
  marker: ['square', 'circle', 'outline', 'plain', 'ring', 'pill', 'tab'],
  deco: [
    'none',
    'rings',
    'crosshair',
    'corners',
    'seal',
    'timeline',
    'bars',
    'dots',
    'stars',
    'stripes',
    'confetti',
    'pixel',
    'shapes',
  ],
};

/** A style with every colour role filled in (derived from the main colours). */
function completeTheme(s) {
  const lay = LAYOUT_DEFAULTS[s.layout] || LAYOUT_DEFAULTS.editorial;
  const paper = s.paper || WHITE;
  const dark = luminance(paper) < 0.2;
  const onBandMuted = s.onBandMuted || mixColour(s.onBand, s.band, 0.35);
  return {
    ...lay,
    ...s,
    layout: LAYOUT_DEFAULTS[s.layout] ? s.layout : 'editorial',
    motif: { ...(MOTIF_DEFAULTS[s.layout] || MOTIF_DEFAULTS.editorial), ...s.motif },
    dark,
    // A white page needs no background rect.
    paper: paper.toLowerCase() === WHITE ? null : paper,
    onBandMuted,
    ghost: s.ghost || mixColour(s.band, s.onBand, 0.08),
    grid: s.grid || mixColour(s.band, s.onBand, 0.12),
    tint: s.tint || mixColour(paper, s.accent, dark ? 0.2 : 0.1),
    warm: s.warm || mixColour(paper, s.highlight, dark ? 0.22 : 0.12),
    zebra: s.zebra || mixColour(paper, s.ink, 0.05),
    headFill: s.layout === 'swiss' ? null : s.headFill || s.band,
    // Body text keeps the document font unless the style is a plain sans.
    font: s.font === 'sans' ? 'sans' : null,
    numFont: s.font || lay.numFont,
  };
}

/**
 * Every manual style, in the order the pickers show them: the four curated
 * styles, then one per example deck. { id, name, layout, source?, …colours }
 */
export const MANUAL_STYLE_LIST = [...BASE_STYLES, ...EXAMPLE_STYLES].map(completeTheme);
/** Style ids. */
export const MANUAL_STYLES = MANUAL_STYLE_LIST.map((s) => s.id);
export const DEFAULT_MANUAL_STYLE = 'editorial';
/** id → completed theme. */
export const MANUAL_THEMES = Object.fromEntries(MANUAL_STYLE_LIST.map((s) => [s.id, s]));
export const isManualStyle = (style) => Object.hasOwn(MANUAL_THEMES, style);

const FILL_ME = '・内容を記入します。\n・内容を記入します。\n・内容を記入します。';

/** Most rows the troubleshooting table (20 mm each) and the specs list (10 mm) hold. */
export const MAX_TROUBLE_ROWS = 9;
export const MAX_SPEC_ROWS = 14;
const SAMPLE_TROUBLE_ROWS = [
  ['起動しない', 'インストールが\n完了していない', 'インストールを\nやり直してください。'],
  [
    '画面が表示されない',
    'ウィンドウが\n最小化されている',
    'タスクバーのアイコンを\nクリックしてください。',
  ],
  ['保存できない', '保存先に書き込み\n権限がない', '別のフォルダーを\n指定してください。'],
  ['動作が遅い', '多くのアプリを\n同時に使用している', '不要なアプリを\n終了してください。'],
  ['印刷できない', 'プリンターが\n選択されていない', '「印刷」画面で\nプリンターを選択します。'],
];
const SAMPLE_SPECS = [
  ['OS', 'Windows 11 / 10（64 ビット版）'],
  ['CPU', 'x64 プロセッサー 2 GHz 以上'],
  ['メモリー', '8 GB 以上（16 GB 推奨）'],
  ['ディスク容量', '500 MB 以上の空き容量'],
  ['ディスプレイ', '1920 × 1080 以上'],
  ['ネットワーク', 'アップデート時にインターネット接続が必要'],
  ['対応言語', '日本語・英語・ベトナム語'],
];

/**
 * The manual page templates of one style: id → { group, structure?, title?, items }.
 * `content` fills data pages: { troubleshooting: [[symptom, cause, remedy]], specs: [[key, value]] }.
 */
function buildManualSet(style, content = {}) {
  const th = MANUAL_THEMES[style];
  // Page data a generated manual may supply (manual-master spec); the
  // templates show sample rows otherwise.
  const troubleRows = content.troubleshooting?.length
    ? content.troubleshooting.slice(0, MAX_TROUBLE_ROWS)
    : SAMPLE_TROUBLE_ROWS;
  const troubleEnd = 46 + 9 + troubleRows.length * 20;
  const specRows = content.specs?.length ? content.specs.slice(0, MAX_SPEC_ROWS) : SAMPLE_SPECS;
  const specEnd = 46 + specRows.length * 10;
  const swiss = th.layout === 'swiss',
    blueprint = th.layout === 'blueprint',
    soft = th.layout === 'soft',
    editorial = th.layout === 'editorial';

  // ── Primitives ──
  // White or near-black, whichever reads better on the fill.
  const onC = (fill) =>
    (luminance(fill) + 0.05) / (0.0109 + 0.05) > 1.05 / (luminance(fill) + 0.05)
      ? ON_CAUTION
      : WHITE;
  const t = (x, y, text, size, color = th.ink, extra = {}) => ({
    kind: 'text',
    x,
    y,
    text,
    fontSize: pt(size),
    color,
    ...(th.font ? { font: th.font } : {}),
    ...extra,
  });
  const num = (x, y, text, size, color) => t(x, y, text, size, color, { font: th.numFont });
  /**
   * A number centred on (cx, cy) mm. A text item is placed by its top-left
   * corner, so it is shifted by half its box: digit advance × digits wide,
   * one line (font size × the font's line height) tall. A {{variable}}
   * counts as one digit (chapter numbers).
   */
  const numIn = (cx, cy, text, size, color) => {
    const [advance, lineHeight] = DIGIT_METRICS[th.numFont] || DIGIT_METRICS.sans;
    const em = pt(size) / PX_MM;
    const digits = text.replace(/\{\{[^}]*\}\}/g, '0').length;
    return num(cx - (digits * advance * em) / 2, cy - (lineHeight * em) / 2, text, size, color);
  };
  const mono = (x, y, text, size, color) =>
    t(x, y, text, size, color, blueprint ? { font: 'mono' } : {});
  const bar = (x, y, w, h, fill, extra = {}) => ({ kind: 'rect', x, y, w, h, fill, ...extra });
  const box = (x, y, w, h, fill, { round = th.round, ...extra } = {}) => ({
    kind: 'rect',
    x,
    y,
    w,
    h,
    ...(fill ? { fill } : {}),
    ...(round ? { round: true } : {}),
    ...extra,
  });
  const outline = (x, y, w, h, stroke, extra = {}) =>
    box(x, y, w, h, null, { stroke, strokeWidth: 1, ...extra });
  const dot = (x, y, d, fill) => ({ kind: 'rect', x, y, w: d, h: d, fill, shape: 'ellipse' });
  const rule = (y, x = 20, w = 170, h = 0.3, fill = th.line) => bar(x, y, w, h, fill);

  // ── Page furniture ──
  const paper = th.paper ? [bar(0, 0, 210, 297, th.paper, { locked: true })] : [];
  /** Blueprint drafting grid over an area (thin locked lines every 10 mm). */
  const grid = (x0, y0, w, h) => {
    const out = [];
    for (let x = x0 + 10; x < x0 + w - 0.5; x += 10)
      out.push(bar(x, y0, 0.2, h, th.grid, { locked: true }));
    for (let y = y0 + 10; y < y0 + h - 0.5; y += 10)
      out.push(bar(x0, y, w, 0.2, th.grid, { locked: true }));
    return out;
  };
  /** A dark slab across the page (the white Swiss style draws none). */
  const slab = (y, h) => {
    if (swiss) return [];
    if (soft) return [box(14, y + (y ? 0 : 14), 182, h - (y ? 0 : 14), th.band)];
    return [bar(0, y, 210, h, th.band, { locked: true }), ...(blueprint ? grid(0, y, 210, h) : [])];
  };
  const on = swiss ? th.ink : th.onBand;
  const onMuted = swiss ? th.muted : th.onBandMuted;
  const mark = soft || blueprint ? th.highlight : th.accent;
  /** The short accent bar under titles. */
  const dash = (x, y, color = mark) =>
    soft ? box(x, y, 20, 2.4, color) : bar(x, y, 17, 1.2, color);

  const M = th.motif;
  /** An outlined circle. */
  const ring = (x, y, d, stroke, strokeWidth = 1) => ({
    kind: 'rect',
    x,
    y,
    w: d,
    h: d,
    shape: 'ellipse',
    stroke,
    strokeWidth,
  });
  const PAGE_OF = '{{page.current}} / {{page.total}}';
  const HEADERS = {
    heavy: () => [
      bar(20, 8, 170, th.heavy, th.ink),
      t(20, 11, '{{document.title}}', 8, th.ink),
      t(150, 11, '{{chapter.title}}', 8, th.muted),
    ],
    pill: () => [
      box(20, 6.5, 170, 9, th.tint, { round: true }),
      t(25, 8.4, '{{document.title}}', 8, th.accent),
      t(150, 8.4, '{{chapter.title}}', 8, th.ink2),
    ],
    sheet: () => [
      t(20, 9, '{{document.title}}', 8, th.muted),
      mono(150, 9, 'SHEET {{page.current}}', 8, th.muted),
      rule(15, 20, 170, 0.4, th.accent),
      bar(20, 13.4, 0.4, 3, th.accent),
      bar(189.6, 13.4, 0.4, 3, th.accent),
    ],
    rule: () => [
      t(20, 9, '{{document.title}}', 8, th.muted),
      t(150, 9, '{{chapter.title}}', 8, th.muted),
      rule(15),
      bar(20, 14.75, 14, 0.8, th.accent),
    ],
    // A tab row: the document title is the active tab.
    tabs: () => [
      t(20, 8, '{{document.title}}', 8, th.ink),
      t(150, 8, '{{chapter.title}}', 8, th.muted),
      rule(15),
      bar(20, 14, 34, 1.2, th.accent),
    ],
    // A coloured strip across the top of the page.
    band: () => [
      bar(0, 0, 210, 13, th.band, { locked: true }),
      t(20, 4, '{{document.title}}', 8, th.onBand),
      t(150, 4, '{{chapter.title}}', 8, th.onBandMuted),
    ],
    // An accent dash and the chapter as a kicker.
    kicker: () => [
      bar(20, 9.6, 8, 1.4, th.accent),
      t(31, 8, '{{chapter.title}}', 8, th.accent),
      t(150, 8, '{{document.title}}', 8, th.muted),
    ],
    dots: () => [
      dot(20, 9, 3, th.accent),
      dot(25, 9, 3, th.highlight),
      dot(30, 9, 3, th.line),
      t(37, 8.4, '{{document.title}}', 8, th.muted),
      t(150, 8.4, '{{chapter.title}}', 8, th.muted),
    ],
  };
  const FOOTERS = {
    heavy: () => [
      rule(279, 20, 170, 0.3, th.ink),
      t(20, 282, '{{document.title}}', 8, th.muted),
      num(180, 281.5, '{{page.current}}', 14, th.ink),
    ],
    pill: () => [
      box(92, 280, 26, 8, th.tint, { round: true }),
      t(102.5, 281.4, '{{page.current}}', 9, th.accent),
    ],
    sheet: () => [
      t(20, 281.5, '{{document.title}}', 8, th.muted),
      outline(130, 279, 60, 9, th.ink2),
      bar(160, 279, 0.3, 9, th.ink2),
      mono(133, 281.2, '{{document.code|MN-0001}}', 8, th.ink2),
      mono(163, 281.2, PAGE_OF, 8, th.ink),
    ],
    rule: () => [
      rule(279),
      t(20, 282.5, '{{document.title}}', 8, th.muted),
      bar(174, 284.4, 5, 0.8, th.accent),
      num(181, 282, '{{page.current}}', 9, th.ink),
    ],
    tabs: () => [
      rule(279),
      t(20, 282.5, '{{document.title}}', 8, th.muted),
      mono(168, 282.5, PAGE_OF, 8, th.ink),
    ],
    band: () => [
      bar(0, 286, 210, 11, th.band, { locked: true }),
      t(20, 289, '{{document.title}}', 8, th.onBandMuted),
      num(181, 288.6, '{{page.current}}', 9, th.onBand),
    ],
    kicker: () => [
      t(20, 282.5, '{{document.title}}', 8, th.muted),
      num(170, 281, '{{page.current}}', 12, th.ink),
      bar(170, 287.5, 8, 1, th.accent),
    ],
    dots: () => [
      dot(20, 283.4, 2.4, th.accent),
      t(25, 282.5, '{{document.title}}', 8, th.muted),
      num(181, 282, '{{page.current}}', 9, th.accent),
    ],
  };
  const header = (HEADERS[M.header] || HEADERS.rule)();
  const footer = (FOOTERS[M.header] || FOOTERS.rule)();
  /** The page number on pages without the running footer. */
  const folio = (color) => mono(100, 283, '— {{page.current}} —', 9, color);
  /** A plain content page: paper, running header, items, footer. */
  const sheet = (...items) => [...paper, ...header, ...items, ...footer];

  // ── Text blocks ──
  const title = (text) =>
    swiss ? t(20, 21, text, 22, th.ink) : t(20, 22, text, 20, soft ? th.accent : th.ink);
  const lead = (text, y = 36) => t(20, y, text, 10, th.ink2);
  const HEADINGS = {
    heavy: (y, text) => [t(20, y, text, 12, th.ink), bar(20, y + 7, 170, 0.8, th.ink)],
    pill: (y, text) => [
      box(20, y - 1.5, 170, 9, th.tint, { round: true }),
      t(24, y, text, 12, th.accent),
    ],
    sheet: (y, text) => [
      t(20, y, text, 12, th.accent),
      rule(y + 7, 20, 170, 0.4, th.accent),
      bar(20, y + 6.6, 12, 1.2, th.highlight),
    ],
    rule: (y, text) => [
      bar(20, y + 0.6, 1.2, 5, th.accent),
      t(24, y, text, 12, th.ink),
      rule(y + 7),
    ],
    // A short accent underline under the words.
    kicker: (y, text) => [t(20, y, text, 12, th.ink), bar(20, y + 7, 14, 1.4, th.accent)],
    // A filled square before the words, hairline under.
    number: (y, text) => [
      bar(20, y + 0.2, 6, 6, th.accent),
      t(29, y, text, 12, th.ink),
      rule(y + 7.5),
    ],
    // Engraved double rule.
    double: (y, text) => [
      t(20, y, text, 12, th.ink),
      rule(y + 7, 20, 170, 0.6, th.accent),
      rule(y + 8.4, 20, 170, 0.25, th.accent),
    ],
    // A tinted bar with an accent edge.
    tab: (y, text) => [
      bar(20, y - 1.5, 2.4, 9, th.accent),
      bar(22.4, y - 1.5, 167.6, 9, th.tint),
      t(26, y, text, 12, th.ink),
    ],
  };
  const heading = HEADINGS[M.heading] || HEADINGS.rule;
  /** A coloured label chip with its word centred inside (重要, 警告, …). */
  const chip = (x, y, text, fill, { w = 22, color = onC(fill), size = 10 } = {}) => [
    box(x, y, w, 7.5, fill),
    // Full-width words, 1 em a character; one line of the text font (Liberation
    // Sans 1.15, the document font Nunito 1.35) centred in the 7.5 mm chip.
    t(
      x + (w - (text.length * pt(size)) / PX_MM) / 2,
      y + (7.5 - ((th.font === 'sans' ? 1.15 : 1.35) * pt(size)) / PX_MM) / 2,
      text,
      size,
      color,
    ),
  ];
  /** A note / callout box: outline, coloured title strip, body text. */
  const callout = (y, h, label, fill, body, { labelColor = onC(fill) } = {}) => [
    outline(20, y, 170, h, fill),
    box(20, y, 170, 8, fill),
    t(24, y + 1.6, label, 11, labelColor),
    t(24, y + 12, body, 10, th.ink),
  ];
  /** A tinted note box with a small label. */
  const note = (y, h, label, body, { fill = th.tint, labelColor = th.accent } = {}) => [
    box(20, y, 170, h, fill),
    t(24, y + 3, label, 9, labelColor),
    t(24, y + 9, body, 9, th.ink),
  ];
  /**
   * A table: head row (filled, or a heavy rule in Swiss), zebra body rows,
   * hairlines. cols = [[label, widthMm]], rows = arrays of cell text.
   */
  const table = (y, cols, rows, { rowH = 10, size = 10 } = {}) => {
    const out = th.headFill
      ? [box(20, y, 170, 9, th.headFill)]
      : [bar(20, y + 8.2, 170, th.heavy * 0.6, th.ink)];
    let x = 20;
    for (const [label, w] of cols) {
      out.push(t(x + 3, y + 1.8, label, 10, th.headFill ? th.onBand : th.ink));
      x += w;
    }
    rows.forEach((cells, r) => {
      const top = y + 9 + r * rowH;
      if (r % 2) out.push(bar(20, top, 170, rowH, th.zebra));
      let cx = 20;
      cells.forEach((cell, c) => {
        if (cell) out.push(t(cx + 3, top + 2.5, cell, size, th.ink));
        cx += cols[c][1];
      });
      out.push(rule(top + rowH));
    });
    return out;
  };
  /** Key / value rows (仕様): tinted key column, hairlines. */
  const keyValues = (y, pairs, { keyW = 45, rowH = 10 } = {}) =>
    pairs.flatMap(([key, value], i) => {
      const top = y + i * rowH;
      return [
        bar(20, top, keyW, rowH, soft ? th.tint : th.zebra),
        t(23, top + 2.8, key, 10, th.ink2),
        t(20 + keyW + 5, top + 2.8, value, 10, th.ink),
        rule(top + rowH),
      ];
    });
  /** A step number mark of size s mm (square, circle, outline or a plain big number). */
  const stepMark = (x, y, s, n, size) => {
    const one = String(n),
      two = one.padStart(2, '0');
    // The number centred in the mark (w × h mm at x, y).
    const inside = (text, sz, color, w = s, h = s, top = y) =>
      numIn(x + w / 2, top + h / 2, text, sz, color);
    switch (th.marker) {
      case 'plain':
        return [num(x - 0.5, y - 1.2, two, size * 1.3, th.accent)];
      case 'outline':
        return [outline(x, y, s, s, th.accent), inside(one, size, th.accent)];
      case 'circle':
        return [dot(x, y, s, th.highlight), inside(one, size, onC(th.highlight))];
      case 'ring':
        return [ring(x, y, s, th.accent, 1.2), inside(one, size, th.accent)];
      case 'pill':
        return [
          box(x, y + s * 0.15, s * 1.3, s * 0.7, th.accent, { round: true }),
          inside(two, size * 0.75, onC(th.accent), s * 1.3, s * 0.7, y + s * 0.15),
        ];
      case 'tab':
        return [bar(x, y, 1.2, s, th.accent), num(x + 2.4, y - 0.4, two, size, th.accent)];
      default:
        return [bar(x, y, s, s, th.accent), inside(one, size, onC(th.accent))];
    }
  };
  /** Version / date / publisher under a cover. */
  const coverMeta = (y, labelColor, valueColor, x0 = 20) =>
    [
      ['バージョン', '{{document.version|1.0}}'],
      ['発行日', '{{document.releaseDate}}'],
      ['発行元', '{{document.company}}'],
    ].flatMap(([label, value], i) => [
      t(x0 + i * 58, y, label, 8, labelColor),
      t(x0 + i * 58, y + 5, value, 10, valueColor),
    ]);

  // ── Decorations (top-right corner unless they frame the page) ──
  const DECOS = {
    none: () => [],
    rings: () => [
      ring(150, 16, 40, th.accent),
      ring(156, 22, 28, th.accent),
      ring(162, 28, 16, th.accent),
    ],
    crosshair: () => [
      ring(150, 18, 36, th.accent),
      bar(167.8, 12, 0.4, 48, th.accent),
      bar(144, 35.8, 48, 0.4, th.accent),
      dot(166, 34, 4, th.accent),
    ],
    corners: () =>
      [
        [8, 8, 1, 1],
        [202, 8, -1, 1],
        [8, 289, 1, -1],
        [202, 289, -1, -1],
      ].flatMap(([x, y, sx, sy]) => [
        bar(sx > 0 ? x : x - 12, sy > 0 ? y : y - 0.8, 12, 0.8, th.accent),
        bar(sx > 0 ? x : x - 0.8, sy > 0 ? y : y - 12, 0.8, 12, th.accent),
      ]),
    seal: () => [
      box(164, 24, 20, 24, th.accent, { round: false }),
      t(170.6, 26.4, '取\n説', 14, onC(th.accent)),
    ],
    timeline: () => [
      bar(20, 292.3, 170, 0.4, th.accent),
      ...[20, 62.5, 105, 147.5, 190].map((x, i) =>
        dot(x - 1.6, 290.9, 3.2, i ? th.accent : th.highlight),
      ),
    ],
    bars: () => [
      bar(160, 18, 30, 3, th.accent),
      bar(160, 23, 22, 3, th.highlight),
      bar(160, 28, 13, 3, th.line),
    ],
    dots: () =>
      Array.from({ length: 12 }, (_, i) =>
        dot(166 + (i % 4) * 6, 16 + Math.floor(i / 4) * 6, 2.2, th.accent),
      ),
    stars: () =>
      [
        [150, 18, 2.4],
        [176, 14, 1.4],
        [186, 30, 2],
        [162, 34, 1.2],
        [192, 46, 1.6],
        [140, 40, 1],
        [172, 50, 1.2],
      ].map(([x, y, d], i) => dot(x, y, d, i % 2 ? th.highlight : th.accent)),
    stripes: () => [
      bar(0, 0, 210, 3, th.accent, { locked: true }),
      bar(0, 4.4, 210, 1.2, th.highlight, { locked: true }),
      bar(0, 7, 210, 0.5, th.accent, { locked: true }),
    ],
    confetti: () => [
      dot(176, 14, 10, th.highlight),
      box(156, 30, 8, 8, th.accent, { round: false }),
      ring(186, 34, 9, th.accent, 1.4),
      bar(150, 16, 14, 2, th.ink),
      dot(10, 270, 6, th.accent),
      ring(16, 280, 8, th.highlight, 1.4),
    ],
    pixel: () =>
      [
        [182, 12],
        [190, 12],
        [190, 20],
        [174, 20],
        [182, 28],
        [190, 28],
      ].map(([x, y], i) => bar(x, y, 8, 8, i % 3 === 1 ? th.highlight : th.accent)),
    shapes: () => [
      dot(150, 16, 18, th.accent),
      bar(172, 16, 18, 18, th.ink),
      bar(150, 38, 40, 4, th.highlight),
    ],
  };
  const deco = (DECOS[M.deco] || DECOS.none)();
  const COMPANY = '{{document.company|InkDesk}}',
    TITLE = '{{document.title|操作マニュアル}}',
    SUB = '{{document.subtitle}}',
    SOFT = '{{software.name}}',
    EN = '{{document.titleEn|OPERATION MANUAL}}',
    COPY = '© {{document.company}} All rights reserved.',
    VER = 'Ver. {{document.version|1.0}}　|　{{document.releaseDate}}';
  const ghostOf = (c) => mixColour(th.paper || WHITE, c, 0.16);

  // ── Covers ──
  const coverSlab = [
    ...paper,
    // Blueprint: the whole cover is a drafting sheet.
    ...slab(0, blueprint ? 297 : 150),
    ...(swiss ? [dot(120, 20, 66, th.accent), bar(20, 92, 170, th.heavy, th.ink)] : []),
    ...(editorial ? [num(14, 26, 'MANUAL', 96, th.ghost)] : []),
    ...(blueprint ? [outline(10, 10, 190, 277, th.onBandMuted)] : []),
    t(soft ? 26 : 20, soft ? 26 : 17, '{{document.company|InkDesk}}', 12, on),
    t(soft ? 26 : 20, 98, '{{software.name}}', 13, onMuted),
    t(soft ? 26 : 20, 106, '{{document.title|操作マニュアル}}', 34, on),
    dash(soft ? 26 : 20, 130),
    t(20, 162, '{{document.subtitle}}', 18, blueprint ? th.onBand : th.ink2),
    ...(soft
      ? [box(20, 236, 170, 24, th.tint)]
      : [
          bar(
            20,
            238,
            170,
            swiss ? th.heavy : 0.3,
            swiss ? th.ink : blueprint ? th.onBandMuted : th.line,
          ),
        ]),
    ...coverMeta(
      soft ? 240 : 242,
      blueprint ? th.onBandMuted : th.muted,
      blueprint ? th.onBand : th.ink,
    ),
    t(
      20,
      268,
      '© {{document.company}} All rights reserved.',
      8,
      blueprint ? th.onBandMuted : th.muted,
    ),
  ];

  const COVERS = {
    slab: () => coverSlab,
    // A full-bleed picture, title on a band across the bottom.
    photo: () => [
      ...paper,
      { kind: 'placeholder', x: 0, y: 0, w: 210, h: 196, label: 'image' },
      bar(0, 196, 210, 101, th.band, { locked: true }),
      bar(20, 208, 26, 1.6, mark),
      mono(20, 213, EN, 9, th.onBandMuted),
      t(20, 220, SOFT, 13, th.onBandMuted),
      t(20, 229, TITLE, 32, th.onBand),
      t(20, 250, SUB, 13, th.onBand),
      rule(266, 20, 170, 0.3, th.onBandMuted),
      mono(20, 271, VER, 9, th.onBandMuted),
      t(20, 281, COMPANY, 10, th.onBand),
    ],
    // A large disc, the title under it.
    disc: () => [
      ...paper,
      dot(74, 16, 124, th.accent),
      t(20, 20, COMPANY, 11, th.ink),
      rule(150, 20, 170, 0.4, th.ink),
      mono(20, 156, EN, 9, th.accent),
      t(20, 163, SOFT, 13, th.muted),
      t(20, 172, TITLE, 34, th.ink),
      t(20, 196, SUB, 14, th.ink2),
      num(20, 214, 'Ver. {{document.version|1.0}}', 30, th.accent),
      rule(244, 20, 170, 0.3, th.line),
      ...coverMeta(250, th.muted, th.ink),
      t(20, 272, COPY, 8, th.muted),
    ],
    // A coloured column on the left, title and picture on the right.
    split: () => [
      ...paper,
      bar(0, 0, 80, 297, th.band, { locked: true }),
      t(12, 20, COMPANY, 11, th.onBand),
      bar(12, 40, 20, 1.4, mark),
      mono(12, 46, EN, 9, th.onBandMuted),
      mono(12, 258, 'Ver. {{document.version|1.0}}\n{{document.releaseDate}}', 9, th.onBandMuted),
      t(12, 278, COPY, 7, th.onBandMuted),
      t(92, 50, SOFT, 12, th.muted),
      t(92, 59, TITLE, 26, th.ink),
      dash(92, 80),
      t(92, 86, SUB, 13, th.ink2),
      { kind: 'placeholder', x: 92, y: 120, w: 98, h: 110, label: 'image' },
    ],
    // A double frame round the page, picture and title inside.
    frame: () => [
      ...paper,
      outline(12, 12, 186, 273, th.accent, { strokeWidth: 1.6, round: false }),
      outline(16, 16, 178, 265, th.accent, { strokeWidth: 0.5, round: false }),
      t(26, 26, COMPANY, 11, th.muted),
      { kind: 'placeholder', x: 26, y: 40, w: 158, h: 108, label: 'image' },
      rule(160, 26, 158, 0.6, th.accent),
      rule(161.6, 26, 158, 0.25, th.accent),
      mono(26, 168, EN, 9, th.accent),
      t(26, 175, SOFT, 13, th.muted),
      t(26, 184, TITLE, 32, th.ink),
      t(26, 205, SUB, 14, th.ink2),
      rule(240, 26, 158, 0.3, th.line),
      ...coverMeta(246, th.muted, th.ink, 26),
      t(26, 268, COPY, 8, th.muted),
    ],
    // A giant numeral and a vertical accent rule.
    giant: () => [
      ...paper,
      num(12, 10, '01', 230, ghostOf(th.accent)),
      t(140, 20, COMPANY, 11, th.ink),
      bar(20, 120, 1.6, 66, th.accent),
      t(28, 121, SOFT, 13, th.muted),
      t(28, 131, TITLE, 34, th.ink),
      t(28, 155, SUB, 14, th.ink2),
      mono(28, 175, EN, 9, th.accent),
      rule(244, 20, 170, 0.3, th.line),
      ...coverMeta(250, th.muted, th.ink),
      t(20, 272, COPY, 8, th.muted),
    ],
    // A drafting sheet: grid, tag, framed picture and a title block.
    grid: () => [
      bar(0, 0, 210, 297, th.band, { locked: true }),
      ...grid(0, 0, 210, 297),
      box(20, 20, 44, 8, mark, { round: false }),
      mono(23, 21.6, '{{document.code|MN-0001}}', 9, onC(mark)),
      mono(150, 21.6, 'REV {{document.version|1.0}}', 9, th.onBandMuted),
      outline(20, 40, 170, 126, th.onBandMuted, { round: false }),
      { kind: 'placeholder', x: 24, y: 44, w: 162, h: 118, label: 'image' },
      mono(20, 178, EN, 9, mark),
      t(20, 185, SOFT, 13, th.onBandMuted),
      t(20, 194, TITLE, 32, th.onBand),
      t(20, 215, SUB, 13, th.onBand),
      outline(20, 248, 170, 26, th.onBandMuted, { round: false }),
      bar(76, 248, 0.3, 26, th.onBandMuted),
      bar(134, 248, 0.3, 26, th.onBandMuted),
      ...[
        ['COMPANY', '{{document.company}}'],
        ['DATE', '{{document.releaseDate}}'],
        ['VERSION', '{{document.version|1.0}}'],
      ].flatMap(([label, value], i) => [
        mono(23 + [0, 56, 114][i], 251, label, 7, th.onBandMuted),
        t(23 + [0, 56, 114][i], 259, value, 10, th.onBand),
      ]),
    ],
    // A document memo: reference line, title, key facts, a summary box.
    memo: () => [
      ...paper,
      bar(20, 20, 170, 1.2, th.ink),
      mono(20, 24, '{{document.code|MN-0001}}', 9, th.muted),
      mono(140, 24, '{{document.releaseDate}}', 9, th.muted),
      t(20, 56, SOFT, 13, th.accent),
      t(20, 66, TITLE, 30, th.ink),
      t(20, 86, SUB, 14, th.ink2),
      rule(104, 20, 170, 0.6, th.ink),
      ...[
        ['発行元', COMPANY],
        ['対象', '{{software.name}}'],
        ['版', '{{document.version|1.0}}'],
        ['発行日', '{{document.releaseDate}}'],
      ].flatMap(([label, value], i) => [
        t(20, 108 + i * 10, label, 9, th.muted),
        t(60, 108 + i * 10, value, 10, th.ink),
        rule(114 + i * 10 + 0.5),
      ]),
      box(20, 160, 170, 50, th.tint, { round: false }),
      bar(20, 160, 1.6, 50, th.accent),
      t(26, 165, '本書について', 9, th.accent),
      t(26, 173, '本書では、{{software.name|アプリ}} の操作方法を説明します。', 10, th.ink),
      rule(266, 20, 170, 0.3, th.line),
      t(20, 271, COPY, 8, th.muted),
    ],
    // An arch-shaped picture window.
    arch: () => [
      ...paper,
      t(20, 14, COMPANY, 11, th.ink),
      dot(45, 30, 120, th.band),
      bar(45, 90, 120, 106, th.band),
      { kind: 'placeholder', x: 57, y: 60, w: 96, h: 126, label: 'image' },
      mono(20, 206, EN, 9, th.accent),
      t(20, 213, SOFT, 13, th.muted),
      t(20, 222, TITLE, 30, th.ink),
      t(20, 242, SUB, 13, th.ink2),
      rule(256, 20, 170, 0.3, th.line),
      ...coverMeta(260, th.muted, th.ink),
      t(20, 282, COPY, 8, th.muted),
    ],
    // Title on top, four cards below.
    cards: () => [
      ...paper,
      t(20, 18, COMPANY, 11, th.ink),
      mono(20, 38, EN, 9, th.accent),
      t(20, 45, SOFT, 13, th.muted),
      t(20, 54, TITLE, 32, th.ink),
      t(20, 75, SUB, 14, th.ink2),
      ...[0, 1, 2, 3].flatMap((i) => {
        const x = 20 + (i % 2) * 87,
          y = 98 + Math.floor(i / 2) * 72;
        const fill = i === 0 || i === 3 ? th.tint : th.warm;
        return [
          box(x, y, 83, 66, fill, { round: true }),
          dot(x + 6, y + 6, 10, i === 0 || i === 3 ? th.accent : th.highlight),
          { kind: 'placeholder', x: x + 6, y: y + 20, w: 71, h: 40, label: 'image' },
        ];
      }),
      ...coverMeta(250, th.muted, th.ink),
      t(20, 272, COPY, 8, th.muted),
    ],
    // A poster: a big block with the title, a heavy rule, boxed facts.
    poster: () => [
      ...paper,
      bar(14, 14, 182, 172, th.band),
      mono(22, 22, EN, 10, th.onBandMuted),
      t(22, 112, SOFT, 13, th.onBandMuted),
      t(22, 122, TITLE, 40, th.onBand),
      bar(14, 192, 182, 3, th.accent),
      t(14, 202, SUB, 16, th.ink),
      ...[0, 1, 2].map((i) =>
        outline(14 + i * 61, 236, 59, 26, th.ink, { strokeWidth: 1.2, round: false }),
      ),
      ...coverMeta(241, th.muted, th.ink, 18),
      t(14, 274, COMPANY, 11, th.ink),
    ],
  };
  const jpCover = [...(COVERS[M.cover] || COVERS.slab)(), ...deco];

  const jpCoverBand = [
    ...paper,
    t(20, 18, '{{document.company|InkDesk}}', 12, th.ink),
    mono(150, 18, '{{document.code|MN-0001}}', 9, th.muted),
    { kind: 'placeholder', x: 20, y: 36, w: 170, h: 128, label: 'image' },
    ...(swiss
      ? [bar(20, 176, 170, th.heavy, th.ink), dot(168, 186, 22, th.accent)]
      : soft
        ? [box(14, 176, 182, 94, th.band)]
        : [bar(0, 176, 210, 94, th.band), ...(blueprint ? grid(0, 176, 210, 94) : [])]),
    dash(soft ? 26 : 20, 188),
    t(soft ? 26 : 20, 194, '{{software.name}}', 13, onMuted),
    t(soft ? 26 : 20, 203, '{{document.title|操作マニュアル}}', 32, on),
    t(soft ? 26 : 20, 224, '{{document.subtitle}}', 14, on),
    mono(
      soft ? 26 : 20,
      252,
      'Ver. {{document.version|1.0}}　|　{{document.releaseDate}}',
      10,
      onMuted,
    ),
    t(20, 280, '© {{document.company}} All rights reserved.', 8, th.muted),
  ];

  const jpCoverMinimal = [
    ...paper,
    ...(swiss ? [dot(160, 30, 30, th.accent)] : []),
    ...(blueprint ? grid(0, 0, 210, 40).map((it) => ({ ...it, fill: th.line })) : []),
    soft
      ? box(20, 60, 2.4, 56, th.highlight, { round: false })
      : bar(20, 60, swiss ? 2.4 : 1.2, 56, swiss ? th.ink : th.accent),
    t(27, 61, '{{software.name}}', 12, th.muted),
    t(27, 71, '{{document.title|操作マニュアル}}', 30, th.ink),
    t(27, 91, '{{document.subtitle}}', 14, th.ink2),
    mono(27, 104, '{{document.titleEn|Operation Manual}}', 11, soft ? th.accent : th.muted),
    { kind: 'placeholder', x: 45, y: 136, w: 120, h: 90, label: 'image' },
    rule(250, 20, 170, swiss ? th.heavy : 0.3, swiss ? th.ink : th.line),
    t(20, 256, '{{document.company}}', 11, th.ink),
    mono(140, 256, 'Ver. {{document.version|1.0}}\n{{document.releaseDate}}', 9, th.muted),
    soft
      ? box(14, 284, 182, 6, th.band)
      : bar(0, 293.5, 210, 3.5, swiss ? th.ink : blueprint ? th.band : th.accent),
  ];

  // ── Chapter opener ──
  const chapterIntro = (x, y, label, body) => [
    t(x, y, 'この章では、次の内容について説明します。', 10, label),
    t(x, y + 10, '・項目 1\n・項目 2\n・項目 3', 11, body),
  ];
  const CHAPTERS = {
    giant: () => [
      ...paper,
      num(14, 36, '{{chapter.number}}', 160, th.ink),
      ...(M.deco === 'none' ? [dot(150, 44, 34, th.accent)] : []),
      bar(20, 150, 170, th.heavy, th.ink),
      t(20, 156, 'CHAPTER {{chapter.number}}', 10, th.accent),
      t(20, 164, '{{chapter.title}}', 28, th.ink),
      ...chapterIntro(20, 188, th.ink2, th.ink),
      ...footer,
    ],
    disc: () => [
      ...paper,
      box(14, 14, 182, 140, th.band, { round: th.round }),
      dot(26, 30, 36, th.highlight),
      numIn(44, 48, '{{chapter.number}}', 48, onC(th.highlight)),
      t(26, 84, '第{{chapter.number}}章', 12, th.onBandMuted),
      t(26, 92, '{{chapter.title}}', 28, th.onBand),
      dash(26, 116),
      ...chapterIntro(20, 172, th.ink2, th.ink),
      ...footer,
    ],
    // A full dark page (the blueprint layout adds its grid and frame).
    dark: () => [
      bar(0, 0, 210, 297, th.band, { locked: true }),
      ...(blueprint ? [...grid(0, 0, 210, 297), outline(10, 10, 190, 277, th.onBandMuted)] : []),
      num(14, 30, '{{chapter.number}}', 200, blueprint ? th.onBandMuted : th.ghost),
      mono(20, 142, blueprint ? 'SECTION' : 'CHAPTER', 10, mark),
      t(20, 150, '第{{chapter.number}}章', 12, th.onBandMuted),
      t(20, 158, '{{chapter.title}}', 28, th.onBand),
      dash(20, 180),
      ...chapterIntro(20, 188, th.onBandMuted, th.onBand),
      folio(th.onBandMuted),
    ],
    // A coloured column with the number, the title on the right.
    split: () => [
      ...paper,
      bar(0, 0, 80, 297, th.band, { locked: true }),
      mono(12, 24, 'CHAPTER', 10, th.onBandMuted),
      num(10, 32, '{{chapter.number}}', 110, th.onBand),
      bar(12, 80, 20, 1.4, mark),
      t(92, 60, '第{{chapter.number}}章', 12, th.muted),
      t(92, 68, '{{chapter.title}}', 24, th.ink),
      dash(92, 88),
      ...chapterIntro(92, 98, th.ink2, th.ink),
      mono(130, 283, '— {{page.current}} —', 9, th.muted),
    ],
    // The number in a ring under a frame.
    centered: () => [
      ...paper,
      outline(14, 14, 182, 269, th.accent, { strokeWidth: 0.6, round: false }),
      ring(80, 50, 50, th.accent, 1.2),
      numIn(105, 75, '{{chapter.number}}', 60, th.accent),
      rule(114, 75, 60, 0.5, th.accent),
      t(36, 128, '第{{chapter.number}}章', 12, th.muted),
      t(36, 136, '{{chapter.title}}', 28, th.ink),
      ...chapterIntro(36, 170, th.ink2, th.ink),
      folio(th.muted),
    ],
    // A picture across the top, the number over its edge.
    photo: () => [
      ...paper,
      { kind: 'placeholder', x: 0, y: 0, w: 210, h: 140, label: 'image' },
      bar(0, 140, 210, 2, th.accent, { locked: true }),
      num(20, 150, '{{chapter.number}}', 72, th.accent),
      t(58, 156, '第{{chapter.number}}章', 12, th.muted),
      t(58, 164, '{{chapter.title}}', 26, th.ink),
      rule(196),
      ...chapterIntro(20, 204, th.ink2, th.ink),
      ...footer,
    ],
  };
  const jpChapter = [
    ...(CHAPTERS[M.chapter] || CHAPTERS.dark)(),
    ...(M.chapter === 'photo' ? [] : deco),
  ];

  // ── Quick start: a title band and three big numbered steps ──
  const jpQuickStart = [
    ...paper,
    ...(swiss
      ? [dot(170, 12, 20, th.accent), bar(20, 48, 170, th.heavy, th.ink)]
      : soft
        ? [box(14, 8, 182, 46, th.band)]
        : [
            bar(0, 0, 210, 52, th.band, { locked: true }),
            ...(blueprint ? grid(0, 0, 210, 52) : []),
          ]),
    mono(soft ? 26 : 20, 14, 'QUICK START', 10, swiss ? th.accent : onMuted),
    t(soft ? 26 : 20, 21, 'クイックスタート', 26, on),
    t(soft ? 26 : 20, 38, '3 ステップで {{software.name|アプリ}} を使い始めましょう。', 11, on),
    ...['インストールする', '起動してサインインする', '最初の操作を行う'].flatMap((name, i) => {
      const y = 62 + i * 70;
      return [
        ...stepMark(20, y, 14, i + 1, 22),
        mono(40, y, `STEP ${i + 1}`, 9, mark),
        t(40, y + 5, name, 16, th.ink),
        t(40, y + 14, '説明を記入します。', 10, th.ink2),
        { kind: 'placeholder', x: 40, y: y + 22, w: 150, h: 40, label: 'screenshot' },
      ];
    }),
    ...footer,
  ];

  // ── Back cover ──
  const jpBackCover = [
    ...paper,
    t(20, 40, 'お問い合わせ', 14, soft ? th.accent : th.ink),
    dash(20, 50),
    t(20, 56, '{{document.company|InkDesk}}　サポート窓口', 11, th.ink),
    t(
      20,
      64,
      'Web：{{support.url|https://example.com/support}}\nメール：{{support.email|support@example.com}}\n受付時間：{{support.hours|平日 9:00〜17:00（土日祝・年末年始を除く）}}',
      10,
      th.ink2,
    ),
    rule(196),
    t(
      20,
      202,
      '・本書の内容の一部または全部を無断で転載することは禁止されています。\n・本書の内容は、将来予告なく変更することがあります。\n・記載されている会社名、製品名は各社の商標または登録商標です。',
      9,
      th.muted,
    ),
    ...(swiss
      ? [bar(20, 250, 170, th.heavy, th.ink), dot(170, 258, 20, th.accent)]
      : soft
        ? [box(14, 248, 182, 42, th.band)]
        : [
            bar(0, 250, 210, 47, th.band, { locked: true }),
            ...(blueprint ? grid(0, 250, 210, 47) : []),
          ]),
    t(soft ? 26 : 20, 260, '{{document.company|InkDesk}}', 14, on),
    mono(
      soft ? 26 : 20,
      270,
      '{{document.title}}　{{document.code|MN-0001}}　Ver. {{document.version|1.0}}',
      9,
      onMuted,
    ),
    t(soft ? 26 : 20, 280, '© {{document.company}} All rights reserved.', 8, onMuted),
  ];

  const page = (items, extra = {}) => ({ group: 'manual', ...extra, items });
  return {
    jpCover: page(jpCover),
    jpToc: page(
      sheet(
        title('目次'),
        t(20, 40, '{{toc}}', 12, th.ink),
        t(20, 262, '画面上の番号は手順の番号に対応しています。', 9, th.muted),
      ),
    ),
    // Keep the titles above 40 mm: legacy manuals add their content below.
    jpContent: page(
      sheet(
        num(20, 21, '{{chapter.number}}', 20, th.accent),
        t(32, 22, '{{chapter.title}}', 16, th.ink),
        t(20, 34, '{{section.title}}', 14, soft ? th.accent : th.ink2),
        { kind: 'placeholder', x: 20, y: 46, w: 170, h: 100, label: 'screenshot' },
        t(20, 152, '{{steps}}', 11, th.ink),
      ),
      { structure: 'section', title: 'ページタイトル' },
    ),
    jpSupport: page(
      sheet(
        title('サポート・商標・免責事項'),
        t(20, 40, 'お問い合わせ先、商標、免責事項を記載します。', 11, th.ink),
      ),
    ),
    // 表紙（帯）: product image on top, a band with the title.
    jpCoverBand: page([...jpCoverBand, ...deco]),
    // 表紙（ミニマル）: white space, a vertical accent line, centred image.
    jpCoverMinimal: page([...jpCoverMinimal, ...deco]),
    // 章扉: big chapter number and the chapter's contents.
    jpChapter: page(jpChapter, { structure: 'chapter', title: '章タイトル' }),
    // 本書の読みかた: marks and notation used in the manual.
    jpReadingGuide: page(
      sheet(
        title('本書の読みかた'),
        lead('本書では、次の表記とマークを使用しています。'),
        ...heading(48, 'マークについて'),
        ...[
          ['重要', DANGER, '操作上、必ず守っていただきたい事項です。'],
          ['メモ', th.accent, '知っておくと便利な補足情報です。'],
          ['ヒント', HINT, '操作を効率よく行うためのコツです。'],
          ['参照', th.muted, '関連する説明の参照先を示します。'],
        ].flatMap(([word, fill, text], i) => [
          ...chip(20, 60 + i * 12, word, fill, { w: 24 }),
          t(50, 61 + i * 12, text, 10, th.ink),
        ]),
        ...heading(112, '表記について'),
        ...[
          ['[　]', '画面上のボタンを示します。例：[保存]'],
          ['「　」', 'メニュー名、画面名、項目名を示します。'],
          ['＞', 'メニューの階層を示します。例：「ファイル」＞「開く」'],
          ['Ctrl + S', 'キーボードのキー操作を示します。'],
        ].flatMap(([sign, text], i) => [
          t(23, 125 + i * 10, sign, 10, th.ink),
          t(60, 125 + i * 10, text, 10, th.ink),
          rule(132 + i * 10),
        ]),
        ...heading(180, '画面について'),
        t(
          20,
          192,
          '本書に掲載している画面は、実際の画面と異なる場合があります。\n画面上の番号（①②③…）は、手順の番号に対応しています。',
          10,
          th.ink,
        ),
      ),
      { structure: 'section', title: '本書の読みかた' },
    ),
    // 安全上のご注意: signal-word legend, then 警告 / 注意 / お願い boxes.
    jpSafety: page(
      sheet(
        title('安全上のご注意'),
        lead('ご使用の前に、この「安全上のご注意」をよくお読みのうえ、正しくお使いください。'),
        outline(20, 46, 170, 42, th.line),
        ...[
          [
            '危険',
            DANGER,
            onC(DANGER),
            '取り扱いを誤った場合、死亡または重傷を負う危険が\n差し迫って生じることが想定される内容です。',
          ],
          [
            '警告',
            WARNING,
            onC(WARNING),
            '取り扱いを誤った場合、死亡または重傷を負う\n可能性が想定される内容です。',
          ],
          [
            '注意',
            CAUTION,
            ON_CAUTION,
            '取り扱いを誤った場合、傷害を負う可能性または\n物的損害の発生が想定される内容です。',
          ],
        ].flatMap(([word, fill, color, text], i) => [
          ...chip(24, 50 + i * 12.5, word, fill, { color }),
          t(52, 49.5 + i * 12.5, text, 9, th.ink),
        ]),
        ...callout(96, 36, '⚠ 警告', WARNING, FILL_ME),
        ...callout(140, 36, '⚠ 注意', CAUTION, FILL_ME),
        ...callout(
          184,
          36,
          'お願い',
          th.accent,
          '・作業中のデータは、こまめに保存してください。\n・大切なデータは、定期的にバックアップしてください。',
        ),
      ),
      { structure: 'section', title: '安全上のご注意' },
    ),
    // 各部の名称・画面の見かた: screenshot plus a numbered two-column legend.
    jpPartNames: page(
      sheet(
        title('{{section.title|画面の見かた}}'),
        lead('メイン画面の各部の名称と働きを説明します。'),
        { kind: 'placeholder', x: 20, y: 44, w: 170, h: 104, label: 'screenshot' },
        ...[
          ['①', 'メニューバー', '各機能のメニューを表示します。'],
          ['②', 'ツールバー', 'よく使う機能のボタンです。'],
          ['③', 'ナビゲーション', '表示する画面を切り替えます。'],
          ['④', '作業エリア', 'データを表示・編集します。'],
          ['⑤', 'ステータスバー', '現在の状態を表示します。'],
          ['⑥', '検索ボックス', 'キーワードで検索します。'],
          ['⑦', '通知エリア', 'お知らせを表示します。'],
          ['⑧', '設定ボタン', '各種設定を行います。'],
        ].flatMap(([n, name, text], i) => {
          const x = i < 4 ? 20 : 108,
            y = 158 + (i % 4) * 14;
          return [
            t(x, y, n, 13, soft || blueprint ? th.highlight : th.accent),
            t(x + 8, y, name, 10, th.ink),
            t(x + 8, y + 5.5, text, 9, th.muted),
          ];
        }),
        ...note(
          222,
          18,
          'メモ',
          '画面の構成は、ご利用のバージョンや設定によって異なる場合があります。',
        ),
      ),
      { structure: 'section', title: '画面の見かた' },
    ),
    // 操作手順（左右）: numbered steps, text left and screenshot right.
    jpStepsSplit: page(
      sheet(
        title('{{section.title|操作手順}}'),
        lead('目的：〇〇を設定する手順を説明します。'),
        ...[1, 2, 3].flatMap((n, i) => {
          const y = 46 + i * 70;
          return [
            ...stepMark(20, y, 10, n, 14),
            t(34, y + 1.5, '手順のタイトルを記入します', 12, th.ink),
            t(34, y + 10, '操作の説明を記入します。\n[ボタン名] をクリックします。', 10, th.ink2),
            { kind: 'placeholder', x: 108, y, w: 82, h: 60, label: 'screenshot' },
            ...(n < 3 ? [rule(y + 65)] : []),
          ];
        }),
        ...note(254, 20, 'ポイント', '設定内容は自動で保存されます。', {
          fill: th.warm,
          labelColor: swiss ? th.accent : soft || blueprint ? th.highlight : WARNING,
        }),
      ),
      { structure: 'section', title: '操作手順' },
    ),
    // 困ったときは: symptom / cause / remedy table and a contact note.
    jpTroubleshooting: page(
      sheet(
        title('困ったときは'),
        lead('故障かな？と思ったら、お問い合わせの前に次の点をご確認ください。'),
        ...table(
          46,
          [
            ['症状', 50],
            ['考えられる原因', 55],
            ['対処方法', 65],
          ],
          troubleRows,
          { rowH: 20, size: 9 },
        ),
        box(20, troubleEnd + 11, 170, 24, th.tint),
        t(24, troubleEnd + 15, 'それでも解決しない場合は', 11, th.accent),
        t(
          24,
          troubleEnd + 23,
          'お問い合わせ窓口（{{support.page|裏表紙}}）にご連絡ください。',
          10,
          th.ink,
        ),
      ),
      { structure: 'section', title: '困ったときは' },
    ),
    // 仕様: operating environment and product information.
    jpSpecs: page(
      sheet(
        title('仕様'),
        ...heading(36, '動作環境'),
        ...keyValues(46, specRows),
        ...heading(specEnd + 12, '製品情報'),
        ...keyValues(specEnd + 22, [
          ['ソフトウェア名', '{{software.name}}'],
          ['バージョン', '{{software.version}}'],
          ['発行元', '{{document.company}}'],
          ['発行日', '{{document.releaseDate}}'],
        ]),
      ),
      { structure: 'section', title: '仕様' },
    ),
    // 改訂履歴: edition / date / changes, first row filled in.
    jpRevision: page(
      sheet(
        title('改訂履歴'),
        ...table(
          36,
          [
            ['版', 20],
            ['発行日', 40],
            ['改訂内容', 110],
          ],
          Array(12).fill([]),
        ),
        // One line per release (Document panel → 改訂履歴); each line fills a row.
        ...[
          [23, '{{revision.version|1.0}}'],
          [43, '{{revision.date}}'],
          [83, '{{revision.note|初版発行}}'],
        ].map(([x, text]) => t(x, 45, text, 10, th.ink, { lineHeight: (10 * PX_MM) / pt(10) })),
      ),
    ),
    // クイックスタート: title band, three big numbered steps.
    jpQuickStart: page(jpQuickStart, { structure: 'chapter', title: 'クイックスタート' }),
    // 裏表紙: contact details, legal notes and a footer band.
    jpBackCover: page(jpBackCover),
  };
}

const builtSets = new Map();
/** id → template of a manual style (built on first use), or null for an unknown style. */
export function manualTemplateSet(style) {
  if (!isManualStyle(style)) return null;
  if (!builtSets.has(style)) builtSets.set(style, buildManualSet(style));
  return builtSets.get(style);
}
// The plain ids draw the default style (thumbnails, legacy manuals).
Object.assign(PAGE_TEMPLATES, manualTemplateSet(DEFAULT_MANUAL_STYLE));

/**
 * The full page set a new manual starts with, in the usual order of a Japanese
 * 取扱説明書: front matter, one chapter of operation pages, troubleshooting,
 * specifications, revision history and the back cover. `structure` overrides
 * the template's structure node (null = no node, as for front matter);
 * `chapterTitle` names the chapter with the localized 'starter.chapter' text.
 */
export const MANUAL_STARTER = [
  { id: 'jpCover' },
  { id: 'jpReadingGuide', structure: null },
  { id: 'jpSafety', structure: null },
  { id: 'jpToc' },
  { id: 'jpChapter', chapterTitle: true },
  { id: 'jpPartNames' },
  { id: 'jpContent' },
  { id: 'jpStepsSplit' },
  { id: 'jpTroubleshooting', structure: 'chapter' },
  { id: 'jpSpecs', structure: 'appendix' },
  { id: 'jpRevision' },
  { id: 'jpBackCover' },
];

/**
 * The page sets offered when a manual is created, keyed by the record's
 * `document.starter` value (see MANUAL_STARTER_KINDS in schema.js). A record
 * without a starter (the blank choice) gets one empty A4 page.
 */
export const MANUAL_STARTERS = {
  manual: MANUAL_STARTER,
  'manual-compact': [
    { id: 'jpCover' },
    { id: 'jpToc' },
    { id: 'jpChapter', chapterTitle: true },
    { id: 'jpContent' },
    { id: 'jpBackCover' },
  ],
  'manual-quick': [
    { id: 'jpCoverMinimal' },
    { id: 'jpQuickStart' },
    { id: 'jpStepsSplit' },
    { id: 'jpTroubleshooting', structure: 'chapter' },
    { id: 'jpBackCover' },
  ],
};

export const TEMPLATE_IDS = Object.keys(PAGE_TEMPLATES);

/**
 * A template in a manual style (manual ids only; other ids ignore the style).
 * `content` (troubleshooting / specs rows) draws a data page with that data.
 */
export function templateFor(id, style, content = null) {
  if (content && PAGE_TEMPLATES[id]?.group === 'manual')
    return buildManualSet(isManualStyle(style) ? style : DEFAULT_MANUAL_STYLE, content)[id];
  return manualTemplateSet(style)?.[id] || PAGE_TEMPLATES[id];
}

/**
 * Items scaled from A4 portrait to a page of widthMm × heightMm, drawn in a
 * manual style (default: the plain template), with optional page data.
 */
export function templateItems(id, widthMm = 210, heightMm = 297, style = null, content = null) {
  const t = templateFor(id, style, content);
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
