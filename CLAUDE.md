# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

InkDesk is a Windows-only (x64) Electron app that draws on a transparent, always-on-top overlay covering the desktop, built on the Excalidraw SDK (pinned `@excalidraw/excalidraw` 0.18.0-9fbeaed) + React 18. It also has a frozen-region Static Capture, and Live Zoom backed by a separate signed C# UIAccess helper. User-facing docs are in Vietnamese (`HUONG-DAN.md`, parts of `docs/`). Requires Node.js 24. Not a git repo.

## Commands

```powershell
npm run dev            # Vite on 127.0.0.1:5173 + Electron; React Fast Refresh, electron/*.cjs edits trigger graceful Electron restart
npm run dev:web        # Vite only, in a browser (no Electron desktop/capture APIs)
npm run build          # scripts/assets.cjs (copies fonts to dist/fonts) + vite build
npm start              # electron . against built dist/
npm run package        # build + portable folder via scripts/package.cjs (seals app.asar + ASAR integrity + Electron fuses — see docs/build-hardening.md; close any running InkDesk first; sign the exe only after this)
npm run installer      # build + single NSIS Setup.exe via electron-builder (config electron-builder.yml; same asar+integrity+fuses; output release/<version>/; unsigned)
npm run format / format:check   # Prettier (pinned), config in .prettierrc
```

Tests are plain Node scripts (no test framework); each `tests/<name>.cjs` runs standalone and writes outputs under `work/`:

```powershell
node tests/live-zoom.cjs   # run a single suite
npm run test:local         # all main-process/native suites (mocked Electron/Win32 APIs)
npm run test:ui            # renderer suites (Playwright driving installed Chrome at C:/Program Files/Google/Chrome)
npm test                   # real Electron smoke test (electron . --smoke-test)
```

Renderer suites (`test:renderer`, `test:ui`) expect a served build: `npm run build`, then `npx vite preview --host 127.0.0.1 --port 4174` in another terminal. The suite lists live in `scripts/test-local.mjs`.

Native helper (C# compiled with the .NET Framework `csc.exe`, no project file): `npm run build:native`, `npm run sign:native`, install via `scripts/install-native.ps1` (elevated). Rebuilding changes the EXE hash and invalidates its signature/installation — see `docs/native-helper-deployment.md`. Never run signing/install/certificate-trust scripts without explicit user approval; they change machine trust state. React changes never require rebuilding the helper.

## Architecture

Three runtime boundaries:

1. **Electron main** (`electron/main.cjs`, preload `electron/preload.cjs`) — overlay window, global shortcuts, tray, IPC, recovery file persistence. It wires in modules by factory injection (`require('./x.cjs')({ app, win, ... })`), which is how `tests/*.cjs` substitute fake Electron/Win32 APIs. Key modules: `capture.cjs`/`gdi-capture.cjs` (direct GDI region capture via `koffi`, with Electron `desktopCapturer` fallback), `overlay-visibility.cjs`, `live-integration.cjs` + `live-zoom.cjs` + `zoom-geometry.cjs` (Live Zoom session controller and physical/DIP geometry), `native-helper-client.cjs` (named-pipe IPC to the helper), `magnification-watchdog.cjs` (restores prior magnifier state if the owner dies), `system-magnifier.cjs` (fallback using Windows Magnifier). `smoke.cjs`, `benchmark.cjs`, `dev-check.cjs`, `background-check.cjs` are test/verification modes selected by CLI flags.
2. **Renderer** (`src/`) — feature modules; see `docs/code-structure.md` for boundaries. Rules that matter: `app/` owns cross-feature state and features never import `App`; `shared/` never imports features; `app/bootstrap.js` must run before any SDK import in `main.jsx`; all SDK action calls go through the `tool-settings/UnifiedToolSettings.jsx` adapter; `styles/index.css` is one ordered stylesheet — preserve selector order.
3. **Native helper** (`native/InkDesk.Native/*.cs`) — UIAccess process using the Windows Magnification API (needs trusted signature + install under Program Files). The `PROBE` build define produces a read-only binary that refuses mutating commands.

### Patching the Excalidraw SDK at build time

The pinned SDK is modified via Rolldown/Vite plugins in `scripts/*.mjs` (`pinned-properties`, `branding`, `laser-duration`, `listing-bold-fonts`, `stroke-zoom`), registered twice in `vite.config.js` (both `optimizeDeps` for dev and `plugins` for build). They match SDK source by AST/string patterns, so **upgrading the SDK version will likely break them** — and the `excalidraw-offline-fonts` transform that strips the CDN font fallback. Their combined hash becomes `__INKDESK_ADAPTER_REVISION__`. The app must work fully offline; fonts are copied locally by `scripts/assets.cjs`.

### Modes and invariants

Manuals mode (Manual CMS, `docs/manual-cms/`): the same overlay window shows the CMS as a full-window layer (`setManualsMode` in `electron/main.cjs`: not always-on-top, taskbar button, Esc released; App blocks key/clipboard events from the drawing editor). Screenshot drawings in manuals are drawing (Excalidraw) elements edited in Static Capture's manual mode; numbered markers are Listing markers whose notes are the step texts (`src/features/manuals/model/sceneSync.js`, `drawing/scene.js`).

Document Builder (`src/features/document/`, `docs/document-builder/README.md`): builder documents are stored in the manual store with `kind: 'document'`; pages are drawing frames with settings in `customData.inkdesk.page`, structure/variables in the hidden `inkdesk-document-data` element, so the drawing editor's undo/save cover everything. Pure model modules in `model/` (mm units, coordinates, snapping, layout engine, masters, dynamic `{{…}}` text) are unit-tested; PDF export prints each page as SVG through `electron/manual-export.cjs`.

From `docs/live-zoom-architecture.md` / `docs/unscaled-live-zoom.md`: NORMAL (canvas fixed at viewport (0,0), scale 1 — wheel/pan gestures are blocked so ink stays aligned with the desktop), LIVE_ZOOM_INTERACT / DRAW / PAN, and STATIC_CAPTURE (separate Excalidraw instance over an immutable captured bitmap). Never fake live zoom by enlarging a screenshot; never globally intercept Space or Ctrl+wheel. Per-item details (arrowheads, roundness, dash, stroke width) are fixed by the zoom level at creation time (`features/drawing/strokeZoom.js`).

Smart Listing (`src/features/listing/smart/`, `docs/smart-listing.md`): the Listing tool with 36 presets (format × shape × connector × rich layout), numbering groups and an element sync engine; classic circle markers stay ellipse + label. While Listing is active, N / Shift+N / R / [ ] / Esc are Listing keys (R is Rectangle otherwise), and the global Esc exits the tool instead of hiding.

Current shortcuts (supersede older docs mentioning F1/Ctrl+F1): Esc saves the scene to `last-removed.json` then clears and hides; F11 shows; Shift+F11 shows and restores; Ctrl+F11 clears all. Ctrl+Alt+D shows and enables drawing; the Ctrl+Alt+T draw/desktop toggle was removed in 1.1.0. Autosave lives at `%APPDATA%\inkdesk\recovery.excalidraw`. See `docs/current-update.md` and `docs/modes-and-shortcuts.md`.

### 1.1.0 state

Live Zoom is hidden as "coming soon" (`LIVE_ZOOM_ENABLED` in `electron/zoom-modes.cjs`, `comingSoon` in `src/features/zoom-modes/zoomModes.js`); Screen snapshot is the zoom mode. The dock has no header: the `.dock-grip` (⋮⋮) opens the dock menu on click and drags on move; Full/Mini/Custom views live in `src/features/toolbar/dockView.js`. Grid lines use Excalidraw grid mode plus `scripts/grid-anchor.mjs` (snap the grabbed side). UI sizes are `--ui-*` tokens × `--ui-k` (the monitor-DPI factor from `electron/ui-scale.cjs`); smallest text 11 px. Electron 45's clipboard is async (`clipboard.write([new ClipboardItem(...)])`; `writeImage` no longer exists). If `npm run installer` fails on a long project path, build from a `subst` drive.

Manual skill: `.claude/skills/manual-master/` (Claude Code skill) writes a manual spec, `scripts/manual-spec.mjs` checks/builds it into a `.toon` file with embedded screenshots, and Manual CMS → Import (`importToon` in `electron/manual-export.cjs`) adds it as a new manual. Manual projects go in `work/manuals/<slug>/` (git-ignored). Manual CMS → **Generate with AI** (`electron/ai-generate.cjs`, `@anthropic-ai/sdk`, user's key in safeStorage or `ANTHROPIC_API_KEY`) asks Claude for the same spec in TOON and builds it in the renderer with `src/features/manuals/model/fromSpec.js` (shared with `scripts/manual-spec.mjs`); the document editor Page tab also generates or rewrites one page (`generatePage`, `document/model/aiPage.js`); `tests/ai-generate.cjs` uses a fake SDK. Manual page templates come in 76 styles (4 base + 72 from the ppt-master example decks, `src/features/document/model/manualStyles.js`); a spec picks `style` and a page plan (`documentBuild`, `model/manualBuild.js`), built on first open by `migrate/fromManual.js`.

### Releases

Release notes (`docs/releases/v<version>.md`, also the GitHub release body) are written **100% in English**: no Vietnamese or Japanese sections or bullets, even though `HUONG-DAN.md` and parts of `docs/` stay Vietnamese. Each release uploads `InkDesk-Setup-<version>.exe`, its `.blockmap` and `latest.yml` from `release/<version>/` (see `docs/auto-update.md`).

### Documentation status

Many `docs/` files are append-only histories with dated status headers; the newest header wins. They distinguish "source changed" from "built/signed/installed/tested" — keep that distinction honest when updating them (e.g. the windowed-magnifier Live Zoom change is documented as not yet built or tested).
