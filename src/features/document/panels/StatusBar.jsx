import React from 'react';
import { useDt } from '../i18n.js';
import { UNITS, formatLength } from '../model/units.js';
import { useStore } from '../canvas/store.js';

/**
 * Bottom bar: current page, pointer and selection in the display unit, unit,
 * zoom. Pointer / live box come from a small store so pointer moves only
 * re-render this bar.
 */
export default function StatusBar({
  live,
  pageIndex,
  total,
  selection,
  unit,
  zoom,
  onUnit,
  onPage,
}) {
  const dt = useDt();
  const { pointer } = useStore(live);
  const f = (mm) => formatLength(mm, unit);
  return (
    <footer className="doc-status" aria-live="off">
      <span className="doc-status__nav">
        <button
          type="button"
          className="doc-iconbtn"
          aria-label={dt('pages.prev')}
          title={dt('pages.prev')}
          disabled={pageIndex <= 0}
          onClick={() => onPage(pageIndex - 1)}
        >
          ‹
        </button>
        <span>
          {pageIndex >= 0 ? dt('status.page', { n: pageIndex + 1, total }) : dt('status.noPage')}
        </span>
        <button
          type="button"
          className="doc-iconbtn"
          aria-label={dt('pages.next')}
          title={dt('pages.next')}
          disabled={pageIndex < 0 || pageIndex >= total - 1}
          onClick={() => onPage(pageIndex + 1)}
        >
          ›
        </button>
      </span>
      <span className="doc-status__item">
        {dt('status.mouse')}: {pointer ? `X ${f(pointer.x)}  Y ${f(pointer.y)}` : '—'}
      </span>
      <span className="doc-status__item">
        {dt('status.selection')}:{' '}
        {selection
          ? `X ${f(selection.x)}  Y ${f(selection.y)}  ·  ${f(selection.width)} × ${f(selection.height)}`
          : '—'}
      </span>
      <span className="doc-spacer" />
      <label className="doc-status__unit">
        <span className="doc-sr">{dt('view.units')}</span>
        <select value={unit} onChange={(e) => onUnit(e.target.value)}>
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </label>
      <span>
        {dt('status.zoom')}: {Math.round(zoom * 100)}%
      </span>
    </footer>
  );
}
