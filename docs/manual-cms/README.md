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
