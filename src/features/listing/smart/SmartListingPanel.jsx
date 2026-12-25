import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ListingShape from './ListingShape.jsx';
import CompactOptions from '../../../shared/ui/CompactOptions.jsx';
import SettingsIcon from '../../../shared/ui/SettingsIcon.jsx';
import Icon from '../../../shared/ui/Icon.jsx';
import {
  ARROWHEAD_ICONS,
  CONNECTOR_ICONS,
  FILL_ICONS,
  FORMAT_ICONS,
  LAYOUT_ICONS,
  LINE_ICONS,
  MODE_ICONS,
  ROUTE_ICONS,
  SHAPE_ICONS,
  STATUS_ICONS,
} from './optionIcons.jsx';
import {
  ARROWHEADS,
  CATEGORIES,
  CONNECTORS,
  CONNECTOR_ROUTES,
  FILL_MODES,
  ICONS,
  LINE_STYLES,
  PRESETS,
  SHAPES,
  STATUSES,
  presetById,
  resolveConfig,
} from './presets.js';
import { FORMATS } from './formats.js';
import { formatLabel } from './formats.js';
import { styleFrom } from './scene.js';
import { st } from './labels.js';
import { t, useLanguage } from '../../../shared/i18n/index.js';

/** Sample labels a preset shows in its thumbnail. */
function sampleLabels(preset, count) {
  return Array.from(
    { length: count },
    (_, i) =>
      formatLabel(i + 1, {
        format: preset.format,
        padding: preset.padding ?? 0,
        prefix: preset.prefix ?? '',
        suffix: preset.suffix ?? '',
        total: count,
        parent: 1,
      }).text,
  );
}
const presetConfig = (preset, settings) => {
  const config = resolveConfig(
    { presetId: preset.id, style: preset.color ? { color: preset.color } : {} },
    {},
  );
  config.style = styleFrom(settings, config.style);
  return config;
};

function Thumb({ preset, settings, size = 44 }) {
  const connected = preset.connector && preset.connector !== 'none';
  return (
    <ListingShape
      className="sl-thumb__svg"
      config={presetConfig(preset, settings)}
      labels={sampleLabels(preset, connected ? 3 : 1)}
      node={{
        title: preset.rich ? 'Step' : '',
        description: preset.rich === 'description' ? 'Details' : '',
        status: preset.status,
        icon: '★',
      }}
      fontFamily={settings.fontFamily}
      width={connected || preset.rich ? size * 1.8 : size}
      height={size}
    />
  );
}

/** Preset picker: categories, search, favourites, recent, hover preview. */
export function PresetPicker({ listing, onClose }) {
  useLanguage();
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [hovered, setHovered] = useState(null);
  const { favorites, recent, group } = listing.smart;
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    let pool = PRESETS;
    if (category === 'favorites') pool = favorites.map(presetById);
    else if (category === 'recent') pool = recent.map(presetById);
    else if (category !== 'all') pool = PRESETS.filter((p) => p.category === category);
    return q
      ? pool.filter((p) =>
          [p.id, st('preset.' + p.id), st('cat.' + p.category), st(p.format), st(p.shape)]
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : pool;
  }, [category, query, favorites, recent]);
  const shown = presetById(hovered || group.presetId);
  return (
    <div className="sl-picker" role="dialog" aria-label={st('presets')}>
      <input
        className="sl-input sl-picker__search"
        type="search"
        placeholder={st('search')}
        aria-label={st('search')}
        value={query}
        autoFocus
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose?.();
          }
        }}
      />
      <div className="sl-picker__tabs" role="tablist">
        {['all', 'favorites', 'recent', ...CATEGORIES].map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={category === key}
            className={category === key ? 'is-active' : ''}
            onClick={() => setCategory(key)}
          >
            {st('cat.' + key)}
          </button>
        ))}
      </div>
      <div className="sl-picker__grid" role="listbox" aria-label={st('presets')}>
        {list.length === 0 && <p className="sl-empty">{st('noMatch')}</p>}
        {list.map((preset) => {
          const fav = favorites.includes(preset.id);
          return (
            <div
              key={preset.id}
              className={`sl-thumb${preset.id === group.presetId ? ' is-active' : ''}`}
              onPointerEnter={() => setHovered(preset.id)}
              onPointerLeave={() => setHovered(null)}
            >
              <button
                type="button"
                role="option"
                aria-selected={preset.id === group.presetId}
                className="sl-thumb__pick"
                title={st('preset.' + preset.id)}
                onClick={() => {
                  listing.choosePreset(preset.id);
                  onClose?.();
                }}
                onFocus={() => setHovered(preset.id)}
              >
                <Thumb preset={preset} settings={listing.settings} />
                <span>{st('preset.' + preset.id)}</span>
              </button>
              <button
                type="button"
                className={`sl-thumb__star${fav ? ' is-on' : ''}`}
                aria-pressed={fav}
                aria-label={
                  (fav ? st('unfavorite') : st('favorite')) + ': ' + st('preset.' + preset.id)
                }
                title={fav ? st('unfavorite') : st('favorite')}
                onClick={() => listing.toggleFavorite(preset.id)}
              >
                <Icon type="star" size={12} className={fav ? 'is-filled' : ''} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="sl-picker__preview" aria-live="polite">
        <Thumb preset={shown} settings={listing.settings} size={64} />
        <span>
          <strong>{st('preset.' + shown.id)}</strong>
          <small>
            {st('cat.' + shown.category)} · {st(shown.format)} · {st(shown.shape)}
            {shown.connector ? ' · ' + st(shown.connector) : ''}
          </small>
        </span>
      </div>
    </div>
  );
}

const Row = ({ label, children }) => (
  <label className="sl-row">
    <span>{label}</span>
    {children}
  </label>
);
/**
 * Icon choices: the first three inline, the rest behind "…" (a popup), like
 * the inspector's other options.
 */
const Choice = ({ label, value, values, icons, names = (v) => st(v), onChange }) => (
  <div className="sl-row">
    <span>{label}</span>
    <CompactOptions
      name={label}
      value={value}
      primaryCount={3}
      className="sl-choice"
      options={values.map((v) => ({ value: v, label: names(v), icon: icons[v] }))}
      onChange={onChange}
    />
  </div>
);
const NumberInput = ({ value, onChange, label, min, max }) => (
  <input
    className="sl-input"
    type="number"
    aria-label={label}
    value={value}
    min={min}
    max={max}
    onChange={(e) => {
      const n = Number(e.target.value);
      if (e.target.value !== '' && Number.isFinite(n)) onChange(n);
    }}
  />
);

/** Edits the selected node (double-click): title, description, status, icon, number. */
export function NodeEditor({ listing }) {
  useLanguage();
  const item = listing.items.find((i) => i.id === listing.editing);
  if (!item) return null;
  const set = (patch) => listing.updateNode(item.id, patch);
  return (
    <section className="sl-editor" aria-label={st('edit', { label: item.label })}>
      <header>
        <strong>{st('edit', { label: item.label })}</strong>
        <button type="button" className="sl-btn" onClick={() => listing.setEditing(null)}>
          {st('done')}
        </button>
      </header>
      <Row label={st('title')}>
        <input
          className="sl-input"
          defaultValue={item.title}
          maxLength={200}
          onBlur={(e) => e.target.value !== item.title && set({ title: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </Row>
      <Row label={st('description')}>
        <textarea
          className="sl-input"
          rows={2}
          defaultValue={item.description}
          maxLength={1000}
          onBlur={(e) =>
            e.target.value !== item.description && set({ description: e.target.value })
          }
        />
      </Row>
      <Choice
        label={st('status')}
        value={item.status || 'pending'}
        values={STATUSES}
        icons={STATUS_ICONS}
        onChange={(status) => set({ status })}
      />
      <div className="sl-row">
        <span>{st('icon')}</span>
        <div className="sl-icons">
          {ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              className={item.icon === icon ? 'is-active' : ''}
              aria-pressed={item.icon === icon}
              onClick={() => set({ icon })}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>
      <Row label={st('override')}>
        <span className="sl-inline">
          <input
            className="sl-input"
            type="number"
            defaultValue={item.lockedNumber ?? item.numberOverride ?? ''}
            key={String(item.lockedNumber ?? item.numberOverride ?? '')}
            onBlur={(e) => {
              const raw = e.target.value.trim();
              const value = raw === '' ? null : Math.round(Number(raw));
              if (raw !== '' && !Number.isFinite(value)) return;
              set(item.lockedNumber != null ? { lockedNumber: value } : { numberOverride: value });
            }}
          />
          <button
            type="button"
            className="sl-btn"
            onClick={() => set({ numberOverride: null, lockedNumber: null })}
          >
            {st('clear')}
          </button>
        </span>
      </Row>
      <label className="sl-check">
        <input
          type="checkbox"
          checked={item.lockedNumber != null}
          onChange={(e) =>
            set(
              e.target.checked
                ? {
                    lockedNumber:
                      item.numberOverride ?? Number(item.label.match(/-?\d+/)?.[0] ?? item.number),
                    numberOverride: null,
                  }
                : { lockedNumber: null },
            )
          }
        />
        {st('lock')}
      </label>
    </section>
  );
}

/**
 * Preset choice: the current preset and two recent/favourite ones as
 * thumbnails, and "…" opening the full picker (search, categories,
 * favourites) in a popup.
 */
function PresetRow({ listing, preset }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const anchor = useRef(null),
    popup = useRef(null),
    trigger = useRef(null);
  const { favorites, recent } = listing.smart;
  const shown = [...new Set([preset.id, ...recent, ...favorites, 'circle', 'rounded', 'workflow'])]
    .slice(0, 3)
    .map(presetById);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchor.current?.getBoundingClientRect(),
        p = popup.current?.getBoundingClientRect();
      if (!a || !p) return;
      const left =
        a.right + 8 + p.width <= innerWidth - 8 ? a.right + 8 : Math.max(8, a.left - p.width - 8);
      setPosition({
        left: Math.max(8, Math.min(left, innerWidth - p.width - 8)),
        top: Math.max(8, Math.min(a.top, innerHeight - p.height - 8)),
      });
    };
    place();
    const outside = (event) => {
      if (!anchor.current?.contains(event.target) && !popup.current?.contains(event.target))
        setOpen(false);
    };
    const dismiss = () => setOpen(false);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [open]);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const hidden = !shown.some((p) => p.id === preset.id);
  return (
    <div className="sl-row" ref={anchor}>
      <span>{st('preset')}</span>
      <div
        className="listing-control-options compact-options sl-presets"
        role="group"
        aria-label={st('preset')}
      >
        {shown.map((p) => (
          <button
            key={p.id}
            type="button"
            className="sl-preset"
            title={st('preset.' + p.id)}
            aria-label={st('preset.' + p.id)}
            aria-pressed={p.id === preset.id}
            onClick={() => listing.choosePreset(p.id)}
          >
            <Thumb preset={p} settings={listing.settings} size={22} />
          </button>
        ))}
        <button
          ref={trigger}
          type="button"
          className={`settings-view-more sl-preset-more ${hidden ? 'has-selection' : ''}`}
          title={st('presets')}
          aria-label={t('options.moreAria', { name: st('preset') })}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="19" cy="12" r="1.7" />
          </svg>
        </button>
      </div>
      {open &&
        createPortal(
          <section
            ref={popup}
            className="settings-overflow-popup sl-preset-popup"
            role="dialog"
            aria-label={st('presets')}
            style={position}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                close();
              }
            }}
          >
            <header>
              <strong>{st('presets')}</strong>
              <button
                type="button"
                title={t('options.close')}
                aria-label={t('options.closeAria')}
                onClick={close}
              >
                <SettingsIcon name="close" />
              </button>
            </header>
            <PresetPicker listing={listing} onClose={close} />
          </section>,
          document.body,
        )}
    </div>
  );
}

/** Smart Listing controls at the top of the Listing inspector. */
export default function SmartListingPanel({ listing }) {
  useLanguage();
  const [more, setMore] = useState(false);
  const { group } = listing.smart;
  const preset = presetById(group.presetId);
  const config = resolveConfig(group, {});
  const set = (patch) =>
    listing.updateSmart((state) => ({ ...state, group: { ...state.group, ...patch } }));
  const setStyle = (patch) => set({ style: { ...group.style, ...patch } });
  const setConnectorStyle = (patch) =>
    set({ connectorStyle: { ...group.connectorStyle, ...patch } });
  const groups = [...new Set(listing.items.map((i) => i.groupId))];
  const groupIndex = Math.max(0, groups.indexOf(group.id)) + 1;
  return (
    <div className="sl-panel">
      {listing.editing && <NodeEditor listing={listing} />}
      <PresetRow listing={listing} preset={preset} />
      <Choice
        label={st('format')}
        value={group.format}
        // Circled numbers (①) are not offered as a format; the Japanese
        // circled preset still uses them.
        values={FORMATS.filter((format) => format !== 'japanese-circle')}
        icons={FORMAT_ICONS}
        onChange={(format) => set({ format })}
      />
      <Choice
        label={st('shape')}
        value={config.shape}
        values={SHAPES}
        icons={SHAPE_ICONS}
        onChange={(shape) => setStyle({ shape })}
      />
      <Choice
        label={st('connector')}
        value={group.connector || 'none'}
        values={CONNECTORS}
        icons={CONNECTOR_ICONS}
        onChange={(connector) => set({ connector })}
      />
      <div className="sl-grid">
        <Row label={st('start')}>
          <NumberInput
            label={st('start')}
            value={group.startNumber}
            onChange={(startNumber) => set({ startNumber })}
          />
        </Row>
      </div>
      <div className="sl-actions">
        <span className="sl-group" title={st('group')}>
          {st('group')} {groupIndex}
        </span>
        <button
          type="button"
          className="sl-btn"
          title={st('newGroup') + ' · Shift+N'}
          onClick={listing.newGroup}
        >
          <Icon type="plus" size={12} />
          {st('newGroup')}
        </button>
        <button
          type="button"
          className="sl-btn"
          title={st('reindex') + ' · R'}
          onClick={listing.reindex}
        >
          <Icon type="renumber" size={12} />
          {st('reindex')}
        </button>
      </div>
      <button
        type="button"
        className="sl-more"
        aria-expanded={more}
        onClick={() => setMore((v) => !v)}
      >
        {st('more')}
        <Icon type={more ? 'collapse' : 'expand'} size={12} />
      </button>
      {more && (
        <div className="sl-grid">
          <Row label={st('increment')}>
            <NumberInput
              label={st('increment')}
              value={group.increment}
              onChange={(increment) => set({ increment })}
            />
          </Row>
          <Row label={st('padding')}>
            <NumberInput
              label={st('padding')}
              value={group.padding}
              min={0}
              max={8}
              onChange={(padding) => set({ padding })}
            />
          </Row>
          <Row label={st('prefix')}>
            <input
              className="sl-input"
              value={group.prefix}
              maxLength={24}
              onChange={(e) => set({ prefix: e.target.value })}
            />
          </Row>
          <Row label={st('suffix')}>
            <input
              className="sl-input"
              value={group.suffix}
              maxLength={24}
              onChange={(e) => set({ suffix: e.target.value })}
            />
          </Row>
          {group.format === 'hierarchical' && (
            <Row label={st('parent')}>
              <NumberInput
                label={st('parent')}
                value={group.parent}
                onChange={(parent) => set({ parent })}
              />
            </Row>
          )}
          <Row label={st('rotation')}>
            <NumberInput
              label={st('rotation')}
              value={group.style.rotation || 0}
              min={-180}
              max={180}
              onChange={(rotation) => setStyle({ rotation })}
            />
          </Row>
        </div>
      )}
      {more && (
        <>
          <Choice
            label={st('mode')}
            value={group.numberingMode}
            values={['dynamic', 'stable']}
            icons={MODE_ICONS}
            names={(v) => st('mode.' + v)}
            onChange={(numberingMode) => set({ numberingMode })}
          />
          <Choice
            label={st('fill')}
            value={group.style.fill || 'solid'}
            values={FILL_MODES}
            icons={FILL_ICONS}
            onChange={(fill) => setStyle({ fill })}
          />
          {config.rich && (
            <Choice
              label={st('layout')}
              value={group.style.layout || 'horizontal'}
              values={['horizontal', 'vertical']}
              icons={LAYOUT_ICONS}
              names={(v) => st('layout.' + v)}
              onChange={(layout) => setStyle({ layout })}
            />
          )}
          {group.connector && group.connector !== 'none' && (
            <>
              <Choice
                label={st('route')}
                value={group.connectorStyle.route}
                values={CONNECTOR_ROUTES}
                icons={ROUTE_ICONS}
                onChange={(route) => setConnectorStyle({ route })}
              />
              <Choice
                label={st('lineStyle')}
                value={group.connectorStyle.lineStyle}
                values={LINE_STYLES}
                icons={LINE_ICONS}
                onChange={(lineStyle) => setConnectorStyle({ lineStyle })}
              />
              <Choice
                label={st('arrowhead')}
                value={group.connectorStyle.arrowhead}
                values={ARROWHEADS}
                icons={ARROWHEAD_ICONS}
                onChange={(arrowhead) => setConnectorStyle({ arrowhead })}
              />
            </>
          )}
        </>
      )}
      <p className="sl-hint">{st('shortcuts')}</p>
    </div>
  );
}
