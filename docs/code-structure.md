# Code structure

InkDesk uses feature modules for the React renderer. Electron and the native Windows helper remain separate runtime boundaries.

```text
src/
  main.jsx                     React entry point; bootstrap runs before the SDK
  app/
    App.jsx                    App composition, overlay state and event wiring
    bootstrap.js               SDK environment initialization
    styles/index.css           App styles, kept in their existing cascade order
  features/
    capture/                   Frozen capture, image display and ink compositing
    drawing/                   Drawing defaults, per-item stroke zoom and export
    listing/                   Marker model, fonts, preview and notes editor
    live-zoom/                 Zoom controls and shortcut configuration
    recovery/                  Snapshot, clear and restore scene commands
    toolbar/                   Toolbar icon set, tool definitions and initial position
    tool-settings/             Shared inspector, fields, labels and SDK action adapter
  shared/
    ui/                        Compact option popup, settings icons and error boundary
    layout/                    Viewport-aware panel positioning
electron/                      Main/preload entry points and native desktop integration
native/                        Signed Windows helper source and build artifacts
scripts/                       Development, packaging and SDK build adapters
tests/                         Existing automated checks
```

## Module boundaries

- `app` composes features and owns cross-feature state. Feature code does not import `App`.
- `shared` contains reusable UI and layout code and does not import features.
- `tool-settings/ToolSettingsInspector.jsx` is the single inspector used by native tools and Listing. `components/SettingsFields.jsx` contains its reusable field controls. `UnifiedToolSettings.jsx` translates UI values into the SDK's action payloads.
- `listing/ListingNotes.jsx` owns the notes editor; marker persistence and rendering remain in the listing module.
- `recovery/sceneRecovery.js` receives editor references and callbacks explicitly. It does not mount components or register shortcuts. Main-process shortcuts and IPC channels retain their existing names.
- Keep SDK action contracts in the tool-settings adapter, rather than calling internal SDK actions from shared UI.
- Keep bootstrap ahead of SDK imports in the renderer entry point. Its asset URL remains relative to the document, independent of the source folder.
- Electron entry paths remain `electron/main.cjs` and `electron/preload.cjs`; packaging, native helper resolution and development restarts retain their current paths.
- Styles remain in a single ordered stylesheet in this refactor to preserve existing selector precedence. Component-level style extraction should preserve that order.

## Formatting

The project pins Prettier in `devDependencies`. `.prettierrc` defines the format; `.editorconfig` supplies matching editor defaults.

```sh
npm run format
npm run format:check
npm run build
npm run dev
```

`format` writes supported source/config/document files. `format:check` reports differences without writing. Generated bundles, dependencies, work files, native source and copied assets are excluded by `.prettierignore`. There is no implicit format-on-install or commit hook.

This refactor changes organization and formatting; it does not change shortcuts, recovery data formats, per-item zoom policy or native helper installation.
