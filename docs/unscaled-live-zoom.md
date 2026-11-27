# Live Zoom with fixed-size InkDesk UI

**Status in 1.1.0 (2026-11-27):** Live Zoom is hidden in the app as _Coming soon_ (`LIVE_ZOOM_ENABLED = false` in `electron/zoom-modes.cjs`); the app does not start the native helper or Windows Magnifier. This document describes the dormant implementation kept for re-enabling Live Zoom.

## Current coordinate model (latest user clarification)

This supersedes the fixed screen-overlay and per-item creation-scale experiments below. Elements are stored in the original desktop coordinate system: a polygon at (1200, 900) keeps that x/y and its original width, height, vertices, stroke width and font size when zoom/pan changes. Only the canvas camera follows the native desktop camera. Screen position is (world position - camera offset) × zoom; physical monitor offsets are converted to Electron DIP. The toolbar and property UI remain unscaled. Pointer-to-scene conversion is handled by the SDK viewport, not compressed event coordinates. New objects are not normalized by inverse creation zoom. Listing and Laser use ordinary scene geometry again. Existing saved element data is not rewritten or migrated.

Source change: 2026-11-25. Subsequently built and packaged at the user's request. The updated x64 helper was built, signed using the existing trusted development certificate, and installed in Program Files. Its installed SHA-256 is F53B22D81FD5132877310CB1095DCF584FEE74B4C26DCA09E761986664D332A0; Authenticode is Valid. An authenticated read-only handshake confirmed UIAccess=true and unscaledOverlay=true. That first build retained the one-monitor gate; the subsequent installed multiple-monitor fix is documented below. Actual zoom/input/annotation acceptance was not performed. Evidence: work/zoom-build-result.json, work/zoom-helper-install-result.json and work/zoom-helper-verification.json. Portable app: ../InkDesk-1.0.0-Windows-x64/InkDesk.exe.

## Multiple-monitor update

Installed and verified: the updated helper SHA-256 is F20F2D4F985E2AC75E6393605391652B00CDED2199755EEEE4ADA0354B0CB642, Authenticode Valid. Its authenticated read-only handshake reports monitorCount=2, uiAccess=true, multiMonitor=true, available=true and reason=null. The first multi-monitor installation attempt was cancelled at UAC; the retry using Windows PowerShell completed successfully. No new certificate trust was added. App was closed through its normal flush/close handler before helper replacement.

The helper no longer gates activation on monitor count. It uses MonitorFromWindow/GetMonitorInfo for the authenticated InkDesk overlay to select physical monitor bounds (including negative virtual-screen coordinates). Only that monitor is magnified. Source and input-destination rectangles use its physical origin; cursor-centered zoom subtracts the monitor origin, and renderer scroll subtracts that same origin before converting to DIP. The host is positioned at the selected monitor, not the primary screen. Settings → Phím tắt → Màn hình zoom switches the overlay monitor after leaving any active session. Monitor layout changes restore the session. Build and handshake evidence is recorded in work/multimonitor-helper-verification.json; manual click routing, mixed-DPI anchoring and GPU acceptance still require Windows testing. See [Microsoft monitor coordinates](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-monitorinfo).

## Design

### Zoom UI visibility update

The production visual host now runs in Electron's normal process (`electron/desktop-magnifier.cjs`), rather than the UIAccess helper's process. The signed helper negotiates `externalVisual=true` and only handles gestures, coordinates and protected input mapping; the legacy native visual remains for older clients. Electron renders the magnifier control below its UI HWND in the same window group. It shows the host once, then updates source/transform without repeated Show calls. It checks window order after updates and periodically repairs it without activation. When Electron exits, Windows destroys both of its windows together.

Content protection is no longer enabled unconditionally at zoom entry. In this normal-process API check, `MagSetWindowFilterList` succeeds, so the main InkDesk window retains affinity 0 (normal display/capture). Protection is used only if that process actually returns error 50. Previous diagnostics showing filter failure concerned the earlier C# host path, not every magnifier process on this Windows installation.

Actual API validation: two 8×8 offscreen normal-process windows, 100% → 200% → 125% → 100%; the magnifier host stayed visible below the UI window at each step, `magnifier-filter` was selected and overlay capture affinity stayed 0. No fullscreen or input transform was activated by this check. Evidence: work/zoom-visibility-api-check.json. Full-size visible drawing/zoom acceptance still requires manual checking.

### Unsupported filter-list fallback

On the current Windows build 26200 / GPU configuration, a minimal hidden/offscreen Magnifier control returns ERROR_NOT_SUPPORTED (50) from MagSetWindowFilterList even for an empty list. Its window-transform and source APIs succeed. Reinitializing on the UI thread and showing the offscreen host did not make filtering available. This is reproduced behavior; no specific driver defect is asserted. The Windows SDK defines MW_FILTERMODE_EXCLUDE as 0, which was already correct.

InkDesk now enables BrowserWindow content protection before helper activation. When and only when filtering fails with error 50, the helper verifies WDA_EXCLUDEFROMCAPTURE (0x11) on the Electron overlay, sets and verifies that same affinity on its own magnifier host, and waits for DWM composition before setting the capture source. Other filter failures still stop activation. Native state exposes isolationBackend as magnifier-filter or display-affinity. On failure, exit or helper disconnect, Electron restores its previous protection state, preserving normal screenshots with annotations outside Live Zoom.

Verified with the current native source in an offscreen 8×8 host: fallback selected display-affinity, affinity read-back succeeded, and Apply/Refresh completed without changing the fullscreen or input transforms. This does not verify visible magnifier pixels or underlying-app mouse routing. Those still require the user’s Windows zoom test. Diagnostic sources: work/FilterDiagnostic.cs and work/AffinityDiagnostic.cs.

References: [filter-list API](https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-magsetwindowfilterlist), [Windows display affinity](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowdisplayaffinity), [Electron content protection](https://www.electronjs.org/docs/latest/api/browser-window#winsetcontentprotectionenable).

The supplied live-zoom.cpp uses MagSetFullscreenTransform. Fullscreen magnification includes every window and cannot exclude InkDesk. Windows' windowed magnification control supports window exclusion instead. See [Microsoft's overview](https://learn.microsoft.com/en-us/windows/win32/winauto/magapi/magapi-intro) and [filter list](https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-magsetwindowfilterlist).

InkDesk Native now creates a monitor-sized, layered, click-through, nonactivating host containing a Magnifier control on a dedicated STA message loop. It excludes its own host and the authenticated Electron owner's top-level windows from the capture. Its z-order is placed behind the specific InkDesk overlay HWND, whose PID is checked against the pipe owner. The normal Windows fullscreen transform stays at identity.

The native control magnifies the Windows desktop background. The drawing canvas is now always locked at zoom=1, scrollX=0, scrollY=0, including during Live Zoom. Ink geometry, pen widths, fonts, arrow/laser heads, Listing circles and their previews keep their on-screen size and screen position. Desktop zoom/pan changes only the background behind those notes; notes are no longer anchored to magnified desktop objects. Dock, properties and menus retain their size and user visibility preference. This supersedes the earlier desktop-anchored annotation design.

Input transformation is enabled only in INTERACT. DRAW/PAN disable it so InkDesk receives physical pointer positions and the editor performs scene-coordinate mapping. Microsoft documents UIAccess requirements and mouse routing from Windows 10 version 1703 onward in [MagSetInputTransform](https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-magsetinputtransform). Actual click routing with the windowed host remains to be checked on Windows; documentation alone does not establish acceptance.

The native timer updates live content at a nominal 16 ms interval. Pan state is polled at approximately 33 ms for annotation alignment, with unchanged renderer notifications suppressed. These intervals are scheduling targets, not measured latency guarantees.

## Shortcuts

| Default                             | Action                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| Win+Alt+wheel up/down               | Zoom +/-25 percentage points; wheel up from NORMAL starts at 125%                |
| Win+Alt+hold middle button and drag | Temporary pan; release middle button or modifiers to return to the previous mode |
| Ctrl+4                              | Toggle Live Zoom at 100% (optional)                                              |
| Ctrl+Alt+Up                         | Increase by 25 percentage points                                                 |
| Ctrl+Alt+Down                       | Decrease by 25 percentage points                                                 |
| Ctrl+Shift+4                        | Switch DRAW / INTERACT                                                           |
| Space+drag                          | Temporary PAN while InkDesk owns input; Alt is configurable                      |
| Ctrl+wheel                          | Adjust zoom only while InkDesk owns input                                        |
| Esc                                 | Restore desktop/input and hide InkDesk in background                             |
| F1                                  | Show InkDesk                                                                     |

Zoom range is 100–800%. Zoom +/- accelerators are owned only during a Live Zoom mode, and released on exit/recovery. Normal Windows typing, scrolling and application shortcuts are not captured by these handlers. Configure all four accelerators and the pan modifier in Settings → Phím tắt. Registration conflicts are shown there. The signed helper now installs a dedicated-thread WH_MOUSE_LL hook adapted from the reference gesture behavior. Its callback only queues gestures; transforms and pipe writes run elsewhere. Only exact Win+Alt (left or right Windows key, without Ctrl/Shift), on the selected monitor and while InkDesk is visible, consumes vertical wheel input. High-resolution deltas accumulate to 120 units per step. Matching middle-down/up is consumed during pan; ordinary mouse move is forwarded so the cursor continues moving. Regular scrolling and middle clicks are passed through. A helper scope update disables gestures when InkDesk hides; app/display changes reconnect or update that scope. The hook is removed when the owner disconnects or the helper exits.

## Deployment status and constraints

The authenticated helper advertises capabilities.unscaledOverlay. The client refuses an older helper rather than activating fullscreen zoom that would magnify the UI. Hot reload can update React/Electron but cannot update a running signed native binary. The updated helper is now installed on this PC; another PC requires a trusted signed helper installation. See [native deployment](native-helper-deployment.md). Existing certificate trust was reused; no new trust or security policy was added.

The x64/UIAccess gates remain; multiple active monitors are now accepted, one selected monitor is zoomed per session. Mixed display scaling, secure desktop, protected/elevated targets and GPU applications have not been certified. Other active magnifiers are rejected. Exit, pipe loss, owner loss and display changes retain the existing restoration paths.

## Pending manual acceptance

- Build/sign/install the updated native helper and restart InkDesk; confirm the handshake advertises unscaledOverlay=true.
- With two active monitors, select the zoom monitor in Settings → Phím tắt and press Ctrl+4; confirm desktop is 200% and dock/panels retain their original size.
- Adjust zoom with both shortcuts; confirm focus, text entry, clicks and browser scrolling route correctly in INTERACT.
- Switch to DRAW, draw an anchored annotation, then Space+drag and zoom; confirm its position follows desktop content and controls remain clickable at their displayed coordinates.
- Return to INTERACT without losing notes. Confirm no duplicated or magnified InkDesk toolbar appears in the captured desktop.
- Press Esc; confirm input mapping restores and InkDesk hides. Press F1 and confirm notes survive.
- Check disappearance/recovery on Electron reload, helper disconnect and display configuration change.
- Verify exported screenshot behavior separately while zoomed; the existing capture flow has not been accepted against this new native host.

Mouse gesture update: temporary native middle-drag pan remembers DRAW/INTERACT and restores it on release; annotation state events update Electron while moving. Startup connects the signed helper to allow Win+Alt+wheel activation directly from NORMAL. Existing keyboard shortcuts remain. Build/sign/install plus authenticated handshake are checked; real wheel/middle-drag interaction requires user acceptance. Hook references: https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelmouseproc and https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-msllhookstruct .

Win+Alt update: mouse gestures are ready whenever InkDesk is actually visible and not minimized, initially at 100%. No Ctrl+4 activation is required. NORMAL retains the existing drawing editor until a zoom-in gesture acquires the desktop magnifier. At 100%, the entire selected monitor is visible, so middle-drag has no extra area to pan; the chord is still consumed instead of starting browser autoscroll. Esc restores 100% and hides; F1 re-enables gesture readiness. Hide/minimize disables scope and display changes reconnect it. Mouse gesture modifier is now Win+Alt; Ctrl+Alt wheel is passed through. Manual mouse gesture acceptance remains pending.

Zoom drawing default update: Win+Alt+wheel now activates LIVE_ZOOM_DRAW, not INTERACT. Zooming again from explicitly selected INTERACT switches back to DRAW. Ctrl+4 also opens DRAW at 100%. The Electron pass-through flag is synchronized with authoritative native DRAW/INTERACT transitions, and the renderer gives DRAW priority over stale pass-through updates. This keeps the dock and the user’s property-panel visibility preference while allowing direct canvas drawing. Win+Alt+middle-drag temporarily pans and restores DRAW afterward. Explicit Windows interaction remains available via the desktop toggle / Ctrl+Shift+4. No helper change was required. Build/package validation only; direct drawing, visible UI size and anchoring require manual acceptance.

Screen overlay sizing update: the user requested drawing tools retain their 100% size during desktop zoom. Main App desiredViewport now always returns fixedViewport, so existing/new annotations and preview geometry use the same screen-coordinate space. Static Capture retains its independent image zoom behavior. No native helper change or reinstallation required. Validation: production build/package; interactive visual acceptance pending.

Per-item creation scale (confirmed user choice): existing items keep their current screen size/position when zoom changes. New drawing gestures are compressed about their start point by 1 / desktop zoom; native factory normalization applies to stroke widths/text before measurement, and the creation zoom is retained in customData. At 200%, a new item from the same gesture has half the dimensions; at 400%, one quarter. The viewport remains fixed at 100%. Selecting/moving/resizing existing elements uses normal coordinates. Listing geometry, labels and hover preview use the same creation scale; exports include creationZoom. Arrow/Laser sizes retain the birth zoom, and image fitting uses it. Imported elements with existing IDs are preserved. Static Capture uses its independent editor with creation scaling disabled. Validation: production package and SDK AST hook guards, no interactive drawing test.

Stroke-width zoom display: the original scene coordinates, geometry and strokeWidth remain unchanged. During live rendering only, cached element copies supply strokeWidth × zoom^(log2(0.6) - 1), compensating for the viewport transform. Thus a 10px baseline stroke displays as 10px at 100%, 6px at 200%, 3.6px at 400%. Render-only copies give native shape/raster caches a new key on zoom/version changes. Text/image geometry is unaffected; arrowhead geometry retains the base width while outline thickness changes. Dashed stroke width offsets are compensated and hatch spacing retains its base value. Laser and Listing hover use the same display rule. Static Capture and normal exports bypass it; saved data and history retain the base width. Validation: production build/package and native SDK AST hook guards. Visual stroke measurements remain pending user acceptance.

Per-item fixed screen stroke update: the global 60%-on-every-zoom rule is superseded. Each new native element snapshots creation zoom and baseline width in customData.inkdesk.stroke. Its stored logical strokeWidth is normalized once; rendering compensates only for viewport zoom using that item’s saved birth zoom. A 10px stroke born at 100% stays 10px on screen, while a 10px setting used at 200% creates a separate 6px-screen stroke which stays 6px afterward. Older untagged elements use a 100% baseline and their data is not migrated. Undo/redo/JSON preserve metadata. Listing/Laser use the same policy; PNG/SVG export uses each stroke’s fixed 100% screen thickness. Geometry and coordinates remain unchanged. Static Capture retains its independent native behavior.
