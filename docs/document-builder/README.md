# Document Builder (Document Mode)

Multi-page document editor for PDF manuals, guides and technical documents,
inside the Manual CMS window: list → **New document**, route `#/documents/:id`.
Architecture and the choice of approach: [assessment.md](assessment.md).

**Status (2026-11-30):** phases 1–4 implemented in source and built
(`npm run build`). Tested: model suites, browser UI suite, browser PDF suite,
and a real-Electron PDF export (see _Tests_). Not packaged or installed; not
tried by hand in the packaged desktop app.

## How it works

- Pages are drawing-editor **frame** elements on InkDesk's own Excalidraw
  canvas (a separate editor instance, like the screenshot editor). Every
  existing drawing tool, the properties panel, the library, copy/paste and
  undo/redo work on pages unchanged. Content belongs to a page through the
  frame (`frameId`), so dragging between pages is the editor's own behaviour.
- Page settings live on the frame (`customData.inkdesk.page`): paper size,
  orientation, margins, bleed, gutter, safe area, background, grid, guides,
  ruler origin, master link, page variables, order. Structure, document
  variables and saved page templates live in one hidden, locked data element
  (`inkdesk-document-data`). Because all of it is scene data, **undo / redo,
  save and load cover every operation** (pages, guides, grids, layout,
  structure, masters, variables).
- Units: mm is the document unit; canvas units stay CSS px at 96 dpi, so an
  A4 frame is exactly 793.70 × 1122.52 units and existing drawings keep their
  sizes. `model/coords.js` converts screen ↔ viewport ↔ canvas ↔ page mm ↔
  container ↔ PDF pt; zoom/pan only change the viewport transform.
- Editor-only layers (sheets, shadow, grid, margins, bleed, safe area, gutter,
  guides, snap lines, read-outs, rulers) are canvases around the drawing
  editor, never scene elements, so they cannot reach the PDF.
- Derived content is recomputed after every change (`maintain` in
  `canvas/DocumentCanvas.jsx`): master-page instances, auto layout, dynamic
  text. It is a pure function of the scene, so undo simply recomputes it.

## Features

**Phase 1 — canvas.** Paper sizes A0–A6, B0–B6, Letter, Legal, custom;
portrait/landscape; independent page sizes; margins (guides only), bleed,
binding gutter, safe area, background, lock, name, order, duplicate. Grids per
page: line, square, dot, column, row, baseline, modular, custom; spacing
presets 0.5–20 mm, major interval, subdivisions, offset, colours, opacity,
thickness; visibility and snapping independent; density drops when zoomed
out. Rulers (mm/cm/in/pt/px, zoom-aware, pointer and selection indicators,
movable origin). Guides: drag from rulers, exact input, move, duplicate,
lock, delete (drag back to the ruler), clear; inherited from master pages.
Snapping while moving and resizing to grid, guides, margins, page edges and
centre (plus the editor's own object/equal-spacing snapping), threshold in
screen px, Ctrl to override, overflow "allow" or "keep inside the page".
Transform inspector: X/Y with a 3 × 3 reference point, W/H with aspect lock,
rotation, z-order, lock, visibility (visible / hidden / editor only / print
only); arrow-key nudge in mm (Shift = fast). Status bar: page n/total with
prev/next, pointer and selection in the unit, unit switch, zoom.

**Phase 2 — layout.** Containers are ordinary rectangles with a layout
(`model/layout.js`): absolute (free), horizontal, vertical, flex
(direction, reverse, wrap), grid (fr tracks, row/column spans, auto flow,
auto fit/fill), overlay, flow. Gap, row/column gap, padding, justify, align;
items: fixed / hug / fill / percent sizing, grow, shrink, basis, align-self,
min/max, margin. Hug containers size to content; nesting to any depth; mode
changes keep children. Drag-and-drop into and out of containers (deepest
container under the drop, cycle-safe), reorder by drop position, contents
follow a dragged container, column boundaries draggable on the canvas.
Library (left "Layout" tab): 57 presets in five categories, all generated
from one data format (`model/presets.js`) — basic containers, page frames,
11 column presets, 7 grid presets, 14 composite layouts — with search,
previews drawn by the real engine, favourites, recently used, saved custom
components, drag onto a page or click.

**Phase 3 — document structure.** Hierarchy (volume, part, chapter,
section, subsection, topic, subtopic, appendix, page/section groups) with
numbering, page links, collapse, reorder, indent/outdent, duplicate,
drag-and-drop. Dynamic text: any text containing `{{…}}` — page
current/total/counter, chapter/section numbers and titles, document and
software variables, dates, figure/table numbers, TOC, list of figures/tables,
index (`{{term:…}}`), cross references (`{{ref:…}}`), custom, page and master
variables, fallbacks (`{{key|fallback}}`). Structure components (34) to drag
onto pages: all dynamic fields plus header, footer, body, sidebar, footnote,
endnote, background/overlay layers, watermark, placeholder, content slot.
Master pages (9 types) with inherited, locked content, inherited settings and
guides, content slots, local overrides, reset, detach, apply to current / all
/ odd / even / range. 16 page templates + save a page as a template. Pages
panel: thumbnails, multi-select with batch delete / duplicate / lock / paper
size. Arrangements: vertical, horizontal, grid, two-page spreads, free;
page isolation, preview mode, fit page / width / all. Layers panel.

**Phase 4 — PDF.** Export dialog: all, current, selected pages, range,
chapter, section; image quality 96/150/300/600 DPI (downsampling only);
bookmarks from the structure; optional watermark. Each page is printed as
vector SVG from the drawing exporter at its exact size (CSS named pages, so
one PDF mixes sizes and orientations); text stays text with fonts embedded;
TOC entries link to their pages; element links become PDF links; the PDF
title is the document title. Desktop: hidden print window + `printToPDF`
(`electron/manual-export.cjs`). Browser (`npm run dev:web`): the print view
`#/docprint/:id` opens and the browser saves the PDF.

**HTML export (2026-12-05, source changed; unit-tested with fake Electron
APIs, not yet run in the real app).** The export dialog's format choice adds
"Web page (HTML)" in the desktop app: the same hidden print window lays the
pages out, then `electron/html-export.cjs` wraps its markup in one
self-contained `.html` file (inline SVG pages with embedded fonts and images,
a contents sidebar from the bookmarks, TOC links, no scripts, opens offline).
Pages scale down to the window width on narrow screens. `tests/html-export.cjs`.

**Replace screenshot (2026-12-05, source changed; model unit-tested, not yet
run in the real app).** With one image selected, the Transform tab offers
"Capture again" (InkDesk capture; only the picture is used, drawings made
during that capture are dropped) and "Choose image…". `model/replaceImage.js`
fits the new picture into the old box (top-aligned, centred across, so the
layout below never moves) and moves every item drawn on top of the old image
(Listing markers, arrows, callouts; bound text with its container) to the
same relative spot on the new picture, keeping its size. Undo restores both.

## Files

`src/features/document/` — `DocumentEditor.jsx` (shell, operations,
autosave), `canvas/` (DocumentCanvas, layers, elements, render, store),
`model/` (units, coords, schema, grid, snap, guides, pageOps, transform,
layout, presets, structure, variables, masters, templates, exportPlan —
pure modules), `panels/` (pages, structure, library, masters/templates,
layers/variables, page, transform, layout, grid & guides, document, status
bar, fields), `print/` (DocumentPrint, DocPrintPage, ExportDialog), i18n
(EN/VI complete, JA partial with English fallback). Touched outside:
manuals router / app / list / api / print view, `electron/manuals.cjs`
(list summary), `electron/manual-export.cjs` (document export options),
`src/shared/ui/Icon.jsx` (icons).

## Tests

```powershell
node tests/document-model.cjs       # 75: units, coordinates, nested transforms, snapping, pages, serialization
node tests/document-layout.cjs      # 32: layout engine, nesting, re-parenting, presets
node tests/document-structure.cjs   # 42: structure, dynamic text, TOC, masters, templates, spreads
node tests/document-ui.cjs          # 42: Playwright, needs a build (port 4176)
node tests/document-pdf.cjs         # 15: Playwright print → PDF page sizes, fonts, links, bookmarks (port 4177)
npm run test:document-electron      # 5: real Electron export, A4 + A3 landscape in one PDF
```

The model suites are in `npm run test:local`, the browser suites in
`npm run test:ui`.

## Known limitations

- Exported page sizes are within about 0.2 mm of nominal: Chromium rounds
  page boxes to whole CSS pixels (A3 landscape 1191.12 × 841.92 pt instead of
  1190.55 × 841.89).
- The CMS page's Content-Security-Policy blocks the drawing SDK's WebAssembly
  font subsetter, so PDFs embed whole fonts (larger files). Allowing
  `'wasm-unsafe-eval'` would enable subsetting; it was left unchanged.
- PDF author/subject metadata are not written (`printToPDF` only sets the
  title). Bleed is shown in the editor but not printed (export clips to the
  trim box).
- Clipping is document-wide (the drawing SDK clips all frames or none).
- Snapping of rotated elements while resizing, and lock position / size /
  rotation separately, are not available (lock is all-or-nothing). Flip and
  scale fields are not in the inspector (the editor's own flip actions work).
- Structure titles and variables are edited in panels; their undo steps are
  the editor's own (Ctrl+Z on the canvas or its Undo button).
- Performance work is limited to viewport culling of editor layers, cached
  page SVGs and batched panel updates; no virtualization of very large
  documents (hundreds of pages) has been measured.
