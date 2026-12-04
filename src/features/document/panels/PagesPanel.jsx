import React, { useEffect, useRef, useState } from 'react';
import { useDt } from '../i18n.js';
import { PAPER_NAMES, formatLength } from '../model/units.js';
import { pageSvg } from '../canvas/render.js';
import Icon from '../../../shared/ui/Icon.jsx';

/** Live thumbnail of a page (vector, same renderer as export), refreshed after edits settle. */
function PageThumb({ page, elements, getFiles }) {
  const host = useRef(null);
  const key = elements
    .filter((e) => e.frameId === page.id || e.id === page.id)
    .reduce((s, e) => s + e.version, 0);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      const frame = elements.find((e) => e.id === page.id);
      if (!frame) return;
      pageSvg(elements, getFiles?.() || {}, frame, { mode: 'thumb', background: page.background })
        .then((svg) => {
          if (!cancelled && host.current) host.current.innerHTML = svg;
        })
        .catch(() => {});
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, page.background, page.width, page.height]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span
      ref={host}
      className="doc-pagethumb"
      style={{ aspectRatio: `${page.widthMm} / ${page.heightMm}`, background: page.background }}
      aria-hidden="true"
    />
  );
}

/**
 * Left panel: pages in document (export) order. Click to go to a page,
 * double-click the name to rename; the active page's actions insert,
 * duplicate, reorder, lock and delete.
 */
export default function PagesPanel({
  pages,
  activeId,
  unit,
  onSelect,
  actions,
  elements = [],
  getFiles,
  picked: pickedProp,
  onPick,
}) {
  const dt = useDt();
  const [renaming, setRenaming] = useState(null);
  // Multi-select (Ctrl / Shift click) for batch operations.
  const [pickedLocal, setPickedLocal] = useState(() => new Set());
  const picked = pickedProp ?? pickedLocal;
  const setPicked = onPick ?? setPickedLocal;
  const ids = pages.map((p) => p.id);
  const live = new Set([...picked].filter((id) => ids.includes(id)));
  const pick = (event, page) => {
    if (event.ctrlKey || event.metaKey) {
      const next = new Set(live.size ? live : [activeId].filter(Boolean));
      if (next.has(page.id)) next.delete(page.id);
      else next.add(page.id);
      setPicked(next);
      return true;
    }
    if (event.shiftKey && activeId) {
      const a = ids.indexOf(activeId),
        b = ids.indexOf(page.id);
      setPicked(new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)));
      return true;
    }
    setPicked(new Set());
    return false;
  };
  const index = pages.findIndex((p) => p.id === activeId);
  const active = pages[index];
  const button = (icon, label, onClick, disabled = false) => (
    <button
      type="button"
      className="doc-iconbtn"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon type={icon} size={15} strokeWidth={2} />
    </button>
  );
  return (
    <section className="doc-pages" aria-label={dt('pages.title')}>
      <header className="doc-panelhead">
        <h2>{dt('pages.title')}</h2>
        <span className="doc-muted">{dt('doc.pageCount', { n: pages.length })}</span>
        <div className="doc-spacer" />
        {button('plus', dt('pages.add'), () => actions.add(pages.length))}
      </header>
      {!pages.length && <p className="doc-muted doc-pad">{dt('pages.empty')}</p>}
      <ol className="doc-pagelist">
        {pages.map((page, i) => (
          <li key={page.id}>
            <div
              role="button"
              tabIndex={0}
              className={`doc-pagerow${page.id === activeId ? ' is-active' : ''}${live.has(page.id) ? ' is-picked' : ''}`}
              aria-current={page.id === activeId ? 'page' : undefined}
              aria-selected={live.has(page.id)}
              title={dt('pages.select')}
              onClick={(e) => {
                if (!pick(e, page)) onSelect(page.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(page.id);
                } else if (e.key === 'F2') setRenaming(page.id);
              }}
              onDoubleClick={() => setRenaming(page.id)}
            >
              <PageThumb page={page} elements={elements} getFiles={getFiles} />
              <span className="doc-pagerow__num">{i + 1}</span>
              <span className="doc-pagerow__text">
                {renaming === page.id ? (
                  <input
                    className="doc-rename"
                    autoFocus
                    defaultValue={page.name}
                    aria-label={dt('pages.rename')}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={(e) => {
                      actions.rename(page.id, e.target.value);
                      setRenaming(null);
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') setRenaming(null);
                    }}
                  />
                ) : (
                  <span className="doc-pagerow__name">
                    {page.name || dt('doc.pageName', { n: i + 1 })}
                  </span>
                )}
                <span className="doc-muted doc-small">
                  {page.paperSize === 'custom' ? dt('paper.custom') : page.paperSize} ·{' '}
                  {formatLength(page.widthMm, unit)} × {formatLength(page.heightMm, unit)} {unit}
                </span>
              </span>
              {page.locked && (
                <Icon type="lock" size={13} strokeWidth={2} className="doc-lockmark" />
              )}
            </div>
          </li>
        ))}
      </ol>
      {live.size > 1 && (
        <div
          className="doc-pageactions doc-batch"
          aria-label={dt('pages.selected', { n: live.size })}
        >
          <span className="doc-small">{dt('pages.selected', { n: live.size })}</span>
          <select
            aria-label={dt('pages.batchSize')}
            title={dt('pages.batchSize')}
            value=""
            onChange={(e) => e.target.value && actions.batch('paper', [...live], e.target.value)}
          >
            <option value="">{dt('toolbar.paper')}</option>
            {PAPER_NAMES.filter((n) => n !== 'custom').map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          {button('copy', dt('pages.batchDuplicate'), () => actions.batch('duplicate', [...live]))}
          {button('lock', dt('pages.batchLock'), () => actions.batch('lock', [...live]))}
          {button('trash', dt('pages.batchDelete'), () => {
            if (window.confirm(dt('pages.batchDelete') + ` (${live.size})`)) {
              actions.batch('delete', [...live]);
              setPicked(new Set());
            }
          })}
        </div>
      )}
      {active && (
        <footer className="doc-pageactions" aria-label={active.name}>
          {button('file-plus', dt('pages.insertBefore'), () => actions.add(index))}
          {button('plus', dt('pages.insertAfter'), () => actions.add(index + 1))}
          {button('copy', dt('pages.duplicate'), () => actions.duplicate(active.id))}
          {button('chevron-up', dt('pages.moveUp'), () => actions.move(active.id, -1), index === 0)}
          {button(
            'chevron-down',
            dt('pages.moveDown'),
            () => actions.move(active.id, 1),
            index === pages.length - 1,
          )}
          <button
            type="button"
            className={`doc-iconbtn${active.locked ? ' is-on' : ''}`}
            title={active.locked ? dt('pages.unlock') : dt('pages.lock')}
            aria-label={active.locked ? dt('pages.unlock') : dt('pages.lock')}
            aria-pressed={active.locked}
            onClick={() => actions.lock(active.id, !active.locked)}
          >
            <Icon type={active.locked ? 'lock' : 'unlock'} size={15} strokeWidth={2} />
          </button>
          <div className="doc-spacer" />
          {button('trash', dt('pages.delete'), () => {
            if (
              window.confirm(
                dt('pages.deleteConfirm', {
                  name: active.name || dt('doc.pageName', { n: index + 1 }),
                }),
              )
            )
              actions.remove(active.id);
          })}
        </footer>
      )}
    </section>
  );
}
