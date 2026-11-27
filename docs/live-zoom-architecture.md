# ADR: Windows desktop magnification alongside Excalidraw

**Status in 1.1.0 (2026-11-27):** Live Zoom is hidden in the app as _Coming soon_ (`LIVE_ZOOM_ENABLED = false` in `electron/zoom-modes.cjs`); the app does not start the native helper or Windows Magnifier. This document describes the dormant implementation kept for re-enabling Live Zoom.

**2026-11-25 source update:** Fixed-size UI Live Zoom now uses a windowed Magnifier control and excludes InkDesk windows. This source change has NOT been built, signed, installed or tested. Existing helper binary evidence below applies to the previous fullscreen implementation. See [current design, shortcuts and deployment requirement](unscaled-live-zoom.md).

2026-11-20 follow-up: an alternative Windows-owned backend now opens the installed Windows Magnifier for unsigned local development. It does not call protected setters or acquire UIAccess. See [the follow-up decision and limits](system-magnifier-local.md); the custom native backend described below remains gated.

Status: capability-gated implementation; native interactive acceptance pending a UIAccess host and suitable Windows hardware.

## Verified source capabilities

1. Microsoft lists Ctrl+4 LiveZoom and Ctrl+Shift+4 LiveDraw, with configurable hotkeys. This establishes product behavior, not ZoomIt's implementation internals: https://learn.microsoft.com/en-us/sysinternals/downloads/zoomit
2. `MagSetFullscreenTransform` changes the real desktop compositor magnification. Its offsets are physical pixels, unaffected by DPI; Windows 10 1703+ also needs `MagSetInputTransform` for mouse routing: https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-magsetfullscreentransform
3. `MagSetInputTransform` maps a destination rectangle into an unmagnified source rectangle and requires UIAccess; without it the API fails with access denied. This applies to mouse, pen and touch on current Windows: https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-magsetinputtransform
4. Read both prior states using `MagGetFullscreenTransform` and `MagGetInputTransform`: https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-maggetfullscreentransform and https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-maggetinputtransform
5. UIAccess needs a manifest, a trusted Authenticode signature and a secure install location. Administrator privileges alone are not UIAccess. An unsigned local Electron development process does not acquire it by calling an API: https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview
6. Magnification is unsupported under WOW64: https://learn.microsoft.com/en-us/windows/win32/winauto/magapi/entry-magapi-sdk
7. Windows.Graphics.Capture supplies display/window frame pools, requires support checks and handling resize/device loss. It supplies pixels, not transparent interaction or input remapping: https://learn.microsoft.com/en-us/windows/uwp/audio-video-camera/screen-capture
8. Electron provides transparent windows, click-through and focusability controls: https://www.electronjs.org/docs/latest/api/browser-window

## Decision

Keep Electron/Excalidraw and all NORMAL-mode behavior. Add a narrow native adapter and explicit controller, never fake LiveZoom by enlarging a screenshot. Require native x64 Windows and UIAccess before any screen/input transformation. Read and retain both previous transforms, reject another active magnifier, apply matching visual/input geometry, restore on failure/exit/display changes/renderer loss. A watchdog receives the prior state before native mutation and restores it if the owner process dies.

Only single-monitor native sessions are enabled initially. Physical geometry utilities cover negative coordinates and cursor anchoring, but multi-monitor/mixed-DPI full-screen input mapping is not certified and is rejected with a reason. Static capture remains available on the selected monitor with existing DIP-to-physical conversion. Display add/remove/metrics changes exit a native session before reconfiguring the overlay.

### Modes

- NORMAL: existing full-desktop annotation surface, scale 1, no scroll.
- LIVE_ZOOM_INTERACT: OS compositor magnifies content; overlay is nonfocusable and wholly click-through, including its dock. No keyboard hooks, synthetic input or wheel interception. Global toggles remain the only owned shortcuts.
- LIVE_ZOOM_DRAW: original Excalidraw scene stays at desktop coordinates and scale 1; the OS magnifies its pixels together with the desktop. Input is mapped by Windows back into source coordinates. No second renderer scaling. This anchoring model needs native end-to-end validation.
- LIVE_ZOOM_PAN: explicit input-owning overlay; physical cursor deltas pan source offsets, divided by zoom. Temporary modifier pan is limited to input-owning modes; Space typed into Notepad must remain Space. Zoom is preserved.
- STATIC_CAPTURE: separate Excalidraw instance with an immutable background image. Native desktop state stays unchanged; renderer viewport handles image/annotations together. Composite export uses the frozen original pixels and vector annotations.

### Focus and shortcuts

Interaction mode never calls focus/show on the annotation window. Drawing/pan are deliberate focus-taking operations. Store the preceding foreground window and request its restoration when returning to interaction. Windows can deny foreground activation; report native tests honestly. Register Esc globally only during a live session; if unavailable, refuse the session so an escape route is guaranteed. Additional shortcuts are validated, configurable and registered transactionally; conflicts are shown, not silently ignored. Never intercept Space or Ctrl+wheel globally.

### Alternatives

- WGC + a full-screen video window: good candidate for future GPU capture/static recording, but wrong default for this task because displaying a stream does not preserve native hit testing. Input injection would introduce UIPI, focus and coordinate problems and is not implemented.
- GDI polling: retained for explicit frozen captures only; no claim of live video performance.
- Replace Excalidraw: rejected; loses established tools and editing/history behavior.
- Disable UIAccess policies or inject into another privileged process: rejected; not needed for a correct architecture.

### Limits and deployment boundary

No signed UIAccess helper or release installer is generated in this task: the user requires local development without EXE packaging. Thus native session code can be implemented and tested with deterministic adapters, but interaction acceptance is blocked on a legitimately provisioned UIAccess host. No Windows permission or certificate settings are changed. WGC, protected/elevated windows, secure desktop, exclusive full-screen GPU content, multi-monitor magnification and mixed-DPI live mapping are not claimed as working. Secure desktop is outside this overlay's scope. Process-kill recovery depends on the watchdog remaining alive; machine termination cannot run cleanup.
