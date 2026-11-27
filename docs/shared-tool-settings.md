# Shared tool settings

ToolSettingsPanel.jsx is the common layout for native drawing tools and Listing, in both desktop and capture contexts. The pinned SDK adapter mounts native action controls inside this component instead of moving DOM nodes or replacing native actions. Shared header, body scroll region, footer, width, typography, controls and accent colors are defined in style.css. Listing keeps its specialized controls plus Notes/Exports. Sidebar visibility and pointer hit regions remain compatible with the existing wrappers. Production AST class rewriting works in minified and development bundles.

Validation: production package succeeded and includes the native wrapper hook. Interactive layout, color popovers, selection history and stroke measurements are pending manual acceptance; no UI test run.
