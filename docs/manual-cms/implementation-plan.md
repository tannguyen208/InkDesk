# Manual CMS — implementation plan

**Status (2026-11-29):** approved (separate InkDesk window, bundled fonts).
Milestones 1–6 implemented and tested locally; 7–8 and the single-window merge implemented and built but not run or tested.

Deviations found while building 1–2:

- Fonts are imported from `@fontsource/*` CSS by `src/manuals.jsx` and bundled
  by Vite (a `manual-fonts-woff2-only` plugin drops the unused `.woff`
  fallbacks), instead of being copied by `scripts/assets.cjs`.
- `manuals.html` is a second Vite page (`build.rolldownOptions.input`), not
  `index.html?view=manuals`, so `main.jsx` and the overlay bundle are untouched.
- UI strings live in `src/features/manuals/i18n.js` (shared UI language,
  feature-local catalogs) instead of the overlay catalogs.
- Seed screenshots are SVG mock screens (`seed/screens.js`); the sample's
  step texts for pages not shown in the design were written to match.
- Milestone 3 already includes first versions of the A4 page templates
  (`templates/pages.jsx`, in pt units so 595×842 = A4) because the canvas and
  the cover preview need them; milestone 6 completes them with pagination.
- Content page heading: the design shows `NN` + chapter title, the handoff text
  says `NN` + page title. Both are printed: `NN` + chapter title as the heading
  (an `<h1>` on the chapter's first page only, for one PDF bookmark per
  chapter) and the page title below it as an `<h2>`.
- Undo/redo always uses the editor history, also inside text fields; typing in
  one field is one step until a 1 s pause; 100 steps are kept.
- Page text is edited in place on the A4 page (contenteditable), not in side
  fields, so what is typed is what prints. Typing `[OK]` or `**bold**` becomes
  formatting when the field loses focus; the toolbar has Bold and `[ ]`.
- Deleting a step that has a marker asks: delete both, or keep the marker
  (it keeps its number with an empty step). Steps without a marker show a
  dashed number in the editor only.
- Replacing a screenshot keeps its annotations (relative coordinates).
  Ctrl+V fills the first empty slot, else the last clicked image.
- Annotations: a drag shows a live preview and changes the document once on
  release (one undo step). Placing a marker while a step without a marker is
  selected links that step instead of adding one. Box/arrow handles work with
  any tool; text labels are edited in the Selection tab. Arrows/boxes are SVG
  in percentage coordinates (undistorted arrowheads in the PDF). Marker size
  is in pt (default 22).
- Pagination (`model/paginate.js` + `templates/document.jsx`): a hidden
  measuring pass renders every page at A4 width with unlimited height
  (debounced 250 ms) and reports block positions; the planner splits pages
  greedily (blocks: head, screenshots, each step, each note; the image-left
  layout is one block). Continuation sheets repeat the header and footer and
  show "NN chapter title（続き）". A long TOC continues on a second TOC page.
  A measurement that no longer matches the page's blocks is ignored, so a
  freshly added step is never dropped; `plan.complete` tells the PDF export
  (milestone 7) when the layout is current. The editor shows overflowing
  pages at full height with a warning; Preview and the outline use the real
  page numbers.
- Preview is `#/manuals/:id/preview`, rendered by the editor component with
  the live document (no reload, no save race). "Fit width" stops at 100 %.
- PDF export (`electron/manual-export.cjs`, `print/PrintView.jsx`,
  `export/ExportDialog.jsx`): the editor and Preview send the live document
  (unsaved edits included); the list sends only the id. Main asks for the
  file name (save dialog), opens a hidden window on `#/print/<jobId>`, which
  fetches its job over IPC and signals ready only when the layout was
  measured after fonts loaded (`final`), `plan.complete` is true and every
  image is decoded; then `printToPDF` (A4, no margins, backgrounds,
  `generateDocumentOutline`, tagged PDF). Excluded Cover/Contents/Support
  pages keep the numbering. "Open PDF"/"Show in folder" only work for files
  exported in this session. The page box is now exactly 210×297 mm (595×842
  pt is 0.11 pt too tall for A4 and would add blank sheets).
- Not yet written: `tests/manuals-pdf.cjs` (real Electron export of the
  sample manual: page count, A4 MediaBox, outline, links, embedded fonts).
- Validation (`model/validate.js`), recomputed on every change from the
  document and the pagination plan. **Every issue is a warning; nothing
  blocks Publish or Export** (changed from the handoff, which blocked Publish
  on errors): cover title, version or release date missing; screenshot slot
  empty; marker whose step has no text; content cut off or spilling onto more
  sheets; step without marker on a page with a screenshot; empty step; page or
  chapter without a title; chapter without pages; no chapters. "Go to page"
  selects the page (and highlights the step) and keeps the Issues tab open;
  the outline shows an amber dot on pages with issues. Publish asks for
  confirmation (with the warning count) and sets status `published`;
  Unpublish sets `draft`; both are undoable. The export dialog shows the
  warning count.
- Not yet written: unit tests for `validate.js` and UI tests for the Issues
  tab and Publish.
- **One window, two modes (supersedes the separate CMS window).** The CMS is
  a lazy-loaded layer of the overlay window (`features/manuals/embed.jsx`,
  rendered by `App.jsx` above the drawing canvas). `setManualsMode` in
  `electron/main.cjs` switches the window: Manuals = not always-on-top,
  taskbar button, never click-through, the global hide key (Esc) released;
  Drawing = back on top at `screen-saver` level, no taskbar button, Esc
  re-registered. IPC `manuals:mode`; the tray/dock open Manuals with the
  `open-manuals` command. Manual IPC is now trusted from the overlay window.
  While Manuals is open App stops key/clipboard events at `<html>` (as for
  Static Capture) so the hidden drawing editor never acts on Delete, V/R/A/T
  or Ctrl+V; the CMS listens on `<html>` (`host.js keyTarget`) so it still
  gets them. The CMS layer unmounts on Drawing (autosave flushes); the hash
  route is kept, so it reopens where it was. `manual-window.cjs` is removed.
- **Screenshot drawings = InkDesk drawing elements (supersedes the
  milestone-5 annotation engine).** Each image has a `scene` (`frame`,
  Excalidraw `elements`, `files`); see `model/sceneSync.js`. Editing happens
  in Static Capture's manual mode (click the screenshot or **Edit drawing**):
  the full dock, Listing (numbered markers) with its notes and inspector,
  the user's current drawing style; Done/Esc/Ctrl+S returns the elements.
  Numbered markers are Listing markers; `step.markerId` is the Listing
  ellipse id; the step text is written into the Listing notes when the editor
  opens and read back on Done (new markers → new steps, deleted markers →
  unlinked steps). Marker numbers always follow step order (`relabelScene`
  rebuilds labels with Listing's own builder). The A4 templates render each
  scene with the SDK's SVG export clipped to the frame (`SceneOverlay`,
  vector in the PDF; the print view waits for `data-scene-pending`).
  Pre-scene annotations are converted on open/print (`migrateManual`). The
  old engine, the Selection tab and the separate palette/width store are
  removed.
- **Capture from InkDesk**: leaves Manuals, freezes the screen (the existing
  snip); the selected region of the desktop _without_ ink becomes the
  screenshot and the drawing elements inside it are copied (whole groups,
  bound text, Listing labels) into its scene, so they stay editable; Listing
  markers become steps. Zoomed snapshot mode falls back to a flattened
  image. Esc cancels; Manuals comes back.
- Icons: the CMS and the Static editor use InkDesk's single icon set
  (`src/shared/ui/Icon.jsx`, Lucide geometry, ISC — `assets/LUCIDE-LICENSE.txt`,
  now in THIRD-PARTY-NOTICES with the Inter and Noto Sans JP OFL licenses).
  Toolbar, page, preview and editor-dock actions are icon-only buttons with
  aria-label and tooltip; dialog actions, tabs, menus (icon + text) and the
  main calls to action (New manual, Publish) keep their text.
- Capture from InkDesk keeps the Manuals layer mounted but hidden during the
  snip (unmounting it lost the result).
- Not yet updated: `tests/manuals-model.cjs` and `tests/manuals-ui.cjs` still
  exercise the removed annotation engine.
- `tests/manuals-ui.cjs` falls back to Edge when Chrome is not installed and
  starts its own `vite preview` on port 4175.

The handoff assumes a web app with a server, DB/ORM, router and auth. InkDesk is
none of these: it is an offline, Windows-only Electron app (React 18, Vite, plain
JS, no router, no state library, no lint/type-check beyond Prettier, tests as
plain `node tests/*.cjs` scripts). This plan maps every handoff requirement onto
the existing conventions instead of adding a new stack.

## 1. Stack mapping

| Handoff assumes                       | InkDesk equivalent                                                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web routes `/manuals`, `/manuals/:id` | A separate **normal (framed, resizable, taskbar) BrowserWindow**, opened from the tray menu and the dock menu. Same `index.html` with `?view=manuals`; `main.jsx` branches **before** importing the Excalidraw SDK. Hash routes `#/manuals`, `#/manuals/:id`, `#/manuals/:id/preview` handled by a ~40-line router. |
| DB / ORM / migrations                 | One JSON document per manual under `%APPDATA%\inkdesk\manuals\<id>\manual.json` + `assets\<assetId>.<ext>`. Written with the existing `writeDurably` pattern (temp file + rename). A `schemaVersion` field + an upgrade function replaces migrations.                                                               |
| REST API                              | IPC channels `manuals:*` in a new factory-injected `electron/manuals.cjs` (`list`, `get`, `create`, `save`, `duplicate`, `delete`, `asset:add`, `export`). Reorder is done in the document model and saved as a whole document (atomic, no partial-reorder races).                                                  |
| Asset URLs                            | A privileged `inkdesk-asset://<manualId>/<assetId>` protocol (`protocol.handle`), added to the CSP `img-src`. Images are copied in, never referenced in place.                                                                                                                                                      |
| Auth / `createdBy`                    | OS user name (`os.userInfo().username`).                                                                                                                                                                                                                                                                            |
| Puppeteer + Paged.js                  | Electron's own Chromium: a hidden BrowserWindow loads `?view=manual-print&id=…`, the same React page templates as Preview, then `webContents.printToPDF({ pageSize: 'A4', printBackground: true, generateDocumentOutline: true })`. No Puppeteer, no Paged.js.                                                      |
| Job queue                             | In-process export in the main process with progress events over IPC; one export at a time.                                                                                                                                                                                                                          |
| Fonts from Google Fonts               | Bundled offline: `@fontsource/inter` and `@fontsource/noto-sans-jp` (woff2, subset by unicode-range) copied to `dist/fonts/` by `scripts/assets.cjs`, like the existing Excalidraw fonts.                                                                                                                           |
| i18n                                  | Existing `src/shared/i18n` catalogs (vi / en / ja), new `manuals.*` keys. Manual _content_ language (`ja`/`en`/`vi`) is separate from UI language.                                                                                                                                                                  |
| Lint / type-check                     | `npm run format:check` + test suites. No TypeScript is introduced; the data model is documented with JSDoc typedefs.                                                                                                                                                                                                |

## 2. Pagination (the core of "Preview = PDF")

One pure module, `paginate.js`, turns the manual into a list of physical A4
pages, used by both Preview and the print window:

1. Fixed pages: Cover (p.1), Contents (p.2, may grow to more pages), content
   pages, Support & Legal (last).
2. Each content page is rendered off-screen at true A4 size (210×297mm at 96dpi);
   blocks that overflow the content box move to a continuation page with header
   and footer repeated, and an Issues warning is raised.
3. Page numbers are assigned after layout; the TOC is rendered from them
   (rows link to `#page-n`, which Chromium turns into internal PDF links).
   If the TOC itself grows by a page, numbering is recomputed once more.
4. Chapter titles are `<h1>` and page titles `<h2>` so
   `generateDocumentOutline` produces bookmarks per chapter/page.

Annotations are absolutely positioned HTML/SVG over the image using relative
(0..1) coordinates, so they stay vector in the PDF and stay aligned at any width.

## 3. Files

```text
electron/
  manuals.cjs              storage, IPC handlers, asset protocol, seed (factory-injected)
  manual-export.cjs        hidden print window, printToPDF, progress, save dialog
  main.cjs, preload.cjs    wire-up: tray + dock menu entry, window.inkdesk.manuals.* bridge
src/
  main.jsx                 branch on ?view= before SDK import (lazy import of App)
  features/manuals/
    model/                 schema.js (JSDoc types, defaults, upgrade), ops.js (pure edits:
                           add/move/delete chapter/page/step/marker), numbering.js
                           (marker ⇄ step renumbering), validate.js, paginate.js, history.js
                           (undo/redo, 50+ steps), richText.js (segments: text | bold | uiLabel)
    store/                 useManualStore.js (useReducer + history + 1s debounced autosave)
    router.js
    list/                  ManualList.jsx, filters, row menu, empty state
    editor/                EditorShell.jsx, TopBar.jsx, Outline.jsx (pointer-event DnD),
                           PageCanvas.jsx, AnnotationLayer.jsx, AnnotationToolbar.jsx,
                           PropertiesPanel.jsx, IssuesPanel.jsx, CoverSettings.jsx, RichTextEditor.jsx
    templates/             CoverPage.jsx, TocPage.jsx, ContentPage.jsx, SupportPage.jsx,
                           Marker.jsx, pages.css (shared by editor, Preview and print)
    preview/               Preview.jsx (thumbnails, zoom, page nav)
    export/                ExportDialog.jsx
    print/                 PrintView.jsx (renders all pages, signals "ready" to main)
    manuals.css            CMS chrome styles, scoped under .mc-root, loaded only by the
                           manuals view (the overlay's ordered index.css is not touched)
    seed.js                the 3Dイラスト sample manual (Ver. 1.20.00, chapters 01–05)
tests/
  manuals-model.cjs        numbering, ops, history, validation, richText, paginate math
  manuals-store.cjs        electron/manuals.cjs against a temp dir (CRUD, duplicate, assets, seed)
  manuals-ui.cjs           Playwright against vite preview: list, editor, marker place/drag/renumber
  manuals-pdf.cjs          real Electron: export the seed manual, check page count, TOC numbers,
                           embedded fonts (no fallback), outline; PNG snapshot of p.1–3 to work/
```

Dependencies added: `@fontsource/inter`, `@fontsource/noto-sans-jp` (fonts only).
No router, state, DnD, rich-text or PDF libraries.

## 4. Milestones (handoff §8, adapted)

1. **Data + IPC**: schema, storage, assets protocol, seed, `manuals-store` + `manuals-model` tests.
2. **Window + Manual List**: CMS window, tray/dock entry, list/filters/menu, New/Duplicate/Delete (Delete moves the folder to the Recycle Bin via `shell.trashItem`, with a confirm).
3. **Editor shell**: 3 panes, outline DnD + auto numbering, autosave, cover settings.
4. **Page editor**: layouts, image drop/pick/Ctrl+V, steps, notes, rich text.
5. **Annotation engine**: marker/box/arrow/text, renumbering, selection sync, properties, undo/redo.
6. **Templates + Preview**.
7. **PDF export**: print window, pagination, TOC/bookmarks, fonts, export dialog, PDF test.
8. **Issues panel + Publish**.
9. Docs: README section + `docs/manual-cms/README.md` status update, user guide note in `HUONG-DAN.md`.

Each milestone ends with `npm run format:check`, the relevant suites and a build.

## 5. Out of scope (disabled placeholders)

Capture from InkDesk, AI suggest, version history, review workflow, translation,
themes, HTML export. `Page.sourceScreenId` is kept nullable in the schema.
