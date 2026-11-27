# Escape hides InkDesk; F1 restores it

- Esc suspends InkDesk and hides the real Electron window. It does not destroy the renderer, quit the app or clear drawings.
- Native Live Zoom/input restoration must acknowledge success before the window is hidden. If restoration fails, the window remains available for recovery.
- F1 shows the existing window, focuses it and enables drawing. Tray double-click and the tray's Show InkDesk entry also restore it. Existing Ctrl+Alt+I/D recovery shortcuts remain.
- Hidden state releases the global Esc binding so Escape belongs to the underlying Windows application. F1 remains registered while backgrounded. While InkDesk is visible, Esc is intentionally its global hide command, including during live interaction.
- A late capture completion cannot reshow a hidden window. Rapid Esc/F1 requests follow the last visibility request.
- Frozen captures and their annotations remain in the live renderer while hidden. Use the explicit Close image button to discard that session. X/Tray Quit still fully exit the application; F1 only works while InkDesk is running.
- Live Zoom activation commands are ignored while backgrounded; use F1 first. This prevents delayed pan callbacks or hidden live hotkeys from reopening the overlay.

## Current machine conflict

Actual Windows registration of F1 returned error 1409 (already registered). The running DemoPepper configuration at `%LOCALAPPDATA%/VirtualStore/Program Files (x86)/DemoPepper/DemoPepper.ini` contains `HotKey=112` (VK_F1). Its bundled Readme identifies F11 as the original default. The app does not steal another process's key or install a keyboard hook. InkDesk retries registration periodically if F1 is released.

A byte-preserving backup and proposed F11 configuration (`HotKey=122`) are prepared in `work/DemoPepper.ini.before-F1-change` and `work/DemoPepper.ini.proposed-F11`. The user explicitly approved the change. DemoPepper was restarted with HotKey=122 (F11); only that setting changed and its previous file is backed up. InkDesk now successfully registers F1. Actual Windows keyboard input verified Escape hiding the InkDesk window and F1 from Explorer restoring the same window. Evidence: work/background-keyboard-check.json and work/background-check.json.

## Verification

- `tests/visibility.cjs`: restore-before-hide ordering, last-request wins, pending hide/F1 race and failure recovery.
- `tests/main.cjs`: Escape releases while hidden, F1 restores the same mocked renderer, existing shortcuts and recovery paths retained.
- `tests/capture.cjs`: late capture completion does not show a suspended overlay.
- Renderer tests verify hiding preserves normal vectors and frozen capture annotations.
- `electron/background-check.cjs` was executed in the real Electron desktop: real window hide and renderer survival passed; after the approved conflict resolution, native F1 and visible-only Escape registration, actual hide/show, renderer identity and drawing retention all passed. The subsequent real Escape/F1 keyboard test also passed.

These changes are in the Electron/React source and preload. No change to the installed signed native helper EXE is required.
