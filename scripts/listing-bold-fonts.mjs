import { parseSync, Visitor } from 'rolldown/utils';
const ALIASES = '[7102,7103,7105,7106]';
export function listingBoldFonts(code, id = 'sdk.js') {
  if (!code.includes('fontFamily') && !code.includes('parseFloat')) return null;
  const edits = [];
  new Visitor({
    ArrowFunctionExpression(node) {
      const props = node.params[0];
      if (node.params.length !== 1 || props?.type !== 'ObjectPattern') return;
      const family = props.properties.find((p) => p.key?.name === 'fontFamily')?.value?.name;
      if (!family) return;
      if (
        node.body.type === 'TemplateLiteral' &&
        props.properties.length === 2 &&
        props.properties.some((p) => p.key?.name === 'fontSize') &&
        code.slice(node.body.start, node.body.end).includes('px ')
      ) {
        edits.push([
          node.body.start,
          node.body.end,
          `(${ALIASES}.includes(${family})?"700 ":"")+(${code.slice(node.body.start, node.body.end)})`,
        ]);
        return;
      }
      if (node.body.type !== 'BlockStatement') return;
      const text = code.slice(node.body.start, node.body.end);
      if (props.properties.length === 1 && text.includes('Object.entries(')) {
        edits.push([
          node.body.start + 1,
          node.body.start + 1,
          `${family}=({7102:2,7103:3,7105:5,7106:6})[${family}]||${family};`,
        ]);
      }
      const size = props.properties.find((p) => p.key?.name === 'fontSize')?.value?.name;
      const result = node.body.body[0];
      if (
        props.properties.length === 2 &&
        size &&
        node.body.body.length === 1 &&
        result?.type === 'ReturnStatement' &&
        result.argument?.type === 'TemplateLiteral' &&
        text.includes('px ')
      ) {
        edits.push([
          result.argument.start,
          result.argument.end,
          `(${ALIASES}.includes(${family})?"700 ":"")+(${code.slice(result.argument.start, result.argument.end)})`,
        ]);
      }
    },
    CallExpression(call) {
      if (
        call.callee?.type === 'Identifier' &&
        call.callee.name === 'parseFloat' &&
        call.arguments.length === 1 &&
        call.arguments[0]?.type === 'Identifier'
      ) {
        const name = call.arguments[0].name;
        edits.push([
          call.start,
          call.end,
          `parseFloat(typeof ${name}==="string"?${name}.replace(/^(?:700|bold)\\s+(?=[\\d.]+px)/,""):${name})`,
        ]);
        return;
      }
      if (
        call.callee?.type !== 'MemberExpression' ||
        call.callee.property?.name !== 'setAttribute' ||
        call.arguments[0]?.value !== 'font-family'
      )
        return;
      const value = call.arguments[1],
        element = value?.type === 'CallExpression' && value.arguments[0],
        target = call.callee.object;
      if (element?.type === 'Identifier' && target?.type === 'Identifier')
        edits.push([
          call.start,
          call.end,
          `(${code.slice(call.start, call.end)},${ALIASES}.includes(${element.name}.fontFamily)?${target.name}.setAttribute("font-weight","700"):void 0)`,
        ]);
    },
  }).visit(parseSync(id, code).program);
  if (!edits.length) return null;
  let result = code;
  for (const [a, b, text] of edits.sort((x, y) => y[0] - x[0]))
    result = result.slice(0, a) + text + result.slice(b);
  return result;
}
export function listingBoldFontsPlugin() {
  return {
    name: 'inkdesk-listing-bold-fonts',
    enforce: 'pre',
    transform(code, id) {
      const path = id.replaceAll('\\', '/');
      if (
        !path.includes('@excalidraw/common/dist/') &&
        !path.includes('@excalidraw/excalidraw/dist/') &&
        !path.includes('@excalidraw/element/dist/')
      )
        return;
      const result = listingBoldFonts(code, id);
      if (result) return { code: result, map: null };
    },
  };
}
