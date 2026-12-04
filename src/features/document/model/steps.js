// Numbered steps (from the manuals): numbered markers are Listing markers
// placed on a page (over a screenshot) with the Listing tool; each marker's
// note is its step text. A text element with the field {{steps}} lists the
// steps of its page — "1. text" per marker, in Listing order — and editing
// that list writes the texts back into the markers' notes (two-way). Pure.
import { withChanges } from './pageOps.js';

export const isMarker = (e) => !!e && !e.isDeleted && e.customData?.inkdesk?.kind === 'listing';

/** Markers of a page in Listing order: [{ id, number, note }]. */
export function pageMarkers(elements, pageId) {
  return elements
    .filter((e) => isMarker(e) && e.frameId === pageId)
    .map((e) => {
      const d = e.customData.inkdesk;
      return {
        id: e.id,
        number: Number(d.number) || 0,
        group: String(d.groupId || ''),
        order: Number(d.order ?? d.number) || 0,
        note: String(d.note || ''),
        createdAt: String(d.createdAt || ''),
      };
    })
    .sort(
      (a, b) =>
        a.group.localeCompare(b.group) ||
        a.order - b.order ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
}

/** The {{steps}} text of a page. */
export const stepsText = (markers) =>
  markers.map((m) => `${m.number}. ${m.note.replace(/\s*\n\s*/g, ' ')}`).join('\n');

/** "1. text" lines → Map(number → text). Lines without a number continue the previous step. */
export function parseSteps(text) {
  const out = new Map();
  let last = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const m = raw.match(/^\s*(\d+)\s*[.)．、]\s?(.*)$/);
    if (m) {
      last = Number(m[1]);
      out.set(last, m[2].trim());
    } else if (last !== null && raw.trim()) out.set(last, `${out.get(last)} ${raw.trim()}`.trim());
  }
  return out;
}

const isStepsTemplate = (e) =>
  e?.type === 'text' && /\{\{\s*steps\s*\}\}/.test(e.customData?.inkdesk?.template || '');

/**
 * Two-way part: a {{steps}} text the user edited (shown text ≠ last resolved
 * value) writes its lines into the notes of the page's markers. The text then
 * counts as resolved again, so it keeps its {{steps}} template.
 */
export function applyStepEdits(elements) {
  let out = elements;
  for (const e of elements) {
    if (e.isDeleted || !isStepsTemplate(e)) continue;
    const stored = e.customData.inkdesk;
    if (stored.resolved === undefined || e.text === stored.resolved) continue;
    const edits = parseSteps(e.text);
    const markers = pageMarkers(out, e.frameId);
    const byNumber = new Map(markers.map((m) => [m.number, m]));
    const notes = new Map();
    for (const [n, note] of edits)
      if (byNumber.has(n) && byNumber.get(n).note !== note) notes.set(byNumber.get(n).id, note);
    out = out.map((x) => {
      if (notes.has(x.id))
        return withChanges(x, {
          customData: {
            ...x.customData,
            inkdesk: { ...x.customData.inkdesk, note: notes.get(x.id) },
          },
        });
      if (x.id === e.id)
        return withChanges(x, {
          customData: { ...x.customData, inkdesk: { ...stored, resolved: x.text } },
        });
      return x;
    });
  }
  return out;
}

const isListingPart = (e) =>
  !e.isDeleted &&
  e.type !== 'frame' &&
  String(e.customData?.inkdesk?.kind || '').startsWith('listing');

/**
 * Listing markers (body, label, connectors) are created and re-synced by the
 * Listing engine without page membership: each part goes on the page (or
 * master page) under its centre, so it is clipped, exported and moved with
 * that page. `surfaces` = [{ id, x, y, width, height }].
 */
export function assignListingPages(elements, surfaces) {
  let out = null;
  elements.forEach((e, i) => {
    if (!isListingPart(e)) return;
    const cx = e.x + e.width / 2,
      cy = e.y + e.height / 2;
    const page = surfaces.find(
      (p) => cx >= p.x && cx <= p.x + p.width && cy >= p.y && cy <= p.y + p.height,
    );
    const frameId = page ? page.id : null;
    if ((e.frameId || null) === frameId) return;
    out ??= [...elements];
    out[i] = withChanges(e, { frameId });
  });
  return out || elements;
}
