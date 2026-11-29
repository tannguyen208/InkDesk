import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import { displayTitle } from '../model/format.js';
import { PlannedPage } from '../templates/document.jsx';
import { FixedScalePage, A4_PX } from '../editor/ScaledPage.jsx';
import { DownloadIcon } from '../shared/icons.jsx';
import { keyTarget } from '../host.js';
import Icon from '../../../shared/ui/Icon.jsx';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const THUMB_SCALE = 132 / A4_PX.width;

/**
 * Full-document preview: every physical A4 page from the pagination plan,
 * rendered with the same templates the PDF prints. Thumbnails, zoom (fit
 * width or 50–200 %), page navigation (buttons, PgUp/PgDn, Home/End, TOC
 * links). Esc goes back to the editor.
 */
export default function Preview({ manual, plan, assetUrl, startPage = 1, onClose, onExport }) {
  const mt = useMt();
  const main = useRef(null);
  const [zoom, setZoom] = useState('fit');
  const [fit, setFit] = useState(null);
  const [current, setCurrent] = useState(startPage);
  const total = plan.pages.length;
  const scale = zoom === 'fit' ? (fit ?? 0.8) : zoom;

  useLayoutEffect(() => {
    // "Fit width" never enlarges beyond actual size (100 %).
    const update = () =>
      setFit(Math.min(1, Math.max(0.3, (main.current.clientWidth - 64) / A4_PX.width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(main.current);
    return () => observer.disconnect();
  }, []);

  const frame = (n) => main.current?.querySelector(`[data-preview-page="${n}"]`);
  const goTo = useCallback(
    (n, behavior = 'smooth') => {
      const target = Math.min(total, Math.max(1, n));
      setCurrent(target);
      frame(target)?.scrollIntoView({ block: 'start', behavior });
      document
        .querySelector(`[data-thumb="${target}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior });
    },
    [total],
  );
  // Open on the page that was selected in the editor, once the fit-width
  // scale is known (page heights depend on it).
  const opened = useRef(false);
  useLayoutEffect(() => {
    if (opened.current || fit === null) return;
    opened.current = true;
    goTo(startPage, 'auto');
  }, [fit]); // eslint-disable-line react-hooks/exhaustive-deps

  // The current page is the one taking most of the viewport.
  useEffect(() => {
    const ratios = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          ratios.set(Number(entry.target.dataset.previewPage), entry.intersectionRatio);
        let best = null;
        for (const [n, ratio] of ratios) if (best === null || ratio > ratios.get(best)) best = n;
        if (best !== null && ratios.get(best) > 0) setCurrent(best);
      },
      { root: main.current, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    for (const element of main.current.querySelectorAll('[data-preview-page]'))
      observer.observe(element);
    return () => observer.disconnect();
  }, [plan, scale]);

  // Keep the current page in view when zooming.
  const zoomTo = (next) => {
    const keep = current;
    setZoom(next);
    requestAnimationFrame(() => frame(keep)?.scrollIntoView({ block: 'start' }));
  };
  const zoomStep = (direction) => {
    const now = scale;
    const next =
      direction > 0
        ? ZOOMS.find((z) => z > now + 0.001)
        : [...ZOOMS].reverse().find((z) => z < now - 0.001);
    if (next) zoomTo(next);
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest?.('input, select, textarea, dialog')) return;
      if (document.querySelector('dialog[open]')) return;
      const mod = event.ctrlKey || event.metaKey;
      if (event.key === 'Escape') onClose();
      else if (event.key === 'PageDown' || (!mod && event.key === 'ArrowRight')) goTo(current + 1);
      else if (event.key === 'PageUp' || (!mod && event.key === 'ArrowLeft')) goTo(current - 1);
      else if (event.key === 'Home' && !mod) goTo(1);
      else if (event.key === 'End' && !mod) goTo(total);
      else if (mod && (event.key === '+' || event.key === '=')) zoomStep(1);
      else if (mod && event.key === '-') zoomStep(-1);
      else if (mod && event.key === '0') zoomTo('fit');
      else return;
      event.preventDefault();
    };
    keyTarget().addEventListener('keydown', onKey);
    return () => keyTarget().removeEventListener('keydown', onKey);
  });

  // TOC rows are #page-n links: jump within the preview.
  const onPagesClick = (event) => {
    const link = event.target.closest('a[href^="#page-"]');
    if (!link) return;
    event.preventDefault();
    goTo(Number(link.getAttribute('href').slice(6)));
  };

  return (
    <div className="mc-preview">
      <header className="mc-previewbar">
        <button
          type="button"
          className="mc-btn mc-btn--icon"
          aria-label={mt('preview.back')}
          title={`${mt('preview.back')} · Esc`}
          onClick={onClose}
        >
          <Icon type="arrow-left" size={16} strokeWidth={2} />
        </button>
        <span className="mc-previewbar__title mc-jp">{displayTitle(manual)}</span>
        {!plan.complete && (
          <span className="mc-muted mc-small" role="status">
            {mt('preview.layingOut')}
          </span>
        )}
        <div className="mc-spacer" />
        <div className="mc-btngroup" role="group" aria-label={mt('preview.navigation')}>
          <button
            type="button"
            className="mc-btn mc-btn--icon"
            aria-label={mt('preview.prev')}
            title={mt('preview.prev')}
            disabled={current <= 1}
            onClick={() => goTo(current - 1)}
          >
            <Icon type="chevron-left" size={16} strokeWidth={2} />
          </button>
          <span className="mc-previewbar__page" aria-live="polite">
            {mt('preview.pageOf', { n: current, total })}
          </span>
          <button
            type="button"
            className="mc-btn mc-btn--icon"
            aria-label={mt('preview.next')}
            title={mt('preview.next')}
            disabled={current >= total}
            onClick={() => goTo(current + 1)}
          >
            <Icon type="chevron-right" size={16} strokeWidth={2} />
          </button>
        </div>
        <div className="mc-btngroup" role="group" aria-label={mt('preview.zoom')}>
          <button
            type="button"
            className="mc-btn mc-btn--icon"
            aria-label={mt('preview.zoomOut')}
            title={mt('preview.zoomOut')}
            onClick={() => zoomStep(-1)}
          >
            <Icon type="minus" size={16} strokeWidth={2} />
          </button>
          <select
            className="mc-input mc-previewbar__zoom"
            aria-label={mt('preview.zoomLevel')}
            value={zoom === 'fit' ? 'fit' : String(zoom)}
            onChange={(e) => zoomTo(e.target.value === 'fit' ? 'fit' : Number(e.target.value))}
          >
            <option value="fit">{mt('preview.fit')}</option>
            {ZOOMS.map((z) => (
              <option key={z} value={String(z)}>
                {Math.round(z * 100)}%
              </option>
            ))}
          </select>
          <button
            type="button"
            className="mc-btn mc-btn--icon"
            aria-label={mt('preview.zoomIn')}
            title={mt('preview.zoomIn')}
            onClick={() => zoomStep(1)}
          >
            <Icon type="plus" size={16} strokeWidth={2} />
          </button>
        </div>
        <button
          type="button"
          className="mc-btn mc-btn--icon mc-btn--outline"
          aria-label={mt('list.exportPdf')}
          title={mt('list.exportPdf')}
          onClick={onExport}
        >
          <DownloadIcon size={16} />
        </button>
      </header>
      <div className="mc-preview__body">
        <nav className="mc-thumbs" aria-label={mt('preview.pages')}>
          {plan.pages.map((page) => (
            <button
              key={page.number}
              type="button"
              className="mc-thumb"
              data-thumb={page.number}
              aria-current={page.number === current ? 'page' : undefined}
              aria-label={mt('preview.goToPage', { n: page.number })}
              onClick={() => goTo(page.number)}
            >
              <FixedScalePage scale={THUMB_SCALE} className="mc-thumb__page">
                <PlannedPage manual={manual} plan={plan} page={page} assetUrl={assetUrl} />
              </FixedScalePage>
              <span className="mc-thumb__no">{page.number}</span>
            </button>
          ))}
        </nav>
        <main
          className="mc-preview__pages"
          ref={main}
          tabIndex={-1}
          aria-label={mt('editor.preview')}
          onClick={onPagesClick}
        >
          {plan.pages.map((page) => (
            <div key={page.number} className="mc-preview__frame" data-preview-page={page.number}>
              <FixedScalePage scale={scale}>
                <PlannedPage manual={manual} plan={plan} page={page} assetUrl={assetUrl} />
              </FixedScalePage>
            </div>
          ))}
        </main>
      </div>
    </div>
  );
}
