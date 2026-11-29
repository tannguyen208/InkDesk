// Outline reordering: turns a drop target (from drag & drop or Alt+Arrow)
// into the arguments of ops.movePage / ops.moveChapter. Pure, so the index
// arithmetic (removal shifts later indices) is unit-tested.
import { findPage, movePage, moveChapter } from './ops.js';

/**
 * Where a dragged page lands.
 * target: { type: 'page', pageId, after: boolean }  before/after another page
 *       | { type: 'chapter', chapterId }             first page of a chapter
 * @returns {{ toChapterId: string, toIndex: number } | null} null = no move
 */
export function resolvePageDrop(manual, pageId, target) {
  const source = findPage(manual, pageId);
  if (!source || !target) return null;
  let toChapterId, toIndex;
  if (target.type === 'chapter') {
    toChapterId = target.chapterId;
    toIndex = 0;
  } else if (target.type === 'page') {
    if (target.pageId === pageId) return null;
    const anchor = findPage(manual, target.pageId);
    if (!anchor) return null;
    toChapterId = anchor.chapter.id;
    toIndex = anchor.pageIndex + (target.after ? 1 : 0);
  } else return null;
  // movePage inserts after removing the page from its old position.
  if (toChapterId === source.chapter.id && toIndex > source.pageIndex) toIndex -= 1;
  if (toChapterId === source.chapter.id && toIndex === source.pageIndex) return null;
  if (!manual.chapters.some((c) => c.id === toChapterId)) return null;
  return { toChapterId, toIndex };
}

/** Index a dragged chapter lands at, or null for no move. */
export function resolveChapterDrop(manual, chapterId, targetChapterId, after) {
  const from = manual.chapters.findIndex((c) => c.id === chapterId);
  const anchor = manual.chapters.findIndex((c) => c.id === targetChapterId);
  if (from < 0 || anchor < 0) return null;
  let to = anchor + (after ? 1 : 0);
  if (to > from) to -= 1;
  return to === from ? null : to;
}

export function applyPageDrop(manual, pageId, target) {
  const drop = resolvePageDrop(manual, pageId, target);
  return drop ? movePage(manual, pageId, drop.toChapterId, drop.toIndex) : manual;
}

export function applyChapterDrop(manual, chapterId, targetChapterId, after) {
  const to = resolveChapterDrop(manual, chapterId, targetChapterId, after);
  return to === null ? manual : moveChapter(manual, chapterId, to);
}

/**
 * Keyboard move (Alt+ArrowUp/Down) of a page by one slot. At a chapter edge
 * it crosses into the neighbouring chapter (end of previous / start of next).
 */
export function nudgePage(manual, pageId, direction) {
  const source = findPage(manual, pageId);
  if (!source) return manual;
  const { chapterIndex, pageIndex, chapter } = source;
  if (direction < 0) {
    if (pageIndex > 0) return movePage(manual, pageId, chapter.id, pageIndex - 1);
    const previous = manual.chapters[chapterIndex - 1];
    return previous ? movePage(manual, pageId, previous.id, previous.pages.length) : manual;
  }
  if (pageIndex < chapter.pages.length - 1)
    return movePage(manual, pageId, chapter.id, pageIndex + 1);
  const next = manual.chapters[chapterIndex + 1];
  return next ? movePage(manual, pageId, next.id, 0) : manual;
}

export function nudgeChapter(manual, chapterId, direction) {
  const from = manual.chapters.findIndex((c) => c.id === chapterId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= manual.chapters.length) return manual;
  return moveChapter(manual, chapterId, to);
}
