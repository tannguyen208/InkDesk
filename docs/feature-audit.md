# InkDesk baseline audit — 2026-11-20

Audited the existing source at `C:/Users/uyenp/Documents/Codex/2026-11-19/ins/outputs/InkDesk` before editing it. The selected new workspace was empty. Copied that source and its installed dependencies into this workspace, excluding stale `dist`; the original source remains intact. Version remains 1.0.0. No packaged executable is being built.

## Baseline architecture

- Electron 45.4.1 main process; sandboxed/context-isolated preload; React 18.3.1 and Vite 8.3.8.
- Excalidraw 0.18.1 provides vector tools, text, selection, eraser, undo/redo and scene import/export. Custom compact dock hides its standard UI.
- Koffi 3.3.8 loads user32/gdi32/dwmapi for region-only BitBlt/GetDIBits capture. Electron desktopCapturer is the fallback.
- One transparent, always-on-top window covers the monitor nearest the cursor at launch. Interactive toolbar regions remain clickable during desktop click-through.
- Region zoom is a frozen RGBA/PNG canvas (`SharpZoomImage`); CSS scales and translates that bitmap. There is no desktop magnification or live capture stream.
- The main annotation viewport is explicitly locked to scale 1, scroll 0. Wheel, middle-drag, Space-drag and H are blocked to preserve the desktop-sized canvas.
- Ctrl+Alt+D / Ctrl+Alt+I restore drawing; Ctrl+Alt+T toggles click-through. Drawing shortcuts V/P/R/D/O/A/L/T/E and existing save/open/undo shortcuts belong to the editor.
- Recovery writes are queued and atomic. Closing waits for renderer scene persistence. Original snapshot PNG export does not composite annotations.

## Feature gap matrix (before implementation)

| Capability                                     | Existing / Partial / Missing / Conflicting | Evidence / gap                                                                           |
| ---------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Vector drawing and editing                     | Existing                                   | `src/app/App.jsx`, Excalidraw API                                                        |
| Compact transparent desktop overlay            | Existing                                   | `electron/main.cjs`, custom dock                                                         |
| Desktop clicks through annotation layer        | Existing                                   | `setIgnoreMouseEvents`, toolbar hit regions                                              |
| Frozen region capture, zoom, pan, original PNG | Existing                                   | `capture.cjs`, `SharpZoomImage.jsx`                                                      |
| Static capture annotations and composite save  | Missing                                    | Popup has bitmap only                                                                    |
| Real-time Windows desktop magnification        | Missing                                    | No Magnification API calls                                                               |
| Mouse/keyboard interaction while magnified     | Missing                                    | Bitmap zoom cannot route native interaction                                              |
| Live zoom draw/pan/interaction modes           | Missing                                    | Only drawing/click-through flags exist                                                   |
| Pan/zoom main editor                           | Conflicting                                | Intentionally blocked for NORMAL mode                                                    |
| Desktop-anchored live annotations              | Partial                                    | Original coordinates exist; magnification/input transform unimplemented                  |
| Highlight                                      | Partial                                    | Freehand with configurable opacity, no dedicated highlight tool                          |
| Multi-monitor                                  | Partial                                    | Captures launch monitor; no monitor selection; metrics changes only for original display |
| Mixed-DPI native magnification                 | Missing                                    | Capture DIP conversion exists, full-screen/input mapping does not                        |
| Configurable global shortcuts                  | Missing                                    | Three hardcoded shortcuts                                                                |
| External focus preservation                    | Partial                                    | Click-through works, toolbar/draw commands focus overlay                                 |
| Magnification crash/display recovery           | Missing                                    | No native state ownership or restoration                                                 |
| CAD/GPU latency testing                        | Missing                                    | GDI benchmark is not a LiveZoom/CAD test                                                 |

See `live-zoom-architecture.md` for decisions and `windows-acceptance.md` for post-change verification status. Baseline statuses above deliberately do not imply that new native modes have been verified.
