import { exportScene } from '@excalidraw/excalidraw';
// Keep InkDesk's export callers stable across the SDK's unified export API.
function options(type, opts) {
  const state = opts.appState || {};
  return {
    type,
    data: {
      elements: opts.elements.map((element) => {
        const birth = Number(element.customData?.inkdesk?.stroke?.zoom) || 1;
        return birth === 1
          ? element
          : {
              ...element,
              strokeWidth: element.strokeWidth * birth,
              __inkdeskDetailScale:
                element.customData?.inkdesk?.stroke?.detailScale ?? Math.pow(birth, Math.log2(0.6)),
            };
      }),
      files: opts.files,
      appState: state,
    },
    config: {
      padding: opts.exportPadding ?? 10,
      canvasBackgroundColor: state.exportBackground ? state.viewBackgroundColor : false,
      theme: state.exportWithDarkMode ? 'dark' : 'light',
      exportingFrame: opts.exportingFrame,
      ...(opts.getDimensions ? { scale: opts.getDimensions().scale } : {}),
    },
  };
}
export const exportToBlob = (opts) => exportScene(options('png', opts));
export const exportToSvg = (opts) => exportScene(options('svg', opts));
