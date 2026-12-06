# Manual page templates

InkDesk draws manuals from 16 A4 page templates (取扱説明書 set,
`src/features/document/model/templates.js`). Every template exists in every
style ([styles.md](styles.md)); the style only changes colours, fonts and
shapes, never what a page contains. Live list with where each one goes:
`node scripts/manual-spec.mjs templates`.

## How a spec becomes pages

When the imported manual is first opened, the editor builds, in this order:

1. **Cover**: `cover` (default `jpCover`), logo top right if `logo` is set.
2. **Front matter**: the `frontMatter` pages, in the order given.
3. **Contents** (`jpToc`): always; filled from the chapters and pages.
4. **Chapters**: per chapter, a chapter opener (`jpChapter`) when
   `chapterPages: true` (it lists the chapter's page titles), then one content
   page per spec page (`jpContent` look: chapter number and title, page title,
   intro, screenshots with numbered markers, steps, notes).
5. **Back matter**: the `backMatter` pages, in the order given; without
   `backMatter`, one support page (`jpSupport`) with the `support` text.

Pages the agent writes (chapters → pages → steps) are real content. Template
pages in front/back matter come with **sample text** except where the spec
fills them (below); tell the user which ones still need editing.

## Templates

| id                  | Japanese name            | spec field              | Content                                                                                      | Filled from the spec                                                                             |
| ------------------- | ------------------------ | ----------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `jpCover`           | 表紙                     | `cover`                 | company, product, title, subtitle, version / date / publisher row                            | title, subtitle, product, version, releaseDate, publisher                                        |
| `jpCoverBand`       | 表紙（帯）               | `cover`                 | product image area on top, title band below, document code                                   | same, plus `variables["document.code"]`; the image area stays a placeholder                      |
| `jpCoverMinimal`    | 表紙（ミニマル）         | `cover`                 | vertical accent line, title, English title, centred image area                               | same, plus `variables["document.titleEn"]`                                                       |
| `jpToc`             | 目次                     | always                  | contents list                                                                                | chapters and pages                                                                               |
| `jpReadingGuide`    | 本書の読みかた           | `frontMatter`           | mark legend (重要 / メモ / ヒント / 参照), notation ([ ] 「 」 ＞ keys), screen note         | nothing (standard text; fits most manuals as is)                                                 |
| `jpSafety`          | 安全上のご注意           | `frontMatter`           | 危険 / 警告 / 注意 legend, 警告 / 注意 / お願い boxes                                        | nothing (boxes hold sample bullets: tell the user to fill them)                                  |
| `jpPartNames`       | 画面の見かた             | `frontMatter`           | screenshot area and a ①–⑧ legend of screen parts                                             | nothing (sample legend)                                                                          |
| `jpQuickStart`      | クイックスタート         | `frontMatter`           | title band, three big numbered steps with screenshot areas                                   | nothing (sample steps)                                                                           |
| `jpChapter`         | 章扉                     | `chapterPages: true`    | big chapter number, chapter title, "この章では…" list                                        | chapter title; the list = the chapter's page titles                                              |
| `jpContent`         | 本文                     | each spec page          | chapter number/title, page title, screenshot(s), steps, notes                                | the page: title, intro, screenshots, markers, steps, notes                                       |
| `jpStepsSplit`      | 操作手順（左右）         | editor only             | three steps, text left and screenshot right                                                  | — (added by hand in the editor's Templates panel)                                                |
| `jpTroubleshooting` | 困ったときは             | `backMatter`            | 症状 / 考えられる原因 / 対処方法 table, contact note                                         | `troubleshooting` rows (up to 9), else 5 sample rows                                             |
| `jpSpecs`           | 仕様                     | `backMatter`            | 動作環境 key/value list, 製品情報 list                                                       | `specs` rows (up to 14), else sample rows; 製品情報 from the cover fields                        |
| `jpRevision`        | 改訂履歴                 | `backMatter`            | 版 / 発行日 / 改訂内容 table                                                                 | rows come from the editor (Document → 改訂履歴, one per released version); nothing from the spec |
| `jpSupport`         | サポート・商標・免責事項 | `backMatter` or default | support text                                                                                 | `support` (markup)                                                                               |
| `jpBackCover`       | 裏表紙                   | `backMatter`            | お問い合わせ (company, web, mail, hours), legal notes, footer band with title, code, version | company, `variables["support.url"]`, `support.email`, `support.hours`, `document.code`           |

Layout rules: the troubleshooting table holds 9 rows (each cell up to two
short lines, use `\n` to break); the specs list holds 14 rows. More rows are
cut (the checker warns).

## Variables

Templates show `{{name}}` fields. The cover fields of the spec set
`document.title`, `document.subtitle`, `document.version`,
`document.releaseDate`, `document.company` (publisher) and `software.name`
(product). Others come from `variables` in the spec:

| Variable           | Used on                                     | Example                       |
| ------------------ | ------------------------------------------- | ----------------------------- |
| `document.code`    | jpCoverBand, jpBackCover, Blueprint footers | `MN-0001`                     |
| `document.titleEn` | jpCoverMinimal                              | `Operation Manual`            |
| `software.version` | jpSpecs                                     | `1.20.00`                     |
| `support.url`      | jpBackCover                                 | `https://example.com/support` |
| `support.email`    | jpBackCover                                 | `support@example.com`         |
| `support.hours`    | jpBackCover                                 | `平日 9:00〜17:00`            |
| `support.page`     | jpTroubleshooting contact note              | `裏表紙`                      |

Fields filled by the app, never in the spec: `page.current`, `page.total`,
`chapter.number`, `chapter.title`, `section.title`, `toc`, `steps`,
`revision.*`.

## Picking pages (Gate 2)

- Short task guide (≤ 5 pages): `cover: jpCoverMinimal`, no front matter,
  `backMatter: [jpBackCover]`.
- Standard manual: `frontMatter: [jpReadingGuide]`, `chapterPages: true`,
  `backMatter: [jpTroubleshooting, jpSpecs, jpBackCover]`.
- Full 取扱説明書 (hardware, safety-relevant software): `frontMatter:
[jpReadingGuide, jpSafety, jpPartNames]`, `chapterPages: true`,
  `backMatter: [jpTroubleshooting, jpSpecs, jpRevision, jpBackCover]`.
- Only add `jpSafety` / `jpPartNames` / `jpQuickStart` when the user agrees
  to fill their sample text in the editor, or the product really needs them.
