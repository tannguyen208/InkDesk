// Validation for the Issues panel, the Publish confirmation and the export
// dialog. Every issue is a warning: nothing blocks Publish or Export.
//
// Issue: { id, severity: 'warning', code, target, params }
//   target: { kind: 'cover' } | { kind: 'chapter', chapterId, pageId? }
//         | { kind: 'page', pageId, stepId?, annotationId? }
//   params: values for the message (step number, sheet count, …) and `page`,
//   the printed page number when known.
import { isEmpty } from './richText.js';

const visibleImages = (page) =>
  page.layout === 'two_images' ? page.images.slice(0, 2) : page.images.slice(0, 1);

/**
 * @param {object} manual
 * @param {{ overflow?: Map, numbers?: { pages: Map } }} [layout] pagination plan
 * @returns {object[]} issues in document order (cover first)
 */
export function validate(manual, { overflow = new Map(), numbers } = {}) {
  const issues = [];
  const add = (severity, code, target, params = {}) => {
    const key =
      target.annotationId || target.stepId || target.pageId || target.chapterId || 'cover';
    const page = target.pageId ? numbers?.pages.get(target.pageId) : undefined;
    issues.push({ id: `${code}:${key}`, severity, code, target, params: { ...params, page } });
  };

  const cover = { kind: 'cover' };
  if (!manual.title.trim()) add('warning', 'coverTitle', cover);
  if (!manual.version.trim()) add('warning', 'coverVersion', cover);
  if (!manual.releaseDate.trim()) add('warning', 'coverDate', cover);
  if (!manual.chapters.length) add('warning', 'noChapters', cover);

  manual.chapters.forEach((chapter, chapterIndex) => {
    const chapterTarget = { kind: 'chapter', chapterId: chapter.id, pageId: chapter.pages[0]?.id };
    const no = String(chapterIndex + 1).padStart(2, '0');
    if (!chapter.title.trim()) add('warning', 'chapterTitle', chapterTarget, { chapter: no });
    if (!chapter.pages.length) add('warning', 'chapterEmpty', chapterTarget, { chapter: no });

    for (const page of chapter.pages) {
      const target = { kind: 'page', pageId: page.id };
      if (!page.title.trim()) add('warning', 'pageTitle', target);

      const images = visibleImages(page);
      const missing = images.filter((image) => !image.assetId).length;
      if (missing) add('warning', 'imageMissing', target, { count: missing });
      const hasImage = images.some((image) => image.assetId);

      page.steps.forEach((step, index) => {
        const n = index + 1;
        if (step.markerId && isEmpty(step.richText))
          add(
            'warning',
            'markerNoText',
            { ...target, stepId: step.id, annotationId: step.markerId },
            { n },
          );
        else if (!step.markerId && hasImage)
          add('warning', 'stepNoMarker', { ...target, stepId: step.id }, { n });
        else if (!step.markerId && isEmpty(step.richText))
          add('warning', 'stepEmpty', { ...target, stepId: step.id }, { n });
      });

      const fit = overflow.get(page.id);
      if (fit?.tooTall?.length) add('warning', 'cutOff', target);
      else if (fit && fit.parts > 1) add('warning', 'overflow', target, { sheets: fit.parts });
    }
  });
  return issues;
}

export const countIssues = (issues) => ({ warnings: issues.length });

/** Content pages that have issues (for the outline dots). */
export function issueLevels(issues) {
  const levels = new Map();
  for (const issue of issues) {
    const id = issue.target.pageId;
    if (!id || issue.target.kind === 'chapter') continue;
    levels.set(id, 'warning');
  }
  return levels;
}
