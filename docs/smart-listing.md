# Smart Listing & Auto Numbering

Status (2026-11-29): source changed, built, unit-tested (`tests/smart-listing.cjs`, 30 checks) and
browser-tested on the drawing canvas (`tests/smart-listing-ui.cjs`, 21 checks, Edge). Not yet tried
in the packaged Electron app. Static Capture's own browser suite could not be run (see Limitations).

## Design

The existing Listing tool was extended; there are no 36 separate renderers. A preset is plain
configuration on independent axes: **number format** × **shape** × **connector** × **rich layout**.

| File (`src/features/listing/smart/`) | Role |
| --- | --- |
| `formats.js` | value → label (numeric, zero padding, A…Z→AA, Roman, ①…㊿ with fallback, kanji, fraction, hierarchical, prefix/suffix) |
| `numbering.js` | numbering engine: groups, dynamic/stable modes, overrides, locked numbers, insert order, reindex, new groups |
| `presets.js` | the 36 presets (spec tables: 6 Basic, 6 Shapes, 6 Annotation, 6 Custom, 4 Connected, 6 Rich, 2 Technical) and `resolveConfig` |
| `geometry.js` | one shape description (primitives) shared by the canvas, thumbnails and the cursor preview |
| `build.js` | primitives → drawing-engine elements; connectors |
| `scene.js` | `syncScene`: keeps labels, shapes and connectors in step with the numbering engine |
| `state.js` | tool state per user (active group, favourites, recent) in `localStorage` `inkdesk.smart-listing` |
| `keys.js` | keyboard map (pure, unit-tested) |
| `ListingShape.jsx`, `SmartListingPanel.jsx`, `labels.js` | SVG renderer, preset picker / group controls / node editor, vi-en-ja strings |

Scene data: each node's body element has `customData.inkdesk.kind === 'listing'` plus the node
(`groupId, order, number, presetId, numberOverride, lockedNumber, title, description, status, icon,
styleOverrides, group` snapshot, `originOffset`, `sig`). Its other elements are `listing-label` or
`listing-part` (`markerId`). Connectors are `listing-connector` (`from`, `to`). The **circle** preset
still produces the classic ellipse + label, so older scenes, recovery files, exports and Manual CMS
markers keep working. Older markers are read as group `listing-default`, order = number.

Syncing runs on every scene change (undo/redo, delete, moves) as a non-undo update. Tool actions
(place, insert, delete, reindex, edit, resize) are single undo steps.

## Style controls

The Listing inspector edits only the **stroke**, **background** and **text** colors (plus the
Smart Listing panel above them). Everything else is fixed: a smooth solid 2 px outline, a bold sans
label centred and fitted to the marker, solid fill (or none for a transparent background), full
opacity.

Size: `[` / `]` with nothing selected sets the size of the next markers (placed ones keep theirs);
with markers selected it resizes those, keeping each one's anchor. Turning Listing on again keeps
the size. A marker scaled with the editor's handles adopts that size as its own (`built` size in
the node data), so renumbering, restyling or undo never snap it back. It keeps its proportions:
one scale is applied to both axes (the axis changed most), and the number's font follows the
marker size (16 px in a 16 px marker), so it does not shrink back after the drag.

Labels are centred on their ink (the drawn glyphs, measured with canvas text metrics in
`smart/inkMetrics.js`), not on the text box: a text box keeps room for descenders, so digits and
capitals looked about 10% of the font size too high. Thumbnails and the cursor preview use the same
rule. Nodes placed before this change are rebuilt once (`LAYOUT_VERSION` in the node signature).

The Listing inspector has no Export JSON button any more; Listing data lives in the scene
(saved, recovered and exported with it). Nodes are not rebuilt while
the editor is resizing or rotating. White text is the automatic default: on outline and contrast
presets the label then picks a readable color. Any other text color applies to every shape.

## Shortcuts

| Key | Action | When |
| --- | --- | --- |
| N | activate Listing | always (no tool uses N) |
| Shift+N | new group (numbering restarts; hierarchical parent +1) | always |
| Click | place, tool stays active | Listing active |
| Alt+Click | insert after the selected node (or the nearest one) | Listing active |
| Shift+Click | add/remove a node from the selection | Listing active |
| Double-click | edit node (title, description, status, icon, number override/lock) | Listing active |
| Delete | delete selected nodes and renumber | Listing active |
| [ / ] (Shift: bigger step) | smaller / larger | Listing active or nodes selected |
| R | reindex | Listing active or nodes selected; otherwise R stays Rectangle |
| Esc | exit Listing | Listing active (the overlay's global Esc is redirected while Listing is active: `listing:active` IPC → `exit-listing` command) |
| Ctrl+Z / Ctrl+Shift+Z | undo / redo | unchanged (engine) |

Shift+L still activates Listing. Keys are ignored while typing in fields, and Ctrl/Cmd/Alt chords
are never taken.

Changing the preset when the active group already has nodes continues in a new group (the numbering
carries on), so placed nodes keep their look. Format, shape, connector, start/step/digits,
prefix/suffix and numbering mode edit the whole active group.

## Limitations

- Fit-to-zoom rescaling during Live Zoom (`fitListingToZoom`) covers classic circles only. Live Zoom
  is disabled ("coming soon") in 1.1.0.
- Rotation rotates each element around the node anchor; Excalidraw's own rotate handle still works
  per group.
- `tests/static-capture.cjs` and the Static Capture step of `tests/listing.cjs` time out before any
  Listing code runs: the snip drag no longer opens Static Capture in the browser harness. This was
  not investigated here.
