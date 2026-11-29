# Manual CMS — design and handoff

Planned InkDesk module for authoring software operation manuals (screenshots,
numbered callouts, step text) and exporting them as A4 PDF in the style of
Japanese enterprise manuals.

**Status (2026-11-29):** milestones 1–5 of [implementation-plan.md](implementation-plan.md)
are implemented (source changed, built and tested locally; not packaged or
installed): data model, storage + IPC, sample manual, the Manual CMS window
(tray menu / dock right-click → Manuals), the Manual List, the editor shell
(outline with drag & drop and automatic numbering, undo/redo, autosave, cover
settings with a live A4 preview), the page editor (text, steps and notes edited
in place, screenshots by picker, drop or Ctrl+V) and the annotation engine
(numbered markers linked to steps, highlight boxes, arrows, text labels;
drag, resize, nudge, delete, selection sync and the Selection tab). Preview,
PDF export and the Issues panel (milestones 6–8) are not built yet; their
buttons are disabled.

How to run and test:

```powershell
npm run build
npm start                         # tray icon → Manuals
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
