// Page grid geometry, shared by the grid renderer and the snap engine.
// Everything is in page mm. Pure module.
//
// Grid types:
//   square / line / dot / custom  periodic lines on both axes (custom: X and Y
//                                 spacing set independently; line/square use them too)
//   baseline                      horizontal lines only, from the top margin
//   column                        column edges inside the margins
//   row                           row edges inside the margins
//   modular                       columns and rows

const PERIODIC = new Set(['square', 'line', 'dot', 'custom']);

/** Content box (inside the margins) in page mm. */
export function contentBox(page) {
  const m = page.margin;
  return {
    x: m.left,
    y: m.top,
    width: Math.max(0, page.widthMm - m.left - m.right),
    height: Math.max(0, page.heightMm - m.top - m.bottom),
  };
}

/** Edges of `count` tracks with `gutter` between them over [start, start + length]. */
export function trackEdges(start, length, count, gutter) {
  const size = (length - gutter * (count - 1)) / count;
  if (!(size > 0)) return [start, start + length];
  const edges = [];
  for (let i = 0; i < count; i++) {
    const a = start + i * (size + gutter);
    edges.push(a, a + size);
  }
  return edges;
}

/**
 * Grid lines of one axis ('x' = vertical lines at X, 'y' = horizontal lines
 * at Y) as either a periodic description { periodic: true, origin, step,
 * major, from, to } or an explicit { periodic: false, lines: [mm] }; null if
 * the grid has no lines on that axis.
 */
export function gridAxis(page, axis) {
  const g = page.grid;
  const length = axis === 'x' ? page.widthMm : page.heightMm;
  if (PERIODIC.has(g.type))
    return {
      periodic: true,
      origin: axis === 'x' ? g.offsetX : g.offsetY,
      step: axis === 'x' ? g.spacingX : g.spacingY,
      major: g.majorInterval,
      from: 0,
      to: length,
    };
  const box = contentBox(page);
  if (g.type === 'baseline') {
    if (axis === 'x') return null;
    return {
      periodic: true,
      origin: box.y + g.offsetY,
      step: g.spacingY,
      major: g.majorInterval,
      from: box.y,
      to: box.y + box.height,
    };
  }
  const columns = g.type === 'column' || g.type === 'modular';
  const rows = g.type === 'row' || g.type === 'modular';
  if (axis === 'x' && columns)
    return { periodic: false, lines: trackEdges(box.x, box.width, g.columns, g.gutter) };
  if (axis === 'y' && rows)
    return { periodic: false, lines: trackEdges(box.y, box.height, g.rows, g.gutter) };
  return null;
}

/** Nearest grid line to `value` (mm) on an axis, or null. Snap step = step / subdivisions. */
export function nearestGridLine(page, axis, value) {
  const spec = gridAxis(page, axis);
  if (!spec) return null;
  if (spec.periodic) {
    const step = spec.step / (page.grid.subdivisions || 1);
    if (!(step > 0)) return null;
    let line = spec.origin + Math.round((value - spec.origin) / step) * step;
    line = Math.min(Math.max(line, spec.from), spec.to);
    return line;
  }
  let best = null;
  for (const line of spec.lines)
    if (best === null || Math.abs(line - value) < Math.abs(best - value)) best = line;
  return best;
}

/**
 * Screen-density control: the smallest multiple of the minor step whose
 * on-screen spacing is at least `minPx`. Returns { step, majorEvery } in mm
 * or null when even major lines would be too dense.
 */
export function visibleStep(step, major, pxPerMm, minPx = 6) {
  let factor = 1;
  while (step * factor * pxPerMm < minPx) {
    factor *= factor === 1 && major > 1 ? major : 2;
    if (factor > 10000) return null;
  }
  const majorEvery = factor === 1 ? major : Math.max(1, Math.round(major / factor)) || 1;
  return { step: step * factor, majorEvery: factor >= major ? 1 : majorEvery };
}
