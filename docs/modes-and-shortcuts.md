# Running and using InkDesk 1.0.0 locally

**1.1.0 update (2026-11-27, current):** Live Zoom is hidden as _Coming soon_ (`LIVE_ZOOM_ENABLED = false` in `electron/zoom-modes.cjs`); Screen snapshot is the only zoom mode, and Ctrl+4 / Ctrl+wheel / Ctrl+Alt+Up/Down zoom the snapshot. The desktop interaction toggle (`Ctrl+Alt+T`) was removed. The dock has no header: the ⋮⋮ grip opens the toolbar menu (Settings, Grid lines, toolbar views, Minimize to corner, Quit) and drags the dock. With Grid lines on, Ctrl while dragging moves freely. The Live Zoom rows and panels below describe the dormant implementation. See [current update](current-update.md) and the [1.1.0 release notes](releases/v1.1.0.md).

**Multiple-monitor fix:** the new helper no longer requires one connected monitor. Zoom targets the monitor containing InkDesk; physical monitor origins, input mapping and renderer DIP offsets were updated. Select a monitor in Settings → Phím tắt → Màn hình zoom. Older one-monitor restrictions below are historical. End-to-end mixed-DPI acceptance remains pending. See [current implementation](unscaled-live-zoom.md#multiple-monitor-update).

**2026-11-25 source update:** Fixed-size UI Live Zoom now uses a windowed Magnifier control and excludes InkDesk windows. This source change has NOT been built, signed, installed or tested. Existing helper binary evidence below applies to the previous fullscreen implementation. See [current design, shortcuts and deployment requirement](unscaled-live-zoom.md).

**Background-mode update:** Esc now hides InkDesk after safely leaving native zoom, preserving its renderer and annotations. F1 restores the app; the approved DemoPepper move to F11 resolved the F1 conflict, and real Escape/F1 keyboard tests passed. See [background mode](background-mode.md). Earlier Escape-close/reset descriptions below are superseded by this behavior.

**Native helper update:** the user approved building a separate helper EXE. The main app now selects InkDesk Native; its trusted installation and actual UIAccess=true handshake are verified, while zoom acceptance awaits one active monitor; it no longer opens Windows Magnifier automatically. See [deployment, permission and verification status](native-helper-deployment.md). The fallback note below is historical.

**Local fallback update:** Live Zoom now opens Windows Magnifier when InkDesk's native UIAccess backend is unavailable. Use Windows zoom/pan controls; see [local Magnifier behavior and verification](system-magnifier-local.md). The native permission boundary and earlier native acceptance limitations below still apply to the custom backend.

From this directory:

```powershell
npm ci
npm run dev
```

Dependencies are already present in this workspace. `npm ci` is needed only for a fresh checkout. `npm run dev` launches the actual Electron desktop overlay plus Vite on loopback. React edits hot reload; Electron edits gracefully restart after recovery persistence. Closing the desktop app stops the runner. No EXE packaging or release build is needed.

## Entry points

Open the dock's **Tùy chọn → Live Zoom & Capture** panel. It shows native capability failures, shortcut conflicts, zoom controls and monitor selection. **Đóng băng & vẽ** captures the selected monitor. The existing region zoom popup also has **Vẽ trên ảnh** to annotate that frozen region. Original **Lưu PNG gốc** remains available.

Static Capture has Excalidraw's drawing/selection/text/eraser controls, a pan button, zoom buttons and **Lưu PNG kèm nét vẽ**. The exported PNG composites the frozen background and annotations at the capture's original pixel resolution; it crops to the captured area. Marks outside the capture are omitted. Static annotations are session-local; export before closing. Closing does not change the main desktop annotation scene. Ordinary viewport changes preserve vector coordinates. Highlighting uses freehand width/opacity; a dedicated highlight tool was not present and has not been added.

Monitor selection moves the NORMAL overlay and subsequent capture to that display; its annotation scene remains in local monitor coordinates. It is not a per-monitor scene manager. Live magnification refuses multi-monitor configurations, even if a capture monitor has been selected.

## Mode and shortcut contract

Esc reset update: successful exit now cancels pending temporary-pan callbacks, closes transient overlay panels/popups, returns the main canvas to 100%/zero scroll, releases the session's global Esc binding, and requests restoration of the pre-session foreground window. Main annotations are retained. Releasing Space/Alt after Esc cannot restart the old mode. A native activation pending at the moment of exit is cancelled before its enter command is sent. Renderer and integration tests cover these paths; true magnified desktop acceptance remains subject to the native monitor capability check.

| Mode / action                       | Input ownership                                      | Defaults                                                                                 |
| ----------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| NORMAL drawing                      | Existing desktop overlay                             | Existing V/P/R/D/O/A/L/T/E, Ctrl+S/O/Z/Shift+Z                                           |
| Existing desktop interaction toggle | Underlying desktop outside dock                      | Ctrl+Alt+T                                                                               |
| Existing restore drawing            | InkDesk                                              | Ctrl+Alt+D, Ctrl+Alt+I                                                                   |
| Toggle LIVE_ZOOM_INTERACT           | Underlying application; overlay wholly click-through | Ctrl+4                                                                                   |
| Toggle LIVE_ZOOM_DRAW ↔ interaction | Original Excalidraw editor when drawing              | Ctrl+Shift+4                                                                             |
| LIVE_ZOOM_PAN                       | Explicit overlay, physical pointer drag              | Panel's Pan desktop button                                                               |
| Temporary live pan                  | Only DRAW/PAN when no text/input is being edited     | Space+drag; configurable to Alt+drag                                                     |
| Live zoom adjustment                | Only InkDesk-owned input                             | Ctrl+wheel or panel Zoom +/−                                                             |
| Exit native live modes              | Session-only global binding                          | Esc                                                                                      |
| STATIC_CAPTURE                      | Separate Excalidraw editor                           | Pan button or Space+drag; zoom controls; Ctrl+S exports; Esc closes outside text editing |

Live shortcuts and temporary live pan modifier can be changed in the panel and persist in Electron userData `live-shortcuts.json`. Reserved InkDesk commands and duplicate bindings are rejected. Registration failures roll back the old bindings and show conflicts. OS registration can detect another global registration, but cannot detect every application-local shortcut conflict: Ctrl+4 intentionally takes precedence over browser tab 4 while registered. Change the defaults if that interferes with your workflow. No extra keyboard or mouse hooks are installed.

In LIVE_ZOOM_INTERACT, Space, Ctrl+wheel, scrolling and text keys remain owned by the underlying application. Thus Space+drag is not a global interaction-mode pan gesture. Toggle into drawing first, then use temporary pan or the explicit Pan button. The dock is click-through in interaction mode as well; return with the configured Live Draw shortcut. Esc is registered only during an active native session; failure to reserve it prevents entry. Normal Space/H/wheel blocking remains unchanged.

## Native permission boundary

The current unsigned local Electron process does **not** have UIAccess, as verified by `work/native-capability.json`. Clicking Live Zoom shows the reason and leaves magnification/input unchanged. Running as Administrator does not satisfy UIAccess. Native LiveZoom acceptance requires a properly signed, manifested and securely installed UIAccess host. That deployment is outside the local/no-EXE workflow; no signature, certificate, installer or Windows policy was changed. Native DRAW/PAN/input alignment remains unverified until that deployment is supplied.

## Tests

```powershell
npm run test:local
# While npm run dev is running in another terminal:
npm run test:ui
```

Local tests include a read-only actual Windows API probe; other native-transform tests use deterministic adapters. Renderer tests use installed Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe` and Vite at `http://127.0.0.1:5173`. Reports and a static editor preview are under `work/`. These tests do not constitute Notepad, browser, multi-monitor or CAD acceptance.

Ctrl+F1: Clear all cho scene desktop, dùng cùng thao tác với icon thùng rác và giữ Ctrl+Z để khôi phục. Đây là phím tắt toàn Windows khi InkDesk đang chạy, không tự hiện app. Các nét vẽ trên ảnh chụp riêng không bị xóa bởi nút Clear all của scene desktop.

## Dock order (2026-12-05, source changed; unit-tested, not yet run in the real app)

The dock is grouped, with a separator between groups: **draw** (Select, Pen, Rectangle, Diamond, Ellipse, Arrow, Line, Text, Listing, Eraser, More tools) · **present** (Laser pointer K, Spotlight S, Fading ink Shift+F) · **capture** (Screenshot, Record) · **history** (Undo, Redo) · Clear all. The laser pointer is still a drawing tool (same shortcut, arrow settings); only its button moved. The custom dock view lists the controls in the same order (`DOCK_ITEMS` in `src/features/toolbar/dockView.js`).

Laser pointer vs fading ink: the laser is a tool for pointing (a temporary arrow that vanishes about 1 s after release, never added to the drawing, no undo). Fading ink is a mode for any tool (pen, shapes, text): real drawing items that stay 2–10 s, then fade out and are removed.

## Spotlight (2026-12-05, source changed; unit-tested, not yet run in the real app)

S (when the overlay has focus, not while typing) toggles the spotlight: the screen dims except a circle around the pointer. Shift+S changes its size (small / medium / large); size and darkness are also in Settings, and the dock has a Spotlight button (hideable in the custom dock view). The layer is paint-only (`pointer-events: none`), sits above the canvas and below the dock, follows the pointer in desktop pass-through mode too (Electron forwards mouse moves), and is not shown over region selection, capture or Static Capture. Code: `src/features/spotlight/`; tests: `tests/spotlight.cjs`.

## Fading ink (2026-12-05, source changed; model unit-tested, not yet run in the real app)

Shift+F (when the overlay has focus) or the dock button toggles fading ink: everything drawn while it is on (pen, shapes, arrows, text) stays for the hold time (2 / 3 / 5 / 10 s, Settings), fades out over 0.8 s and is removed. Items present before it was switched on and Listing markers/labels never fade; an item being drawn, typed or selected stays at full opacity and its clock restarts. Fading and removal are not undo steps. Switching it off keeps what is still visible at full opacity. Code: `src/features/fading-ink/`; tests: `tests/fading-ink.cjs`.

## Screen recording (2026-12-05, source changed; unit-tested with fake Electron APIs, not yet run in the real app)

The dock's Record button records the monitor the overlay covers (desktop + drawings) with MediaRecorder: MP4 (H.264) when the recorder supports it, WebM otherwise; 30 fps, no audio, stops on its own after 5 minutes. The button turns red with the elapsed time; pressing it again stops and opens a save dialog in Videos ("InkDesk YYYY-MM-DD HH.MM.SS.mp4"), then a note offers Open / Show in folder. `electron/screen-recorder.cjs` grants getDisplayMedia only to the overlay window, only right after it armed a recording (single use, 8 s), only for its monitor, never with a picker; only clips saved this session can be opened. The dock itself is visible in the recording. GIF output is not implemented. Tests: `tests/screen-recorder.cjs`.
