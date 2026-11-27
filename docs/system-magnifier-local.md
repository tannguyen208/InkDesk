# Local Live Zoom without signing InkDesk

**Status in 1.1.0 (2026-11-27):** Live Zoom is hidden in the app as _Coming soon_ (`LIVE_ZOOM_ENABLED = false` in `electron/zoom-modes.cjs`); the app does not start the native helper or Windows Magnifier. This document describes the dormant implementation kept for re-enabling Live Zoom.

**Superseded main route:** after the user approved building a native EXE, the main app now uses the [separate InkDesk Native helper](native-helper-deployment.md), without opening Windows Magnifier. This document describes the older fallback, whose code/tests remain available but which is no longer chosen automatically by the main app.

Updated 2026-11-20. This supersedes the earlier statement that all local live magnification is blocked. The custom MagSetInputTransform backend remains gated; a separate Windows-owned backend is now used when native capabilities are unavailable.

## What changed

The local app opens `%SystemRoot%/System32/Magnify.exe` using Electron `shell.openPath`. Windows Magnifier owns desktop magnification, pointer mapping, keyboard handling and its lifetime. InkDesk only switches its existing overlay between drawing and fully click-through interaction. No UIAccess token is obtained, no security setting/certificate is changed, no key injection is used, and the native setters are never called on this route.

The Microsoft Windows signature of the installed Magnify.exe was checked and valid. Through Computer Use, clicking the actual InkDesk Live Zoom button was verified to open the actual Windows Magnifier window at 100%, without the old UIAccess error. The Magnifier window runs at higher integrity than the automation helper: a test click on its zoom button did not change 100%. Therefore 200% magnification, real application input at 200%, and live vector alignment have NOT been marked verified.

## Use

1. Open `⋯ → Live Zoom & Capture → Live Zoom`, or use the configured Ctrl+4.
2. Use Windows Magnifier controls or **Win+Plus / Win+Minus** to adjust magnification. Choose full-screen using **Ctrl+Alt+F** if Magnifier remembered another view.
3. Move the pointer to follow the magnified view, or use **Ctrl+Alt+arrow keys** to pan. Windows controls tracking behavior.
4. Use the configured **Ctrl+Shift+4** to switch into InkDesk drawing, and again to return to interaction. The original Excalidraw scene is preserved.
5. **Win+Esc**, or the Magnifier window's × button, closes Windows Magnifier. InkDesk's **Thoát chế độ InkDesk** ends only its overlay session. Ctrl+4 also ends that overlay session when active. InkDesk deliberately does not terminate a Windows accessibility application that may have been in use beforehand.
6. Close Magnifier before doing a frozen screenshot test to avoid ambiguity about which desktop view is being captured.

System shortcuts are documented by Microsoft: https://support.microsoft.com/en-us/accessibility/windows/magnifier/keyboard-shortcuts-for-magnifier . The custom native route still needs UIAccess: https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-magsetinputtransform .

## Differences from the custom native controller

- InkDesk's Zoom +/− and custom drag-pan controls are disabled for this backend; use Windows' controls instead.
- No automatic 200% startup, custom cursor-centered zoom, Space-drag native pan, exact previous-transform restoration or automatic Magnifier shutdown is claimed.
- Closing Magnifier externally does not automatically end InkDesk's overlay session. End it with Ctrl+4 or restore drawing with Ctrl+Alt+I.
- Multi-monitor and mixed-DPI behavior belongs to Windows Magnifier; it has not been certified by InkDesk tests. CAD/GPU/protected surface behavior remains unverified.
- The existing native backend and its permission checks remain unchanged for a future properly provisioned host. It is not made usable by suppressing errors.

## Verification

- `tests/system-magnifier.cjs`: Windows-owned service, mode switches without native mutation, fixed executable path, launch failures, missing executable and cancellation.
- Existing native controller tests continue to reject missing UIAccess and preserve system transforms.
- Real Windows UI: InkDesk opened Magnifier successfully. Zoom/input/draw at 200% remains a manual test. Run the earlier Notepad/browser/annotation checklist using Windows Magnifier controls, and record this backend separately from the custom native backend.
