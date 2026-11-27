# Pinned Excalidraw properties

The main desktop editor now displays the original Excalidraw 0.18.0-9fbeaed property controls in a light panel at the left of the screen. The custom color swatches and the old settings popup have been removed. The floating InkDesk dock retains tool selection, capture, clear, undo/redo and app commands.

Stroke and background palettes include the original full color picker. Fill, stroke width/style, sloppiness, edges, opacity and layers are Excalidraw actions. Text tools expose native font controls; arrows expose native arrow controls. Fill controls appear when the background is nontransparent, matching the SDK. Tool-specific properties follow the current tool/selection. The existing 14 px initial text size is retained.

The sidebar remains visible when selection is empty or the eraser is selected: its idle controls configure the defaults for the next shape. `scripts/pinned-properties.mjs` contains a presentation-only AST adapter for the pinned SDK. It changes the visibility predicate and the idle presentation tool; it does not alter drawing algorithms, style actions, element geometry, undo/redo or the actual active tool. The same adapter is applied during Vite optimization and production transforms. Tests assert one matching predicate/component in both SDK builds; review it when upgrading Excalidraw.

The panel and open color picker are included in Windows toolbar hit regions. Wheel input over native controls is allowed for panel scrolling while the main canvas stays fixed. In live desktop interaction mode, the earlier contract still applies: the entire overlay is click-through; return to Live Draw to operate InkDesk controls. Transient capture/view dialogs temporarily take input.

Every `currentItem*` default is persisted, including line style and roundness, instead of the earlier subset. Existing vectors are edited through Excalidraw's native action manager, including layers and bound-text behavior. Main-canvas dimensions and zoom/pan locks are unchanged.

Verification: `tests/styles.cjs` covers persistent visibility, empty selection, eraser, native colors and all fill modes, width, dashed/dotted strokes, roughness, sharp/round edges, opacity, existing-shape edits, undo/redo, color picker, freehand, text size, layer ordering, interactive bounds and reload persistence. The desktop-canvas, live-renderer and static-capture suites also pass. Preview: `work/native-properties-panel.png`.

This is an update to the local UI. It does not modify/reinstall the signed native helper or build a new executable.

The official SDK preview is pinned exactly to provide native bucketfill and autoshape. The adapter now also covers the separate @excalidraw/element package, normalizes Windows paths and renames the inner property content class to avoid nested CSS scaling. API callbacks use onExcalidrawAPI; export.js maps existing export callers to exportScene. Stored legacy stroke widths migrate to the native thin/medium/bold keys. New freehand strokes use the SDK’s native width mapping; existing element widths are preserved.

Visibility control: the small panel icon at the upper left toggles the desktop style panel. Its setting is stored in inkdesk.properties-visible and survives reload/hide/show. Hidden panel bounds are excluded from interactive hit regions; the reveal button stays clickable. Capture mode has the same toggle on its header and refits the captured image to the available area after changes. Toggling only changes presentation and closes an open color popup, preserving the active tool, defaults, vectors and undo history.

Desktop interaction temporarily hides the property panel, its reveal button, Listing inspector and notes popup, and clears open color popovers. It also suspends the Listing hover preview. The saved inkdesk.properties-visible preference is not modified: returning to drawing restores an enabled panel and leaves a previously hidden panel hidden. Interactive hit regions refresh on mode changes. This applies to both the desktop overlay and the capture editor. Code changes only; no tests/build executed for this update.
