import React, { useEffect, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import { chapterNo } from '../model/numbering.js';
import * as ops from '../model/ops.js';
import { applyPageDrop, applyChapterDrop, nudgePage, nudgeChapter } from '../model/outline.js';
import RowMenu from '../list/RowMenu.jsx';
import ConfirmDialog from '../shared/ConfirmDialog.jsx';
import { PlusIcon, FileIcon, ListIcon, InfoIcon, PageIcon, ChevronIcon } from '../shared/icons.jsx';
import { keyTarget } from '../host.js';
import Icon from '../../../shared/ui/Icon.jsx';

const DRAG_THRESHOLD = 4;

/**
 * Left pane. Fixed rows (Cover, Contents, Support & Legal) plus chapters and
 * their pages. Reorder by dragging a row (pointer events) or with
 * Alt+ArrowUp/Down; F2 renames; right-click or "•••" opens the row menu.
 * Chapter numbers and page numbers are derived, so they update on every move.
 */
export default function Outline({
  manual,
  numbers,
  selection,
  onSelect,
  apply,
  issueLevels = new Map(),
}) {
  const mt = useMt();
  const host = useRef(null);
  const [renaming, setRenaming] = useState(null); // { kind, id }
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [confirm, setConfirm] = useState(null);
  const drag = useOutlineDrag(host, {
    onDropPage: (pageId, target) => apply((m) => applyPageDrop(m, pageId, target)),
    onDropChapter: (chapterId, targetId, after) =>
      apply((m) => applyChapterDrop(m, chapterId, targetId, after)),
  });

  const isSelected = (kind, id) =>
    selection.kind === kind && (kind !== 'page' || selection.id === id);
  const focusRow = (key) =>
    requestAnimationFrame(() => host.current?.querySelector(`[data-row="${key}"]`)?.focus());

  const addChapter = () => {
    // One undo step: the chapter and its first page.
    const { chapterId, pageId } = apply((m) => {
      const chapter = ops.addChapter(m, { title: mt('editor.newChapter') });
      const page = ops.addPage(chapter.manual, chapter.id, { title: mt('editor.newPage') });
      return { manual: page.manual, chapterId: chapter.id, pageId: page.id };
    });
    onSelect({ kind: 'page', id: pageId });
    setRenaming({ kind: 'chapter', id: chapterId });
  };
  const addPage = () => {
    let chapterId =
      selection.kind === 'page' ? ops.findPage(manual, selection.id)?.chapter.id : null;
    chapterId ??= manual.chapters[manual.chapters.length - 1]?.id;
    if (!chapterId) return addChapter();
    const index =
      selection.kind === 'page' ? ops.findPage(manual, selection.id).pageIndex + 1 : undefined;
    const { id } = apply((m) => ops.addPage(m, chapterId, { title: mt('editor.newPage'), index }));
    onSelect({ kind: 'page', id });
    setRenaming({ kind: 'page', id });
  };
  const rename = (kind, id, title) => {
    setRenaming(null);
    const value = title.trim();
    if (kind === 'chapter') apply((m) => ops.updateChapter(m, id, { title: value }));
    else apply((m) => ops.updatePage(m, id, { title: value }));
    focusRow(`${kind}:${id}`);
  };
  // After deleting the selected page, select a neighbour (or the cover).
  const reselectAfter = (next, removedPageIds) => {
    if (selection.kind !== 'page' || !removedPageIds.includes(selection.id)) return;
    const pages = manual.chapters.flatMap((c) => c.pages.map((p) => p.id));
    const index = pages.indexOf(selection.id);
    const remaining = new Set(next.chapters.flatMap((c) => c.pages.map((p) => p.id)));
    const neighbour = [...pages.slice(index + 1), ...pages.slice(0, index).reverse()].find((id) =>
      remaining.has(id),
    );
    onSelect(neighbour ? { kind: 'page', id: neighbour } : { kind: 'cover' });
  };
  const deletePage = (pageId) => {
    const next = apply((m) => ops.deletePage(m, pageId));
    reselectAfter(next, [pageId]);
  };
  const deleteChapter = (chapter) => {
    const run = () => {
      setConfirm(null);
      const next = apply((m) => ops.deleteChapter(m, chapter.id));
      reselectAfter(
        next,
        chapter.pages.map((p) => p.id),
      );
    };
    if (chapter.pages.length) setConfirm({ chapter, run });
    else run();
  };

  const rowKeys = (event, kind, id) => {
    if (event.target !== event.currentTarget) return;
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      const direction = event.key === 'ArrowUp' ? -1 : 1;
      apply((m) =>
        kind === 'page' ? nudgePage(m, id, direction) : nudgeChapter(m, id, direction),
      );
      focusRow(`${kind}:${id}`);
    } else if (event.key === 'F2' && (kind === 'page' || kind === 'chapter')) {
      event.preventDefault();
      setRenaming({ kind, id });
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      // Roving focus between visible rows.
      event.preventDefault();
      const rows = [...host.current.querySelectorAll('[data-row]')];
      const index = rows.indexOf(event.currentTarget);
      rows[index + (event.key === 'ArrowUp' ? -1 : 1)]?.focus();
    }
  };

  return (
    <aside className="mc-outline" aria-label={mt('editor.outline')} ref={host}>
      <div className="mc-outline__head">
        <span className="mc-eyebrow">{mt('editor.outline')}</span>
        <button
          type="button"
          className="mc-iconbtn mc-iconbtn--bordered"
          aria-label={mt('editor.addChapter')}
          title={mt('editor.addChapter')}
          onClick={addChapter}
        >
          <PlusIcon />
        </button>
      </div>
      <FixedRow
        rowKey="cover"
        icon={<FileIcon />}
        label={mt('editor.cover')}
        page={numbers.cover}
        selected={isSelected('cover')}
        onSelect={() => onSelect({ kind: 'cover' })}
        onKeyDown={(e) => rowKeys(e, 'cover')}
      />
      <FixedRow
        rowKey="toc"
        icon={<ListIcon />}
        label={mt('editor.contents')}
        badge={mt('editor.auto')}
        badgeTitle={mt('editor.autoTitle')}
        page={numbers.toc}
        selected={isSelected('toc')}
        onSelect={() => onSelect({ kind: 'toc' })}
        onKeyDown={(e) => rowKeys(e, 'toc')}
      />
      <div className="mc-outline__divider" />
      <div className="mc-outline__chapters" role="list">
        {manual.chapters.map((chapter, chapterIndex) => {
          const open = !collapsed.has(chapter.id);
          return (
            <div
              key={chapter.id}
              role="listitem"
              className={`mc-chapter${drag.dragging?.id === chapter.id ? ' is-dragging' : ''}`}
              data-chapter-block={chapter.id}
            >
              <Row
                rowKey={`chapter:${chapter.id}`}
                className={`mc-row--chapter${drag.dropChapterHead === chapter.id ? ' is-droptarget' : ''}`}
                dataProps={{ 'data-drop-chapter-head': chapter.id }}
                onPointerDown={(e) => drag.start(e, 'chapter', chapter.id)}
                onClick={() => {
                  if (drag.consumeClick()) return;
                  if (chapter.pages[0]) onSelect({ kind: 'page', id: chapter.pages[0].id });
                }}
                onKeyDown={(e) => rowKeys(e, 'chapter', chapter.id)}
                ariaLabel={`${chapterNo(chapterIndex)} ${chapter.title}`}
                menu={{
                  label: mt('editor.chapterMenu', { title: chapter.title }),
                  items: [
                    {
                      label: mt('editor.rename'),
                      icon: 'pen',
                      onSelect: () => setRenaming({ kind: 'chapter', id: chapter.id }),
                    },
                    {
                      label: mt('editor.addPageHere'),
                      icon: 'file-plus',
                      onSelect: () => {
                        const { id } = apply((m) =>
                          ops.addPage(m, chapter.id, { title: mt('editor.newPage') }),
                        );
                        onSelect({ kind: 'page', id });
                        setRenaming({ kind: 'page', id });
                      },
                    },
                    {
                      label: mt('list.duplicate'),
                      icon: 'copy',
                      onSelect: () => apply((m) => ops.duplicateChapter(m, chapter.id)),
                    },
                    {
                      label: mt('list.delete'),
                      icon: 'trash',
                      danger: true,
                      onSelect: () => deleteChapter(chapter),
                    },
                  ],
                }}
              >
                <button
                  type="button"
                  className="mc-row__toggle"
                  aria-label={open ? mt('editor.collapse') : mt('editor.expand')}
                  aria-expanded={open}
                  tabIndex={-1}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCollapsed((set) => {
                      const next = new Set(set);
                      if (open) next.add(chapter.id);
                      else next.delete(chapter.id);
                      return next;
                    });
                  }}
                >
                  <ChevronIcon open={open} />
                </button>
                <span className="mc-row__no">{chapterNo(chapterIndex)}</span>
                {renaming?.kind === 'chapter' && renaming.id === chapter.id ? (
                  <RenameInput
                    value={chapter.title}
                    label={mt('editor.chapterTitle')}
                    onCommit={(v) => rename('chapter', chapter.id, v)}
                    onCancel={() => {
                      setRenaming(null);
                      focusRow(`chapter:${chapter.id}`);
                    }}
                  />
                ) : (
                  <span className="mc-row__label mc-jp">
                    {chapter.title || <em>{mt('editor.untitledChapter')}</em>}
                  </span>
                )}
              </Row>
              {open && (
                <div role="list" className="mc-chapter__pages">
                  {chapter.pages.map((page) => (
                    <Row
                      key={page.id}
                      role="listitem"
                      rowKey={`page:${page.id}`}
                      className={`mc-row--page${drag.dragging?.id === page.id ? ' is-dragging' : ''}`}
                      selected={isSelected('page', page.id)}
                      dataProps={{ 'data-drop-page': page.id }}
                      onPointerDown={(e) => drag.start(e, 'page', page.id)}
                      onClick={() => {
                        if (drag.consumeClick()) return;
                        onSelect({ kind: 'page', id: page.id });
                      }}
                      onKeyDown={(e) => rowKeys(e, 'page', page.id)}
                      ariaLabel={`${page.title || mt('editor.untitledPage')}, p.${numbers.pages.get(page.id)}`}
                      menu={{
                        label: mt('editor.pageMenu', { title: page.title }),
                        items: [
                          {
                            label: mt('editor.rename'),
                            icon: 'pen',
                            onSelect: () => setRenaming({ kind: 'page', id: page.id }),
                          },
                          {
                            label: mt('list.duplicate'),
                            icon: 'copy',
                            onSelect: () => {
                              const { id } = apply((m) => ops.duplicatePage(m, page.id));
                              onSelect({ kind: 'page', id });
                            },
                          },
                          {
                            label: mt('list.delete'),
                            icon: 'trash',
                            danger: true,
                            onSelect: () => deletePage(page.id),
                          },
                        ],
                      }}
                    >
                      <PageIcon />
                      {renaming?.kind === 'page' && renaming.id === page.id ? (
                        <RenameInput
                          value={page.title}
                          label={mt('editor.pageTitle')}
                          onCommit={(v) => rename('page', page.id, v)}
                          onCancel={() => {
                            setRenaming(null);
                            focusRow(`page:${page.id}`);
                          }}
                        />
                      ) : (
                        <span className="mc-row__label mc-jp">
                          {page.title || <em>{mt('editor.untitledPage')}</em>}
                        </span>
                      )}
                      {issueLevels.has(page.id) && (
                        <span
                          className={`mc-row__issue mc-row__issue--${issueLevels.get(page.id)}`}
                          title={mt(`issues.${issueLevels.get(page.id)}`)}
                          aria-label={mt(`issues.${issueLevels.get(page.id)}`)}
                        />
                      )}
                      <span className="mc-row__page">p.{numbers.pages.get(page.id)}</span>
                    </Row>
                  ))}
                  {!chapter.pages.length && (
                    <div className="mc-chapter__empty">{mt('editor.emptyChapter')}</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {drag.indicator && (
          <div
            className="mc-dropline"
            style={{ top: drag.indicator.top, left: drag.indicator.left }}
          />
        )}
      </div>
      <div className="mc-outline__divider" />
      <FixedRow
        rowKey="support"
        icon={<InfoIcon />}
        label={mt('editor.support')}
        page={numbers.support}
        selected={isSelected('support')}
        onSelect={() => onSelect({ kind: 'support' })}
        onKeyDown={(e) => rowKeys(e, 'support')}
      />
      <button type="button" className="mc-addpage" onClick={addPage}>
        <Icon type="file-plus" size={15} strokeWidth={2} />
        {mt('editor.addPage')}
      </button>
      <p className="mc-outline__hint">{mt('editor.outlineHint')}</p>
      {confirm && (
        <ConfirmDialog
          title={mt('editor.deleteChapterTitle', { title: confirm.chapter.title })}
          confirmLabel={mt('list.delete')}
          cancelLabel={mt('list.cancel')}
          danger
          onConfirm={confirm.run}
          onCancel={() => setConfirm(null)}
        >
          {mt('editor.deleteChapterText', { count: confirm.chapter.pages.length })}
        </ConfirmDialog>
      )}
    </aside>
  );
}

function FixedRow({ rowKey, icon, label, badge, badgeTitle, page, selected, onSelect, onKeyDown }) {
  return (
    <div
      className={`mc-row${selected ? ' is-selected' : ''}`}
      data-row={rowKey}
      role="button"
      tabIndex={0}
      aria-current={selected ? 'page' : undefined}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        } else onKeyDown(e);
      }}
    >
      {icon}
      <span className="mc-row__label">{label}</span>
      {badge && (
        <span className="mc-row__badge" title={badgeTitle}>
          {badge}
        </span>
      )}
      <span className="mc-row__page">p.{page}</span>
    </div>
  );
}

function Row({
  rowKey,
  className = '',
  selected = false,
  dataProps,
  onPointerDown,
  onClick,
  onKeyDown,
  ariaLabel,
  menu,
  role,
  children,
}) {
  const menuButton = useRef(null);
  return (
    <div className="mc-rowwrap" role={role}>
      <div
        className={`mc-row ${className}${selected ? ' is-selected' : ''}`}
        data-row={rowKey}
        {...dataProps}
        role="button"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-current={selected ? 'page' : undefined}
        onPointerDown={onPointerDown}
        onClick={onClick}
        onContextMenu={(event) => {
          event.preventDefault();
          menuButton.current?.click();
        }}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === 'Enter' || event.key === ' ')
          ) {
            event.preventDefault();
            onClick();
          } else onKeyDown(event);
        }}
      >
        {children}
      </div>
      <div className="mc-row__menu" onPointerDown={(e) => e.stopPropagation()}>
        <RowMenu
          label={menu.label}
          items={menu.items}
          buttonRef={menuButton}
          className="mc-iconbtn mc-iconbtn--sm"
        />
      </div>
    </div>
  );
}

function RenameInput({ value, label, onCommit, onCancel }) {
  const [text, setText] = useState(value);
  const ref = useRef(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (commit) => {
    if (done.current) return;
    done.current = true;
    if (commit) onCommit(text);
    else onCancel();
  };
  return (
    <input
      ref={ref}
      className="mc-rename mc-jp"
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') finish(false);
      }}
      onBlur={() => finish(true)}
    />
  );
}

/**
 * Pointer-event drag & drop inside the outline. A press becomes a drag after
 * 4 px; the drop target is the row under the pointer (top/bottom half picks
 * before/after). Pages can drop on pages or on a chapter header (first page of
 * that chapter); chapters drop before/after other chapters. Escape cancels.
 */
function useOutlineDrag(host, { onDropPage, onDropChapter }) {
  const [state, setState] = useState(null); // { kind, id, target, indicator }
  const press = useRef(null);
  const suppressClick = useRef(false);

  const targetAt = (kind, id, y) => {
    const root = host.current;
    const list = root.querySelector('.mc-outline__chapters');
    const base = list.getBoundingClientRect();
    const line = (rect, after) => ({
      top: (after ? rect.bottom : rect.top) - base.top + list.scrollTop,
      left: kind === 'page' ? 24 : 0,
    });
    if (kind === 'chapter') {
      const blocks = [...root.querySelectorAll('[data-chapter-block]')];
      if (!blocks.length) return null;
      let best = null;
      for (const block of blocks) {
        const rect = block.getBoundingClientRect();
        if (y < rect.top + rect.height / 2) {
          best = { targetId: block.dataset.chapterBlock, after: false, rect };
          break;
        }
        best = { targetId: block.dataset.chapterBlock, after: true, rect };
      }
      return { target: best, indicator: line(best.rect, best.after) };
    }
    const rows = [...root.querySelectorAll('[data-drop-page], [data-drop-chapter-head]')];
    for (const row of rows) {
      const rect = row.getBoundingClientRect();
      if (y >= rect.top && y < rect.bottom) {
        if (row.dataset.dropChapterHead)
          return {
            target: { type: 'chapter', chapterId: row.dataset.dropChapterHead },
            head: row.dataset.dropChapterHead,
          };
        if (row.dataset.dropPage === id) return null;
        const after = y > rect.top + rect.height / 2;
        return {
          target: { type: 'page', pageId: row.dataset.dropPage, after },
          indicator: line(rect, after),
        };
      }
    }
    // Below the last row: after the last page.
    const pages = rows.filter((r) => r.dataset.dropPage && r.dataset.dropPage !== id);
    const last = pages[pages.length - 1];
    if (last && y >= last.getBoundingClientRect().bottom)
      return {
        target: { type: 'page', pageId: last.dataset.dropPage, after: true },
        indicator: line(last.getBoundingClientRect(), true),
      };
    return null;
  };

  useEffect(() => {
    if (!state) return;
    const move = (event) => {
      const found = targetAt(state.kind, state.id, event.clientY);
      setState(
        (s) =>
          s && {
            ...s,
            target: found?.target ?? null,
            indicator: found?.indicator ?? null,
            head: found?.head ?? null,
          },
      );
    };
    const up = () => {
      const s = stateRef.current;
      // The click that may follow this pointerup is swallowed; reset after it.
      setTimeout(() => (suppressClick.current = false), 0);
      setState(null);
      press.current = null;
      if (!s?.target) return;
      if (s.kind === 'page') onDropPage(s.id, s.target);
      else onDropChapter(s.id, s.target.targetId, s.target.after);
    };
    const key = (event) => {
      if (event.key === 'Escape') {
        setState(null);
        press.current = null;
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    keyTarget().addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      keyTarget().removeEventListener('keydown', key);
    };
  }, [state?.kind, state?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const stateRef = useRef(state);
  stateRef.current = state;

  const start = (event, kind, id) => {
    if (event.button !== 0 || event.target.closest('input, .mc-row__menu')) return;
    press.current = { kind, id, x: event.clientX, y: event.clientY };
    const move = (e) => {
      const p = press.current;
      if (!p) return cleanup();
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD) return;
      cleanup();
      suppressClick.current = true;
      const found = targetAt(kind, id, e.clientY);
      setState({
        kind,
        id,
        target: found?.target ?? null,
        indicator: found?.indicator ?? null,
        head: found?.head ?? null,
      });
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
    };
    const release = () => {
      cleanup();
      press.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
  };

  return {
    start,
    dragging: state && { kind: state.kind, id: state.id },
    indicator: state?.indicator,
    dropChapterHead: state?.head,
    /** True once after a drag, so the click that ends it does not select. */
    consumeClick: () => {
      const value = suppressClick.current;
      suppressClick.current = false;
      return value;
    },
  };
}
