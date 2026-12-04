# Document Builder — architecture assessment

**Status (2026-11-30):** assessment written before implementation; option A was chosen and phases 1–4 are now implemented — see [README.md](README.md) for what exists, tests and limitations.

## What exists and can be reused

| Need in the spec                                                      | Existing module                                                                                                    | Reuse                                                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Free-position components (text, image, shapes, arrows, markers)       | Excalidraw SDK 0.18 (pinned, patched by `scripts/*.mjs`), `features/tool-settings/UnifiedToolSettings.jsx` adapter | Yes — the component engine, selection, move/resize/rotate, z-order, undo            |
| Fixed-size pages on an infinite canvas                                | Excalidraw **frame** elements (`exportingFrame` clips export to one frame)                                         | Yes — one frame per page, sized in px from mm                                       |
| Grid + snap                                                           | Excalidraw grid mode + `features/drawing/gridSnap.js` + `scripts/grid-anchor.mjs`                                  | Partly — the grid is global, px-based, one size; per-page mm grids need a new layer |
| Object/edge snapping                                                  | Excalidraw object snapping                                                                                         | Partly — no guides, margins or page-center targets                                  |
| Vector export of a scene                                              | `features/drawing/export.js` (`exportToSvg`), `manuals/drawing/scene.js`                                           | Yes — per-page SVG                                                                  |
| Multi-page PDF with real text, fonts (JA/VI/EN), bookmarks, TOC links | `electron/manual-export.cjs` (hidden print window + `printToPDF`), bundled Inter / Noto Sans JP                    | Yes — the PDF pipeline                                                              |
| Document storage, assets, ids, schema version                         | `electron/manuals.cjs` (`%APPDATA%\inkdesk\manuals\<id>\`), `manuals/model/schema.js` (`newId`, `SCHEMA_VERSION`)  | Yes — store a document like a manual                                                |
| Outline tree with drag & drop, numbering, TOC, page numbers           | `manuals/editor/Outline.jsx`, `model/outline.js`, `model/numbering.js`, `model/paginate.js`                        | Partly — written for chapter → page, flow layout                                    |
| i18n (EN/VI/JA), CMS shell, list screen                               | `manuals/i18n.js`, `ManualsApp.jsx`, `list/`                                                                       | Yes                                                                                 |

## What is missing

Everything specific to page layout: mm coordinate system and unit conversion, per-page grids (8 types), rulers, guides, margin/bleed/safe-area overlays, page-aware snap engine, transform inspector in mm with anchors and locks, layout containers + auto-layout engine, master pages with overrides, document variables, dynamic elements (page number, running header, TOC from structure), page templates, page manager (thumbnails, spreads, fit), PDF per-page sizes and page ranges.

## Two ways to build it

**A. Excalidraw canvas as the page canvas (recommended).** Pages are Excalidraw frames; content is ordinary Excalidraw elements, so every existing tool works unchanged. A sidecar document model (pages, masters, structure, variables, guides, layout rules) is stored next to the scene and links to elements by id (`customData.inkdesk.doc`). New React overlays draw rulers, guides, grids and margins on top of the canvas using the SDK's scroll/zoom. Auto layout is a pure engine that computes child rectangles and writes them back to elements. PDF: each frame → SVG (`exportingFrame`) → print HTML at exact mm size → existing `printToPDF`, with dynamic text resolved first.
_Risk:_ the SDK is pinned and patched by string/AST matching; deeper snapping changes (guides, margins as snap targets) need new patches that will break on an SDK upgrade. Text in SVG is selectable but not reflowed.

**B. New DOM page renderer inside the Manual CMS.** Pages are HTML at mm size with absolutely positioned elements; drawings stay embedded Excalidraw scenes. Best PDF text and layout (CSS flex/grid = auto layout for free), but every component (shape, arrow, text…) must be re-implemented for the page — the spec forbids duplicating the component engine.

## Compatibility risks

- Existing manuals (flow model, `SCHEMA_VERSION = 1`) must keep opening and exporting; the Document Builder should be a new document kind, not a migration of manuals.
- Desktop overlay drawing mode must not change: Document Mode needs its own Excalidraw instance (like Static Capture), never the overlay's.
- `styles/index.css` order, the `UnifiedToolSettings` adapter rule and the SDK patches must stay intact.
- `printToPDF` page size is per call: mixed page sizes need one print pass per size run, then a merge (no PDF library is bundled yet — adding one, e.g. `pdf-lib`, is a new dependency).

## Proposed files (option A, phase 1)

```text
src/features/document/
  model/units.js          mm/cm/in/pt/px conversion, paper sizes (A0–A6, B0–B6, Letter, Legal)
  model/coords.js         screen ↔ viewport ↔ canvas ↔ page ↔ container ↔ PDF matrices
  model/schema.js         Document, Page, Guide, Grid, Margin; ids; version + migration
  model/ops.js            pure page/guide/grid operations (undoable)
  model/snap.js           snap targets (grid, guides, margins, page edges/center) with spatial index
  canvas/DocumentCanvas.jsx   own Excalidraw instance, frames = pages
  canvas/Rulers.jsx  Guides.jsx  PageOverlay.jsx (grid, margins, bleed, names)
  inspector/PageSettings.jsx  Transform.jsx (mm, anchors, locks)  GridGuides.jsx
  pages/PagesPanel.jsx    add/insert/duplicate/delete/reorder/rename/lock
  export/pdf.js           frame → SVG → print HTML (exact mm)
electron/document-export.cjs  print + per-size passes
tests/document-model.cjs      units, coords, snap, ordering, serialization
```

## Size

The full spec (4 phases) is several weeks of work. Phase 1 alone is a substantial change and should be built, tested and reviewed before phase 2 starts.
