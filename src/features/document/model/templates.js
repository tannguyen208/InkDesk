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
// ── Japanese manual pages, extended set (取扱説明書 / 操作マニュアル) ──
// One look across the set: 藍 navy bands and table heads, the manual blue
// accent, JIS-style signal colours for 危険 / 警告 / 注意, light tints for
// notes. rect items may set `stroke` (outline colour) and `strokeWidth`.
const INK = '#1b1f24';
const INK_2 = '#3a414a';
const LINE = '#d5dae1';
const NAVY = '#16325c';
const ON_NAVY = '#c9d6f2';
const TINT = '#eef3fd';
const ZEBRA = '#f5f7fa';
const DANGER = '#c62828';
const WARNING = '#e8710a';
const CAUTION = '#f2b705';
const HINT = '#2e7d32';
const PX_MM = 96 / 25.4;
const rule = (y, x = 20, w = 170) => ({ kind: 'rect', x, y, w, h: 0.3, fill: LINE });
const title = (text) => T(20, 22, text, { fontSize: pt(20), color: INK });
const lead = (text, y = 36) => T(20, y, text, { fontSize: pt(10), color: INK_2 });
const heading = (y, text) => [
  T(20, y, text, { fontSize: pt(12), color: ACCENT }),
  { kind: 'rect', x: 20, y: y + 7, w: 170, h: 0.6, fill: ACCENT },
];
/** A coloured label chip with its word centred inside (重要, 警告, …). */
const chip = (x, y, text, fill, { w = 22, color = '#ffffff', size = 10 } = {}) => [
  { kind: 'rect', x, y, w, h: 7.5, fill },
  T(x + (w - (text.length * pt(size)) / PX_MM) / 2, y + 1.3, text, { fontSize: pt(size), color }),
];
/** A note / callout box: outline, coloured title strip, body text. */
const callout = (y, h, label, fill, body, { labelColor = '#ffffff' } = {}) => [
  { kind: 'rect', x: 20, y, w: 170, h, stroke: fill, strokeWidth: 1 },
  { kind: 'rect', x: 20, y, w: 170, h: 8, fill },
  T(24, y + 1.6, label, { fontSize: pt(11), color: labelColor }),
  T(24, y + 12, body, { fontSize: pt(10), color: INK }),
];
/**
 * A table: dark head row, zebra body rows, hairlines. cols = [[label, widthMm]],
 * rows = arrays of cell text (cells may span lines).
 */
const table = (y, cols, rows, { rowH = 10, size = 10, headFill = NAVY } = {}) => {
  const out = [{ kind: 'rect', x: 20, y, w: 170, h: 9, fill: headFill }];
  let x = 20;
  for (const [label, w] of cols) {
    out.push(T(x + 3, y + 1.8, label, { fontSize: pt(10), color: '#ffffff' }));
    x += w;
  }
  rows.forEach((cells, r) => {
    const top = y + 9 + r * rowH;
    if (r % 2) out.push({ kind: 'rect', x: 20, y: top, w: 170, h: rowH, fill: ZEBRA });
    let cx = 20;
    cells.forEach((cell, c) => {
      if (cell) out.push(T(cx + 3, top + 2.5, cell, { fontSize: pt(size), color: INK }));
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
      { kind: 'rect', x: 20, y: top, w: keyW, h: rowH, fill: ZEBRA },
      T(23, top + 2.8, key, { fontSize: pt(10), color: INK_2 }),
      T(20 + keyW + 5, top + 2.8, value, { fontSize: pt(10), color: INK }),
      rule(top + rowH),
    ];
  });
const FILL_ME = '・内容を記入します。\n・内容を記入します。\n・内容を記入します。';

Object.assign(PAGE_TEMPLATES, {
  // 表紙（帯）: product image on top, navy band with the title.
  jpCoverBand: {
    group: 'manual',
    items: [
      T(20, 18, '{{document.company|InkDesk}}', { fontSize: pt(12), color: INK }),
      T(150, 18, '{{document.code|MN-0001}}', { fontSize: pt(9), color: MUTED }),
      { kind: 'placeholder', x: 20, y: 36, w: 170, h: 128, label: 'image' },
      { kind: 'rect', x: 0, y: 176, w: 210, h: 94, fill: NAVY },
      { kind: 'rect', x: 20, y: 188, w: 17, h: 1, fill: '#8fb0ff' },
      T(20, 194, '{{software.name}}', { fontSize: pt(13), color: ON_NAVY }),
      T(20, 203, '{{document.title|操作マニュアル}}', { fontSize: pt(32), color: '#ffffff' }),
      T(20, 224, '{{document.subtitle}}', { fontSize: pt(14), color: '#e3eaf8' }),
      T(20, 252, 'Ver. {{document.version|1.0}}　|　{{document.releaseDate}}', {
        fontSize: pt(10),
        color: ON_NAVY,
      }),
      T(20, 280, '© {{document.company}} All rights reserved.', { fontSize: pt(9), color: MUTED }),
    ],
  },
  // 表紙（ミニマル）: white space, a vertical accent line, centred image.
  jpCoverMinimal: {
    group: 'manual',
    items: [
      { kind: 'rect', x: 20, y: 60, w: 1.2, h: 56, fill: ACCENT },
      T(26, 61, '{{software.name}}', { fontSize: pt(12), color: MUTED }),
      T(26, 71, '{{document.title|操作マニュアル}}', { fontSize: pt(30), color: INK }),
      T(26, 91, '{{document.subtitle}}', { fontSize: pt(14), color: INK_2 }),
      T(26, 104, '{{document.titleEn|Operation Manual}}', { fontSize: pt(11), color: MUTED }),
      { kind: 'placeholder', x: 45, y: 136, w: 120, h: 90, label: 'image' },
      rule(250),
      T(20, 256, '{{document.company}}', { fontSize: pt(11), color: INK }),
      T(140, 256, 'Ver. {{document.version|1.0}}\n{{document.releaseDate}}', {
        fontSize: pt(9),
        color: MUTED,
      }),
      { kind: 'rect', x: 0, y: 293.5, w: 210, h: 3.5, fill: ACCENT },
    ],
  },
  // 章扉: tinted side column with a large chapter number.
  jpChapter: {
    group: 'manual',
    structure: 'chapter',
    title: '章タイトル',
    items: [
      { kind: 'rect', x: 0, y: 0, w: 62, h: 297, fill: TINT },
      T(14, 92, 'CHAPTER', { fontSize: pt(10), color: ACCENT }),
      T(14, 99, '{{chapter.number}}', { fontSize: pt(60), color: ACCENT }),
      T(74, 100, '第{{chapter.number}}章', { fontSize: pt(12), color: MUTED }),
      T(74, 108, '{{chapter.title}}', { fontSize: pt(28), color: INK }),
      { kind: 'rect', x: 74, y: 126, w: 17, h: 1, fill: ACCENT },
      T(74, 134, 'この章では、次の内容について説明します。', { fontSize: pt(10), color: INK_2 }),
      T(74, 144, '・項目 1\n・項目 2\n・項目 3', { fontSize: pt(11), color: INK }),
      ...jpFooter,
    ],
  },
  // 本書の読みかた: marks and notation used in the manual.
  jpReadingGuide: {
    group: 'manual',
    structure: 'section',
    title: '本書の読みかた',
    items: [
      ...jpHeader,
      title('本書の読みかた'),
      lead('本書では、次の表記とマークを使用しています。'),
      ...heading(48, 'マークについて'),
      ...[
        ['重要', DANGER, '操作上、必ず守っていただきたい事項です。'],
        ['メモ', ACCENT, '知っておくと便利な補足情報です。'],
        ['ヒント', HINT, '操作を効率よく行うためのコツです。'],
        ['参照', MUTED, '関連する説明の参照先を示します。'],
      ].flatMap(([word, fill, text], i) => [
        ...chip(20, 60 + i * 12, word, fill, { w: 24 }),
        T(50, 61 + i * 12, text, { fontSize: pt(10), color: INK }),
      ]),
      ...heading(112, '表記について'),
      ...[
        ['[　]', '画面上のボタンを示します。例：[保存]'],
        ['「　」', 'メニュー名、画面名、項目名を示します。'],
        ['＞', 'メニューの階層を示します。例：「ファイル」＞「開く」'],
        ['Ctrl + S', 'キーボードのキー操作を示します。'],
      ].flatMap(([mark, text], i) => [
        T(23, 125 + i * 10, mark, { fontSize: pt(10), color: INK }),
        T(60, 125 + i * 10, text, { fontSize: pt(10), color: INK }),
        rule(132 + i * 10),
      ]),
      ...heading(180, '画面について'),
      T(
        20,
        192,
        '本書に掲載している画面は、実際の画面と異なる場合があります。\n画面上の番号（①②③…）は、手順の番号に対応しています。',
        { fontSize: pt(10), color: INK },
      ),
      ...jpFooter,
    ],
  },
  // 安全上のご注意: signal-word legend, then 警告 / 注意 / お願い boxes.
  jpSafety: {
    group: 'manual',
    structure: 'section',
    title: '安全上のご注意',
    items: [
      ...jpHeader,
      title('安全上のご注意'),
      lead('ご使用の前に、この「安全上のご注意」をよくお読みのうえ、正しくお使いください。'),
      { kind: 'rect', x: 20, y: 46, w: 170, h: 42, stroke: LINE, strokeWidth: 1 },
      ...[
        [
          '危険',
          DANGER,
          '#ffffff',
          '取り扱いを誤った場合、死亡または重傷を負う危険が\n差し迫って生じることが想定される内容です。',
        ],
        [
          '警告',
          WARNING,
          '#ffffff',
          '取り扱いを誤った場合、死亡または重傷を負う\n可能性が想定される内容です。',
        ],
        [
          '注意',
          CAUTION,
          INK,
          '取り扱いを誤った場合、傷害を負う可能性または\n物的損害の発生が想定される内容です。',
        ],
      ].flatMap(([word, fill, color, text], i) => [
        ...chip(24, 50 + i * 12.5, word, fill, { color }),
        T(52, 49.5 + i * 12.5, text, { fontSize: pt(9), color: INK }),
      ]),
      ...callout(96, 36, '⚠ 警告', WARNING, FILL_ME),
      ...callout(140, 36, '⚠ 注意', CAUTION, FILL_ME, { labelColor: INK }),
      ...callout(
        184,
        36,
        'お願い',
        ACCENT,
        '・作業中のデータは、こまめに保存してください。\n・大切なデータは、定期的にバックアップしてください。',
      ),
      ...jpFooter,
    ],
  },
  // 各部の名称・画面の見かた: screenshot plus a numbered two-column legend.
  jpPartNames: {
    group: 'manual',
    structure: 'section',
    title: '画面の見かた',
    items: [
      ...jpHeader,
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
          T(x, y, n, { fontSize: pt(13), color: ACCENT }),
          T(x + 8, y, name, { fontSize: pt(10), color: INK }),
          T(x + 8, y + 5.5, text, { fontSize: pt(9), color: MUTED }),
        ];
      }),
      { kind: 'rect', x: 20, y: 222, w: 170, h: 18, fill: TINT },
      T(24, 225, 'メモ', { fontSize: pt(9), color: ACCENT }),
      T(24, 231, '画面の構成は、ご利用のバージョンや設定によって異なる場合があります。', {
        fontSize: pt(9),
        color: INK,
      }),
      ...jpFooter,
    ],
  },
  // 操作手順（左右）: numbered steps, text left and screenshot right.
  jpStepsSplit: {
    group: 'manual',
    structure: 'section',
    title: '操作手順',
    items: [
      ...jpHeader,
      title('{{section.title|操作手順}}'),
      lead('目的：〇〇を設定する手順を説明します。'),
      ...[1, 2, 3].flatMap((n, i) => {
        const y = 46 + i * 70;
        return [
          { kind: 'rect', x: 20, y, w: 10, h: 10, fill: ACCENT },
          T(23, y + 1.2, String(n), { fontSize: pt(14), color: '#ffffff' }),
          T(34, y + 1.5, '手順のタイトルを記入します', { fontSize: pt(12), color: INK }),
          T(34, y + 10, '操作の説明を記入します。\n[ボタン名] をクリックします。', {
            fontSize: pt(10),
            color: INK_2,
          }),
          { kind: 'placeholder', x: 108, y, w: 82, h: 60, label: 'screenshot' },
          ...(n < 3 ? [rule(y + 65)] : []),
        ];
      }),
      { kind: 'rect', x: 20, y: 254, w: 170, h: 20, fill: '#fff7e6' },
      T(24, 257, 'ポイント', { fontSize: pt(9), color: WARNING }),
      T(24, 263, '設定内容は自動で保存されます。', { fontSize: pt(9), color: INK }),
      ...jpFooter,
    ],
  },
  // 困ったときは: symptom / cause / remedy table and a contact note.
  jpTroubleshooting: {
    group: 'manual',
    structure: 'section',
    title: '困ったときは',
    items: [
      ...jpHeader,
      title('困ったときは'),
      lead('故障かな？と思ったら、お問い合わせの前に次の点をご確認ください。'),
      ...table(
        46,
        [
          ['症状', 50],
          ['考えられる原因', 55],
          ['対処方法', 65],
        ],
        [
          ['起動しない', 'インストールが\n完了していない', 'インストールを\nやり直してください。'],
          [
            '画面が表示されない',
            'ウィンドウが\n最小化されている',
            'タスクバーのアイコンを\nクリックしてください。',
          ],
          ['保存できない', '保存先に書き込み\n権限がない', '別のフォルダーを\n指定してください。'],
          [
            '動作が遅い',
            '多くのアプリを\n同時に使用している',
            '不要なアプリを\n終了してください。',
          ],
          [
            '印刷できない',
            'プリンターが\n選択されていない',
            '「印刷」画面で\nプリンターを選択します。',
          ],
        ],
        { rowH: 20, size: 9 },
      ),
      { kind: 'rect', x: 20, y: 166, w: 170, h: 24, fill: TINT },
      T(24, 170, 'それでも解決しない場合は', { fontSize: pt(11), color: ACCENT }),
      T(24, 178, 'お問い合わせ窓口（{{support.page|裏表紙}}）にご連絡ください。', {
        fontSize: pt(10),
        color: INK,
      }),
      ...jpFooter,
    ],
  },
  // 仕様: operating environment and product information.
  jpSpecs: {
    group: 'manual',
    structure: 'section',
    title: '仕様',
    items: [
      ...jpHeader,
      title('仕様'),
      ...heading(36, '動作環境'),
      ...keyValues(46, [
        ['OS', 'Windows 11 / 10（64 ビット版）'],
        ['CPU', 'x64 プロセッサー 2 GHz 以上'],
        ['メモリー', '8 GB 以上（16 GB 推奨）'],
        ['ディスク容量', '500 MB 以上の空き容量'],
        ['ディスプレイ', '1920 × 1080 以上'],
        ['ネットワーク', 'アップデート時にインターネット接続が必要'],
        ['対応言語', '日本語・英語・ベトナム語'],
      ]),
      ...heading(128, '製品情報'),
      ...keyValues(138, [
        ['ソフトウェア名', '{{software.name}}'],
        ['バージョン', '{{software.version}}'],
        ['発行元', '{{document.company}}'],
        ['発行日', '{{document.releaseDate}}'],
      ]),
      ...jpFooter,
    ],
  },
  // 改訂履歴: edition / date / changes, first row filled in.
  jpRevision: {
    group: 'manual',
    items: [
      ...jpHeader,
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
      ].map(([x, text]) =>
        T(x, 45, text, { fontSize: pt(10), color: INK, lineHeight: (10 * PX_MM) / pt(10) }),
      ),
      ...jpFooter,
    ],
  },
  // クイックスタート: navy title band, three big numbered steps.
  jpQuickStart: {
    group: 'manual',
    structure: 'chapter',
    title: 'クイックスタート',
    items: [
      { kind: 'rect', x: 0, y: 0, w: 210, h: 52, fill: NAVY },
      T(20, 14, 'QUICK START', { fontSize: pt(10), color: ON_NAVY }),
      T(20, 21, 'クイックスタート', { fontSize: pt(26), color: '#ffffff' }),
      T(20, 38, '3 ステップで {{software.name|アプリ}} を使い始めましょう。', {
        fontSize: pt(11),
        color: '#e3eaf8',
      }),
      ...['インストールする', '起動してサインインする', '最初の操作を行う'].flatMap((name, i) => {
        const y = 62 + i * 70;
        return [
          { kind: 'rect', x: 20, y, w: 14, h: 14, fill: ACCENT },
          T(24.2, y + 1.6, String(i + 1), { fontSize: pt(22), color: '#ffffff' }),
          T(40, y, `STEP ${i + 1}`, { fontSize: pt(9), color: ACCENT }),
          T(40, y + 5, name, { fontSize: pt(16), color: INK }),
          T(40, y + 14, '説明を記入します。', { fontSize: pt(10), color: INK_2 }),
          { kind: 'placeholder', x: 40, y: y + 22, w: 150, h: 40, label: 'screenshot' },
        ];
      }),
      ...jpFooter,
    ],
  },
  // 裏表紙: contact details, legal notes and a navy footer band.
  jpBackCover: {
    group: 'manual',
    items: [
      T(20, 40, 'お問い合わせ', { fontSize: pt(14), color: INK }),
      { kind: 'rect', x: 20, y: 50, w: 17, h: 1, fill: ACCENT },
      T(20, 56, '{{document.company|InkDesk}}　サポート窓口', { fontSize: pt(11), color: INK }),
      T(
        20,
        64,
        'Web：{{support.url|https://example.com/support}}\nメール：{{support.email|support@example.com}}\n受付時間：{{support.hours|平日 9:00〜17:00（土日祝・年末年始を除く）}}',
        { fontSize: pt(10), color: INK_2 },
      ),
      rule(196),
      T(
        20,
        202,
        '・本書の内容の一部または全部を無断で転載することは禁止されています。\n・本書の内容は、将来予告なく変更することがあります。\n・記載されている会社名、製品名は各社の商標または登録商標です。',
        { fontSize: pt(9), color: MUTED },
      ),
      { kind: 'rect', x: 0, y: 250, w: 210, h: 47, fill: NAVY },
      T(20, 262, '{{document.company|InkDesk}}', { fontSize: pt(14), color: '#ffffff' }),
      T(20, 272, '{{document.title}}　{{document.code|MN-0001}}　Ver. {{document.version|1.0}}', {
        fontSize: pt(9),
        color: ON_NAVY,
      }),
      T(20, 283, '© {{document.company}} All rights reserved.', {
        fontSize: pt(8),
        color: ON_NAVY,
      }),
    ],
  },
});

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
