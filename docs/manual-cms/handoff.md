# Coding Handoff — InkDesk "Manual CMS"

> Prompt for the implementation agent. Design approved on 2026-11-29.
> Design canvas (source of truth for visuals): https://claude.ai/artifact/SNsqpyNm53A91mr3rNhXpr
> Design source files are attached as `manual-cms-design.zip` (`*.dc.html`). They contain the exact markup, spacing and colors — use them as visual reference, not as production code.

---

## 0. Your task

Implement the **Manual CMS** module inside the existing **InkDesk** app. It lets users author software operation manuals (screenshots + numbered callouts + step explanations) and export them as **A4 PDF** in the style of Japanese enterprise manuals.

Before writing code:
1. Explore the InkDesk repo: framework, routing, state management, API layer, DB/ORM, auth, i18n, component library, test setup. **Follow the existing conventions** — do not introduce a new framework if an equivalent exists.
2. Write a short implementation plan (files to add/change, data migrations, libraries) and confirm it before large changes.
3. Build in the milestone order in §8. Each milestone must run, pass lint/tests, and be demoable.

---

## 1. Screens (MVP)

### 1.1 Manual List (`/manuals`)
- Top nav: InkDesk logo, nav (Projects / **Manuals** / Templates), user avatar.
- Header: title "Manuals", subtitle, buttons **Import** (secondary, can be stub) and **New manual** (primary).
- Filters row: search input (title, product), dropdowns Product / Status / Language.
- Table columns: Manual (mini A4 thumbnail + title + product), Version, Pages, Lang, Status badge, Updated (relative time · author), row "•••" menu (Open, Duplicate, Export PDF, Delete).
- Status badges: Draft (amber), In review (blue), Published (green).
- Empty state: illustration-free card "No manuals yet" + New manual button.
- Table scrolls horizontally on narrow screens.

### 1.2 Manual Editor (`/manuals/:id`) — the core screen
Three-pane layout (stacks on narrow widths):

**Top bar:** logo · breadcrumb `Manuals / <manual title>` · version pill · status pill · save status ("Saving…" / "Saved" ✓) · Undo · Redo · **Preview** · **Export PDF** (outline primary) · **Publish** (primary).

**Left — Outline (≈260px):**
- Fixed items: **Cover** (p.1), **Contents** (p.2, badge AUTO, not editable), **Support & Legal** (last page).
- Chapters: number (`01`, `02`…, blue) + title; pages nested under each chapter with their page number.
- Drag & drop to reorder chapters and pages; numbering and page numbers recompute automatically.
- "+" add chapter, "+ Add page" button, context menu: rename, duplicate, delete.
- Selected page: blue soft background, bold.

**Center — Page canvas:**
- Annotation toolbar: Select (V), **Numbered marker (N)**, Highlight box (R), Arrow (A), Text label (T); color swatches (Red default, Orange, Blue); Layout picker; "+ Note block"; placeholder buttons **Capture from InkDesk** and **AI suggest** (dashed style, disabled / "coming soon" in MVP).
- A4-proportioned white page (max-width ~640px) rendering exactly what the PDF will show:
  - Header line: manual title (left) · section group (right), 1px divider.
  - Chapter number (large, blue) + page title.
  - Intro paragraph.
  - Image block(s) with annotations overlaid.
  - Ordered steps list: red numbered circle + text.
  - Note blocks.
  - Footer: page number `— n —`.
- Image: upload by drag & drop, file picker, or **paste from clipboard (Ctrl+V)**.
- **Marker behavior (must have):**
  - In marker mode, clicking the image places the next number (auto-increment) and creates a linked empty step.
  - Markers are draggable; delete with Del/Backspace.
  - Deleting or reordering markers/steps **renumbers both** so marker N ⇄ step N always match.
  - Selecting a step highlights its marker (blue focus ring) and vice versa.
- Highlight box: drag to draw, resizable; Arrow: drag start→end.
- Rich text in steps/notes: bold, and a "UI label" style that renders `[OK]`, `[保存]`.

**Right — Properties (≈300px):** tabs **Selection / Page / Issues (n)**
- Selection (marker): Number, Size, X, Y, linked step text, style chips. Box/arrow: color, stroke width, position/size.
- Page: title, layout (3 options below), section group label.
- Issues: validation list, each item links to the page (e.g. "p.7 — Marker 4 has no step text").

**Layouts:** (1) image top / text bottom (default), (2) image left / text right, (3) two images (2×2 grid).

**Auto-save:** debounce ~1s after changes; show Saving…/Saved; Undo/Redo stack (at least 50 steps) for annotation and text edits.

### 1.3 Cover / manual settings
Form (can be a drawer or Page tab when Cover is selected): product name, manual title, subtitle, intro text, software version, release date, publisher/company, logo upload, accent color. Live A4 preview.

### 1.4 Preview
Full-document view of all A4 pages, thumbnails sidebar, zoom, page navigation. **Must be pixel-identical to the exported PDF** (same renderer/templates).

### 1.5 Export PDF dialog
Paper (A4 default), toggles: include Cover / Contents / Support page, language, file name → Export with progress, success (download), failure (error + retry).

---

## 2. PDF output spec (A4, 210×297mm)

| Page | Content |
|---|---|
| 1 — Cover | 10px accent bar on top · logo + brand · product name (small, grey) · manual title (40pt-ish bold) · short accent rule · subtitle (e.g. 基本操作マニュアル) · intro paragraph · bottom meta grid: 対象バージョン / 発行日 / 発行 · copyright note |
| 2 — Contents (目次) | Header · title 目次 · groups (section labels in blue) · rows: `NN  Title ……… page` with dotted leader · legend box explaining ① numbering and [ ] notation · page number |
| 3…n — Content | Header (manual title / section group) · `NN` + page title · intro · annotated screenshot(s) · numbered steps · note blocks · footer (version left, `— n —` center/right) |
| Last — Support & Legal | Support info, trademarks, copyright, disclaimer (reusable block) |

Requirements:
- TOC page numbers computed from the real layout; TOC entries are clickable internal links; PDF has bookmarks (outline) per chapter.
- Japanese + Vietnamese + English text renders correctly (embed **Noto Sans JP** and **Inter**).
- Annotations must be vector/sharp in the PDF (render markers as HTML/SVG over the image, not burned into a low-res bitmap).
- Long content: a page that overflows moves to the next physical page with header/footer repeated (warn in Issues).

**Recommended approach** (adjust to InkDesk stack): render the same HTML/CSS page templates used by Preview, then print with headless Chromium (Puppeteer/Playwright `page.pdf({ format: 'A4', printBackground: true })`). Use **Paged.js** (or CSS `@page` + `target-counter`) for page numbers and TOC numbering. Generate server-side (job queue if export > a few seconds).

---

## 3. Data model

```ts
Manual {
  id, title, subtitle, product, version, releaseDate, publisher,
  logoAssetId?, introText, accentColor, language: 'ja'|'en'|'vi',
  status: 'draft'|'in_review'|'published',
  createdBy, updatedBy, createdAt, updatedAt
}
Chapter { id, manualId, no /*derived*/, title, sectionGroup, order }
Page    { id, chapterId, title, intro, layout: 'image_top'|'image_left'|'two_images', order }
ImageBlock { id, pageId, slot /*0|1*/, assetId, naturalWidth, naturalHeight }
Annotation {
  id, imageBlockId,
  type: 'marker'|'box'|'arrow'|'text',
  // coordinates are RELATIVE (0..1) to the image so they survive resizing
  x, y, w?, h?, x2?, y2?,
  number? /*marker only, derived from step order*/,
  color, strokeWidth?, text?
}
Step { id, pageId, order, markerId? /*1:1 with marker*/, richText }
NoteBlock { id, pageId, order, kind: 'hint'|'warning'|'note', richText }
SharedBlock { id, kind: 'support_legal', richText }   // reused on the last page
Asset { id, mime, width, height, url }
```
Invariants: marker numbers are derived from step order (never stored independently out of sync); deleting a marker deletes/unlinks its step (ask), and vice versa.

API (adapt to InkDesk style): CRUD for manuals/chapters/pages/blocks, `PATCH` reorder endpoints, asset upload, `POST /manuals/:id/export` → job id → download URL.

---

## 4. Design tokens

| Token | Value | Use |
|---|---|---|
| `bg.app` | `#F4F5F7` | app background |
| `bg.surface` | `#FFFFFF` | panels, cards, A4 pages |
| `border` | `#E3E6EB` | panel dividers |
| `border.input` | `#D5DAE1` | inputs, secondary buttons |
| `text.primary` | `#1B1F24` | |
| `text.secondary` | `#3A414A` | body copy |
| `text.muted` | `#5B6470` | labels (meets 4.5:1 on white) |
| `primary` | `#2457D6` | primary buttons, chapter numbers, links |
| `primary.hover/strong` | `#1A43A8` | |
| `primary.soft` | `#EAF0FD` | selected items |
| `annotation.red` | `#D92D20` | markers, highlight boxes — **reserved for annotations only** |
| `annotation.orange` | `#E8720C` | alt annotation |
| `warning.bg / text` | `#FFF6E5` / `#6B4200` | 注意 note, issues |
| `hint.bg / text` | `#EEF4FF` / `#1E3A7A` | ヒント note |
| `success.bg / text` | `#E6F4EA` / `#24663A` | Published badge, Saved |
| `draft.bg / text` | `#FFF4DC` / `#7A4B00` | Draft badge |

- Fonts: **Inter** (UI, numbers) + **Noto Sans JP** (Japanese/manual content). UI base 13px; Japanese body line-height 1.8.
- Radius: 6–8px controls, 10px cards, 999px pills. Buttons 34px high (toolbar 32px).
- Marker: filled red circle, white bold number, 2px white border, subtle shadow; 22–24px in editor, 18–22px in PDF. Selected: 3px blue ring.
- Icons: stroke icons 2px (use InkDesk's icon set if it has one, e.g. Lucide).
- Accessibility: real buttons/inputs/labels, `aria-label` on icon buttons, keyboard shortcuts shown in tooltips (V, N, R, A, T, Del, Ctrl+Z/Y).

---

## 5. Validation (Issues panel + export warnings)
- Marker without step text / step without marker (when page has an image).
- Page without title; chapter without pages; image missing.
- Content overflowing one A4 page.
- Cover missing title/version/date.
Export is allowed with warnings; Publish is blocked on errors.

---

## 6. Out of scope for MVP (show as disabled placeholders only)
Capture from InkDesk · AI suggest (auto markers + draft text) · version history · comments/review workflow · multi-language translation · themes per customer · HTML help export. Keep the data model ready for them (e.g. `Page.sourceScreenId` nullable for future InkDesk capture linkage).

---

## 7. Sample data
Seed one manual matching the design: **3Dイラスト 基本操作マニュアル**, Ver. 1.20.00, chapters:
01 施工計画書での利用 · 02 サイガードでの利用 · 03 イラストの選択 · 04 可動部の編集 · 05 画像の変更, plus Support & Legal. Use the step texts shown in the design files.

---

## 8. Milestones
1. **Data + API**: models, migrations, CRUD, reorder, asset upload, seed data. Tests.
2. **Manual List** screen + New/Duplicate/Delete.
3. **Editor shell**: 3 panes, outline tree with drag & drop + auto numbering, auto-save, cover settings.
4. **Page editor**: layouts, image upload/paste, steps, notes, rich text.
5. **Annotation engine**: markers (place/drag/renumber/link), box, arrow, text, selection sync, properties panel, undo/redo. Unit-test renumbering logic.
6. **Templates + Preview**: shared page templates (cover, TOC, content, support), preview mode.
7. **PDF export**: renderer, TOC page numbers, bookmarks, fonts, export dialog, job status. Snapshot/visual test of the sample manual PDF.
8. **Issues panel** + Publish flow.

## 9. Definition of done
- Sample manual exports to a PDF that matches the design canvas (cover, TOC with correct page numbers, content pages with ①②③ aligned to steps).
- Markers stay correctly positioned when the image or page width changes.
- Japanese text renders with no tofu/fallback glyphs in PDF.
- Lint, type-check and tests pass; short README section on how to run export locally.
