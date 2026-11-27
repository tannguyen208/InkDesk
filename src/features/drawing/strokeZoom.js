import { useLayoutEffect } from 'react';

const copies = new WeakMap();
// Screen-true strokes: a "4 px" stroke shows 4 px on screen at whatever Live
// Zoom level it is drawn, and keeps that screen width afterwards. The stored
// (scene) width is divided by the creation zoom because the canvas camera
// multiplies by the zoom again. (Replaces the old 0.6-per-doubling rule, which
// made strokes drawn at 800% only ~0.2× the chosen width.) Elements created
// under the old rule keep their stored widths and look unchanged.
export function strokeRenderFactor(zoom) {
  const scale = Math.max(1, Number(zoom) || 1);
  return 1 / scale;
}
// The SDK stores pen widths at half the other tools' values (0.5/1/2) and
// renders the freehand outline ~2.8× wider than that, so "1/2/4 px" came out
// as ~1.5/3/4.9 px. Scaling new pen strokes by 0.7 renders them at the same
// 1/2/4 px as lines, arrows and shapes (constant and pressure modes alike).
export const PEN_WIDTH_FACTOR = 0.7;
window.__INKDESK_PEN_WIDTH_FACTOR = PEN_WIDTH_FACTOR;
export function renderStrokeElement(element, config, state) {
  if (
    !window.__INKDESK_STROKE_ZOOM_ACTIVE ||
    config?.isExporting ||
    !element ||
    ['text', 'image'].includes(element.type)
  )
    return element;
  const birthZoom = Math.max(1, Number(element.customData?.inkdesk?.stroke?.zoom) || 1);
  const factor = birthZoom / Math.max(0.01, Number(state?.zoom?.value) || 1);
  if (factor === 1 && birthZoom === 1) return element;
  const cached = copies.get(element);
  if (
    cached?.factor === factor &&
    cached.version === element.version &&
    cached.nonce === element.versionNonce
  )
    return cached.element;
  const copy = {
    ...element,
    strokeWidth: element.strokeWidth * factor,
    __inkdeskDetailScale:
      (element.customData?.inkdesk?.stroke?.detailScale ?? Math.pow(birthZoom, Math.log2(0.6))) /
      Math.max(0.01, Number(state?.zoom?.value) || 1),
    __inkdeskStrokeFactor:
      (element.strokeWidth * factor) /
      (element.customData?.inkdesk?.stroke?.baselineWidth || element.strokeWidth || 1),
    __inkdeskBaseStrokeWidth: element.strokeWidth,
  };
  copies.set(element, {
    factor,
    version: element.version,
    nonce: element.versionNonce,
    element: copy,
  });
  return copy;
}
window.__INKDESK_RENDER_STROKE_ELEMENT = renderStrokeElement;
window.__INKDESK_STROKE_FACTOR_FOR_ZOOM = strokeRenderFactor;

export function useStrokeZoom(active, creationZoom = 1) {
  useLayoutEffect(() => {
    window.__INKDESK_STROKE_ZOOM_ACTIVE = active;
    window.__INKDESK_STROKE_CREATION_ZOOM = active ? creationZoom : 1;
    return () => {
      window.__INKDESK_STROKE_ZOOM_ACTIVE = false;
      window.__INKDESK_STROKE_CREATION_ZOOM = 1;
    };
  }, [active, creationZoom]);
}
