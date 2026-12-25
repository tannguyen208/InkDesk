// Generate page with AI (document editor → Page tab): a page written by
// Claude ({ title, intro, steps, notes }, checked by buildPageFromSpec in
// manuals/model/fromSpec.js) → template items in mm for the canvas, and the
// structure node of the page. Pure: the editor turns items into elements.
import { MANUAL_THEMES, DEFAULT_MANUAL_STYLE, templateItems } from './templates.js';
import { flatten, insertAfter, updateNode } from './structure.js';

export const NOTE_LABEL = {
  ja: { hint: 'ヒント', warning: '注意', note: 'メモ' },
  en: { hint: 'Hint', warning: 'Caution', note: 'Note' },
  vi: { hint: 'Gợi ý', warning: 'Cảnh báo', note: 'Lưu ý' },
};
const lineCount = (text) => String(text).split('\n').length;

/**
 * Intro, numbered steps and notes as text items from `top` (mm) down.
 * `introAbove`: the intro goes under the page title (y 42) as on a content
 * page built from a manual, and the steps start below it.
 */
export function pageContentItems(
  page,
  { style, language = 'ja', top = 46, introAbove = false } = {},
) {
  const th = MANUAL_THEMES[style] || MANUAL_THEMES[DEFAULT_MANUAL_STYLE];
  const labels = NOTE_LABEL[language] || NOTE_LABEL.ja;
  const items = [];
  let y = top;
  if (page.intro) {
    if (introAbove) {
      items.push({ kind: 'text', x: 20, y: 42, text: page.intro, fontSize: 14, color: th.ink2 });
      y = Math.max(y, 50 + Math.min(30, lineCount(page.intro) * 6));
    } else {
      items.push({ kind: 'text', x: 20, y, text: page.intro, fontSize: 14, color: th.ink2 });
      y += lineCount(page.intro) * 6 + 3;
    }
  }
  if (page.steps.length) {
    items.push({
      kind: 'text',
      x: 20,
      y,
      text: page.steps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
      fontSize: 15,
      color: th.ink,
    });
    y += page.steps.length * 7 + 3;
  }
  for (const note of page.notes) {
    items.push({
      kind: 'text',
      x: 20,
      y,
      text: `${labels[note.kind] || labels.note}　${note.text}`,
      fontSize: 14,
      color: note.kind === 'warning' ? '#e8710a' : th.accent,
    });
    y += 9;
  }
  return items;
}

/**
 * A new content page (the style's jpContent page: running header, chapter
 * and section titles from the structure, footer) with the screenshot frame
 * kept for the user's capture and the generated text below it.
 */
export function newPageItems(page, { style, language, widthMm = 210, heightMm = 297 } = {}) {
  const base = templateItems('jpContent', widthMm, heightMm, style).filter(
    (it) => !(it.kind === 'text' && it.text === '{{steps}}'),
  );
  const shot = base.find((it) => it.kind === 'placeholder');
  // Intro under the titles, the screenshot frame, then steps and notes.
  const introY = page.intro ? 50 + Math.min(30, lineCount(page.intro) * 6) : 46;
  const moved = base.map((it) => (it === shot ? { ...it, y: introY, h: 90 } : it));
  const top = shot ? introY + 95 : introY;
  return [...moved, ...pageContentItems(page, { style, language, top, introAbove: true })];
}

/**
 * Structure with a section node for a new page placed after `afterPageId`:
 * after that page's section, first under its chapter, or at the end.
 * `context` is pageContexts(...).get(afterPageId).
 */
export function addSectionAfter(structure, context, node) {
  if (context?.section?.id) return insertAfter(structure, context.section.id, node);
  const chapterId = context?.chapter?.id;
  if (chapterId && flatten(structure).some((f) => f.node.id === chapterId))
    return updateNode(structure, chapterId, {
      children: [node, ...flatten(structure).find((f) => f.node.id === chapterId).node.children],
    });
  return [...structure, node];
}

/** Renames the section that starts on `pageId` (a rewritten page). */
export function renameSectionOf(structure, pageId, title) {
  const hit = flatten(structure).find((f) => f.node.pageId === pageId && f.node.type === 'section');
  return hit ? updateNode(structure, hit.node.id, { title }) : structure;
}

/** The text a page shows (for the AI to rewrite it): text elements, top to bottom. */
export function pageTextOf(elements, pageId) {
  return elements
    .filter((e) => !e.isDeleted && e.frameId === pageId && e.type === 'text' && e.text?.trim())
    .filter((e) => !/^\{\{[^}]*\}\}$/.test(e.text.trim()))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((e) => e.text.trim())
    .join('\n')
    .slice(0, 12000);
}

/** Lowest bottom edge (mm from the page top) of the page's images, or null. */
export function imagesBottomMm(elements, page, pxPerMm) {
  const bottoms = elements
    .filter((e) => !e.isDeleted && e.frameId === page.id && e.type === 'image')
    .map((e) => (e.y + e.height - page.y) / pxPerMm);
  return bottoms.length ? Math.max(...bottoms) : null;
}
