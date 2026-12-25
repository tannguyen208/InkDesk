---
name: InkDesk
description: A warm-dark instrument panel floating over the Windows desktop; the chrome recedes, color belongs to the tools and the ink.
colors:
  shell: "#161614"
  panel: "#1f1e1b"
  control: "#262521"
  raised: "#2e2d28"
  tint: "#33312b"
  sunken: "#191816"
  line: "#3b3933"
  line-soft: "#2f2e29"
  line-input: "#48453d"
  frame: "rgba(255, 255, 255, 0.12)"
  cream-ink: "#f1e6cc"
  cream-strong: "#fff6e0"
  cream-hover: "#fff3d6"
  muted: "#b8ad94"
  faint: "#8c8471"
  on-cream: "#1b1a17"
  danger: "#ff7a70"
  danger-tint: "#3a2522"
  ok: "#3ad29a"
  paper-white: "#ffffff"
  paper-blue: "#2457d6"
  accent-pen: "#f5c542"
  accent-line: "#ff8a3d"
  accent-arrow: "#3fb0ff"
  accent-rectangle: "#b38bff"
  accent-diamond: "#5cd6d0"
  accent-ellipse: "#2fd08a"
  accent-text: "#ff6fb5"
  accent-listing: "#ffd36b"
  accent-eraser: "#e9dfc8"
  accent-laser: "#ff5a5a"
  accent-bucketfill: "#9bd65a"
  accent-frame: "#d2b98a"
  accent-image: "#7fc8ff"
  accent-autoshape: "#ff9f7a"
typography:
  overlay-title:
    fontFamily: "'InkDesk UI', 'Yu Gothic UI', Meiryo, monospace"
    fontSize: "15px"
    fontWeight: 800
  overlay-body:
    fontFamily: "'InkDesk UI', 'Yu Gothic UI', Meiryo, monospace"
    fontSize: "13px"
    fontWeight: 400
  overlay-small:
    fontFamily: "'InkDesk UI', 'Yu Gothic UI', Meiryo, monospace"
    fontSize: "12px"
    fontWeight: 400
  overlay-label:
    fontFamily: "'InkDesk UI', 'Yu Gothic UI', Meiryo, monospace"
    fontSize: "11px"
    fontWeight: 800
    letterSpacing: "1px"
  kbd:
    fontFamily: "'InkDesk UI', 'Yu Gothic UI', Meiryo, monospace"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1
  cms-body:
    fontFamily: "Inter, 'Noto Sans JP', 'Segoe UI', sans-serif"
    fontSize: "13px"
    fontWeight: 400
  cms-small:
    fontFamily: "Inter, 'Noto Sans JP', 'Segoe UI', sans-serif"
    fontSize: "12px"
    fontWeight: 400
rounded:
  kbd: "2px"
  control: "8px"
  card: "12px"
  panel: "14px"
  pill: "999px"
spacing:
  option-gap: "4px"
  radial-gap: "8px"
  cms-btn-x: "16px"
  doc-btn-x: "10px"
components:
  tool-button:
    backgroundColor: "transparent"
    textColor: "{colors.cream-ink}"
    rounded: "{rounded.pill}"
    size: "32px"
  tool-button-active:
    backgroundColor: "{colors.accent-arrow}"
    textColor: "{colors.on-cream}"
    rounded: "{rounded.pill}"
    size: "32px"
  option-button:
    backgroundColor: "{colors.control}"
    textColor: "{colors.cream-ink}"
    rounded: "{rounded.control}"
    size: "28px"
  option-button-selected:
    backgroundColor: "{colors.cream-ink}"
    textColor: "{colors.on-cream}"
    rounded: "{rounded.control}"
    size: "28px"
  floating-panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.cream-ink}"
    rounded: "{rounded.panel}"
  dock:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.cream-ink}"
    rounded: "{rounded.panel}"
  radial-item:
    backgroundColor: "{colors.control}"
    rounded: "{rounded.pill}"
    size: "32px"
  kbd-chip:
    backgroundColor: "{colors.control}"
    textColor: "{colors.cream-strong}"
    typography: "{typography.kbd}"
    rounded: "{rounded.kbd}"
  cms-button:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.cream-ink}"
    rounded: "{rounded.control}"
    height: "38px"
    padding: "0 16px"
  cms-button-primary:
    backgroundColor: "{colors.cream-ink}"
    textColor: "{colors.on-cream}"
    rounded: "{rounded.control}"
    height: "38px"
    padding: "0 16px"
  cms-button-primary-hover:
    backgroundColor: "{colors.cream-hover}"
  doc-button:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.cream-ink}"
    rounded: "{rounded.control}"
    height: "30px"
    padding: "0 10px"
---

# Design System: InkDesk

## Overview

**Creative North Star: "The Instrument Panel"**

InkDesk's chrome is one warm-dark instrument panel floating over whatever is on the desktop. It was taken whole from the radial tool menu (hold the middle mouse button): charcoal-brown grounds, cream ink for text and for the selected state, hairline borders, round and pill controls, and a colored glyph for every drawing tool. The shell is quiet on purpose. Color is reserved for two things only: the tools (each keeps its own accent wherever it appears) and the ink the user draws.

The same material wraps every surface: the overlay dock, the tool inspector, More tools, Settings and Help, the Excalidraw context menu and popovers (restyled through Excalidraw's own CSS variables), the Manual CMS and the Document Builder. What it never wraps is the content. The Excalidraw canvas stays in its light theme so ink colors are never inverted, and every page that is printed, exported or previewed as a page stays white paper. The direction explicitly refuses the category default of a white SaaS toolbar with a blue primary.

The UI ships in Vietnamese (source), English and Japanese, so every label must survive diacritics and CJK glyphs at the 11px floor; the overlay font falls back to Yu Gothic UI / Meiryo for Japanese.

**Key Characteristics:**
- Charcoal-brown grounds in four steps (shell, panel, control, raised), never pure black.
- Cream (#f1e6cc) is both the text color and the selected-state fill; selected controls are cream with dark glyphs.
- Per-tool accent colors on tool glyphs; an active tool fills with its own accent.
- Round tool buttons, pill toggles, 14px panels, 8px controls.
- Monospace overlay chrome (bundled Cascadia as "InkDesk UI"); Inter / Noto Sans JP in the CMS.
- Content stays light: canvas, pages, thumbnails and PDFs are untouched by the theme.

## Colors

A warm charcoal ladder with cream ink, plus a fixed set of saturated tool accents that are the only chroma in the chrome.

### Primary
- **Cream Ink** (#f1e6cc): body text on every dark surface, the selected-state fill (selected option buttons, pressed toggles, Document Builder's on-state toolbar buttons, CMS primary buttons), the swatch selection ring and the range-slider accent. Exposed as `--bp-ink` / `--bp-accent` in the overlay and `--mc-text` / `--mc-primary` in the CMS.
- **Cream Strong** (#fff6e0) and **Cream Hover** (#fff3d6): hover text and hover fill for cream-filled controls.
- **Ink on Cream** (#1b1a17): glyphs and text sitting on any cream or accent fill (`--bp-on-accent`, `--mc-on-primary`); its 62% alpha (`rgba(27,26,23,.62)`) is the shortcut letter on an active tool.

### Tool accents
One color per tool, defined once in `toolAccents` (`src/features/toolbar/toolbarConfig.js`) and applied through `accentStyle(type)` as the `--accent` custom property: Pen #f5c542, Line #ff8a3d, Arrow #3fb0ff, Rectangle #b38bff, Diamond #5cd6d0, Ellipse #2fd08a, Text #ff6fb5, Listing #ffd36b, Eraser #e9dfc8, Laser #ff5a5a, Bucket fill #9bd65a, Frame #d2b98a, Image #7fc8ff, Auto shape #ff9f7a; Selection uses cream (#f1e6cc). The glyph is drawn in the accent, hover mixes 16% accent into the control ground with a 60% accent border, and the active state fills with the accent.

### Neutral
- **Shell** (#161614): the dock body, the CMS app background, the radial ring (at 92% alpha), pills.
- **Panel** (#1f1e1b): floating panels, the inspector, popovers, CMS surfaces, Excalidraw islands.
- **Control** (#262521): option buttons, inputs, radial items, Excalidraw buttons and inputs.
- **Raised** (#2e2d28) and **Tint** (#33312b): hover and pressed grounds.
- **Sunken** (#191816): CMS sunken wells and the Document Builder workspace behind the pages.
- **Line** (#3b3933), **Line Soft** (#2f2e29), **Line Input** (#48453d): dividers, row borders, input borders.
- **Frame** (rgba(255,255,255,.12)): the hairline outline of every floating surface.
- **Muted** (#b8ad94) and **Faint** (#8c8471): secondary text, section labels, kbd hints, rulers' tick labels (#d9cdb2 on canvas).
- **Danger** (#ff7a70, tint #3a2522) and **OK** (#3ad29a, the live dot and the "saved per stroke" dot).

### Paper (content scope)
- **Paper White** (#ffffff) and **Paper Blue** (#2457d6): inside `.mc-print`, `.mc-scaledpage`, `.mc-fixedpage`, `.mc-minia4` and `.mc-preview .pg-page` the `--mc-*` tokens are re-declared light (`color-scheme: light`, white surfaces, #1b1f24 text, blue primary). Document Builder page fills default to white on the dark workspace.

### Named Rules
**The Color Belongs to the Tools Rule.** Chrome surfaces are charcoal and cream only; the sole saturated colors in the UI are tool accents, danger red and the OK green. A new feature does not get its own brand color.

**The Paper Stays Paper Rule.** The Excalidraw canvas keeps its light theme (a dark theme would invert ink), and printed or exported pages, page previews and page thumbnails stay white. Dark tokens never reach inside the paper scope.

**The One Accent Source Rule.** Tool colors come only from `toolAccents` via `--accent`; never hardcode a tool's hex in CSS or JSX.

## Typography

**Overlay font:** `--bp-font`, resolved to `'InkDesk UI', 'Yu Gothic UI', Meiryo, monospace`. "InkDesk UI" is the bundled Cascadia Code Regular file (`src/shared/ui/uiFont.js`) registered under its own family so the overlay looks identical on every machine; Japanese falls through to Yu Gothic UI / Meiryo. Ligatures are switched off in UI text. Only the Regular file is bundled, so 600-800 weights are browser-synthesized.

**CMS font:** `--mc-font-ui`: Inter, 'Noto Sans JP', 'Segoe UI', sans-serif (Japanese-first variant `--mc-font-jp`), 13px base.

### Hierarchy
All overlay sizes are `--ui-*` tokens multiplied by `--ui-k` (the monitor-DPI factor from `electron/ui-scale.cjs`), so a UI px is about 1/96 inch on any setup. Inside zoomed containers (`--z`), sizes are written `calc(var(--ui-*) / var(--z))`.
- **Title** (800, `--ui-title` 15px): panel titles and the inspector's tool name.
- **Body** (400, `--ui-text` 13px): panel text, menu items, buttons.
- **Small** (400, `--ui-text-sm` 12px): secondary text, the radial hover label.
- **Label** (800, `--ui-label` 11px, 1px tracking, uppercase): inspector and Smart Listing field-group labels (NÉT, ĐỘ DÀY), in Muted.
- **Kbd** (600, `--ui-kbd` 11px, line-height 1): shortcut letters and key chips.
- **CMS** (Inter 13px body, 12px and 11px secondary): list rows, panels, Document Builder inspector.

**The 11px Floor Rule.** No UI text renders below 11px (`--ui-label`, `--ui-kbd`). Japanese and Vietnamese diacritics must stay legible at that floor.

## Layout

- Overlay controls sit on a 32px button grid (`--ui-btn`), 40px tall variant (`--ui-btn-tall`), 28px option buttons (`--ui-opt`) with 4px gaps; the inspector width is four option buttons plus three gaps plus 18px padding. Icons are 16px (`--ui-icon`).
- The dock defaults to top-center, 16px from the top (`DOCK_TOP`), with Full / Mini / Custom views; the inspector docks at the left edge in the same material.
- The radial menu is centered on the pointer: 32px items on a 70px-radius ring around a 46px Selection center, a 26px close pill above and the hover label pill below, 8px gaps, all × `--ui-k`, and it shifts to stay 8px inside the screen.
- The CMS and Document Builder are full-window: dark top bar, dark side panels, white pages centered on the sunken workspace with canvas-drawn rulers.
- `src/app/styles/index.css` is one ordered stylesheet. The warm-dark theme block and the warm-dark shape layer are appended last so they override earlier per-component colors without reordering anything; new rules append, never reorder.

## Elevation & Depth

Depth is tonal first (shell < panel < control < raised), with a single soft ambient shadow for floating surfaces. No hard offset shadows.

**Shadow Vocabulary**
- `--bp-shadow`: `0 12px 32px rgba(0,0,0,.45), 0 1px 3px rgba(0,0,0,.35)`: dock, floating panels, inspector, region instruction; also mapped to Excalidraw's `--shadow-island`.
- Modal: `0 16px 48px rgba(0,0,0,.55)` (Excalidraw `--modal-shadow`).
- Radial ring: `0 10px 32px rgba(0,0,0,.45)` with `backdrop-filter: blur(6px)` over a 6% black backdrop.
- Coordinate readout: `0 2px 8px rgba(0,0,0,.4)`.
- CMS pressed segmented tool: `0 1px 2px rgba(0,0,0,.36)`.

**The Hairline Frame Rule.** Every floating surface carries a 1px `rgba(255,255,255,.12)` frame; that frame, not a heavier shadow, is what separates the panel from a dark desktop underneath.

## Shapes

- Tool buttons and the More-tools button are circles (`border-radius: 999px`); radial items, the close pill and the hover label are round or pill.
- Panels, the dock, the inspector, the overflow popup and the Excalidraw context menu use 14px (`--bp-radius-panel`); controls 8px (`--bp-radius`, `--mc-radius`); CMS cards 12px.
- Key chips: shortcut-row kbd 2px corners with a 2px bottom border; the radial's corner chip is a 16px pill outlined in 55% of the tool accent; the close pill's Esc chip has 4px corners and a 45% cream border.
- Option cards (zoom mode, toolbar view) put their leading icon in a round Tint chip; the selected card gets a cream border and a cream chip.

## Components

All icons come from `src/shared/ui/Icon.jsx`: one Lucide-derived stroke set on a 24px grid, 1.75 stroke (the radial draws at 2), round caps and joins. Icon buttons are preferred over text buttons; each carries a `title` tooltip and an accessible name (`aria-label` or visually hidden text).

### Tool buttons (dock)
Circles, 32px, glyph in the tool's accent with the shortcut letter underneath in Muted. Hover: 16% accent mixed into Control, 60% accent border. Active: filled with the accent, glyph in Ink on Cream, letter at 62% alpha, a short pop animation on the glyph. Pressed: scale .94. Focus: 2px outline in `rgba(241,230,204,.55)`, offset 2px.

### Icon buttons and option buttons
8px corners, transparent or Control ground, cream glyph. Hover: Tint ground, Line or cream border. Selected (`aria-pressed="true"`): cream fill, dark glyph. Color swatches keep their own fill with a 14-22% white border so black ink stays visible, and are selected with a 2px cream ring at 2px offset. Close/clear actions turn Danger on hover with the Danger Tint ground.

### Floating panels and the inspector
Panel ground, hairline frame, 14px corners, `--bp-shadow`, monospace text, field groups headed by uppercase Muted labels. They enter with a short rise (`inkdesk-menu-in`, .25s, `--bp-ease`). Inputs and selects declare `color-scheme: dark`.

### Settings sheet
`features/settings/SettingsSheet.jsx`: Settings open as a near full-screen sheet, not a small popup. App places it 12px below the dock and 12px right of the tool inspector (or of the coordinate ruler, or the screen edge when the inspector is hidden), filling the rest of the screen, and re-places it when the inspector appears, hides or resizes. Shell ground; header with a cream settings chip, uppercase title, version and a round close button (danger tint on hover); a 210px vertical tab list (sidebar) whose selected item is a cream pill; the content area shows only the selected section (tab panel): an uppercase title with its icon in a round Tint chip over a hairline rule, then that section's controls, at most 860px wide. Up/Down/Home/End move between sections; the last section is remembered per viewer (localStorage). A section with nothing to show says so in Faint text. Below 760px the sidebar becomes a horizontal strip. Esc closes the sheet (main process `popup:active`); the cursor readout hides while it is open.

### Radial tool menu (signature)
`RadialToolMenu.jsx`: Selection in the 46px center, nine tools on the ring (Pen, Line, Arrow, Rectangle, Ellipse, Text, Listing, Eraser, Laser), each a 32px Control circle with its glyph in its accent and a corner kbd chip outlined in that accent. Hover or focus: scale 1.1, accent border, 20% accent ground; active: accent fill. Arrow keys walk the ring, Esc or the close pill closes, the hover label is `aria-live`. Items pop in with a 12ms stagger; reduced motion removes all of it.

### Excalidraw chrome
The context menu, color picker, popovers and dialogs are restyled only by remapping Excalidraw's CSS variables to `--bp-*` (islands and popups to Panel, buttons and inputs to Control, primary to cream, grays to the line/muted/ink ladder, danger to Danger), plus a framed 14px context menu in the overlay font.

### CMS buttons
38px tall, 16px side padding, 8px corners, Line Input border, Panel ground. Primary: cream fill, Ink on Cream, 600 weight, Cream Hover on hover. Danger: Danger fill with Ink on Cream. Disabled: 55% opacity. Document Builder buttons are the compact 30px / 10px variant; its toolbar toggles show the on state as cream fills.

### Kbd chips
Monospace 11px; on dark ground they are thin-bordered (Line border, Control ground, Cream Strong text) and never filled with color, except the radial's accent-outlined corner chip.

### Canvas-drawn chrome
The coordinate rulers (`CoordinateOverlay.jsx`) paint `rgba(22,22,20,.9)` bands (`rgba(46,45,40,.94)` when zoomed) with a 14% white edge, #d9cdb2 tick labels and a Laser-red cursor mark. The Document Builder workspace (`canvas/layers.js`) is #191816 with Panel/Line rulers, white page fills, and functional guide colors: margin #d63d9a, bleed #e5484d, safe area #1f9d55, guides #00a3c4, snap #ff3d71.

## Do's and Don'ts

### Do:
- **Do** take every chrome color from `--bp-*` (overlay) or `--mc-*` (CMS); both ladders share the same values.
- **Do** give tools their color only through `accentStyle(type)` / `--accent`, from `toolAccents`.
- **Do** show a selected state as a cream fill (#f1e6cc) with a dark glyph (#1b1a17), or for a tool, its own accent fill.
- **Do** size overlay UI with `--ui-*` tokens (already × `--ui-k`) and divide by `--z` inside zoomed containers.
- **Do** append new rules at the end of `src/app/styles/index.css`; never reorder selectors.
- **Do** use icon buttons from `Icon.jsx` with a `title` and an accessible name; keep text only where no icon is clear.
- **Do** keep the Excalidraw canvas light and restyle its chrome only through its CSS variables.
- **Do** keep pages, page thumbnails, print and PDF export inside the light paper scope.
- **Do** honor `prefers-reduced-motion` for every entrance and pop animation.
- **Do** keep the historical `bp` / "Blueprint" selector and token names; they are the incumbent names, not a style.

### Don't:
- **Don't** add a brand-blue primary or a white toolbar to the chrome; that is the refused category default.
- **Don't** switch the Excalidraw canvas to its dark theme; it inverts the user's ink.
- **Don't** render UI text below 11px.
- **Don't** use emoji or Unicode glyphs as icons, or an icon from outside `Icon.jsx`.
- **Don't** fill kbd chips with color or reintroduce kicker labels above panel titles (the inspector header's kicker is hidden on purpose).
- **Don't** bring back the Blueprint corner brackets on the dock; the shape layer removes them.
- **Don't** use hard offset shadows; depth is tonal plus `--bp-shadow`.
- **Don't** introduce new font families; the overlay uses `--bp-font`, the CMS Inter / Noto Sans JP.

## Known Gaps

Recorded as of the 2026-12-25 warm-dark restyle (finish review: ship). These are defects or unverified areas, not rules.
- Static Capture's editor and the screenshot panel were not visually verified in this pass.
- Dock shortcut letters are plain Muted text; they do not yet use the radial's accent-outlined kbd chips.
- Early, pre-token rules in `index.css` still carry literal 9-10px sizes and the old violet `#8771d6` focus/selection outlines; the later token and warm-dark blocks override them on the surfaces checked, but full coverage was not audited.
