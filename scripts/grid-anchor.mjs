// Grid snapping anchor for dragged elements.
//
// With grid mode on, the pinned SDK snaps a dragged selection by putting the
// TOP-LEFT corner of its original bounds on the grid: calculateOffset(
// commonBounds, dragOffset, snapOffset, gridSize) reads only commonBounds[0..1].
// InkDesk lets the renderer pick that point instead (left / center / right and
// top / middle / bottom, by where the pointer grabbed the selection), through
// window.__INKDESK_GRID_ANCHOR(bounds) -> [x, y, ...] or null for the default.
// Everything else (bindings, undo, Ctrl to drag freely) stays the SDK's own.
const CALCULATE_OFFSET =
  /([\w$]+)(\s*=\s*\(([\w$]+),\s*[\w$]+,\s*[\w$]+,\s*[\w$]+\)\s*=>\s*\{)(\s*(?:const|let)\s*\[\s*[\w$]+\s*,\s*[\w$]+\s*\]\s*=\s*\3\b)/g;

export function patchGridAnchor(code) {
  if (!/\.x\s*===\s*0\s*\|\|\s*[\w$]+\.y\s*===\s*0/.test(code)) return null;
  let patched = 0;
  const output = code.replace(CALCULATE_OFFSET, (match, name, head, bounds, body, offset) => {
    // Only the grid-snapping offset function: it falls back to the grid point
    // when the object-snap offset is zero on an axis.
    const after = code.slice(offset, offset + 400);
    if (!/\.x\s*===\s*0\s*\|\|\s*[\w$]+\.y\s*===\s*0/.test(after)) return match;
    patched++;
    return (
      name +
      head +
      `${bounds}=(typeof window!=="undefined"&&window.__INKDESK_GRID_ANCHOR?.(${bounds}))||${bounds};` +
      body
    );
  });
  if (patched !== 1)
    throw new Error(
      `inkdesk-grid-anchor: expected one grid offset function, found ${patched}. The pinned SDK changed; review scripts/grid-anchor.mjs.`,
    );
  return output;
}

export function gridAnchorPlugin() {
  return {
    name: 'inkdesk-grid-anchor',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').includes('@excalidraw/element/dist/')) return null;
      const output = patchGridAnchor(code);
      return output === null ? null : { code: output, map: null };
    },
  };
}
