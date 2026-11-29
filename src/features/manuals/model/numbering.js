// Derived numbers. Nothing here is stored in the document.

/** Chapter number shown in the outline, TOC and page heading: 01, 02, … */
export const chapterNo = (index) => String(index + 1).padStart(2, '0');

/**
 * Marker numbers come from step order: a marker shows the 1-based position of
 * the step it is linked to, so marker N and step N always match, whatever is
 * reordered or deleted.
 * @returns {Map<string, number>} markerId → number
 */
export function markerNumbers(page) {
  const numbers = new Map();
  page.steps.forEach((step, index) => {
    if (step.markerId) numbers.set(step.markerId, index + 1);
  });
  return numbers;
}

/** The step linked to a marker, with its index, or null. */
export function stepForMarker(page, markerId) {
  const index = page.steps.findIndex((s) => s.markerId === markerId);
  return index < 0 ? null : { step: page.steps[index], index };
}

/**
 * Logical page numbering before physical pagination: Cover = 1, Contents
 * starts at 2 (tocPages long), then one physical page per content page unless
 * `physicalPages` (pageId → count, from pagination) says a page overflows, and
 * Support & Legal last.
 * @returns {{ cover: number, toc: number, pages: Map<string, number>, support: number, total: number }}
 */
export function pageNumbers(manual, { tocPages = 1, physicalPages = new Map() } = {}) {
  const pages = new Map();
  let next = 2 + tocPages;
  for (const chapter of manual.chapters)
    for (const page of chapter.pages) {
      pages.set(page.id, next);
      next += Math.max(1, physicalPages.get(page.id) || 1);
    }
  return { cover: 1, toc: 2, pages, support: next, total: next };
}

/** First page number of a chapter, or null when it has no pages. */
export function chapterStartPage(chapter, numbers) {
  return chapter.pages.length ? numbers.pages.get(chapter.pages[0].id) : null;
}

/** Content page count (excluding Cover, Contents and Support). */
export const contentPageCount = (manual) =>
  manual.chapters.reduce((sum, chapter) => sum + chapter.pages.length, 0);
