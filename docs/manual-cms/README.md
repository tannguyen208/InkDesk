# Manual CMS — design and handoff

Planned InkDesk module for authoring software operation manuals (screenshots,
numbered callouts, step text) and exporting them as A4 PDF in the style of
Japanese enterprise manuals.

**Status (2026-11-29):** all 8 milestones of [implementation-plan.md](implementation-plan.md)
are implemented in source, and the CMS is now part of the InkDesk overlay
window (one window, two modes) instead of a second window. Milestones 1–6 were
built and tested locally before that change; milestones 7 (PDF export), 8
(Issues, Publish) and the single-window merge are built but **not run or
tested yet**. Nothing is packaged or installed.

**TOON export and import (2026-12-06, source changed; unit-tested with fake Electron
APIs, not yet run in the real app).** In the document editor, **Export** →
Format → **Data (TOON)** (after PDF and HTML, desktop app only) writes the
open manual to one `.toon` file, unsaved edits included; page range, DPI,
watermark and bookmarks do not apply. TOON
([Token-Oriented Object Notation](https://github.com/toon-format/spec)) is the
JSON data model with indentation instead of braces and uniform arrays as
tables, so it is smaller than the stored `manual.json` (about a third smaller
for the sample manual) and cheaper to give to an AI model. The file holds
`format: inkdesk-manual`, `formatVersion: 1`, `exportedAt` and `manual` with
every field of the manual (pages, drawings, structure, variables); image files
are part of the document's drawing data (embedded), so the file is
self-contained; only older-format manuals keep files in the `assets` folder,
referenced by id/file name. The
dialog then reports the size and how much smaller it is than JSON, with
**Show in folder**. **Import** (manual list header) picks a `.toon` file
exported this way, or a plain `manual.json` / `.json`, and adds it as a new
manual with a new id (importing never replaces a manual; the same file twice
gives two copies). Files that are not InkDesk manuals, of an unknown format or
from a newer `formatVersion` are refused with a reason. There is no MCP
server.
Encoder/decoder: `electron/toon.cjs` (comma delimiter, 2-space indent);
export/import: `exportToon` / `importToon` in `electron/manual-export.cjs`
(IPC `manuals:export-toon`, `manuals:import-toon`); tests: `tests/toon.cjs` (round trip of the sample
manual and 400 random JSON trees, export → import, refused files).

**Generate with AI (2026-12-07, source changed; unit-tested with a fake
Anthropic client, not yet run in the real app or against the live API).**
Manual list header → **Generate with AI** opens a dialog: what the manual is
about, optional sources (up to 5 PDF / text / PNG / JPG files picked in the
main process's own open dialog; the renderer only sees tokens), language,
size (compact / standard / full), style (or "let AI choose") and model
(Claude Opus 5.5 by default; Sonnet 5.5 and Haiku 5.5 selectable). The main
process (`electron/ai-generate.cjs`, IPC `manuals:ai-*`) calls the Claude API
through `@anthropic-ai/sdk` (streamed, adaptive thinking, effort medium,
64k max output, server-side refusal fallbacks `fallbacks: "default"` except
on Haiku, the system prompt with the TOON rules, a TOON example produced by
our own encoder and the style list as one cached block). Claude replies with
a **manual spec in TOON** (the manual-master spec format, no screenshots or
markers); the reply is unwrapped from any Markdown fence and checked with
`toon.decode`. The renderer builds it with `model/fromSpec.js` (the same
builder `scripts/manual-spec.mjs` now uses), stores it as a new manual and
opens it in the document editor. Builder or TOON errors go back to Claude
with the previous reply for up to two repair rounds; if it still fails the
reply can be saved as `.spec.toon` (fix it and build it with
`node scripts/manual-spec.mjs build`). The API key is the user's: saved
encrypted with Electron `safeStorage` in `<userData>/ai-settings.json`
(never sent to the renderer), or `ANTHROPIC_API_KEY`; without either the SDK
uses an `ant auth login` profile. Requests can be stopped. Tests:
`tests/ai-generate.cjs` (key storage, request shape, sources, decode,
repair, stop reasons, typed errors, cancel, build + store).

**Generate a page with AI (2026-12-07, source changed; unit-tested with a fake
Anthropic client, not yet run in the real app or against the live API).**
Document editor → right panel → **Page** tab → **Generate with AI**: either
**New page after** (a content page in the document's style inserted after the
active page, with a section node after the active page's section, the
screenshot frame kept for a capture, then intro, numbered steps and notes) or
**Rewrite this page** (the page's own text is replaced; images, drawings,
shapes, container labels, locked text and `{{…}}` fields stay; the text starts
below the lowest image; the page and its section are renamed). Claude gets
the manual title, product, chapter, the list of page names and, for a
rewrite, the page's current text, plus optional source files, and replies
with `{ title, intro, steps, notes }` in TOON (`generatePage` in
`electron/ai-generate.cjs`, IPC `manuals:ai-generate-page`). The reply is
checked by `buildPageFromSpec` (`model/fromSpec.js`; errors go back for up to
two repair rounds) and laid out by `document/model/aiPage.js`. Each apply is
one undo step. The API key and model are shared with Generate with AI in the
manual list. Tests: `tests/ai-generate.cjs` (45 checks with the manual flow).

**Test fix (2026-12-07).** `tests/manuals-model.cjs` still loaded
`model/geometry.js` (annotation move/resize helpers of the old image editor),
which was removed when screenshot drawings moved to the drawing editor;
nothing in `src/` uses it. The stale geometry checks were removed; the suite
passes again (75 checks).

**manual-master skill (2026-12-06, source changed; scripts and import
unit-tested, the skill itself not yet run end to end with a model).** A
Claude Code skill in `.claude/skills/manual-master/` writes manuals for this
app from source material: sources → ⛔ contract gate (title, language,
scope, size) → ⛔ outline gate (one task per page, ≤ 8 steps) → a short
`manual.spec.json` (chapters → pages → steps in markup, notes, screenshot
paths, marker positions) → `node scripts/manual-spec.mjs check|build` → a
`.toon` file for **Import**. The build embeds the screenshots and logo
(`assetData`, base64); Import stores them as assets of the new manual and
relinks pages and logo; markers become Listing markers when the manual is
opened. Writing rules: `.claude/skills/manual-master/references/`. The
workflow is adapted from ppt-master (github.com/hugohe3/ppt-master, MIT);
no code was copied. Tests: `tests/manual-spec.cjs` (spec errors and style
warnings, CLI, import into a real store with images).

**Styles and page plans for the skill (2026-12-06, source changed;
unit-tested, not yet run end to end with a model).** A spec may pick one of
the 76 manual styles (`style`), a cover design, front matter, chapter
openers, back matter, troubleshooting / specs rows and variables; the
manual is drawn that way when first opened. Agent references:
`.claude/skills/manual-master/references/templates.md` and `styles.md`;
live lists: `node scripts/manual-spec.mjs styles [filter]` / `templates`.

Inside InkDesk: tray menu or dock right-click → Manuals switches the overlay
window to **Manuals mode** (the CMS covers the window, the window leaves
always-on-top and gets a taskbar button, Esc belongs to the CMS);
**Drawing** in the CMS header switches back (the drawing overlay returns on
top; the CMS reopens where it was). Screenshot drawings are InkDesk drawing
elements edited in the Static Capture image editor (click a screenshot or
**Edit drawing**): all desktop drawing tools, numbered markers are Listing
markers and their notes are the step texts (synced both ways).
**Capture from InkDesk** snips the screen into the current page; the drawings
inside the snip stay editable and Listing markers become steps. `manuals.html`
remains as the standalone page for the browser preview and the hidden PDF print window.

How to run and test:

```powershell
npm run build
npm start                         # tray icon or dock right-click → Manuals
npm run dev:web                   # then open http://127.0.0.1:5173/manuals.html (in-browser store)
node tests/manuals-model.cjs      # model, renumbering, sample manual
node tests/manuals-store.cjs      # storage, IPC guard, asset protocol
node tests/manuals-ui.cjs         # Playwright, needs a build; Chrome or Edge
npm run test:manuals-electron     # real Electron window, protocol, fonts, seeding
```

Manuals are stored in `%APPDATA%\inkdesk\manuals\<id>\` (`manual.json` +
`assets\`). Deleting a manual moves its folder to the Recycle Bin.

| File                                                   | Content                                                                                                                                                  |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [implementation-plan.md](implementation-plan.md)       | Approved plan: how the handoff maps onto the Electron app, files, milestones                                                                             |
| [handoff.md](handoff.md)                               | Implementation handoff: screens, PDF output spec, data model, design tokens, validation, out-of-scope items, sample data, milestones, definition of done |
| [design/Main.dc.html](design/Main.dc.html)             | Manual Editor (outline · A4 page canvas with markers · properties), 1440×900                                                                             |
| [design/Dashboard.dc.html](design/Dashboard.dc.html)   | Manual List, 1440×900                                                                                                                                    |
| [design/PdfCover.dc.html](design/PdfCover.dc.html)     | PDF p.1 — Cover (A4)                                                                                                                                     |
| [design/PdfToc.dc.html](design/PdfToc.dc.html)         | PDF p.2 — Contents / 目次 (A4)                                                                                                                           |
| [design/PdfContent.dc.html](design/PdfContent.dc.html) | PDF p.3+ — Content page (A4)                                                                                                                             |
| [design/canvas.json](design/canvas.json)               | Board layout of the design canvas                                                                                                                        |

The `*.dc.html` files are the design source exported from the design canvas
(linked at the top of the handoff). They are a visual reference for markup,
spacing and colors, not production code: they rely on the canvas runtime
(`support.js`, not included) and load Inter / Noto Sans JP from Google Fonts,
so opening them directly in a browser shows unstyled or partial screens. Use the
canvas link to view them as designed.

These files are kept exactly as delivered and are excluded from Prettier
(`.prettierignore`).
