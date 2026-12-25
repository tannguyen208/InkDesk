// Canvas painters for the editor-only layers around the drawing editor:
//   back  (below the drawing): workspace, page sheets + shadow, bleed, grid,
//         margins, safe area, binding gutter, page numbers
//   front (above the drawing): guides, snap lines, drag read-outs
//   rulers: horizontal and vertical, for the active page
// None of this is part of the scene, so it can never be exported.
// Only pages inside the viewport are painted (viewport culling).
import { PX_PER_MM, toMm, formatLength } from '../model/units.js';
import { gridAxis, visibleStep, contentBox } from '../model/grid.js';

export const RULER = 22;
// Warm-dark chrome around white pages (DESIGN.md).
const WORKSPACE = '#191816';
const MARGIN_COLOR = '#d63d9a';
const BLEED_COLOR = '#e5484d';
const SAFE_COLOR = '#1f9d55';
const GUIDE_COLOR = '#00a3c4';
const SNAP_COLOR = '#ff3d71';
const UI_FONT = '10px Inter, "Segoe UI", sans-serif';

/** Camera → helpers: canvas units → host px. */
export function camera(state) {
  const zoom = state.zoom?.value ?? state.zoom ?? 1;
  return {
    zoom,
    scrollX: state.scrollX,
    scrollY: state.scrollY,
    x: (cx) => (cx + state.scrollX) * zoom,
    y: (cy) => (cy + state.scrollY) * zoom,
    pxPerMm: zoom * PX_PER_MM,
  };
}

const visible = (page, cam, w, h) => {
  const x0 = cam.x(page.x),
    y0 = cam.y(page.y),
    x1 = cam.x(page.x + page.width),
    y1 = cam.y(page.y + page.height);
  return x1 >= -40 && y1 >= -40 && x0 <= w + 40 && y0 <= h + 40;
};

export function prepare(canvas, width, height) {
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return ctx;
}

/** Crisp 1-px lines: snap to half pixels. */
const crisp = (v) => Math.round(v) + 0.5;

function drawGrid(ctx, page, cam, ox, oy) {
  const g = page.grid;
  const px = cam.pxPerMm;
  ctx.save();
  ctx.globalAlpha = g.opacity;
  ctx.lineWidth = g.thickness;
  for (const axis of ['x', 'y']) {
    const spec = gridAxis(page, axis);
    if (!spec) continue;
    const length = axis === 'x' ? page.heightMm : page.widthMm;
    const across = (axis === 'x' ? gridAxis(page, 'y') : gridAxis(page, 'x'))?.periodic;
    if (spec.periodic) {
      const vis = visibleStep(spec.step, spec.major, px, g.type === 'dot' ? 10 : 6);
      if (!vis) continue;
      const first = Math.ceil((spec.from - spec.origin) / vis.step);
      const last = Math.floor((spec.to - spec.origin) / vis.step);
      for (let i = first; i <= last; i++) {
        const mm = spec.origin + i * vis.step;
        const major = vis.majorEvery > 1 ? i % vis.majorEvery === 0 : true;
        if (g.type === 'dot') {
          if (axis === 'y' || !across) continue;
          // Dots at the crossings (drawn once, from the x pass).
          const ySpec = gridAxis(page, 'y');
          const yVis = visibleStep(ySpec.step, ySpec.major, px, 10);
          if (!yVis) continue;
          ctx.fillStyle = major ? g.majorColor : g.minorColor;
          const r = Math.max(0.8, g.thickness);
          for (
            let j = Math.ceil(-ySpec.origin / yVis.step);
            ySpec.origin + j * yVis.step <= page.heightMm;
            j++
          ) {
            const ymm = ySpec.origin + j * yVis.step;
            ctx.beginPath();
            ctx.arc(ox + mm * px, oy + ymm * px, r, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }
        ctx.strokeStyle = major && vis.majorEvery > 1 ? g.majorColor : g.minorColor;
        if (vis.majorEvery === 1) ctx.strokeStyle = g.majorColor;
        ctx.beginPath();
        if (axis === 'x') {
          const x = crisp(ox + mm * px);
          ctx.moveTo(x, oy + (g.type === 'baseline' ? spec.from : 0) * px);
          ctx.lineTo(x, oy + length * px);
        } else {
          const y = crisp(oy + mm * px);
          const box = g.type === 'baseline' ? contentBox(page) : { x: 0, width: page.widthMm };
          ctx.moveTo(ox + box.x * px, y);
          ctx.lineTo(ox + (box.x + box.width) * px, y);
        }
        ctx.stroke();
      }
    } else {
      // Column / row tracks: shaded bands.
      const box = contentBox(page);
      ctx.fillStyle = g.minorColor;
      ctx.globalAlpha = g.opacity * 0.6;
      for (let i = 0; i + 1 < spec.lines.length; i += 2) {
        const a = spec.lines[i],
          b = spec.lines[i + 1];
        if (axis === 'x') ctx.fillRect(ox + a * px, oy + box.y * px, (b - a) * px, box.height * px);
        else ctx.fillRect(ox + box.x * px, oy + a * px, box.width * px, (b - a) * px);
      }
      ctx.globalAlpha = g.opacity * 2 > 1 ? 1 : g.opacity * 2;
      ctx.strokeStyle = g.majorColor;
      for (const mm of spec.lines) {
        ctx.beginPath();
        if (axis === 'x') {
          const x = crisp(ox + mm * px);
          ctx.moveTo(x, oy + box.y * px);
          ctx.lineTo(x, oy + (box.y + box.height) * px);
        } else {
          const y = crisp(oy + mm * px);
          ctx.moveTo(ox + box.x * px, y);
          ctx.lineTo(ox + (box.x + box.width) * px, y);
        }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function rectMm(ctx, ox, oy, px, x, y, w, h) {
  ctx.strokeRect(crisp(ox + x * px), crisp(oy + y * px), Math.round(w * px), Math.round(h * px));
}

/** Back layer: everything under the drawing. */
export function drawBack(ctx, { pages, view, cam, width, height, activeId }) {
  ctx.fillStyle = WORKSPACE;
  ctx.fillRect(0, 0, width, height);
  const px = cam.pxPerMm;
  // Numbering counts document pages only (master pages are labelled).
  const docPages = pages.filter((p) => !p.master);
  pages.forEach((page) => {
    const index = docPages.indexOf(page);
    if (!visible(page, cam, width, height)) return;
    const ox = cam.x(page.x),
      oy = cam.y(page.y),
      w = page.width * cam.zoom,
      h = page.height * cam.zoom;
    // Sheet with shadow.
    ctx.save();
    ctx.shadowColor = 'rgba(16, 24, 40, 0.18)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = page.background === 'transparent' ? '#ffffff' : page.background;
    ctx.fillRect(ox, oy, w, h);
    ctx.restore();
    if (page.id === activeId) {
      ctx.strokeStyle = 'rgba(241, 230, 204, 0.75)';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox - 1, oy - 1, w + 2, h + 2);
    }
    if (view.grid && page.grid.visible && !view.preview) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, w, h);
      ctx.clip();
      drawGrid(ctx, page, cam, ox, oy);
      ctx.restore();
    }
    ctx.lineWidth = 1;
    if (view.margins && !view.preview) {
      // Binding gutter: inside edge (left on odd pages, right on even pages).
      if (page.gutter > 0) {
        ctx.fillStyle = 'rgba(214, 61, 154, 0.07)';
        const left = index % 2 === 0;
        ctx.fillRect(left ? ox : ox + w - page.gutter * px, oy, page.gutter * px, h);
      }
      const box = contentBox(page);
      ctx.strokeStyle = MARGIN_COLOR;
      ctx.globalAlpha = 0.65;
      rectMm(ctx, ox, oy, px, box.x, box.y, box.width, box.height);
      ctx.globalAlpha = 1;
      if (page.safeArea > 0) {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = SAFE_COLOR;
        const s = page.safeArea;
        rectMm(ctx, ox, oy, px, s, s, page.widthMm - 2 * s, page.heightMm - 2 * s);
        ctx.setLineDash([]);
      }
      if (page.bleed > 0) {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = BLEED_COLOR;
        const b = page.bleed;
        rectMm(ctx, ox, oy, px, -b, -b, page.widthMm + 2 * b, page.heightMm + 2 * b);
        ctx.setLineDash([]);
      }
    }
    // Page number under the sheet.
    ctx.fillStyle = '#b0a68e';
    ctx.font = UI_FONT;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(page.master ? 'Master' : `${index + 1} / ${docPages.length}`, ox + w, oy + h + 6);
  });
}

/**
 * Front layer: guides of visible pages, snap lines, drag read-outs, a guide
 * being dragged from a ruler.
 */
export function drawFront(
  ctx,
  { pages, view, cam, width, height, snapLines, readout, draft, unit, activeId },
) {
  const px = cam.pxPerMm;
  if (view.focus && activeId) {
    // Page isolation: veil every other page.
    ctx.fillStyle = 'rgba(230, 233, 238, 0.82)';
    for (const page of pages)
      if (page.id !== activeId && visible(page, cam, width, height))
        ctx.fillRect(
          cam.x(page.x) - 2,
          cam.y(page.y) - 2,
          page.width * cam.zoom + 4,
          page.height * cam.zoom + 4,
        );
  }
  if (view.guides && !view.preview) {
    ctx.lineWidth = 1;
    for (const page of pages) {
      const guides = page.allGuides || page.guides;
      if (!visible(page, cam, width, height) || !guides.length) continue;
      const ox = cam.x(page.x),
        oy = cam.y(page.y);
      const pad = 12 * PX_PER_MM * cam.zoom;
      for (const g of guides) {
        ctx.strokeStyle = GUIDE_COLOR;
        ctx.globalAlpha = g.locked ? 0.55 : 0.95;
        ctx.beginPath();
        if (g.axis === 'x') {
          const x = crisp(ox + g.position * px);
          ctx.moveTo(x, oy - pad);
          ctx.lineTo(x, oy + page.height * cam.zoom + pad);
        } else {
          const y = crisp(oy + g.position * px);
          ctx.moveTo(ox - pad, y);
          ctx.lineTo(ox + page.width * cam.zoom + pad, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  if (draft) {
    ctx.strokeStyle = GUIDE_COLOR;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    if (draft.axis === 'x') {
      ctx.moveTo(crisp(draft.screen), 0);
      ctx.lineTo(crisp(draft.screen), height);
    } else {
      ctx.moveTo(0, crisp(draft.screen));
      ctx.lineTo(width, crisp(draft.screen));
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (draft.label)
      label(
        ctx,
        draft.label,
        draft.axis === 'x' ? draft.screen + 6 : 30,
        draft.axis === 'x' ? 30 : draft.screen - 18,
      );
  }
  if (snapLines?.page) {
    const page = snapLines.page;
    const ox = cam.x(page.x),
      oy = cam.y(page.y);
    ctx.strokeStyle = SNAP_COLOR;
    ctx.lineWidth = 1;
    for (const line of snapLines.lines) {
      ctx.beginPath();
      if (line.axis === 'x') {
        const x = crisp(ox + line.value * px);
        ctx.moveTo(x, oy);
        ctx.lineTo(x, oy + page.height * cam.zoom);
      } else {
        const y = crisp(oy + line.value * px);
        ctx.moveTo(ox, y);
        ctx.lineTo(ox + page.width * cam.zoom, y);
      }
      ctx.stroke();
    }
  }
  if (readout?.page) {
    // Distances from the page edges and the box position while dragging / resizing.
    const { page, box } = readout;
    const ox = cam.x(page.x),
      oy = cam.y(page.y);
    const sx = (mm) => ox + mm * px,
      sy = (mm) => oy + mm * px;
    ctx.strokeStyle = SNAP_COLOR;
    ctx.fillStyle = SNAP_COLOR;
    ctx.setLineDash([3, 3]);
    const midY = sy((box.minY + box.maxY) / 2),
      midX = sx((box.minX + box.maxX) / 2);
    const dims = [
      [0, box.minX, 'h', midY],
      [box.maxX, page.widthMm, 'h', midY],
      [0, box.minY, 'v', midX],
      [box.maxY, page.heightMm, 'v', midX],
    ];
    for (const [a, b, dir, at] of dims) {
      if (b - a <= 0.005) continue;
      ctx.beginPath();
      if (dir === 'h') {
        ctx.moveTo(sx(a), crisp(at));
        ctx.lineTo(sx(b), crisp(at));
      } else {
        ctx.moveTo(crisp(at), sy(a));
        ctx.lineTo(crisp(at), sy(b));
      }
      ctx.stroke();
      const text = formatLength(b - a, unit);
      if ((dir === 'h' ? sx(b) - sx(a) : sy(b) - sy(a)) > 34)
        label(
          ctx,
          text,
          dir === 'h' ? (sx(a) + sx(b)) / 2 - 14 : at + 4,
          dir === 'h' ? at - 16 : (sy(a) + sy(b)) / 2 - 7,
          true,
        );
    }
    ctx.setLineDash([]);
    const tag = `X ${formatLength(box.minX, unit)}  Y ${formatLength(box.minY, unit)}  ·  ${formatLength(box.maxX - box.minX, unit)} × ${formatLength(box.maxY - box.minY, unit)} ${unit}`;
    label(ctx, tag, sx(box.minX), sy(box.maxY) + 8);
  }
}

function label(ctx, text, x, y, light = false) {
  ctx.font = UI_FONT;
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = light ? 'rgba(255, 255, 255, 0.92)' : SNAP_COLOR;
  ctx.fillRect(x, y, w, 15);
  ctx.fillStyle = light ? SNAP_COLOR : '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 4, y + 8);
}

/** Tick step (in `unit`) whose labels are at least `minPx` apart. */
export function rulerStep(pxPerUnit, minPx = 56) {
  const bases = [1, 2, 5];
  for (let exp = -3; exp < 7; exp++)
    for (const b of bases) {
      const step = b * 10 ** exp;
      if (step * pxPerUnit >= minPx) return { step, minor: b === 2 ? 4 : 5 };
    }
  return { step: 1e7, minor: 5 };
}

/**
 * One ruler. axis 'x' = top ruler. Shows the active page's coordinates
 * (relative to its ruler origin), the pointer position and the selection extent.
 */
export function drawRuler(ctx, { axis, length, page, cam, unit, pointer, selection }) {
  ctx.fillStyle = '#1f1e1b';
  if (axis === 'x') ctx.fillRect(0, 0, length, RULER);
  else ctx.fillRect(0, 0, RULER, length);
  ctx.strokeStyle = '#3b3933';
  ctx.beginPath();
  if (axis === 'x') {
    ctx.moveTo(0, RULER - 0.5);
    ctx.lineTo(length, RULER - 0.5);
  } else {
    ctx.moveTo(RULER - 0.5, 0);
    ctx.lineTo(RULER - 0.5, length);
  }
  ctx.stroke();
  if (!page) return;
  const originMm = axis === 'x' ? page.rulerOrigin.x : page.rulerOrigin.y;
  // Rulers share the canvas area's coordinates along their axis.
  const zero = (axis === 'x' ? cam.x(page.x) : cam.y(page.y)) + originMm * cam.pxPerMm;
  const pxPerUnit = toMm(1, unit) * cam.pxPerMm;
  const { step, minor } = rulerStep(pxPerUnit);
  const pageStart = axis === 'x' ? cam.x(page.x) : cam.y(page.y);
  const pageEnd = pageStart + (axis === 'x' ? page.width : page.height) * cam.zoom;
  // Page extent band.
  ctx.fillStyle = '#2e2d28';
  if (axis === 'x') ctx.fillRect(pageStart, 0, pageEnd - pageStart, RULER - 1);
  else ctx.fillRect(0, pageStart, RULER - 1, pageEnd - pageStart);
  if (selection) {
    const a = axis === 'x' ? cam.x(selection.minX) : cam.y(selection.minY);
    const b = axis === 'x' ? cam.x(selection.maxX) : cam.y(selection.maxY);
    ctx.fillStyle = 'rgba(241, 230, 204, 0.18)';
    if (axis === 'x') ctx.fillRect(a, 0, b - a, RULER - 1);
    else ctx.fillRect(0, a, RULER - 1, b - a);
  }
  ctx.strokeStyle = '#8c8471';
  ctx.fillStyle = '#d9cdb2';
  ctx.font = UI_FONT;
  ctx.lineWidth = 1;
  const stepPx = step * pxPerUnit;
  const first = Math.floor(-zero / stepPx) - 1;
  const last = Math.ceil((length - zero) / stepPx) + 1;
  for (let i = first; i <= last; i++) {
    const at = zero + i * stepPx;
    for (let k = 0; k < minor; k++) {
      const p = crisp(at + (k * stepPx) / minor);
      const tick = k === 0 ? RULER - 2 : minor % 2 === 0 && k === minor / 2 ? 7 : 4;
      ctx.beginPath();
      if (axis === 'x') {
        ctx.moveTo(p, RULER - 1);
        ctx.lineTo(p, RULER - 1 - tick);
      } else {
        ctx.moveTo(RULER - 1, p);
        ctx.lineTo(RULER - 1 - tick, p);
      }
      ctx.stroke();
    }
    const value = Number((i * step).toFixed(6));
    const text = String(value);
    if (axis === 'x') {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(text, at + 3, 2);
    } else {
      ctx.save();
      ctx.translate(2, at + 3);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }
  if (pointer) {
    const p = axis === 'x' ? pointer.x : pointer.y;
    ctx.strokeStyle = SNAP_COLOR;
    ctx.beginPath();
    if (axis === 'x') {
      ctx.moveTo(crisp(p), 0);
      ctx.lineTo(crisp(p), RULER);
    } else {
      ctx.moveTo(0, crisp(p));
      ctx.lineTo(RULER, crisp(p));
    }
    ctx.stroke();
  }
}
