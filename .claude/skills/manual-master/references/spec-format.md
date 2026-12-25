# manual.spec.json

The short form the skill writes. `scripts/manual-spec.mjs` turns it into the
manual format of `src/features/manuals/model/schema.js` (ids, images,
markers, rich text) and embeds the screenshots. JSON or TOON both work.

```json
{
  "title": "3Dイラスト",
  "subtitle": "基本操作マニュアル",
  "product": "InkDesk 3D Illustration",
  "version": "1.20.00",
  "releaseDate": "2026-12-06",
  "publisher": "株式会社サンプル",
  "language": "ja",
  "introText": "本書は、3Dイラストの基本的な操作方法を説明しています。",
  "logo": "screenshots/logo.png",
  "support": "お問い合わせは **サポート窓口** までご連絡ください。",
  "style": "swiss-grid-systems",
  "cover": "jpCoverBand",
  "frontMatter": ["jpReadingGuide"],
  "chapterPages": true,
  "backMatter": ["jpTroubleshooting", "jpSpecs", "jpBackCover"],
  "troubleshooting": [
    ["イラストが表示されない", "表示倍率が\n小さすぎる", "[表示] から\n倍率を上げます。"],
    ["保存できない", "保存先に書き込み\n権限がない", "別のフォルダーを\n指定します。"]
  ],
  "specs": [
    ["OS", "Windows 11 / 10（64 ビット版）"],
    ["メモリー", "8 GB 以上"]
  ],
  "variables": {
    "document.code": "MN-3D-0120",
    "support.url": "https://example.com/support",
    "support.email": "support@example.com",
    "support.hours": "平日 9:00〜17:00"
  },
  "chapters": [
    {
      "title": "起動と配置",
      "sectionGroup": "基本操作",
      "pages": [
        {
          "title": "イラストを配置する",
          "intro": "作成中の書類に3Dイラストを配置します。",
          "layout": "image_top",
          "screenshots": ["screenshots/launcher.png"],
          "steps": [
            { "text": "ツールバーの [3Dイラスト] をクリックします。", "marker": [0.31, 0.19] },
            {
              "text": "配置するイラストを選択して [OK] をクリックします。",
              "marker": [0.73, 0.62]
            },
            "書類にイラストが貼り付けられます。"
          ],
          "notes": [
            { "kind": "hint", "text": "[Ctrl] を押しながらドラッグすると、まっすぐ移動できます。" },
            { "kind": "warning", "text": "保存前に画面を閉じると、変更は失われます。" }
          ]
        }
      ]
    }
  ]
}
```

## Fields

| Field                                                                     | Required | Meaning                                                                                                                       |
| ------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `language`                                                                | yes      | `ja`, `en` or `vi` (labels, default support text, step length limit)                                                          |
| `title`                                                                   | yes      | Cover title                                                                                                                   |
| `subtitle`, `product`, `version`, `releaseDate`, `publisher`, `introText` | no       | Cover and variables; `releaseDate` as `YYYY-MM-DD` (default today)                                                            |
| `accentColor`                                                             | no       | `#RRGGBB`                                                                                                                     |
| `logo`                                                                    | no       | PNG/JPG path, relative to the spec file                                                                                       |
| `support`                                                                 | no       | Back-matter text (markup); default per language                                                                               |
| `style`                                                                   | no       | Style id from [styles.md](styles.md) (`node scripts/manual-spec.mjs styles`); default `editorial`                             |
| `cover`                                                                   | no       | `jpCover` (default), `jpCoverBand` or `jpCoverMinimal`                                                                        |
| `frontMatter`                                                             | no       | Template pages before the contents: `jpReadingGuide`, `jpSafety`, `jpPartNames`, `jpQuickStart`                               |
| `chapterPages`                                                            | no       | `true`: a chapter opener (章扉) before each chapter, listing its pages                                                        |
| `backMatter`                                                              | no       | Pages after the chapters: `jpTroubleshooting`, `jpSpecs`, `jpRevision`, `jpSupport`, `jpBackCover`; default: one support page |
| `troubleshooting`                                                         | no       | `[[symptom, cause, remedy]]`, ≤ 9 rows, `\n` breaks a cell; needs `jpTroubleshooting` in `backMatter`                         |
| `specs`                                                                   | no       | `[[key, value]]`, ≤ 14 rows (動作環境); needs `jpSpecs` in `backMatter`                                                       |
| `variables`                                                               | no       | `{ "document.code": "…", "support.url": "…", … }` — see [templates.md](templates.md#variables)                                |
| `chapters[]`                                                              | yes      | `title` (required), `sectionGroup` (optional heading above chapters), `pages[]`                                               |
| `pages[].title`                                                           | yes      | Page heading                                                                                                                  |
| `pages[].intro`                                                           | no       | One sentence: what the page achieves                                                                                          |
| `pages[].layout`                                                          | no       | `image_top` (default), `image_left` (tall screens), `two_images` (before/after; default when 2 screenshots)                   |
| `pages[].screenshots`                                                     | no       | 0–2 PNG/JPG paths (two only with `two_images`)                                                                                |
| `pages[].steps[]`                                                         | no       | A string, or `{ "text", "marker": [x, y], "image": 1 \| 2 }`                                                                  |
| `pages[].notes[]`                                                         | no       | `{ "kind": "hint" \| "warning" \| "note", "text" }`                                                                           |

Markup in step texts, notes and `support`: `**bold**` and `[UI label]`
(rendered as a key/button label, e.g. [OK], [保存]). Do not use other
Markdown.

Markers: `[x, y]` is the centre of the control, as a fraction of the
screenshot's width and height (top-left 0,0; bottom-right 1,1). `image`
picks the second screenshot on `two_images` pages. The marker's number is
the step number, so only steps with a marker get a number on the picture.

## What the checker reports

Errors (the build stops): missing or wrong `language`, no chapters, empty
titles or step texts, unknown layout or note kind, more screenshots than the
layout shows, missing or unreadable image files, markers outside 0–1 or on a
screenshot the page does not have, an unknown `style` or `cover`, template
ids outside the front/back matter lists, malformed troubleshooting / specs
rows, variable names that are not `group.name`.

Warnings also cover data rows beyond what the page holds and rows given
without their page in `backMatter`.

Warnings: steps over 80 characters (ja) / 160 (en, vi), more than two
sentences in a step, more than 8 steps on a page, pages without
screenshots, empty cover fields (version, date), steps without a marker on a
page that has a screenshot, chapters without pages.
