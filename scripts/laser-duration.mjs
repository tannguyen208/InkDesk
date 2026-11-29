import { parseSync, Visitor } from 'rolldown/utils';

export const LASER_DURATION_MS = 1000;
// After release the arrow stays whole for LASER_HOLD_MS. Then its LINE (with
// any start arrowhead) disappears from the start toward the tip over
// LASER_LINE_MS: a cut line perpendicular to start -> end sweeps along it and
// everything behind it is clipped. Only then does the END ARROWHEAD disappear
// the same way, from its base to its tip, over the rest of LASER_DURATION_MS.
export const LASER_HOLD_MS = 250;
export const LASER_LINE_MS = 540;
export const LASER_HEAD_MS = LASER_DURATION_MS - LASER_HOLD_MS - LASER_LINE_MS;
// Native arrow geometry, without adding ephemeral laser elements to the scene.
export function extendLaserDuration(code, filename = 'sdk.js') {
  if (!code.includes('getTrailOptions')) return null;
  const ast = parseSync(filename, code),
    names = {};
  new Visitor({
    ImportDeclaration(node) {
      for (const specifier of node.specifiers) {
        if (
          node.source.value === 'roughjs/bin/rough' &&
          specifier.type === 'ImportDefaultSpecifier'
        )
          names.rough = specifier.local.name;
        const name = specifier.imported?.name;
        if (
          node.source.value === '@excalidraw/element' &&
          ['newArrowElement', 'ShapeCache', 'updateElbowArrowPoints'].includes(name)
        )
          names[name] = specifier.local.name;
        if (node.source.value === '@excalidraw/common' && name === 'ROUNDNESS')
          names.ROUNDNESS = specifier.local.name;
      }
    },
  }).visit(ast.program);
  const edits = [];
  let options = 0,
    geometry = 0,
    ending = 0,
    frames = 0;
  new Visitor({
    MethodDefinition(node) {
      const body = node.value.body,
        text = code.slice(node.start, node.end);
      if (node.key?.name === 'getTrailOptions' && text.includes('sizeMapping')) {
        let laser = false;
        new Visitor({
          Literal(value) {
            if (value.value === 1000) {
              laser = true;
              edits.push([value.start, value.end, String(LASER_DURATION_MS)]);
            }
          },
        }).visit(body);
        // DrawShapeTrail also has sizeMapping, but no timed laser decay.
        if (laser)
          new Visitor({
            ReturnStatement(value) {
              if (value.argument?.type === 'ObjectExpression') {
                edits.push([
                  value.argument.start + 1,
                  value.argument.start + 1,
                  'inkdeskArrow:true,',
                ]);
                options++;
              }
            },
          }).visit(body);
      }
      if (
        node.key?.name === 'drawTrail' &&
        text.includes('getStrokeOutline') &&
        text.includes('sceneX')
      ) {
        const [trail, state] = node.value.params;
        let project;
        new Visitor({
          CallExpression(call) {
            if (
              call.arguments[0]?.type === 'ObjectExpression' &&
              call.arguments[0].properties.some((prop) => prop.key?.name === 'sceneX')
            )
              project = code.slice(call.callee.start, call.callee.end);
          },
        }).visit(body);
        if (
          !project ||
          trail?.type !== 'Identifier' ||
          state?.type !== 'Identifier' ||
          ['rough', 'newArrowElement', 'ShapeCache', 'ROUNDNESS', 'updateElbowArrowPoints'].some(
            (key) => !names[key],
          )
        )
          throw new Error('Review native laser arrow rendering imports');
        const t = trail.name,
          s = state.name;
        edits.push([
          body.start + 1,
          body.start + 1,
          `
if(this.options.inkdeskArrow){
  const points=${t}.originalPoints;
  if(points.length<2)return null;
  const first=points[0],last=points[points.length-1],dx=last[0]-first[0],dy=last[1]-first[1];
  if(Math.hypot(dx,dy)*${s}.zoom.value<1)return null;
  const age=${t}.__inkdeskArrowEndedAt===undefined?0:performance.now()-${t}.__inkdeskArrowEndedAt;
  if(age>=${LASER_DURATION_MS})return null;
  const sweep=Math.max(0,Math.min(1,(age-${LASER_HOLD_MS})/${LASER_LINE_MS}));
  const eased=sweep<.5?2*sweep*sweep:1-Math.pow(2-2*sweep,2)/2;
  const headSweep=Math.max(0,Math.min(1,(age-${LASER_HOLD_MS + LASER_LINE_MS})/${LASER_HEAD_MS}));
  const headEased=headSweep<.5?2*headSweep*headSweep:1-Math.pow(2-2*headSweep,2)/2;
  if(!${t}.__inkdeskArrowStyle){
    ${t}.__inkdeskArrowStrokeZoom=Number(window.__INKDESK_STROKE_CREATION_ZOOM)||1;
    ${t}.__inkdeskArrowStyle={
      strokeColor:${s}.currentItemStrokeColor,backgroundColor:${s}.currentItemBackgroundColor,
      fillStyle:${s}.currentItemFillStyle,strokeWidth:this.app.getCurrentItemStrokeWidth('arrow')*(window.__INKDESK_STROKE_FACTOR_FOR_ZOOM?.(${t}.__inkdeskArrowStrokeZoom)||1),
      strokeStyle:${s}.currentItemStrokeStyle,roughness:${s}.currentItemRoughness,opacity:${s}.currentItemOpacity,
      startArrowhead:${s}.currentItemStartArrowhead,endArrowhead:${s}.currentItemEndArrowhead,
      roundness:${s}.currentItemArrowType==='round'?{type:${names.ROUNDNESS}.PROPORTIONAL_RADIUS}:null,
      elbowed:${s}.currentItemArrowType==='elbow'
    };
  }
  const style=${t}.__inkdeskArrowStyle,signature=JSON.stringify([dx,dy,${s}.theme,window.__INKDESK_STROKE_ZOOM_ACTIVE?${s}.zoom.value:1]);
  if(${t}.__inkdeskArrowSignature!==signature){
    let element=${names.newArrowElement}({
      ...style,type:'arrow',x:0,y:0,width:Math.abs(dx),height:Math.abs(dy),points:[[0,0],[dx,dy]],
      seed:${t}.__inkdeskArrowSeed,customData:{inkdesk:{stroke:{zoom:${t}.__inkdeskArrowStrokeZoom,baselineWidth:this.app.getCurrentItemStrokeWidth('arrow'),detailScale:1,pen:1}}},locked:false,frameId:null,fixedSegments:style.elbowed?[]:null
    });
    // Elbow: the SDK's own router, as for an unbound arrow drawn with the arrow
    // tool. A non-empty map is required, otherwise the SDK skips routing.
    if(style.elbowed)element={...element,...${names.updateElbowArrowPoints}(element,new Map([[element.id,element]]),{points:[[0,0],[dx,dy]]}),x:0,y:0};
    ${t}.__inkdeskArrowSeed=element.seed;
    const displayElement=window.__INKDESK_RENDER_STROKE_ELEMENT?.(element,{isExporting:false},${s})||element;
    const shapeOptions={isExporting:true,theme:${s}.theme,canvasBackgroundColor:${s}.viewBackgroundColor,embedsValidationStatus:null};
    const list=(value)=>(Array.isArray(value)?value:[value]).filter(Boolean);
    const shapes=list(${names.ShapeCache}.generateElementShape(displayElement,shapeOptions));
    // The SDK lists the line first, then start, then end arrowhead shapes. The
    // same element without its end arrowhead tells how many come before it.
    const lineCount=displayElement.endArrowhead?list(${names.ShapeCache}.generateElementShape({...displayElement,endArrowhead:null},shapeOptions)).length:shapes.length;
    const ns='http://www.w3.org/2000/svg';
    const group=document.createElementNS(ns,'g'),line=document.createElementNS(ns,'g'),head=document.createElementNS(ns,'g');
    const renderer=${names.rough}.svg(group);
    shapes.forEach((shape,index)=>(index<lineCount?line:head).appendChild(renderer.draw(shape)));
    group.append(line,head);
    group.setAttribute('stroke-linecap','round');group.setAttribute('stroke-linejoin','round');
    ${t}.__inkdeskArrowGroup=group;${t}.__inkdeskArrowLine=line;${t}.__inkdeskArrowHead=head;${t}.__inkdeskArrowSignature=signature;
    ${t}.__inkdeskArrowHeadRange=null;
  }
  const start=${project}({sceneX:first[0],sceneY:first[1]},${s});
  const group=${t}.__inkdeskArrowGroup;
  group.setAttribute('transform','translate('+start.x+' '+start.y+') scale('+${s}.zoom.value+')');
  group.setAttribute('opacity',String(style.opacity/100));
  // Line first, then the end arrowhead: each layer is clipped (in the arrow's
  // start-at-0,0 space) to the half-plane beyond its own cut line, which
  // sweeps start -> tip. Works for straight, round, elbow and sloppy arrows.
  let wrap=${t}.__inkdeskArrowWrap;
  if(!wrap){
    const ns='http://www.w3.org/2000/svg',id='inkdesk-laser-clip-'+(window.__inkdeskLaserClips=(window.__inkdeskLaserClips||0)+1);
    wrap=document.createElementNS(ns,'g');
    const cuts=['line','head'].map(part=>{
      const clip=document.createElementNS(ns,'clipPath'),cut=document.createElementNS(ns,'polygon');
      clip.setAttribute('id',id+'-'+part);clip.setAttribute('clipPathUnits','userSpaceOnUse');
      clip.appendChild(cut);wrap.appendChild(clip);
      return cut;
    });
    ${t}.__inkdeskArrowWrap=wrap;${t}.__inkdeskArrowCut=cuts[0];${t}.__inkdeskArrowHeadCut=cuts[1];${t}.__inkdeskArrowClipId=id;
  }
  if(group.parentNode!==wrap){
    for(const child of [...wrap.children])if(child.localName==='g')child.remove();
    ${t}.__inkdeskArrowLine.setAttribute('clip-path','url(#'+${t}.__inkdeskArrowClipId+'-line)');
    ${t}.__inkdeskArrowHead.setAttribute('clip-path','url(#'+${t}.__inkdeskArrowClipId+'-head)');
    wrap.appendChild(group);
  }
  const length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length,nx=-uy,ny=ux,width=style.strokeWidth;
  const margin=width*8+24,far=(length+2*margin)*4;
  const cutAt=(polygon,at)=>{
    const ax=ux*at,ay=uy*at;
    polygon.setAttribute('points',[
      [ax+nx*far,ay+ny*far],[ax-nx*far,ay-ny*far],
      [ax-nx*far+ux*far,ay-ny*far+uy*far],[ax+nx*far+ux*far,ay+ny*far+uy*far]
    ].map(point=>point.join(',')).join(' '));
  };
  const line=${t}.__inkdeskArrowLine,head=${t}.__inkdeskArrowHead;
  line.style.display=sweep>=1?'none':'';
  head.style.display=headSweep>=1?'none':'';
  cutAt(${t}.__inkdeskArrowCut,-margin+eased*(length+width+margin));
  // The arrowhead's extent along the arrow, measured once it is on screen.
  let range=${t}.__inkdeskArrowHeadRange;
  if(!range&&headSweep>0&&head.isConnected&&head.childNodes.length){
    const box=head.getBBox(),along=[[box.x,box.y],[box.x+box.width,box.y],[box.x,box.y+box.height],[box.x+box.width,box.y+box.height]].map(([x,y])=>x*ux+y*uy);
    range=${t}.__inkdeskArrowHeadRange=[Math.min(...along)-width,Math.max(...along)+width];
  }
  const [headFrom,headTo]=range||[length-margin,length+width*2];
  cutAt(${t}.__inkdeskArrowHeadCut,headSweep>0?headFrom+headEased*(headTo-headFrom):-margin);
  return wrap;
}
`,
        ]);
        geometry++;
      }
      if (node.key?.name === 'endPath' && text.includes('this.currentTrail.close()')) {
        edits.push([
          body.start + 1,
          body.start + 1,
          'if(this.options.inkdeskArrow&&this.currentTrail)this.currentTrail.__inkdeskArrowEndedAt=performance.now();',
        ]);
        ending++;
      }
      if (node.key?.name === 'onFrame' && text.includes('this.pastTrails.filter')) {
        edits.push([
          body.start + 1,
          body.start + 1,
          `
if(this.options.inkdeskArrow){
  if(this.trailElement.localName!=='g'){
    const group=document.createElementNS('http://www.w3.org/2000/svg','g');
    if(this.trailElement.parentNode)this.trailElement.parentNode.replaceChild(group,this.trailElement);
    this.trailElement=group;
  }
  this.pastTrails=this.pastTrails.filter(trail=>performance.now()-trail.__inkdeskArrowEndedAt<${LASER_DURATION_MS});
  const trails=[...this.pastTrails,...(this.currentTrail?[this.currentTrail]:[])];
  const children=trails.map(trail=>this.drawTrail(trail,this.app.state)).filter(Boolean);
  this.trailElement.replaceChildren(...children);
  return trails.length>0;
}
`,
        ]);
        frames++;
      }
    },
  }).visit(ast.program);
  if (!edits.length) return null;
  if (options !== 1 || geometry !== 1 || ending !== 1 || frames !== 1)
    throw new Error(
      'Review native laser arrow adapter: expected one options/geometry/end/frame hook',
    );
  let result = code;
  for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0]))
    result = result.slice(0, start) + value + result.slice(end);
  return result;
}
export function laserDurationPlugin() {
  return {
    name: 'inkdesk-laser-duration-' + LASER_DURATION_MS,
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').includes('@excalidraw/excalidraw/dist/')) return;
      const result = extendLaserDuration(code, id);
      if (result) return { code: result, map: null };
    },
  };
}
