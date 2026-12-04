// Drawing elements for Document Builder components, made with the drawing
// SDK's own element factory (so they are ordinary, fully editable elements).
import { FONT_FAMILY, convertToExcalidrawElements } from '@excalidraw/excalidraw';
import { withInkdesk } from '../model/layout.js';

const CONTAINER_STYLE = {
  strokeColor: '#94a3b8',
  backgroundColor: 'transparent',
  strokeStyle: 'dashed',
  strokeWidth: 1,
  roughness: 0,
  roundness: null,
  fillStyle: 'solid',
};

/** Layout preset specs (model/presets.js) → drawing elements on a page. */
export function specsToElements(specs, frameId, labelOf = (l) => l) {
  const skeletons = specs.map((s) => {
    const customData = { inkdesk: { item: s.item, ...(s.layout ? { layout: s.layout } : {}) } };
    if (s.kind === 'divider')
      return {
        type: 'line',
        id: s.id,
        x: s.x,
        y: s.y,
        width: s.width,
        height: 0,
        points: [
          [0, 0],
          [s.width, 0],
        ],
        strokeColor: '#94a3b8',
        strokeWidth: 1,
        roughness: 0,
        customData,
      };
    const base = {
      type: 'rectangle',
      id: s.id,
      x: s.x,
      y: s.y,
      width: s.width,
      height: s.height,
      customData,
    };
    if (s.kind === 'spacer')
      return {
        ...base,
        ...CONTAINER_STYLE,
        strokeStyle: 'dotted',
        strokeColor: '#cbd5e1',
        opacity: 70,
      };
    if (s.kind === 'placeholder')
      return {
        ...base,
        ...CONTAINER_STYLE,
        strokeStyle: 'dotted',
        backgroundColor: '#f1f5f9',
        label: { text: labelOf(s.label || 'placeholder'), fontSize: 14, strokeColor: '#64748b' },
      };
    return { ...base, ...CONTAINER_STYLE };
  });
  return convertToExcalidrawElements(skeletons, { regenerateIds: false }).map((e) => ({
    ...e,
    // The converter sizes nothing for us: keep the spec geometry exactly.
    ...(specs.find((s) => s.id === e.id)
      ? (() => {
          const s = specs.find((x) => x.id === e.id);
          return s.kind === 'divider'
            ? { x: s.x, y: s.y }
            : { x: s.x, y: s.y, width: s.width, height: s.height };
        })()
      : {}),
    frameId,
  }));
}

/**
 * A drawing-editor frame element (a page) with a fixed id and exact geometry
 * (the converter sizes an empty frame around its children, so set it after).
 */
export const makeFrame = ({ id, x, y, width, height, name }) => ({
  ...convertToExcalidrawElements([{ type: 'frame', id, x, y, width, height, name, children: [] }], {
    regenerateIds: false,
  })[0],
  x,
  y,
  width,
  height,
});

/** A text element (dynamic fields, templates). */
export function textElement({
  id,
  x,
  y,
  text,
  fontSize = 16,
  frameId,
  customData,
  textAlign = 'left',
  strokeColor = '#1e1e1e',
  fontFamily,
  lineHeight,
}) {
  const [e] = convertToExcalidrawElements(
    [
      {
        type: 'text',
        id,
        x,
        y,
        text,
        fontSize,
        textAlign,
        strokeColor,
        // Document text defaults to a clean sans-serif (covers Vietnamese).
        fontFamily: fontFamily ?? FONT_FAMILY.Nunito,
        ...(lineHeight ? { lineHeight } : {}),
        customData,
      },
    ],
    { regenerateIds: false },
  );
  return { ...e, x, y, frameId };
}

/** A plain rectangle (template decoration). */
export function rectElement({
  id,
  x,
  y,
  width,
  height,
  frameId,
  backgroundColor = 'transparent',
  strokeColor = '#1e1e1e',
  strokeWidth = 1,
  customData,
}) {
  const [e] = convertToExcalidrawElements(
    [
      {
        type: 'rectangle',
        id,
        x,
        y,
        width,
        height,
        backgroundColor,
        strokeColor,
        strokeWidth,
        fillStyle: 'solid',
        roughness: 0,
        roundness: null,
        customData,
      },
    ],
    { regenerateIds: false },
  );
  return { ...e, x, y, width, height, frameId };
}

export { withInkdesk };
