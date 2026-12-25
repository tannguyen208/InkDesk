# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Electron 45 renderer on Windows 10/11 x64 only; the UI is HTML/CSS inside a transparent, always-on-top overlay window.)

## Users

- **Presenters and teachers** drawing, pointing (laser) and zooming on the live desktop during a talk, a class or a demo.
- **People recording or reviewing screens** marking up video recordings, design reviews and meetings.
- **Writers of how-to manuals** who capture screenshots, number the steps (Listing) and assemble manuals and documents exported to PDF (Manual CMS, Document Builder).

All three work over whatever is on screen: the overlay sits on top of other apps, so the chrome must stay readable on any desktop content and stay out of the way of the ink.

## Product Purpose

InkDesk turns the whole Windows desktop into a drawing surface: a transparent overlay with Excalidraw-based tools, Static Capture of a frozen region, screen snapshot zoom, and a built-in Manual CMS / Document Builder that turns captures into numbered step-by-step manuals and printable documents. Success is drawing on the desktop within a second of pressing the shortcut, and a finished manual without leaving the app.

## Positioning

Draws directly on the live desktop (no separate whiteboard window), with the Excalidraw toolset, Smart Listing step markers and a manual/document pipeline in the same overlay window.

## Operating Context

- Projectors, screen shares and recordings: the overlay chrome is seen by an audience as well as by the user.
- Any desktop underneath: light apps, dark IDEs, photos, video.
- Fully offline; fonts bundled; UI sizes follow the monitor's physical DPI (`--ui-k`).
- UI languages: Vietnamese (source), English, Japanese.

## Capabilities and Constraints

- Ink colors on the canvas must not be altered by the UI theme (the Excalidraw canvas stays in its light theme so ink is not inverted).
- Printed/exported pages (manual print view, Document Builder pages, PDF) stay on white paper.
- Keyboard-first: tool shortcuts, Esc behavior and focus order are product behavior.
- Smallest UI text 11 px; UI sizes are `--ui-*` tokens × `--ui-k`.
- Icons are one SVG stroke set (`src/shared/ui/Icon.jsx`); icon buttons preferred over text buttons, each with a tooltip and an accessible name.

## Brand Commitments

- Name: InkDesk, with the existing logo.
- Each drawing tool keeps its own accent color (Pen yellow, Line orange, Arrow blue, Rectangle violet, Ellipse green, Text pink, Listing gold, Eraser cream, Laser red) wherever tools appear.
- Visual direction pinned by the owner (2026-12-25): the whole app uses the warm-dark tone and style of the radial tool menu.

## Evidence on Hand

- User guide in Vietnamese: `HUONG-DAN.md`; release notes in `docs/releases/`.
- No testimonials, metrics or press to cite.

## Product Principles

1. The ink is the content; the chrome recedes and never competes with what the user draws.
2. Every tool is one keystroke or one click away, from anywhere in the overlay.
3. Nothing is lost: Esc saves before clearing, autosave and recovery are always on.
4. Works offline, identically on every machine and display scale.

## Accessibility & Inclusion

- Every icon button has a tooltip and an accessible name.
- Visible keyboard focus; reduced-motion respected.
- Text contrast at least 4.5:1 on the UI surfaces.
