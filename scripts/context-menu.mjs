import { parseSync, Visitor } from 'rolldown/utils';

// InkDesk items in Excalidraw's right-click menu.
//
// The pinned SDK's ContextMenu ({ actionManager, items, top, left, onClose })
// only renders actions as text rows. Two hooks, both optional at runtime:
//   window.__INKDESK_CONTEXT_MENU(items, app) -> items
//     lets the renderer adjust the list before it is filtered (InkDesk drops
//     the native grid toggle and appends Toolbar / Settings / Quit);
//   item.inkdeskRender({ key, onClose }) -> React element
//     lets an InkDesk item render its own row (e.g. three view icons).
// Native items keep the SDK's own rendering and action manager.
export function patchContextMenu(code, filename = 'sdk.js') {
  if (!code.includes('context-menu-popover')) return null;
  const ast = parseSync(filename, code);
  const edits = [];
  new Visitor({
    ArrowFunctionExpression(node) {
      const props = node.params[0];
      if (props?.type !== 'ObjectPattern' || node.body.type !== 'BlockStatement') return;
      const keys = props.properties.map((prop) => prop.key?.name);
      if (!['actionManager', 'items', 'onClose'].every((key) => keys.includes(key))) return;
      if (!code.slice(node.start, node.end).includes('context-menu-popover')) return;
      const local = (key) => props.properties.find((prop) => prop.key?.name === key)?.value;
      const items = local('items'),
        manager = local('actionManager'),
        onClose = local('onClose');
      if ([items, manager, onClose].some((value) => value?.type !== 'Identifier'))
        throw new Error('inkdesk-context-menu: unexpected ContextMenu parameters');
      edits.push([
        node.body.start + 1,
        `${items.name}=(typeof window!=="undefined"&&window.__INKDESK_CONTEXT_MENU?.(${items.name},${manager.name}.app))||${items.name};`,
      ]);
      // The row renderer: the .map((item, idx) => ...) callback whose body
      // handles the separator before rendering an action row.
      new Visitor({
        CallExpression(call) {
          const callback = call.arguments[0];
          if (
            call.callee?.property?.name !== 'map' ||
            callback?.type !== 'ArrowFunctionExpression' ||
            callback.params.length !== 2 ||
            callback.body.type !== 'BlockStatement' ||
            !code.slice(callback.start, callback.end).includes('context-menu-item')
          )
            return;
          const [item, index] = callback.params.map((param) => param.name);
          edits.push([
            callback.body.start + 1,
            `if(${item}&&${item}.inkdeskRender)return ${item}.inkdeskRender({key:${index},onClose:${onClose.name}});`,
          ]);
        },
      }).visit(node.body);
    },
  }).visit(ast.program);
  if (edits.length !== 2)
    throw new Error(
      `inkdesk-context-menu: expected the ContextMenu list and row hooks, found ${edits.length}. The pinned SDK changed; review scripts/context-menu.mjs.`,
    );
  let result = code;
  for (const [at, text] of edits.sort((a, b) => b[0] - a[0]))
    result = result.slice(0, at) + text + result.slice(at);
  return result;
}

export function contextMenuPlugin() {
  return {
    name: 'inkdesk-context-menu',
    transform(code, id) {
      // JavaScript only: the SDK's stylesheet also mentions context-menu-popover.
      const path = id.replaceAll('\\', '/').split('?')[0];
      if (!path.includes('@excalidraw/excalidraw/dist/') || !/\.m?js$/.test(path)) return null;
      const output = patchContextMenu(code, id);
      return output === null ? null : { code: output, map: null };
    },
  };
}
