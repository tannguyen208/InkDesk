// The whole manual as physical A4 pages, from a pagination plan
// (model/paginate.js). Preview and the PDF print view both render
// <DocumentPages>, so what Preview shows is what the PDF prints.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CoverPage, TocPage, ContentPage, SupportPage } from './pages.jsx';
import { planDocument } from '../model/paginate.js';

const PAGE_HEIGHT = (297 * 96) / 25.4; // A4 height in CSS px
const SAFETY = 1; // px; rounding headroom so a "just fits" page never clips

/** One physical page from the plan. */
export function PlannedPage({ manual, plan, page, assetUrl }) {
  if (page.kind === 'cover') return <CoverPage manual={manual} assetUrl={assetUrl} />;
  if (page.kind === 'toc')
    return (
      <TocPage
        manual={manual}
        numbers={plan.numbers}
        number={page.number}
        rows={page.rows}
        last={page.last}
      />
    );
  if (page.kind === 'support') return <SupportPage manual={manual} number={page.number} />;
  const chapter = manual.chapters[page.chapterIndex];
  const content = chapter?.pages[page.pageIndex];
  if (!content) return null;
  return (
    <ContentPage
      manual={manual}
      chapter={chapter}
      chapterIndex={page.chapterIndex}
      page={content}
      number={page.number}
      firstOfChapter={page.firstOfChapter}
      assetUrl={assetUrl}
      blocks={page.blocks}
    />
  );
}

/** Every physical page, in order; `wrap(page, element)` can frame each one. */
export function DocumentPages({ manual, plan, assetUrl, wrap = (_, element) => element }) {
  return plan.pages.map((page) => (
    <React.Fragment key={`${page.kind}-${page.number}`}>
      {wrap(page, <PlannedPage manual={manual} plan={plan} page={page} assetUrl={assetUrl} />)}
    </React.Fragment>
  ));
}

// ── Measuring pass ───────────────────────────────────────────────────────

function measure(root) {
  const top = root.getBoundingClientRect().top;
  const style = getComputedStyle(root);
  const gap = parseFloat(style.rowGap) || 0;
  const paddingBottom = parseFloat(style.paddingBottom) || 0;
  const rel = (element) => {
    const r = element.getBoundingClientRect();
    return { top: r.top - top, bottom: r.bottom - top };
  };
  // Top-level blocks only: steps inside the image-left split move with it.
  const blocks = [...root.querySelectorAll('[data-block]')]
    .filter((element) => !element.parentElement.closest('[data-block]'))
    .map((element) => ({
      key: element.dataset.block,
      ...rel(element),
    }));
  const header = rel(root.querySelector(':scope > .pg-header'));
  const footer = root.querySelector(':scope > .pg-footer').getBoundingClientRect().height;
  const bottom = PAGE_HEIGHT - paddingBottom - footer - SAFETY;
  return { root, blocks, gap, header, bottom };
}

function measureContent(root) {
  const m = measure(root);
  const cont = root
    .querySelector('[data-measure="cont"] .pg-heading')
    .getBoundingClientRect().height;
  return {
    blocks: m.blocks,
    // Continuation page: header, gap, "(continued)" heading, gap, content.
    contTop: m.header.bottom + m.gap + cont + m.gap,
    // Content ends one gap above the spacer and one above the footer.
    limit: m.bottom - 2 * m.gap,
  };
}

function measureToc(root) {
  const m = measure(root);
  const legend = root.querySelector('.pg-legend').getBoundingClientRect().height;
  return {
    blocks: m.blocks,
    // Every TOC page repeats the header and the 目次 title.
    contTop: m.blocks[0]?.top ?? m.header.bottom,
    // The legend box (last page) sits between the rows and the footer.
    limit: m.bottom - 3 * m.gap - legend,
  };
}

/**
 * Off-screen copy of every page at true A4 width with unlimited height. After
 * fonts are ready it reports block positions to `onMeasured`.
 */
export function Measurer({ manual, assetUrl, onMeasured }) {
  const host = useRef(null);
  useLayoutEffect(() => {
    let live = true;
    const run = (final) => {
      if (!live || !host.current) return;
      const pages = new Map();
      for (const element of host.current.querySelectorAll('[data-measure-page]'))
        pages.set(element.dataset.measurePage, measureContent(element.firstElementChild));
      const toc = measureToc(host.current.querySelector('[data-measure-toc]').firstElementChild);
      onMeasured({ toc, pages, manual, final });
    };
    // Measuring triggers the web-font loads (Noto Sans JP is split by
    // unicode-range); the measurement after they settle is the final one.
    run(false);
    if (document.fonts) document.fonts.ready.then(() => run(true));
    else run(true);
    return () => {
      live = false;
    };
  }, [manual]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={host} className="mc-measurer" aria-hidden="true">
      <div data-measure-toc="">
        <TocPage manual={manual} number={0} measure />
      </div>
      {manual.chapters.map((chapter, chapterIndex) =>
        chapter.pages.map((page) => (
          <div key={page.id} data-measure-page={page.id}>
            <ContentPage
              manual={manual}
              chapter={chapter}
              chapterIndex={chapterIndex}
              page={page}
              number={0}
              assetUrl={assetUrl}
              measure
            />
          </div>
        )),
      )}
    </div>
  );
}

/**
 * Pagination for a manual that is being edited: measures (debounced) and
 * plans. Returns the plan and the hidden measurer element to mount.
 */
export function usePagination(manual, assetUrl, { delay = 250 } = {}) {
  const [source, setSource] = useState(manual);
  useEffect(() => {
    if (!manual) return;
    if (!source) return setSource(manual);
    const timer = setTimeout(() => setSource(manual), delay);
    return () => clearTimeout(timer);
  }, [manual]); // eslint-disable-line react-hooks/exhaustive-deps
  const [measured, setMeasured] = useState(null);
  const plan = useMemo(() => (manual ? planDocument(manual, measured) : null), [manual, measured]);
  const measurer = source ? (
    <Measurer manual={source} assetUrl={assetUrl} onMeasured={setMeasured} />
  ) : null;
  return {
    plan,
    measurer,
    measuredFor: measured?.manual ?? null,
    // Layout of `measuredFor` is final (fonts loaded): safe to print.
    final: !!measured?.final,
  };
}
