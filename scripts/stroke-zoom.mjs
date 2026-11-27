import { parseSync, Visitor } from 'rolldown/utils';

// Render-only copies give the SDK distinct shape/raster cache keys per zoom.
// Scene elements, history, exports and property values keep their original widths.
export function strokeZoomPlugin() {
  return {
    name: 'inkdesk-stroke-zoom',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').includes('@excalidraw/element/dist/')) return;
      const ast = parseSync(id, code),
        elbowNames = new Set(['ELBOW_ARROW_CORNER_RADIUS']);
      new Visitor({
        ExportNamedDeclaration(node) {
          for (const item of node.specifiers || [])
            if (item.exported?.name === 'ELBOW_ARROW_CORNER_RADIUS')
              elbowNames.add(item.local.name);
        },
      }).visit(ast.program);
      const edits = [];
      let renders = 0,
        options = 0,
        heads = 0,
        factories = 0,
        corners = 0;
      new Visitor({
        ArrowFunctionExpression(node) {
          if (node.body.type !== 'BlockStatement') return;
          const body = code.slice(node.body.start, node.body.end);
          const props = node.params[1];
          if (
            node.params.length === 2 &&
            props?.type === 'ObjectPattern' &&
            body.includes('versionNonce') &&
            body.includes('customData') &&
            body.includes('isDeleted')
          ) {
            const rest = props.properties.find((prop) => prop.type === 'RestElement')?.argument
              ?.name;
            const stroke = props.properties.find((prop) => prop.key?.name === 'strokeWidth')?.value;
            const width = stroke?.type === 'AssignmentPattern' ? stroke.left.name : stroke?.name;
            const type = node.params[0]?.type === 'Identifier' ? node.params[0].name : null;
            if (rest && width && type) {
              // New elements: divide by the creation zoom so the chosen width is
              // exact on screen at any Live Zoom level, and scale pen strokes so
              // they render as thick as other tools. Pen sizing also applies in
              // Static Capture, where zoom compensation is inactive.
              edits.push([
                node.body.start + 1,
                node.body.start + 1,
                `if(typeof window!=="undefined"&&!${rest}.id&&!${rest}.customData?.inkdesk?.stroke){const active=window.__INKDESK_STROKE_ZOOM_ACTIVE;const pen=${type}==="freedraw"?Number(window.__INKDESK_PEN_WIDTH_FACTOR)||1:1;if(active||pen!==1){const birth=active?Math.max(1,Number(window.__INKDESK_STROKE_CREATION_ZOOM)||1):1;const baseline=${width};${width}=${width}*pen/birth;${rest}.customData={...${rest}.customData,inkdesk:{...${rest}.customData?.inkdesk,stroke:{zoom:birth,baselineWidth:baseline,detailScale:1,pen}}};}}`,
              ]);
              factories++;
            }
          }
          if (
            node.params.length === 8 &&
            body.includes('"elementLinkSelector"') &&
            body.includes('.globalAlpha') &&
            body.includes('.hoveredElementIds')
          ) {
            const element = node.params[0].name,
              config = node.params[5].name,
              state = node.params[6].name;
            edits.push([
              node.body.start + 1,
              node.body.start + 1,
              `if(typeof window!=="undefined"&&window.__INKDESK_RENDER_STROKE_ELEMENT)${element}=window.__INKDESK_RENDER_STROKE_ELEMENT(${element},${config},${state});`,
            ]);
            renders++;
          }
          if (
            node.params.length === 3 &&
            body.includes('hachureGap') &&
            body.includes('disableMultiStroke') &&
            body.includes('preserveVertices')
          ) {
            const element = node.params[0].name;
            new Visitor({
              ObjectExpression(object) {
                const get = (key) => object.properties.find((prop) => prop.key?.name === key);
                if (!get('fillWeight') || !get('hachureGap') || !get('strokeWidth')) return;
                const width = get('strokeWidth').value,
                  gap = get('hachureGap').value,
                  dash = get('strokeLineDash')?.value,
                  rough = get('roughness')?.value;
                if (dash)
                  edits.push([
                    dash.start,
                    dash.end,
                    `${element}.strokeStyle==='dashed'?[8,8+(${element}.customData?.inkdesk?.stroke?.baselineWidth??${element}.__inkdeskBaseStrokeWidth??${element}.strokeWidth)].map(size=>size*(${element}.__inkdeskDetailScale??1)):${element}.strokeStyle==='dotted'?[1.5,6+(${element}.customData?.inkdesk?.stroke?.baselineWidth??${element}.__inkdeskBaseStrokeWidth??${element}.strokeWidth)].map(size=>size*(${element}.__inkdeskDetailScale??1)):undefined`,
                  ]);
                if (rough)
                  edits.push([
                    rough.start,
                    rough.end,
                    `(${code.slice(rough.start, rough.end)})*(${element}.__inkdeskDetailScale??1)`,
                  ]);
                edits.push([
                  width.start,
                  width.end,
                  `(${code.slice(width.start, width.end)})+(${element}.strokeStyle!=="solid"?.5*((${element}.__inkdeskStrokeFactor??1)-1):0)`,
                ]);
                // Hachure spacing stays ~constant on screen (gap ÷ zoom). roughjs
                // 4.6.4 emits almost no fill lines for gaps like 2.667 or 6.4
                // (fill vanished at most Live Zoom levels), so snap to 0.5 steps,
                // which it handles for every shape and fill style.
                edits.push([
                  gap.start,
                  gap.end,
                  `Math.max(.5,Math.round((${element}.customData?.inkdesk?.stroke?.baselineWidth??${element}.__inkdeskBaseStrokeWidth??${element}.strokeWidth)*4*(${element}.__inkdeskDetailScale??1)*2)/2)`,
                ]);
                options++;
              },
            }).visit(node.body);
          }
          if (
            node.params.length === 2 &&
            body.includes('strokeLineDash') &&
            body.includes('delete') &&
            body.includes('.roughness') &&
            body.includes('.strokeStyle')
          ) {
            const element = node.params[0].name;
            new Visitor({
              ReturnStatement(ret) {
                if (ret.argument?.type === 'Identifier') {
                  const result = ret.argument.name;
                  edits.push([
                    ret.argument.start,
                    ret.argument.end,
                    `(${element}.strokeStyle==='dotted'&&${element}.__inkdeskDetailScale!==undefined&&(${result}.strokeLineDash=[1.5,4+(${element}.customData?.inkdesk?.stroke?.baselineWidth??${element}.__inkdeskBaseStrokeWidth??${element}.strokeWidth)].map(size=>size*${element}.__inkdeskDetailScale)),${result})`,
                  ]);
                }
              },
            }).visit(node.body);
          }
          if (node.params.length === 5 && body.includes('Op data length is not 6')) {
            const element = node.params[0].name,
              position = node.params[2].name,
              arrowhead = node.params[3].name;
            // Arrowhead size: independent of arrow length (the SDK shrank heads on
            // short arrows: min(size, length × 0.5)) and proportional to the
            // chosen stroke width (2 px keeps the SDK default size). The head
            // angle stays fixed instead of widening as the head shrinks.
            edits.push([
              node.body.start + 1,
              node.body.start + 1,
              `const inkdeskDetailFactor=${element}.__inkdeskDetailScale??1;const inkdeskHeadScale=Math.max(.25,(Number(${element}.customData?.inkdesk?.stroke?.baselineWidth??${element}.__inkdeskBaseStrokeWidth??${element}.strokeWidth)||2)/2);let inkdeskTip;const inkdeskHeadResult=(()=>{if(${element}.__inkdeskBaseStrokeWidth!==undefined)${element}={...${element},strokeWidth:${element}.customData?.inkdesk?.stroke?.baselineWidth??${element}.__inkdeskBaseStrokeWidth};`,
            ]);
            // size = default × stroke scale; minSize = size, so the SDK's
            // length-based shrink branch (minSize < size) never runs; the angle
            // uses the unscaled size so the head shape stays constant.
            let sizeName = null,
              minName = null,
              fixedSize = 0,
              fixedMin = 0,
              fixedAngle = 0;
            new Visitor({
              VariableDeclarator(declarator) {
                const init = declarator.init;
                if (declarator.id?.type !== 'Identifier' || init?.type !== 'CallExpression') return;
                if (
                  !sizeName &&
                  init.arguments.length === 1 &&
                  init.arguments[0]?.name === arrowhead
                ) {
                  sizeName = declarator.id.name;
                  edits.push([
                    init.start,
                    init.end,
                    `(${code.slice(init.start, init.end)})*inkdeskHeadScale`,
                  ]);
                  fixedSize++;
                } else if (
                  sizeName &&
                  !minName &&
                  code.slice(init.callee.start, init.callee.end) === 'Math.min' &&
                  init.arguments[0]?.name === sizeName
                ) {
                  minName = declarator.id.name;
                  edits.push([init.start, init.end, sizeName]);
                  fixedMin++;
                }
              },
            }).visit(node.body);
            if (minName)
              new Visitor({
                CallExpression(call) {
                  if (
                    call.arguments.length === 2 &&
                    call.arguments[0]?.name === arrowhead &&
                    call.arguments[1]?.name === minName
                  ) {
                    edits.push([
                      call.arguments[1].start,
                      call.arguments[1].end,
                      `${sizeName}/inkdeskHeadScale`,
                    ]);
                    fixedAngle++;
                  }
                },
              }).visit(node.body);
            if (fixedSize !== 1 || fixedMin !== 1 || fixedAngle !== 1)
              throw Error('Review stroke zoom adapter: arrowhead size hook not found');
            new Visitor({
              VariableDeclaration(declaration) {
                for (const value of declaration.declarations) {
                  if (
                    value.id?.type === 'ArrayPattern' &&
                    value.init?.type === 'ConditionalExpression' &&
                    value.init.test?.type === 'BinaryExpression' &&
                    ((value.init.test.left?.name === position &&
                      value.init.test.right?.value === 'start') ||
                      (value.init.test.right?.name === position &&
                        value.init.test.left?.value === 'start'))
                  ) {
                    const [x, y] = value.id.elements;
                    edits.push([
                      declaration.end,
                      declaration.end,
                      `inkdeskTip=[${x.name},${y.name}];`,
                    ]);
                  }
                }
              },
            }).visit(node.body);
            edits.push([
              node.body.end - 1,
              node.body.end - 1,
              `})();if(!inkdeskHeadResult||inkdeskDetailFactor===1)return inkdeskHeadResult;const tip=inkdeskTip||${element}.points[${position}==='start'?0:${element}.points.length-1];if(inkdeskHeadResult.length===3)return [tip[0]+(inkdeskHeadResult[0]-tip[0])*inkdeskDetailFactor,tip[1]+(inkdeskHeadResult[1]-tip[1])*inkdeskDetailFactor,inkdeskHeadResult[2]*inkdeskDetailFactor];return inkdeskHeadResult.map((value,index)=>tip[index%2]+(value-tip[index%2])*inkdeskDetailFactor);`,
            ]);
            heads++;
          }
          if (node.params.length === 2 && body.includes('.roundness?.value')) {
            const element = node.params[1];
            if (element?.type === 'Identifier') {
              new Visitor({
                ReturnStatement(ret) {
                  if (ret.argument)
                    edits.push([
                      ret.argument.start,
                      ret.argument.end,
                      `(${code.slice(ret.argument.start, ret.argument.end)})*(${element.name}.__inkdeskDetailScale??1)`,
                    ]);
                },
              }).visit(node.body);
              corners++;
            }
          }
          if (
            node.params[0]?.type === 'Identifier' &&
            body.includes('Elbow arrow with extreme point positions detected')
          ) {
            const element = node.params[0].name;
            new Visitor({
              CallExpression(call) {
                if (
                  call.arguments.length === 2 &&
                  call.arguments[1]?.type === 'Identifier' &&
                  elbowNames.has(call.arguments[1].name)
                ) {
                  const radius = call.arguments[1];
                  edits.push([
                    radius.start,
                    radius.end,
                    `${code.slice(radius.start, radius.end)}*(${element}.__inkdeskDetailScale??1)`,
                  ]);
                }
              },
            }).visit(node.body);
          }
        },
      }).visit(ast.program);
      if (!edits.length) return;
      if (renders !== 1 || options !== 1 || heads !== 1 || factories !== 1 || corners !== 1)
        throw Error(
          'Review stroke zoom adapter: expected render, rough options and arrow geometry hooks',
        );
      for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0]))
        code = code.slice(0, start) + value + code.slice(end);
      return { code, map: null };
    },
  };
}
