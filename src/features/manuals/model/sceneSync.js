// Screenshot annotations are InkDesk drawing elements (the same elements the
// desktop overlay and Static Capture draw), stored per image:
//
//   image.scene = { frame: { width, height }, elements: [...], files: {} }
//
// `frame` is the elements' coordinate space (the image spans 0..width ×
// 0..height); numbered markers are Listing nodes (a body element of any
// Smart Listing shape with customData.inkdesk.kind === 'listing', plus its
// label and decoration elements), and a step's `markerId` is the body's id. Step text is the source of truth for the
// Listing note: it is written into the notes when the Static editor opens and
// read back when it closes. Pure functions, no SDK.
import { fromMarkup, toMarkup } from './richText.js';

const LISTING = 'listing';
const LABEL = 'listing-label';

export const isListingMarker = (e) => e && !e.isDeleted && e.customData?.inkdesk?.kind === LISTING;
export const isListingLabelOf = (e, markerId) =>
  e?.type === 'text' &&
  e.customData?.inkdesk?.kind === LABEL &&
  e.customData.inkdesk.markerId === markerId;

/** Listing markers of a scene, in their Listing order (number, then creation). */
export function listingMarkers(elements = []) {
  return elements
    .filter(isListingMarker)
    .map((e) => ({
      id: e.id,
      number: Number(e.customData.inkdesk.number) || 0,
      group: String(e.customData.inkdesk.groupId || ''),
      order: Number(e.customData.inkdesk.order ?? e.customData.inkdesk.number) || 0,
      note: String(e.customData.inkdesk.note || ''),
      createdAt: String(e.customData.inkdesk.createdAt || ''),
    }))
    .sort(
      (a, b) =>
        a.group.localeCompare(b.group) ||
        a.order - b.order ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
}

/** The frame (coordinate space) of an image's scene. */
export const sceneFrame = (image) =>
  image.scene?.frame ?? { width: image.naturalWidth || 1, height: image.naturalHeight || 1 };

/** Drops a marker (body, label, decorations, connectors) from a scene's elements. */
export const withoutMarker = (elements = [], markerId) =>
  elements.filter((e) => {
    const data = e.customData?.inkdesk;
    return (
      e.id !== markerId &&
      data?.markerId !== markerId &&
      !(data?.kind === 'listing-connector' && (data.from === markerId || data.to === markerId))
    );
  });

/**
 * New step list after the Static editor closed for one image.
 * - Steps of this image whose marker still exists take the marker's note as
 *   their text when the note was edited in the editor.
 * - Steps whose marker was deleted keep their text, unlinked (or are dropped
 *   when empty).
 * - New markers become new steps at the end, in Listing order.
 * Steps linked to the page's other image are left alone.
 * @param {object[]} steps current steps of the page
 * @param {Set<string>} beforeIds markers of this image before editing
 * @param {object[]} elements elements after editing
 * @param {(prefix: string) => string} newId
 */
export function syncStepsWithScene(steps, beforeIds, elements, newId) {
  const markers = listingMarkers(elements);
  const byId = new Map(markers.map((m) => [m.id, m]));
  const next = [];
  for (const step of steps) {
    if (!step.markerId || !beforeIds.has(step.markerId)) {
      next.push(step);
      continue;
    }
    const marker = byId.get(step.markerId);
    if (marker) {
      const changed = marker.note !== toMarkup(step.richText);
      next.push(changed ? { ...step, richText: fromMarkup(marker.note) } : step);
    } else if (step.richText.length) next.push({ ...step, markerId: null });
  }
  const linked = new Set(next.map((s) => s.markerId).filter(Boolean));
  for (const marker of markers)
    if (!linked.has(marker.id))
      next.push({ id: newId('st'), markerId: marker.id, richText: fromMarkup(marker.note) });
  return next;
}

/** Marker id → number shown (the step's position), for relabeling. */
export function markerNumbersFromSteps(steps) {
  const numbers = new Map();
  steps.forEach((step, index) => step.markerId && numbers.set(step.markerId, index + 1));
  return numbers;
}

/** Writes the steps' text into the Listing notes (before opening the editor). */
export function withStepNotes(elements = [], steps) {
  const notes = new Map(
    steps.filter((s) => s.markerId).map((s) => [s.markerId, toMarkup(s.richText)]),
  );
  return elements.map((e) =>
    isListingMarker(e) && notes.has(e.id) && notes.get(e.id) !== (e.customData.inkdesk.note || '')
      ? {
          ...e,
          customData: {
            ...e.customData,
            inkdesk: { ...e.customData.inkdesk, note: notes.get(e.id) },
          },
        }
      : e,
  );
}

/** Image files a scene's elements use (Excalidraw image elements). */
export function usedFiles(elements = [], files = {}) {
  const used = {};
  for (const e of elements)
    if (e.type === 'image' && e.fileId && files[e.fileId] && !e.isDeleted)
      used[e.fileId] = files[e.fileId];
  return used;
}

/** True when the image still has pre-scene annotations to convert. */
export const needsMigration = (image) => !image.scene && image.annotations?.length > 0;
