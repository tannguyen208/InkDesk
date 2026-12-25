# InkDesk

**Transparent, always-on-top desktop annotation overlay for Windows.** Draw, highlight, zoom, and capture anywhere on your screen — on top of any app — powered by the [Excalidraw](https://github.com/excalidraw/excalidraw) engine.

InkDesk turns your whole desktop into a whiteboard. Open it and a transparent layer covers the monitor under your cursor, floating above normal windows with the pen ready. Perfect for presentations, teaching, live demos, screen recording, design reviews, and quick markup.

![platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6)
![electron](https://img.shields.io/badge/Electron-45-47848F)
![license](https://img.shields.io/badge/license-MIT-green)

> **Download:** grab the latest installer from the [**Releases**](https://github.com/tannguyen208/InkDesk/releases) page. Current version: **1.6.0** ([release notes](docs/releases/v1.6.0.md)).

> [!WARNING]
> **Personal, AI-assisted (vibe-coded) project — no warranty, no guaranteed support, non-commercial intent.** Use at your own risk. Third-party resources keep their own licenses; check them before any redistribution or commercial use. Read the full [**License & Disclaimer**](DISCLAIMER.md) before using, forking or building on this code.

---

## What's new in 1.1.0

- **New toolbar** — one row of tools with a **⋮⋮ grip**: click it for the menu (Settings, Grid lines, toolbar view, Minimize to corner, Quit), drag it to move the toolbar.
- **Toolbar views** — **Full**, **Mini** (folds into a pen icon in the top-right corner, opens on click, folds back when you draw) and **Custom** (pick which buttons appear).
- **Grid lines with smart snapping** — a dragged shape snaps the side you grab (left / center / right, top / middle / bottom) to the grid. Hold **Ctrl** to drag freely.
- **Readable UI everywhere** — smallest text 11 px, the same physical size whatever Windows display scale or resolution you use, bundled UI font.
- **6 px stroke width**, screenshots reach the clipboard again, Live Zoom marked _Coming soon_.

Full details: [release notes](docs/releases/v1.1.0.md).

## Features

- ✏️ **Draw anywhere on the desktop** — a transparent, always-on-top overlay on the monitor under your cursor. No separate whiteboard window.
- 🧰 **Full tool set** — select, pen, rectangle, diamond, ellipse, arrow, laser pointer, line, text, numbered Listing markers and eraser, plus bucket fill, frame, image and shape recognition; undo/redo; duplicate/group.
- 🎚️ **Properties panel** — stroke, background, fill, stroke width (1 / 2 / 4 / 6 px), style, sloppiness, edges, opacity and layers for the active tool.
- 🪟 **Floating toolbar** — one compact row with a ⋮⋮ grip (click for the menu, drag to move); **Full / Mini / Custom** views; remembers its position.
- 📐 **Grid lines & rulers** — optional grid (10 / 20 / 40 px) where dragged shapes snap the side you grab; coordinate rulers with the cursor position.
- 🔍 **Screen-snapshot zoom** — freeze the screen at native resolution and zoom into it with Ctrl+wheel, Ctrl+4 or Ctrl+Alt+Up/Down while you annotate. (_Live Zoom of the running desktop: coming soon._)
- ✂️ **Screenshots** — Snipping Tool–style capture (rectangle, window, full screen, freeform, fixed size); every capture goes to the clipboard and `Pictures\Screenshots`, then opens in an image editor where you can draw, crop and export.
- 🔤 **Readable on any screen** — UI sizes compensate Windows display scaling against your monitor's real pixel density; the UI font is bundled. Vietnamese, English and Japanese UI.
- 💾 **Autosave & recovery** — your latest scene is restored automatically from `%APPDATA%\inkdesk\recovery.excalidraw`.
- 📤 **Export** — save/open `.excalidraw`, export annotations as transparent PNG/SVG, or save the captured desktop region as a lossless PNG.
- 🔌 **Offline-first & private** — fonts are bundled locally; **no account, no cloud sync, no telemetry, no AI.**

## Install

1. Download **`InkDesk-Setup-<version>.exe`** from [Releases](https://github.com/tannguyen208/InkDesk/releases).
2. Run it. InkDesk installs per-user (no administrator required) and adds Desktop / Start Menu shortcuts.

> ℹ️ The installer is **not code-signed yet**, so Windows SmartScreen may warn on first run. Choose **More info → Run anyway**.

**Requirements:** Windows 10/11, 64-bit.

## Shortcuts

### Global (system-wide)

| Key          | Action                                                       |
| ------------ | ------------------------------------------------------------ |
| `F11`        | Show InkDesk                                                 |
| `Shift+F11`  | Show and restore the last cleared scene                      |
| `Ctrl+F11`   | Clear all                                                    |
| `Esc`        | Save the current scene, clear it, and hide to the background |
| `Ctrl+Alt+D` | Show InkDesk and enable drawing                              |

Global shortcuts can be changed in **Settings → Shortcuts**.

### While drawing

| Key                                          | Action                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| `Ctrl+S` / `Ctrl+O`                          | Save / Open `.excalidraw`                                                           |
| `Ctrl+Z` / `Ctrl+Shift+Z`                    | Undo / Redo                                                                         |
| `V` `P` `R` `D` `O` `A` `K` `L` `T` `E`      | Select / Pen / Rectangle / Diamond / Ellipse / Arrow / Laser / Line / Text / Eraser |
| `Shift+L`                                    | Listing (numbered markers)                                                          |
| `B` `F` `9` `Shift+X`                        | Bucket fill / Frame / Image / Shape recognition                                     |
| `Ctrl+4` · `Ctrl+wheel` · `Ctrl+Alt+Up/Down` | Zoom the screen snapshot (200% ↔ 100%, step)                                        |
| `Ctrl` while dragging                        | Move freely when grid lines are on                                                  |
| `Delete` / `Ctrl+D` / `Ctrl+G`               | Delete / Duplicate / Group                                                          |
| `Enter` / `Space` on the ⋮⋮ grip             | Open the toolbar menu; arrow keys move the toolbar                                  |

The system-tray icon has commands to show the overlay and quit. If a global shortcut is already taken by another app, InkDesk notifies you.

## Build from source

Requires **Node.js 24**, npm, and Windows x64. Network access is needed for the first dependency install.

```powershell
npm install
npm run dev          # Vite + Electron with hot reload (no packaging needed)
npm run build        # Build the renderer bundle into dist/
npm start            # Run Electron against the built dist/
npm run package      # Portable folder (hardened: asar + integrity + fuses)
npm run installer    # Single NSIS Setup.exe via electron-builder -> release/<version>/
npm run test:local   # Main-process, native-adapter and logic tests
```

> **Long paths:** the NSIS step fails with `!include: could not open file` when the project lives in a very deep folder (Windows' 260-character limit). Build from a short path, e.g. `subst K: <project folder>` and run `npm run installer` from `K:\` (remove the mapping afterwards with `subst K: /d`).

Build hardening (ASAR packaging, ASAR integrity, and Electron fuses) is documented in [`docs/build-hardening.md`](docs/build-hardening.md). A Vietnamese user guide is available in [`HUONG-DAN.md`](HUONG-DAN.md).

## Tech stack

Electron 45 · React 18 · Excalidraw SDK (pinned, patched at build time by `scripts/*.mjs`) · Vite · [Koffi](https://koffi.dev/) for direct Windows GDI / DPI / window calls. A signed .NET (C#) UIAccess helper for Live Zoom lives in `native/` and is not used while Live Zoom is _coming soon_.

## License & notices

Released under the [MIT License](LICENSE). InkDesk is an independent application and is **not** an official release of Excalidraw. See [`THIRD-PARTY-NOTICES.txt`](THIRD-PARTY-NOTICES.txt) for bundled third-party licenses.

Use of this project is also subject to the [**License & Disclaimer**](DISCLAIMER.md): it is provided as is, without warranty or support, and you are responsible for verifying third-party licenses and for any commercial use.
