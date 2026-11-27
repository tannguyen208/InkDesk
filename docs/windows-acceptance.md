# Windows acceptance and known limitations

**Multiple-monitor fix:** the new helper no longer requires one connected monitor. Zoom targets the monitor containing InkDesk; physical monitor origins, input mapping and renderer DIP offsets were updated. Select a monitor in Settings → Phím tắt → Màn hình zoom. Older one-monitor restrictions below are historical. End-to-end mixed-DPI acceptance remains pending. See [current implementation](unscaled-live-zoom.md#multiple-monitor-update).

**2026-11-25 source update:** Fixed-size UI Live Zoom now uses a windowed Magnifier control and excludes InkDesk windows. This source change has NOT been built, signed, installed or tested. Existing helper binary evidence below applies to the previous fullscreen implementation. See [current design, shortcuts and deployment requirement](unscaled-live-zoom.md).

Latest native helper deployment: the signed x64 helper is installed in Program Files with protected ACLs, signature Valid and actual UIAccess=true. See [deployment evidence](native-helper-deployment.md). Current machine has two monitors, so full native zoom/input acceptance remains pending a single-monitor test; earlier permission-blocked descriptions below are historical.

Follow-up: [Windows Magnifier local mode](system-magnifier-local.md) now bypasses the need for InkDesk itself to own native transforms by using the existing Windows application. Its launch from the real InkDesk UI is verified; 200% interaction/anchoring is not. The blocked items below refer to the custom native controller, not to opening Windows Magnifier.

Date: 2026-11-20. This file separates implemented code, simulated verification and actual Windows verification.

## Current verification

| Area                                                                          | Result / evidence                                                                                                                                               |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native x64 Windows API binding                                                | Verified read-only: `work/native-capability.json`; actual 2560×1440 primary surface, UIAccess false, magnification 1, input transform disabled before and after |
| Permission denial leaves desktop unchanged                                    | Verified with actual Windows getters and local activation guard; no native setters called                                                                       |
| Geometry, cursor anchoring, pan boundaries, negative virtual origins          | Automated pure-function tests; `work/live-zoom-unit.json`                                                                                                       |
| Native session lifecycle, read-back validation, rollback, cancellation        | Automated adapter tests, not real native transforms                                                                                                             |
| Global shortcut registration/configuration/conflict rollback and lifecycle    | Automated Electron-adapter tests; `work/live-integration-tests.json`                                                                                            |
| Renderer live mode switching, temporary pan dispatch and annotation retention | Automated actual React/Excalidraw with mocked native bridge; `work/live-renderer-tests.json`                                                                    |
| Interaction-mode keyboard ownership                                           | Renderer test confirms InkDesk does not handle text/Space/Ctrl+S; actual external Windows focus/input routing still pending                                     |
| Static Capture drawing, zoom, pan and original-resolution composite export    | Automated browser test including PNG pixel checks; `work/static-capture-tests.json`                                                                             |
| Existing editor regressions                                                   | Drawing-style, fixed desktop canvas, main-process, capture and GDI suites retained                                                                              |
| Local desktop app                                                             | Launched using `npm run dev`; loopback server/native preload, source hot reload; no production build/EXE generated                                              |
| Watchdog crash recovery                                                       | Implementation present; actual signed-parent crash/recovery not tested                                                                                          |

## Manual acceptance checklist

All **pending** native scenarios below require a legitimate UIAccess host. They have not been marked passed just because controller or renderer simulations pass. Keep another way to exit the application available while testing. Record Windows build, CPU/GPU/driver, display physical bounds, scales and app integrity levels with each run.

1. **Notepad activation and typing — BLOCKED (UIAccess).** Open a disposable Notepad document. Focus it, press Ctrl+4. Confirm 200%, visible caret, correct click placement and typed text including spaces, Shift and Ctrl+A/C/V/Z. Confirm no overlay focus theft.
2. **Live pan — BLOCKED.** Enter Live Draw with Ctrl+Shift+4. Hold configured modifier and drag; release. Confirm the zoom factor stays fixed, content follows physical deltas and no mark is drawn. Test drag cancellation, releasing outside the overlay and Alt+Tab while held.
3. **Browser scrolling/shortcuts — BLOCKED.** Interact at 200%, click a text field and type. Test wheel, horizontal wheel, PageDown, Ctrl+L and browser Ctrl+wheel. None should be repurposed as InkDesk zoom in interaction mode. Test configurable alternatives to Ctrl+4 if browser tab shortcuts are important.
4. **Annotations and anchoring — BLOCKED.** In DRAW create pen, arrow, rectangle, ellipse, text, opacity-based highlight and erase a mark. Record each anchor against visible desktop content. Pan and zoom 100%→200%→400%, then return to original view; anchors must match. Existing vectors must remain editable with undo/redo.
5. **Switch back to typing — BLOCKED.** Toggle interaction without clearing vectors. Confirm target application focus and text entry; return to DRAW and verify vector IDs/positions/history remain intact.
6. **Exit and recovery — BLOCKED for actual magnification.** Test Esc, toggle off, tray quit, normal close, renderer reload/crash, native transform API failure and parent-process kill. Verify exact previous visual/input transforms, no stale global Esc, no lingering watchdog. Also kill the watchdog itself: owner must restore and leave live mode. Machine power loss cannot execute cleanup.
7. **Two monitors, mixed DPI — NOT ENABLED.** Test capture monitor selection with one monitor left of primary and scales 100%/150%. Validate physical screenshot dimensions and captures at the right edge. Live activation should explicitly refuse multi-monitor operation; do not mark mixed-DPI LiveZoom accepted until the architecture is extended and tested. Hot unplug/metrics changes must exit any native session and place NORMAL overlay on a surviving monitor.
8. **CAD/GPU application — PENDING.** Use a non-sensitive disposable model. Test windowed and borderless full-screen CAD separately, click selection, keyboard commands, wheel/pan gestures and draw over continuously updating content. Test an exclusive full-screen 3D application separately; compatibility is not guaranteed.
9. **Static Capture — browser automation PASSED; native visual spot-check PENDING.** Capture a region and a full selected monitor. Draw/edit/erase/undo, zoom and pan, save PNG. Verify original pixel dimensions and annotation placement, then close and verify the main scene. Protected surfaces can appear black; this must not be described as a successful capture of protected content.
10. **Security boundaries — PENDING.** Check standard/elevated target apps separately. UIAccess is not a guarantee that protected content is capturable. UAC secure desktop/lock screen are unsupported and should never be bypassed. Return to normal desktop and confirm sane state.

## Performance procedure

No LiveZoom FPS, latency or CAD compatibility figures are claimed. The old GDI snapshot benchmark is not a live compositor measurement. For a provisioned host, measure frame presentation/input latency at 100/200/400% over moving desktop content, during panning and during continuous ink. Record frame-time distributions, worst pause, CPU/GPU and memory for 60 seconds; compare with ZoomIt on the same workload/device. WGC is researched but not implemented; there is no video-frame IPC loop or per-frame PNG encoding.

## Remaining limitations

- Native interactive magnification is implemented behind capability checks but cannot be activated or end-to-end verified in unsigned local Electron.
- No signed UIAccess helper/host deployment is included. Development source/hot reload and version 1.0.0 are preserved.
- Native multi-monitor/mixed-DPI LiveZoom is refused, not claimed as supported; capture selection is separate.
- Live anchoring relies on Windows magnifying the annotation overlay once and routing its input back into source coordinates. This design still needs actual UIAccess validation.
- Keyboard focus restoration uses Windows foreground activation and can be denied; the controller reports the failure.
- Static scenes are session-local and have no recovery document of their own; export before closing. Main scene recovery remains unchanged.
- Protected content, elevated/secure desktop cases, exclusive full-screen GPU/CAD and actual crash watchdog behavior remain unverified.
