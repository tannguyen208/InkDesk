// Rich text for steps, notes and the support block: a flat list of segments.
//   { t: 'text', v }   plain text
//   { t: 'bold', v }   bold
//   { t: 'ui',   v }   a UI label, rendered as [v] (e.g. [OK], [保存])
// The markup form (**bold**, [label]) is what authors type and what seed data uses.

const MARKUP = /\*\*(.+?)\*\*|\[([^\[\]\n]+?)\]/gs;

/** @param {string} markup */
export function fromMarkup(markup) {
  const out = [];
  const source = String(markup ?? '');
  let last = 0;
  for (const match of source.matchAll(MARKUP)) {
    if (match.index > last) push(out, 'text', source.slice(last, match.index));
    if (match[1] !== undefined) push(out, 'bold', match[1]);
    else push(out, 'ui', match[2]);
    last = match.index + match[0].length;
  }
  if (last < source.length) push(out, 'text', source.slice(last));
  return out;
}

function push(out, t, v) {
  if (!v) return;
  const prev = out[out.length - 1];
  // Adjacent text/bold segments merge; UI labels stay separate tokens.
  if (prev && prev.t === t && t !== 'ui') prev.v += v;
  else out.push({ t, v });
}

export function toMarkup(richText) {
  return (richText || [])
    .map((s) => (s.t === 'bold' ? `**${s.v}**` : s.t === 'ui' ? `[${s.v}]` : s.v))
    .join('');
}

export function toPlain(richText) {
  return (richText || []).map((s) => (s.t === 'ui' ? `[${s.v}]` : s.v)).join('');
}

export function isEmpty(richText) {
  return !toPlain(richText).trim();
}

/**
 * Normalizes edited rich text: markup typed as plain text ("[OK]",
 * "**note**") becomes UI-label / bold segments, adjacent segments of the same
 * kind merge, empty ones are dropped. Bold segments are kept as they are.
 */
export function normalizeTyped(richText) {
  const out = [];
  for (const segment of richText || []) {
    if (segment.t === 'text') for (const part of fromMarkup(segment.v)) push(out, part.t, part.v);
    else push(out, segment.t, segment.v);
  }
  return out;
}

/** Structural equality of two rich texts. */
export const sameRichText = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
