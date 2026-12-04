// Document Builder units and paper sizes. Millimetres are the canonical
// document unit; the drawing canvas keeps its existing unit (CSS px at
// 96 dpi), so an A4 page frame is 793.7 × 1122.5 canvas units and existing
// drawings keep their sizes. Pure module (no DOM), tested by
// tests/document-model.cjs.

export const MM_PER_INCH = 25.4;
export const PX_PER_INCH = 96;
export const PT_PER_INCH = 72;
/** Canvas units (CSS px) per millimetre. */
export const PX_PER_MM = PX_PER_INCH / MM_PER_INCH;

export const UNITS = ['mm', 'cm', 'in', 'pt', 'px'];
const MM_PER_UNIT = {
  mm: 1,
  cm: 10,
  in: MM_PER_INCH,
  pt: MM_PER_INCH / PT_PER_INCH,
  px: MM_PER_INCH / PX_PER_INCH,
};
/** Decimal places shown for each unit (≥ 0.01 mm precision). */
export const UNIT_DIGITS = { mm: 2, cm: 3, in: 4, pt: 2, px: 2 };

export const toMm = (value, unit = 'mm') => value * (MM_PER_UNIT[unit] ?? 1);
export const fromMm = (mm, unit = 'mm') => mm / (MM_PER_UNIT[unit] ?? 1);
export const mmToPx = (mm) => mm * PX_PER_MM;
export const pxToMm = (px) => px / PX_PER_MM;
export const mmToPt = (mm) => (mm * PT_PER_INCH) / MM_PER_INCH;

/** Rounds to `digits` decimals without float noise (0.1 + 0.2 → 0.3). */
export function round(value, digits = 2) {
  const k = 10 ** digits;
  return Math.round((value + Number.EPSILON * Math.sign(value)) * k) / k;
}

/** Formats a length given in mm in `unit` (trailing zeros removed). */
export function formatLength(mm, unit = 'mm') {
  return String(round(fromMm(mm, unit), UNIT_DIGITS[unit] ?? 2));
}

/** Portrait dimensions in mm. ISO 216 A and B series, ANSI Letter / Legal. */
export const PAPER_SIZES = {
  A0: [841, 1189],
  A1: [594, 841],
  A2: [420, 594],
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  A6: [105, 148],
  B0: [1000, 1414],
  B1: [707, 1000],
  B2: [500, 707],
  B3: [353, 500],
  B4: [250, 353],
  B5: [176, 250],
  B6: [125, 176],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
};
export const PAPER_NAMES = [...Object.keys(PAPER_SIZES), 'custom'];
export const ORIENTATIONS = ['portrait', 'landscape'];

/** Width × height in mm for a paper size and orientation. */
export function paperDimensions(paperSize, orientation = 'portrait') {
  const size = PAPER_SIZES[paperSize];
  if (!size) return null;
  const [short, long] = size;
  return orientation === 'landscape'
    ? { widthMm: long, heightMm: short }
    : { widthMm: short, heightMm: long };
}

/** Which named paper (if any) has these dimensions; tolerance 0.05 mm. */
export function detectPaper(widthMm, heightMm) {
  const orientation = widthMm > heightMm ? 'landscape' : 'portrait';
  for (const name of Object.keys(PAPER_SIZES)) {
    const d = paperDimensions(name, orientation);
    if (Math.abs(d.widthMm - widthMm) < 0.05 && Math.abs(d.heightMm - heightMm) < 0.05)
      return { paperSize: name, orientation };
  }
  return { paperSize: 'custom', orientation };
}

/** Predefined grid spacings in mm (plus custom). */
export const GRID_SPACINGS_MM = [0.5, 1, 2, 2.5, 5, 10, 20];
