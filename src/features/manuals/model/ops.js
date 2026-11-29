// Pure edit operations on a Manual. Every op returns a NEW manual and never
// mutates its input (the editor keeps old documents on the undo stack).
// Ops that create something return { manual, id }.
import { createChapter, createPage, createImage, newId, LAYOUTS } from './schema.js';
import { withoutMarker } from './sceneSync.js';

const clone = (value) => structuredClone(value);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function produce(manual, recipe) {
  const draft = clone(manual);
  const result = recipe(draft);
  return result === undefined ? draft : result;
}

function moveItem(list, from, to) {
  const [item] = list.splice(from, 1);
  list.splice(clamp(to, 0, list.length), 0, item);
}

export function findPage(manual, pageId) {
  for (let c = 0; c < manual.chapters.length; c++) {
    const chapter = manual.chapters[c];
    const p = chapter.pages.findIndex((page) => page.id === pageId);
    if (p >= 0) return { chapter, page: chapter.pages[p], chapterIndex: c, pageIndex: p };
  }
  return null;
}

function requirePage(draft, pageId) {
  const found = findPage(draft, pageId);
  if (!found) throw new Error(`Page ${pageId} not found`);
  return found.page;
}

function requireChapter(draft, chapterId) {
  const index = draft.chapters.findIndex((c) => c.id === chapterId);
  if (index < 0) throw new Error(`Chapter ${chapterId} not found`);
  return { chapter: draft.chapters[index], index };
}

export function findAnnotation(page, annotationId) {
  for (const image of page.images) {
    const annotation = image.annotations.find((a) => a.id === annotationId);
    if (annotation) return { image, annotation };
  }
  return null;
}

// ── Manual ───────────────────────────────────────────────────────────────

const MANUAL_FIELDS = [
  'title',
  'subtitle',
  'product',
  'version',
  'releaseDate',
  'publisher',
  'logoAssetId',
  'introText',
  'accentColor',
  'language',
  'status',
];
export function updateManual(manual, patch) {
  return produce(manual, (draft) => {
    for (const key of MANUAL_FIELDS) if (key in patch) draft[key] = patch[key];
  });
}

export function updateSupport(manual, richText) {
  return produce(manual, (draft) => {
    draft.support = { richText };
  });
}

export function addAsset(manual, asset) {
  return produce(manual, (draft) => {
    draft.assets[asset.id] = { ...asset };
  });
}

// ── Chapters ─────────────────────────────────────────────────────────────

export function addChapter(manual, { title = '', sectionGroup, index } = {}) {
  const chapter = createChapter(
    title,
    sectionGroup ?? manual.chapters[manual.chapters.length - 1]?.sectionGroup ?? '',
  );
  const next = produce(manual, (draft) => {
    draft.chapters.splice(index ?? draft.chapters.length, 0, chapter);
  });
  return { manual: next, id: chapter.id };
}

export function updateChapter(manual, chapterId, patch) {
  return produce(manual, (draft) => {
    const { chapter } = requireChapter(draft, chapterId);
    if ('title' in patch) chapter.title = String(patch.title);
    if ('sectionGroup' in patch) chapter.sectionGroup = String(patch.sectionGroup);
  });
}

export function deleteChapter(manual, chapterId) {
  return produce(manual, (draft) => {
    draft.chapters.splice(requireChapter(draft, chapterId).index, 1);
  });
}

export function moveChapter(manual, chapterId, toIndex) {
  return produce(manual, (draft) => {
    moveItem(draft.chapters, requireChapter(draft, chapterId).index, toIndex);
  });
}

export function duplicateChapter(manual, chapterId) {
  let id;
  const next = produce(manual, (draft) => {
    const { chapter, index } = requireChapter(draft, chapterId);
    const copy = { ...clone(chapter), id: newId('ch'), pages: chapter.pages.map(copyPage) };
    id = copy.id;
    draft.chapters.splice(index + 1, 0, copy);
  });
  return { manual: next, id };
}

// ── Pages ────────────────────────────────────────────────────────────────

/** Deep copy of a page with fresh ids; step → marker links are remapped. */
function copyPage(page) {
  const copy = clone(page);
  const markerIds = new Map();
  copy.id = newId('pg');
  for (const image of copy.images) {
    image.id = newId('img');
    for (const annotation of image.annotations) {
      const fresh = newId('an');
      markerIds.set(annotation.id, fresh);
      annotation.id = fresh;
    }
  }
  for (const step of copy.steps) {
    step.id = newId('st');
    // Legacy annotation markers get new ids; scene (Listing) markers keep
    // theirs (ids only need to be unique within one image's scene).
    if (step.markerId) step.markerId = markerIds.get(step.markerId) ?? step.markerId;
  }
  for (const note of copy.notes) note.id = newId('nt');
  return copy;
}

export function addPage(manual, chapterId, { title = '', index } = {}) {
  const page = createPage(title);
  const next = produce(manual, (draft) => {
    const { chapter } = requireChapter(draft, chapterId);
    chapter.pages.splice(index ?? chapter.pages.length, 0, page);
  });
  return { manual: next, id: page.id };
}

export function updatePage(manual, pageId, patch) {
  return produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    if ('title' in patch) page.title = String(patch.title);
    if ('intro' in patch) page.intro = String(patch.intro);
    if ('layout' in patch && LAYOUTS.includes(patch.layout)) {
      page.layout = patch.layout;
      // The two-image layout needs slot 1; other layouts keep it (hidden) so
      // switching back and forth never loses a screenshot or its markers.
      if (patch.layout === 'two_images' && page.images.length < 2) page.images.push(createImage(1));
    }
  });
}

export function deletePage(manual, pageId) {
  return produce(manual, (draft) => {
    const { chapterIndex, pageIndex } = findPage(draft, pageId) ?? {};
    if (chapterIndex === undefined) throw new Error(`Page ${pageId} not found`);
    draft.chapters[chapterIndex].pages.splice(pageIndex, 1);
  });
}

export function duplicatePage(manual, pageId) {
  let id;
  const next = produce(manual, (draft) => {
    const { chapter, page, pageIndex } = findPage(draft, pageId) ?? {};
    if (!page) throw new Error(`Page ${pageId} not found`);
    const copy = copyPage(page);
    id = copy.id;
    chapter.pages.splice(pageIndex + 1, 0, copy);
  });
  return { manual: next, id };
}

/** Moves a page to `toIndex` within `toChapterId` (index counted after removal). */
export function movePage(manual, pageId, toChapterId, toIndex) {
  return produce(manual, (draft) => {
    const found = findPage(draft, pageId);
    if (!found) throw new Error(`Page ${pageId} not found`);
    const { chapter: target } = requireChapter(draft, toChapterId);
    found.chapter.pages.splice(found.pageIndex, 1);
    target.pages.splice(clamp(toIndex, 0, target.pages.length), 0, found.page);
  });
}

export function setImageAsset(manual, pageId, imageId, asset) {
  return produce(manual, (draft) => {
    const image = requirePage(draft, pageId).images.find((i) => i.id === imageId);
    if (!image) throw new Error(`Image ${imageId} not found`);
    image.assetId = asset ? asset.id : null;
    image.naturalWidth = asset ? asset.width : 0;
    image.naturalHeight = asset ? asset.height : 0;
  });
}

// ── Screenshot drawings (scene) ──────────────────────────────────────────

/**
 * Stores what the Static editor produced for one image: its drawing scene
 * and the page's steps synced with its Listing markers (one undo step).
 */
export function setImageScene(manual, pageId, imageId, { scene, steps }) {
  return produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    const image = page.images.find((i) => i.id === imageId);
    if (!image) throw new Error(`Image ${imageId} not found`);
    image.scene = scene;
    image.annotations = [];
    if (steps) page.steps = steps;
  });
}

// ── Steps; legacy annotations (pre-scene format, kept for conversion) ───

/**
 * Places a numbered marker. It is linked to `linkStepId` when that step has
 * no marker yet, else a new empty step is appended (the next number).
 * @returns {{ manual, id: string, stepId: string }}
 */
export function addMarker(
  manual,
  pageId,
  imageId,
  { x, y, color = '#D92D20', size = 22, linkStepId = null },
) {
  const id = newId('an');
  let stepId = newId('st');
  const next = produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    const image = page.images.find((i) => i.id === imageId);
    if (!image) throw new Error(`Image ${imageId} not found`);
    image.annotations.push({
      id,
      type: 'marker',
      x: clamp(x, 0, 1),
      y: clamp(y, 0, 1),
      color,
      size,
    });
    // An existing step without a marker (e.g. the selected one) takes the new
    // marker; otherwise a new empty step is appended with the next number.
    const existing = linkStepId && page.steps.find((s) => s.id === linkStepId && !s.markerId);
    if (existing) {
      existing.markerId = id;
      stepId = existing.id;
    } else page.steps.push({ id: stepId, markerId: id, richText: [] });
  });
  return { manual: next, id, stepId };
}

/** Adds a box, arrow or text annotation. */
export function addAnnotation(manual, pageId, imageId, annotation) {
  if (annotation.type === 'marker') throw new Error('Use addMarker for markers');
  const id = newId('an');
  const next = produce(manual, (draft) => {
    const image = requirePage(draft, pageId).images.find((i) => i.id === imageId);
    if (!image) throw new Error(`Image ${imageId} not found`);
    image.annotations.push({ ...annotation, id });
  });
  return { manual: next, id };
}

const UNIT_KEYS = ['x', 'y', 'w', 'h', 'x2', 'y2'];
export function updateAnnotation(manual, pageId, annotationId, patch) {
  return produce(manual, (draft) => {
    const found = findAnnotation(requirePage(draft, pageId), annotationId);
    if (!found) throw new Error(`Annotation ${annotationId} not found`);
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'id' || key === 'type') continue;
      found.annotation[key] = UNIT_KEYS.includes(key) ? clamp(Number(value) || 0, 0, 1) : value;
    }
  });
}

/**
 * Deletes an annotation. For a marker, `deleteStep` decides whether its step
 * is deleted too (default) or kept as an unlinked step; either way the
 * remaining markers renumber from step order.
 */
export function deleteAnnotation(manual, pageId, annotationId, { deleteStep = true } = {}) {
  return produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    const found = findAnnotation(page, annotationId);
    if (!found) return;
    found.image.annotations = found.image.annotations.filter((a) => a.id !== annotationId);
    if (found.annotation.type !== 'marker') return;
    const index = page.steps.findIndex((s) => s.markerId === annotationId);
    if (index < 0) return;
    if (deleteStep) page.steps.splice(index, 1);
    else page.steps[index].markerId = null;
  });
}

export function addStep(manual, pageId, { index, richText = [] } = {}) {
  const id = newId('st');
  const next = produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    page.steps.splice(index ?? page.steps.length, 0, { id, markerId: null, richText });
  });
  return { manual: next, id };
}

export function updateStep(manual, pageId, stepId, richText) {
  return produce(manual, (draft) => {
    const step = requirePage(draft, pageId).steps.find((s) => s.id === stepId);
    if (!step) throw new Error(`Step ${stepId} not found`);
    step.richText = richText;
  });
}

/**
 * Deletes a step. A marker belongs to exactly one step, so a linked marker is
 * deleted with it unless `keepMarker` — then the marker gets a new empty
 * step in the same position, keeping its number.
 */
export function deleteStep(manual, pageId, stepId, { keepMarker = false } = {}) {
  return produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    const index = page.steps.findIndex((s) => s.id === stepId);
    if (index < 0) return;
    const [step] = page.steps.splice(index, 1);
    if (!step.markerId) return;
    if (keepMarker)
      page.steps.splice(index, 0, { id: newId('st'), markerId: step.markerId, richText: [] });
    else
      for (const image of page.images) {
        image.annotations = image.annotations.filter((a) => a.id !== step.markerId);
        if (image.scene)
          image.scene = {
            ...image.scene,
            elements: withoutMarker(image.scene.elements, step.markerId),
          };
      }
  });
}

/** Reorders steps; linked markers renumber automatically. */
export function moveStep(manual, pageId, stepId, toIndex) {
  return produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    const index = page.steps.findIndex((s) => s.id === stepId);
    if (index < 0) throw new Error(`Step ${stepId} not found`);
    moveItem(page.steps, index, toIndex);
  });
}

// ── Notes ────────────────────────────────────────────────────────────────

export function addNote(manual, pageId, { kind = 'hint', richText = [], index } = {}) {
  const id = newId('nt');
  const next = produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    page.notes.splice(index ?? page.notes.length, 0, { id, kind, richText });
  });
  return { manual: next, id };
}

export function updateNote(manual, pageId, noteId, patch) {
  return produce(manual, (draft) => {
    const note = requirePage(draft, pageId).notes.find((n) => n.id === noteId);
    if (!note) throw new Error(`Note ${noteId} not found`);
    if ('kind' in patch) note.kind = patch.kind;
    if ('richText' in patch) note.richText = patch.richText;
  });
}

export function deleteNote(manual, pageId, noteId) {
  return produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    page.notes = page.notes.filter((n) => n.id !== noteId);
  });
}

export function moveNote(manual, pageId, noteId, toIndex) {
  return produce(manual, (draft) => {
    const page = requirePage(draft, pageId);
    const index = page.notes.findIndex((n) => n.id === noteId);
    if (index < 0) throw new Error(`Note ${noteId} not found`);
    moveItem(page.notes, index, toIndex);
  });
}
