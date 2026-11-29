// Ink (glyph) extent of a single-line label, so numbers are centred on what
// is actually drawn, not on the text box: a text box reserves room for
// descenders, so digits and capitals sit visibly high inside it.
// Browser only (canvas text metrics); returns null where unavailable
// (tests, old engines), and callers then centre the text box.

const cache = new Map();
let context = null;
if (typeof document !== 'undefined')
  document.fonts?.addEventListener?.('loadingdone', () => cache.clear());

function canvasContext() {
  if (context !== null) return context;
  try {
    const canvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(1, 1)
        : typeof document !== 'undefined'
          ? document.createElement('canvas')
          : null;
    context = canvas?.getContext('2d') || false;
  } catch {
    context = false;
  }
  return context;
}

/**
 * @param {string} text single line
 * @param {number} fontSize px
 * @param {{ bold?: boolean, family?: string }} [font]
 * @returns {{ ascent: number, descent: number } | null} distances of the ink
 *   above and below the baseline
 */
export function inkExtent(text, fontSize, { bold = true, family = 'Helvetica' } = {}) {
  const value = String(text ?? '');
  if (!value.trim() || value.includes('\n') || !(fontSize > 0)) return null;
  const key = `${bold ? 7 : 4}|${family}|${value}`;
  // Metrics scale linearly with the size: measure once at 100 px.
  let unit = cache.get(key);
  if (unit === undefined) {
    const ctx = canvasContext();
    unit = null;
    if (ctx) {
      ctx.font = `${bold ? 700 : 400} 100px ${family}, Arial, sans-serif`;
      const m = ctx.measureText(value);
      if (m.actualBoundingBoxAscent || m.actualBoundingBoxDescent)
        unit = {
          ascent: m.actualBoundingBoxAscent / 100,
          descent: m.actualBoundingBoxDescent / 100,
        };
    }
    if (cache.size > 512) cache.clear();
    cache.set(key, unit);
  }
  return unit ? { ascent: unit.ascent * fontSize, descent: unit.descent * fontSize } : null;
}
