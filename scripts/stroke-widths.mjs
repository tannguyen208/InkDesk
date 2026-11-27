// The pinned SDK's unused `extraBold` stroke width is 8 px (freedraw 4 px).
// InkDesk exposes it as the fourth width choice at 6 px (freedraw 3 px, keeping
// the SDK's freedraw = half ratio). Only the constant tables in
// @excalidraw/common change; every action still resolves widths through the
// SDK's own getStrokeWidthByKey.
export const EXTRA_BOLD_WIDTH = 6;
export const EXTRA_BOLD_FREEDRAW_WIDTH = 3;

export function patchStrokeWidths(code) {
  // Only the module that defines the width tables (dev and prod builds).
  if (!/\bextraBold\s*:\s*8\b/.test(code)) return null;
  let shapes = 0,
    freedraw = 0;
  const output = code
    .replace(/(\bbold\s*:\s*4\s*,\s*extraBold\s*:\s*)8\b/g, (_match, head) => {
      shapes++;
      return head + EXTRA_BOLD_WIDTH;
    })
    .replace(/(\bbold\s*:\s*2\s*,\s*extraBold\s*:\s*)4\b/g, (_match, head) => {
      freedraw++;
      return head + EXTRA_BOLD_FREEDRAW_WIDTH;
    });
  if (shapes !== 1 || freedraw !== 1)
    throw new Error(
      `inkdesk-stroke-widths: expected one shape and one freedraw width table, found ${shapes}/${freedraw}. The pinned SDK changed; review scripts/stroke-widths.mjs.`,
    );
  return output;
}

export function strokeWidthsPlugin() {
  return {
    name: 'inkdesk-stroke-widths',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').includes('@excalidraw/common/dist/')) return null;
      const output = patchStrokeWidths(code);
      return output === null ? null : { code: output, map: null };
    },
  };
}
