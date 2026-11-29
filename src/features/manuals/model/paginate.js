// Physical pagination. A measuring pass (templates/Measurer.jsx) lays out
// every page at true A4 size with unlimited height and reports, per page, its
// blocks (top/bottom in px from the page top) plus where content may start on
// a continuation page and how low it may go. This module turns that into the
// list of physical A4 pages and their numbers. It is pure (no DOM), so the
// same plan drives the editor's page numbers, Preview and the PDF.
//
// Block keys on a content page: 'head' (chapter heading, page title, intro),
// 'shots', 'split' (image-left layout, kept whole), 'step:<id>', 'note:<id>'.
// TOC blocks: 'g:<index>' group labels and 'i:<id>' rows.

/**
 * Greedy split: blocks stay in order; a block that would end below `limit`
 * starts a new physical page, where it is shifted to `contTop`. A block that
 * does not fit even on an empty page is placed alone and reported.
 * @param {{key: string, top: number, bottom: number}[]} blocks
 * @returns {{ parts: string[][], tooTall: string[] }}
 */
export function splitBlocks(blocks, { contTop, limit }) {
  const parts = [];
  const tooTall = [];
  let current = [];
  let shift = 0;
  for (const block of blocks) {
    if (current.length && block.bottom + shift > limit) {
      parts.push(current);
      current = [];
      shift = contTop - block.top;
    }
    current.push(block.key);
    if (block.bottom + shift > limit) tooTall.push(block.key);
  }
  if (current.length) parts.push(current);
  return { parts: parts.length ? parts : [[]], tooTall };
}

/**
 * @param {object} manual
 * @param {{ toc?: Measured, pages?: Map<string, Measured> } | null} measured
 *   Measured = { blocks, contTop, limit }. Missing measurements mean "fits on
 *   one page" (used before the first measuring pass).
 * @returns {{
 *   pages: object[],        // physical pages in order (see below)
 *   numbers: { cover, toc, tocPages, pages: Map<pageId, number>, support, total },
 *   overflow: Map<pageId, { parts: number, tooTall: string[] }>,
 *   measured: boolean,
 * }}
 * Physical page descriptors:
 *   { kind: 'cover', number }
 *   { kind: 'toc', number, rows: string[] | null, last }
 *   { kind: 'content', number, pageId, chapterIndex, pageIndex, blocks: string[] | null,
 *     part, parts, firstOfChapter }
 *   { kind: 'support', number }
 */
export function planDocument(manual, rawMeasured = null) {
  const { measured, complete } = validMeasurement(manual, rawMeasured);
  const out = [];
  let n = 1;
  out.push({ kind: 'cover', number: n++ });

  const toc = measured?.toc ? splitBlocks(measured.toc.blocks, measured.toc) : { parts: [null] };
  const tocStart = n;
  toc.parts.forEach((rows, i) =>
    out.push({ kind: 'toc', number: n++, rows, last: i === toc.parts.length - 1 }),
  );

  const numbers = new Map();
  const overflow = new Map();
  manual.chapters.forEach((chapter, chapterIndex) =>
    chapter.pages.forEach((page, pageIndex) => {
      const m = measured?.pages?.get(page.id);
      const split = m ? splitBlocks(m.blocks, m) : { parts: [null], tooTall: [] };
      numbers.set(page.id, n);
      if (split.parts.length > 1 || split.tooTall.length)
        overflow.set(page.id, { parts: split.parts.length, tooTall: split.tooTall });
      split.parts.forEach((blocks, part) =>
        out.push({
          kind: 'content',
          number: n++,
          pageId: page.id,
          chapterIndex,
          pageIndex,
          blocks,
          part,
          parts: split.parts.length,
          firstOfChapter: pageIndex === 0 && part === 0,
        }),
      );
    }),
  );

  const support = n;
  out.push({ kind: 'support', number: n });
  return {
    pages: out,
    numbers: {
      cover: 1,
      toc: tocStart,
      tocPages: toc.parts.length,
      pages: numbers,
      support,
      total: n,
    },
    overflow,
    measured: !!measured,
    // Every page laid out from a current measurement (required for print).
    complete,
  };
}

/** Block keys a content page renders, in order (must match ContentPage). */
export function contentBlockKeys(page) {
  const keys = ['head'];
  if (page.layout === 'image_left') return [...keys, 'split'];
  const images = page.layout === 'two_images' ? page.images.slice(0, 2) : page.images.slice(0, 1);
  if (images.some((i) => i.assetId)) keys.push('shots');
  return [
    ...keys,
    ...page.steps.map((s) => `step:${s.id}`),
    ...page.notes.map((n) => `note:${n.id}`),
  ];
}

/** TOC block keys in order (must match TocPage / tocGroups). */
export function tocBlockKeys(manual) {
  const keys = [];
  let label,
    group = -1;
  manual.chapters.forEach((chapter, index) => {
    const next = chapter.sectionGroup || '';
    if (index === 0 || next !== label) {
      group += 1;
      label = next;
      if (label) keys.push(`g:${group}`);
    }
    keys.push(`i:${chapter.id}`);
  });
  keys.push(`g:${group + 1}`, 'i:support');
  return keys;
}

const sameKeys = (blocks, keys) =>
  blocks.length === keys.length && blocks.every((b, i) => b.key === keys[i]);

/**
 * Keeps only measurements that match the current content (a measurement taken
 * before a step was added must not drop that step). Returns the filtered
 * measurement and whether every page is covered.
 */
export function validMeasurement(manual, measured) {
  if (!measured) return { measured: null, complete: false };
  const pages = new Map();
  let complete = true;
  for (const chapter of manual.chapters)
    for (const page of chapter.pages) {
      const m = measured.pages?.get(page.id);
      if (m && sameKeys(m.blocks, contentBlockKeys(page))) pages.set(page.id, m);
      else complete = false;
    }
  const toc =
    measured.toc && sameKeys(measured.toc.blocks, tocBlockKeys(manual)) ? measured.toc : null;
  if (!toc) complete = false;
  return { measured: { toc, pages }, complete };
}
