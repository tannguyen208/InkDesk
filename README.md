# InkDesk

**Transparent, always-on-top desktop annotation overlay for Windows.** Draw, highlight, zoom, and capture anywhere on your screen — on top of any app — powered by the [Excalidraw](https://github.com/excalidraw/excalidraw) engine.

InkDesk turns your whole desktop into a whiteboard. Open it and a transparent layer covers the monitor under your cursor, floating above normal windows with the pen ready. Perfect for presentations, teaching, live demos, screen recording, design reviews, and quick markup.

![platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6)
![electron](https://img.shields.io/badge/Electron-45-47848F)
![license](https://img.shields.io/badge/license-MIT-green)

> **Download:** grab the latest installer from the [**Releases**](https://github.com/tannguyen208/InkDesk/releases) page.

---

## Features

- ✏️ **Draw anywhere on the desktop** — a transparent, always-on-top overlay on the monitor under your cursor. No separate whiteboard window.
- 🧰 **Full tool set** — pen, select, rectangle, diamond, ellipse, arrow, line, text, and eraser; 7 quick colors; undo/redo; duplicate/group.
- 🎚️ **Pinned properties panel** — native Excalidraw controls for stroke, background, fill, stroke width/style, sloppiness, edges, opacity, and layers.
- 🪟 **Floating dock** — compact, semi-transparent, draggable toolbar that remembers its position and collapses to a thin strip.
- 🖱️ **Desktop passthrough** — toggle click-through (`Ctrl+Alt+T`) so clicks reach the app underneath, then switch back to drawing instantly.
- 🔎 **Region Zoom (static capture)** — drag a rectangle to magnify part of the desktop. Pixels are grabbed directly via Windows GDI (no full-screen thumbnail resize), with crisp pixel edges, a **1:1** view, and **Save original PNG** at source resolution.
- 🎞️ **Static Capture** — freeze a region, draw/edit on it, zoom/pan, and export a PNG with your annotations.
- 🔬 **Live Zoom** — magnify the live desktop through a signed C# UIAccess helper, with a Windows Magnifier fallback.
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

| Key | Action |
| --- | --- |
| `F11` | Show InkDesk |
| `Shift+F11` | Show and restore the last cleared scene |
| `Ctrl+F11` | Clear all |
| `Esc` | Save the current scene, clear it, and hide to the background |
| `Ctrl+Alt+T` | Toggle **Draw ↔ Desktop passthrough** |
| `Ctrl+Alt+I` / `Ctrl+Alt+D` | Show InkDesk and enable drawing |

### While drawing

| Key | Action |
| --- | --- |
| `Ctrl+S` / `Ctrl+O` | Save / Open `.excalidraw` |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo |
| `V` `P` `R` `D` `O` `A` `L` `T` `E` | Select / Pen / Rectangle / Diamond / Ellipse / Arrow / Line / Text / Eraser |
| `Delete` / `Ctrl+D` / `Ctrl+G` | Delete / Duplicate / Group |

The system-tray icon also has commands to show the overlay and quit. If a global shortcut is already taken by another app, InkDesk notifies you.

## Build from source

Requires **Node.js 24**, npm, and Windows x64. Network access is needed for the first dependency install.

```powershell
npm install
npm run dev          # Vite + Electron with hot reload (no packaging needed)
npm run build        # Build the renderer bundle into dist/
npm start            # Run Electron against the built dist/
npm run package      # Portable folder (hardened: asar + integrity + fuses)
npm run installer    # Single NSIS Setup.exe via electron-builder -> release/
```

Build hardening (ASAR packaging, ASAR integrity, and Electron fuses) is documented in [`docs/build-hardening.md`](docs/build-hardening.md). A Vietnamese user guide is available in [`HUONG-DAN.md`](HUONG-DAN.md).

## Tech stack

Electron 45 · React 18 · Excalidraw SDK (pinned) · Vite · [Koffi](https://koffi.dev/) for direct Windows GDI/Magnification calls · a signed .NET (C#) UIAccess helper for Live Zoom.

## License & notices

Released under the [MIT License](LICENSE). InkDesk is an independent application and is **not** an official release of Excalidraw. See [`THIRD-PARTY-NOTICES.txt`](THIRD-PARTY-NOTICES.txt) for bundled third-party licenses.
