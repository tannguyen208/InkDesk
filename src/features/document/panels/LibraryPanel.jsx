import React, { useMemo, useState } from 'react';
import { useDt } from '../i18n.js';
import { PRESETS, PRESET_CATEGORIES, buildPreset, presetIds } from '../model/presets.js';
import { applyLayouts } from '../model/layout.js';
import Icon from '../../../shared/ui/Icon.jsx';

export const PRESET_TYPE = 'application/x-inkdesk-preset';
const FAV_KEY = 'inkdesk.document.favorites';
const RECENT_KEY = 'inkdesk.document.recent';

const readList = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};
const writeList = (key, list) => {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Favourites are a per-viewer convenience.
  }
};
export const rememberRecent = (id) =>
  writeList(RECENT_KEY, [id, ...readList(RECENT_KEY).filter((x) => x !== id)].slice(0, 8));

/** Small picture of a preset, laid out by the real layout engine. */
const previews = new Map();
function PresetPreview({ id }) {
  if (!previews.has(id)) {
    const specs = buildPreset(id, {
      x: 0,
      y: 0,
      k: 1,
      area: {
        content: { x: 0, y: 0, width: 180, height: 267 },
        full: { x: 0, y: 0, width: 210, height: 297 },
      },
    });
    const pseudo = specs.map((s) => ({
      id: s.id,
      type: s.kind === 'divider' ? 'line' : 'rectangle',
      x: s.x,
      y: s.y,
      width: s.width,
      height: s.height,
      points:
        s.kind === 'divider'
          ? [
              [0, 0],
              [s.width, 0],
            ]
          : undefined,
      angle: 0,
      version: 1,
      isDeleted: false,
      kind: s.kind,
      customData: { inkdesk: { item: s.item, ...(s.layout ? { layout: s.layout } : {}) } },
    }));
    previews.set(id, applyLayouts(pseudo, 1));
  }
  const els = previews.get(id);
  const minX = Math.min(...els.map((e) => e.x)),
    minY = Math.min(...els.map((e) => e.y));
  const maxX = Math.max(...els.map((e) => e.x + e.width)),
    maxY = Math.max(...els.map((e) => e.y + e.height));
  const w = Math.max(1, maxX - minX),
    h = Math.max(1, maxY - minY);
  return (
    <svg
      viewBox={`${minX - 2} ${minY - 2} ${w + 4} ${h + 4}`}
      className="doc-presetsvg"
      aria-hidden="true"
    >
      {els.map((e) =>
        e.kind === 'divider' ? (
          <line key={e.id} x1={e.x} y1={e.y} x2={e.x + e.width} y2={e.y} />
        ) : (
          <rect
            key={e.id}
            x={e.x}
            y={e.y}
            width={Math.max(0.5, e.width)}
            height={Math.max(0.5, e.height)}
            className={`is-${e.kind}`}
          />
        ),
      )}
    </svg>
  );
}

/**
 * Layout component library: search, categories, previews, favourites,
 * recently used, saved custom components. Drag a tile onto a page or click it.
 */
export default function LibraryPanel({
  onInsert,
  custom,
  onSaveSelection,
  canSave,
  onInsertCustom,
  onDeleteCustom,
}) {
  const dt = useDt();
  const [query, setQuery] = useState('');
  const [favorites, setFavorites] = useState(() => readList(FAV_KEY));
  const [recent, setRecent] = useState(() => readList(RECENT_KEY));
  const [saveName, setSaveName] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (id) =>
    !q ||
    dt('preset.' + id)
      .toLowerCase()
      .includes(q) ||
    id.toLowerCase().includes(q);
  const toggleFavorite = (id) => {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    setFavorites(next);
    writeList(FAV_KEY, next);
  };
  const insert = (id) => {
    onInsert(id);
    rememberRecent(id);
    setRecent(readList(RECENT_KEY));
  };
  const tile = (id) => (
    <li key={id}>
      <div
        className="doc-preset"
        role="button"
        tabIndex={0}
        draggable
        title={dt('preset.' + id)}
        onDragStart={(e) => {
          e.dataTransfer.setData(PRESET_TYPE, JSON.stringify({ preset: id }));
          e.dataTransfer.effectAllowed = 'copy';
          rememberRecent(id);
        }}
        onClick={() => insert(id)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), insert(id))}
      >
        <PresetPreview id={id} />
        <span>{dt('preset.' + id)}</span>
      </div>
      <button
        type="button"
        className={`doc-star${favorites.includes(id) ? ' is-on' : ''}`}
        aria-label={favorites.includes(id) ? dt('lib.unfavorite') : dt('lib.favorite')}
        title={favorites.includes(id) ? dt('lib.unfavorite') : dt('lib.favorite')}
        aria-pressed={favorites.includes(id)}
        onClick={() => toggleFavorite(id)}
      >
        <Icon type="star" size={12} className={favorites.includes(id) ? 'is-filled' : ''} />
      </button>
    </li>
  );
  const groups = useMemo(() => PRESET_CATEGORIES.map((c) => [c, presetIds(c)]), []);
  const favs = favorites.filter((id) => PRESETS[id] && matches(id));
  const recents = recent.filter((id) => PRESETS[id] && matches(id));
  const customs = custom.filter((c) => !q || c.name.toLowerCase().includes(q));
  const anything = groups.some(([, ids]) => ids.some(matches)) || customs.length;
  return (
    <section className="doc-library" aria-label={dt('side.layout')}>
      <div className="doc-pad doc-library__search">
        <input
          type="search"
          value={query}
          placeholder={dt('lib.search')}
          aria-label={dt('lib.search')}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className="doc-muted doc-small">{dt('lib.hint')}</p>
      </div>
      <div className="doc-library__scroll">
        {!anything && <p className="doc-muted doc-pad">{dt('lib.none')}</p>}
        {favs.length > 0 && <Group title={dt('lib.favorites')}>{favs.map(tile)}</Group>}
        {recents.length > 0 && !q && <Group title={dt('lib.recent')}>{recents.map(tile)}</Group>}
        {groups.map(([c, ids]) => {
          const shown = ids.filter(matches);
          return shown.length ? (
            <Group key={c} title={dt('cat.' + c)}>
              {shown.map(tile)}
            </Group>
          ) : null;
        })}
        <Group title={dt('lib.custom')}>
          {customs.map((c) => (
            <li key={c.id}>
              <div
                className="doc-preset"
                role="button"
                tabIndex={0}
                draggable
                title={c.name}
                onDragStart={(e) => {
                  e.dataTransfer.setData(PRESET_TYPE, JSON.stringify({ custom: c.id }));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => onInsertCustom(c.id)}
                onKeyDown={(e) =>
                  (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onInsertCustom(c.id))
                }
              >
                <span className="doc-presetsvg doc-presetsvg--custom" aria-hidden="true">
                  <Icon type="layout" size={22} />
                </span>
                <span>{c.name}</span>
              </div>
              <button
                type="button"
                className="doc-star"
                aria-label={dt('lib.delete')}
                title={dt('lib.delete')}
                onClick={() => onDeleteCustom(c.id)}
              >
                <Icon type="close" size={12} />
              </button>
            </li>
          ))}
        </Group>
        {/* Electron has no window.prompt: the name is typed here. */}
        <form
          className="doc-pad doc-savecomp"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSave || !saveName.trim()) return;
            onSaveSelection(saveName.trim());
            setSaveName('');
          }}
        >
          <input
            type="text"
            value={saveName}
            placeholder={dt('lib.saveName')}
            aria-label={dt('lib.saveName')}
            onChange={(e) => setSaveName(e.target.value)}
          />
          <button
            type="submit"
            className="doc-btn"
            disabled={!canSave || !saveName.trim()}
            title={canSave ? undefined : dt('lib.noSelection')}
          >
            {dt('lib.saveSelection')}
          </button>
        </form>
      </div>
    </section>
  );
}

function Group({ title, children }) {
  return (
    <section className="doc-libgroup">
      <h3>{title}</h3>
      <ul className="doc-presetgrid">{children}</ul>
    </section>
  );
}
