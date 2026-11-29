// Smart Listing number formats. Pure functions: value (integer) → label text.
// The numbering engine (numbering.js) decides the value of each node; these
// functions only spell it. Prefix/suffix and padding are applied on top by
// formatLabel().

/** Bijective base-26: 1 → A, 26 → Z, 27 → AA, 28 → AB, 702 → ZZ, 703 → AAA. */
export function toAlphabet(n, upper = true) {
  let value = Math.floor(n);
  if (value < 1) return String(value);
  let out = '';
  while (value > 0) {
    value -= 1;
    out = String.fromCharCode(65 + (value % 26)) + out;
    value = Math.floor(value / 26);
  }
  return upper ? out : out.toLowerCase();
}

const ROMAN = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
/** Standard Roman numerals for 1..3999 (decimal outside that range). */
export function toRoman(n, upper = true) {
  let value = Math.floor(n);
  if (value < 1 || value > 3999) return String(value);
  let out = '';
  for (const [unit, glyph] of ROMAN)
    while (value >= unit) {
      out += glyph;
      value -= unit;
    }
  return upper ? out : out.toLowerCase();
}

/**
 * Circled numbers ①–㊿ (Unicode has 1–50). Returns null beyond that range:
 * the renderer then draws the plain number inside a circle shape instead.
 */
export function toCircled(n) {
  const value = Math.floor(n);
  if (value >= 1 && value <= 20) return String.fromCodePoint(0x2460 + value - 1);
  if (value >= 21 && value <= 35) return String.fromCodePoint(0x3251 + value - 21);
  if (value >= 36 && value <= 50) return String.fromCodePoint(0x32b1 + value - 36);
  if (value === 0) return '⓪';
  return null;
}

const KANJI_DIGITS = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const KANJI_UNITS = [
  [1e8, '億'],
  [1e4, '万'],
  [1000, '千'],
  [100, '百'],
  [10, '十'],
];
/** Japanese kanji numerals: 1 一, 10 十, 11 十一, 21 二十一, 100 百, 2025 二千二十五. */
export function toKanji(n) {
  const value = Math.floor(n);
  if (value === 0) return KANJI_DIGITS[0];
  if (value < 0) return '−' + toKanji(-value);
  const spell = (v) => {
    let out = '';
    let rest = v;
    for (const [unit, glyph] of KANJI_UNITS) {
      const count = Math.floor(rest / unit);
      if (!count) continue;
      rest %= unit;
      // 万/億 groups spell their own count; 十/百/千 drop a leading 一.
      if (unit >= 1e4) out += spell(count) + glyph;
      else out += (count === 1 ? '' : KANJI_DIGITS[count]) + glyph;
    }
    if (rest) out += KANJI_DIGITS[rest];
    return out;
  };
  return spell(value);
}

export const zeroPad = (n, width) => {
  const value = Math.floor(n);
  const digits = String(Math.abs(value)).padStart(Math.max(1, width || 1), '0');
  return (value < 0 ? '-' : '') + digits;
};

/** Number formats (independent of the marker shape). */
export const FORMATS = [
  'numeric',
  'zero-padding',
  'alphabet-upper',
  'alphabet-lower',
  'roman-upper',
  'roman-lower',
  'japanese-circle',
  'kanji',
  'fraction',
  'hierarchical',
];

/**
 * Label text of a value.
 * @param {number} value
 * @param {{ format: string, padding?: number, prefix?: string, suffix?: string,
 *   total?: number, parent?: number|string }} options
 * @returns {{ text: string, circledFallback: boolean }}
 *   circledFallback: a circled number beyond ㊿ was spelled as a plain number
 *   (the node should be drawn inside a circle).
 */
export function formatLabel(value, options) {
  const { format = 'numeric', padding = 0, prefix = '', suffix = '', total, parent } = options;
  let core;
  let circledFallback = false;
  switch (format) {
    case 'zero-padding':
      core = zeroPad(value, padding || 3);
      break;
    case 'alphabet-upper':
      core = toAlphabet(value, true);
      break;
    case 'alphabet-lower':
      core = toAlphabet(value, false);
      break;
    case 'roman-upper':
      core = toRoman(value, true);
      break;
    case 'roman-lower':
      core = toRoman(value, false);
      break;
    case 'japanese-circle': {
      const circled = toCircled(value);
      circledFallback = circled === null;
      core = circled ?? String(value);
      break;
    }
    case 'kanji':
      core = toKanji(value);
      break;
    case 'fraction':
      core = `${zeroPad(value, padding)}/${total ?? '?'}`;
      break;
    case 'hierarchical':
      core = `${parent ?? 1}.${zeroPad(value, padding)}`;
      break;
    default:
      core = zeroPad(value, padding);
  }
  return { text: `${prefix}${core}${suffix}`, circledFallback };
}
