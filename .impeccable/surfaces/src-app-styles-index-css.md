---
version: 1
slug: "src-app-styles-index-css"
primary_target: "src/app/styles/index.css"
related_targets: ["src/features/manuals/manuals.css","src/features/document/document.css"]
---

# Surface brief: InkDesk app chrome (whole app redesign)

Scope: overlay dock, dock menu, More tools, radial menu, tool inspector, Listing panels, Settings/Help/context menus, Excalidraw popovers, Static Capture editor, Manual CMS list, Document Builder editor. Mode: Operate. Audience and job: PRODUCT.md (presenters, screen recorders, manual writers). Constraints: canvas ink colors unchanged (Excalidraw stays light theme, chrome restyled via its CSS variables); printed/exported pages stay white; selector order in styles/index.css preserved; --ui-* sizing kept.

## Direction contract

THESIS: One warm-dark instrument panel floating over any desktop, built from the radial tool menu: the chrome is a dark, quiet shell and color belongs only to the tools and the ink. Refuses the category default of a white SaaS toolbar with a blue primary.

OWN-WORLD: Charcoal-brown grounds (#161614 shell, #1f1e1b panels, #262521 controls), cream ink #f1e6cc as text and as the selected-state fill (cream chip, dark icon), hairline borders rgba(255,255,255,.12), round/pill controls, thin-bordered kbd chips, per-tool accent colors on tool icons (Pen yellow, Arrow blue, Rectangle violet, Ellipse green, Text pink, Laser red, Line orange, Listing gold). Recognizable without content: dark pills and circles with cream chips and colored tool glyphs.

STORY: The user presses the shortcut, sees a compact dark dock whose colored glyphs name the tools, draws; inspector and menus open as the same dark material; the Manual CMS opens as the same shell around white pages.

FIRST VIEWPORT: Overlay: dock top-center, round tool buttons, active tool filled with its accent; inspector panel at left in the same material. CMS: dark top bar, dark list/editor panels, white page canvas centered.

FORM: Pinned: the radial tool menu's material applied app-wide. seed: none (pinned) "app sẽ dùng tone màu và style giống với UI bạn vừa làm".

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
