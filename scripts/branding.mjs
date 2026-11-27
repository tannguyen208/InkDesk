import { parseSync, Visitor } from 'rolldown/utils';

// Replace display copy only. Module names, protocol identifiers, URLs and
// upstream license files remain intact for compatibility and attribution.
export function brandDisplayCopy(code, filename = 'sdk.js') {
  if (!code.includes('Excalidraw')) return null;
  const edits = [];
  new Visitor({
    Literal(node) {
      if (
        typeof node.value !== 'string' ||
        !/\bExcalidraw\b/.test(node.value) ||
        node.value.includes('://')
      )
        return;
      edits.push([
        node.start,
        node.end,
        JSON.stringify(node.value.replace(/\bExcalidraw\b/g, 'InkDesk')),
      ]);
    },
  }).visit(parseSync(filename, code).program);
  if (!edits.length) return null;
  let result = code;
  for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0]))
    result = result.slice(0, start) + value + result.slice(end);
  return result;
}
export function inkdeskBrandingPlugin() {
  return {
    name: 'inkdesk-display-branding',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').includes('@excalidraw/excalidraw/dist/')) return;
      const result = brandDisplayCopy(code, id);
      if (result) return { code: result, map: null };
    },
  };
}
