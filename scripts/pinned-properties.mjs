import { parseSync, Visitor } from 'rolldown/utils';

// Presentation-only adapter for the pinned SDK. Every control still executes
// Excalidraw's own action manager, including text layout, bindings and history.
export function pinProperties(code, filename = 'excalidraw.js') {
  if (!code.includes('changeSloppiness') && !code.includes('elementLinkSelector')) return null;
  const edits = [];
  let gate = 0,
    actions = 0;
  const ast = parseSync(filename, code);
  new Visitor({
    ArrowFunctionExpression(node) {
      const text = code.slice(node.start, node.end);
      const flag = 'typeof window!=="undefined"&&window.__INKDESK_PIN_PROPERTIES';
      if (
        node.params.length === 2 &&
        node.params[0].type === 'Identifier' &&
        node.body.type !== 'BlockStatement' &&
        ['"elementLinkSelector"', '"custom"', '"eraser"', '"laser"'].every((value) =>
          text.includes(value),
        ) &&
        text.includes('.viewModeEnabled')
      ) {
        const state = node.params[0].name;
        edits.push([
          node.body.start,
          node.body.end,
          `{if(${flag}&&!${state}.viewModeEnabled&&${state}.openDialog?.name!=="elementLinkSelector")return true;return ${code.slice(node.body.start, node.body.end)};}`,
        ]);
        gate++;
      }
      const props = node.params[0];
      if (
        props?.type === 'ObjectPattern' &&
        node.body.type === 'BlockStatement' &&
        ['"changeSloppiness"', '"changeBucketFillBackgroundColor"', '"changeStrokeWidth"'].every(
          (value) => text.includes(value),
        )
      ) {
        const property = props.properties.find((prop) => prop.key?.name === 'appState');
        if (property?.value?.type === 'Identifier') {
          const state = property.value.name;
          const appName = props.properties.find((prop) => prop.key?.name === 'app')?.value?.name;
          const mapName = props.properties.find((prop) => prop.key?.name === 'elementsMap')?.value
            ?.name;
          let predicatesName;
          new Visitor({
            MemberExpression(member) {
              if (member.property?.name === 'freedrawMode' && member.object?.type === 'Identifier')
                predicatesName = member.object.name;
            },
          }).visit(node.body);
          if (appName && mapName && predicatesName)
            edits.push([
              node.body.start + 1,
              node.body.start + 1,
              `if(typeof window!=="undefined"&&window.__INKDESK_UNIFIED_TOOL_SETTINGS)return window.__INKDESK_UNIFIED_TOOL_SETTINGS({appState:inkdeskPanelState,app:${appName},elementsMap:${mapName}});`,
            ]);
          new Visitor({
            ReturnStatement(ret) {
              const call = ret.argument,
                properties = call?.arguments?.[1]?.properties;
              if (
                call?.type !== 'CallExpression' ||
                !properties?.some(
                  (prop) =>
                    prop.key?.name === 'className' &&
                    prop.value?.value === 'selected-shape-actions',
                )
              )
                return;
              const factory = code.slice(call.callee.start, call.callee.end);
              edits.push([
                call.start,
                call.start,
                `(typeof window!=="undefined"&&window.__INKDESK_TOOL_SETTINGS_PANEL?${factory}(window.__INKDESK_TOOL_SETTINGS_PANEL,{native:true,tool:inkdeskPanelTool,selected:Object.values(${state}.selectedElementIds).some(Boolean),children:`,
              ]);
              edits.push([call.end, call.end, `}):${code.slice(call.start, call.end)} )`]);
            },
            ObjectExpression(object) {
              const property = object.properties.find(
                (prop) =>
                  prop.key?.name === 'className' && prop.value?.value === 'selected-shape-actions',
              );
              if (property)
                edits.push([
                  property.value.start,
                  property.value.end,
                  JSON.stringify('shape-properties-content'),
                ]);
            },
          }).visit(node.body);
          edits.push([
            node.body.start + 1,
            node.body.start + 1,
            `\nconst inkdeskPanelState=${state};const inkdeskPanelTool=${state}.activeTool.type;\nif(${flag}&&(["selection","eraser","hand","laser"].includes(${state}.activeTool.type)||(${state}.activeTool.type==="custom"&&${state}.activeTool.customType==="inkdesk-listing"))&&!${state}.editingTextElement&&!Object.values(${state}.selectedElementIds).some(Boolean)){${state}={...${state},activeTool:{...${state}.activeTool,type:(${state}.activeTool.type==="laser"?"arrow":"rectangle")}};}\n`,
          ]);
          actions++;
        }
      }
    },
  }).visit(ast.program);
  if (!edits.length) return null;
  let output = code;
  for (const [start, end, text] of edits.sort((a, b) => b[0] - a[0]))
    output = output.slice(0, start) + text + output.slice(end);
  return { code: output, gate, actions };
}
export function pinnedPropertiesPlugin() {
  return {
    name: 'inkdesk-pinned-properties',
    enforce: 'pre',
    transform(code, id) {
      id = id.replaceAll('\\', '/');
      if (
        !['@excalidraw/excalidraw/dist/', '@excalidraw/element/dist/'].some((path) =>
          id.includes(path),
        )
      )
        return;
      const result = pinProperties(code, id);
      if (result) return { code: result.code, map: null };
    },
  };
}
