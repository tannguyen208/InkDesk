import React, { useState } from 'react';
import { useDt } from '../i18n.js';
import { MASTER_TYPES } from '../model/schema.js';
import { PAGE_TEMPLATES, TEMPLATE_IDS } from '../model/templates.js';
import Icon from '../../../shared/ui/Icon.jsx';

/**
 * Master pages: create, edit (go to it on the canvas), rename, delete, and
 * apply to pages (current page, all, odd, even, a range); for the current
 * page: detach and reset local overrides; for selected inherited elements:
 * override locally.
 */
export function MastersPanel({ masters, pages, activePage, inheritedSelected, actions }) {
  const dt = useDt();
  const [type, setType] = useState('default');
  const [target, setTarget] = useState(masters[0]?.id || '');
  const [rule, setRule] = useState('current');
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(pages.length || 1);
  const chosen = masters.find((m) => m.id === target) || masters[0];
  return (
    <section className="doc-masters" aria-label={dt('side.masters')}>
      <div className="doc-pad doc-structure__add">
        <select
          value={type}
          aria-label={dt('master.type')}
          onChange={(e) => setType(e.target.value)}
        >
          {MASTER_TYPES.map((t) => (
            <option key={t} value={t}>
              {dt('master.type.' + t)}
            </option>
          ))}
        </select>
        <button type="button" className="doc-btn" onClick={() => actions.create(type)}>
          {dt('master.create')}
        </button>
      </div>
      {!masters.length && <p className="doc-muted doc-pad doc-small">{dt('master.none')}</p>}
      <ul className="doc-pagelist">
        {masters.map((m) => (
          <li key={m.id}>
            <div
              className={`doc-pagerow${chosen?.id === m.id ? ' is-active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => {
                setTarget(m.id);
                actions.goTo(m.id);
              }}
              onKeyDown={(e) => e.key === 'Enter' && actions.goTo(m.id)}
            >
              <span
                className="doc-pagethumb doc-pagethumb--master"
                style={{ aspectRatio: `${m.widthMm} / ${m.heightMm}` }}
                aria-hidden="true"
              />
              <span className="doc-pagerow__text">
                <input
                  key={m.id + m.name}
                  className="doc-rename doc-rename--quiet"
                  defaultValue={m.name}
                  aria-label={dt('pages.rename')}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => e.target.value !== m.name && actions.rename(m.id, e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                />
                <span className="doc-muted doc-small">
                  {dt('master.type.' + m.master.type)} ·{' '}
                  {dt('master.usedBy', { n: pages.filter((p) => p.masterId === m.id).length })}
                </span>
              </span>
              <button
                type="button"
                className="doc-iconbtn"
                title={dt('master.delete')}
                aria-label={dt('master.delete')}
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(dt('master.deleteConfirm', { name: m.name })))
                    actions.remove(m.id);
                }}
              >
                <Icon type="trash" size={14} strokeWidth={2} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {chosen && (
        <div className="doc-pad doc-masterapply">
          <h3 className="doc-subhead">{dt('master.apply', { name: chosen.name })}</h3>
          <select
            value={rule}
            aria-label={dt('master.applyTo')}
            onChange={(e) => setRule(e.target.value)}
          >
            {['current', 'all', 'odd', 'even', 'range'].map((r) => (
              <option key={r} value={r}>
                {dt('master.rule.' + r)}
              </option>
            ))}
          </select>
          {rule === 'range' && (
            <div className="doc-row2">
              <input
                type="number"
                min={1}
                max={pages.length}
                value={from}
                aria-label={dt('master.from')}
                onChange={(e) => setFrom(Number(e.target.value))}
              />
              <input
                type="number"
                min={1}
                max={pages.length}
                value={to}
                aria-label={dt('master.to')}
                onChange={(e) => setTo(Number(e.target.value))}
              />
            </div>
          )}
          <button
            type="button"
            className="doc-btn doc-btn--primary"
            onClick={() =>
              actions.apply(chosen.id, rule === 'current' ? 'ids' : rule, {
                from,
                to,
                ids: activePage ? [activePage.id] : [],
              })
            }
          >
            {dt('master.applyButton')}
          </button>
        </div>
      )}
      {activePage && (
        <div className="doc-pad doc-masterpage">
          <h3 className="doc-subhead">{activePage.name}</h3>
          <p className="doc-muted doc-small">
            {activePage.masterId
              ? dt('master.linked', {
                  name: masters.find((m) => m.id === activePage.masterId)?.name || '',
                })
              : dt('master.notLinked')}
          </p>
          {activePage.masterId && (
            <div className="doc-btnrow">
              <button
                type="button"
                className="doc-btn"
                onClick={() => actions.detach(activePage.id)}
              >
                {dt('master.detach')}
              </button>
              <button
                type="button"
                className="doc-btn"
                onClick={() => actions.resetOverrides(activePage.id)}
              >
                {dt('master.reset')}
              </button>
            </div>
          )}
          {inheritedSelected > 0 && (
            <button type="button" className="doc-btn" onClick={actions.overrideSelected}>
              {dt('master.override', { n: inheritedSelected })}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Page templates: add a page made from a template after the current page; save the current page as a template. */
export function TemplatesPanel({
  custom,
  onAdd,
  onAddCustom,
  onSaveCurrent,
  onDeleteCustom,
  canSave,
}) {
  const dt = useDt();
  const [name, setName] = useState('');
  return (
    <section className="doc-templates" aria-label={dt('side.templates')}>
      <p className="doc-muted doc-pad doc-small">{dt('tpl.hint')}</p>
      {[
        ['manual', TEMPLATE_IDS.filter((id) => PAGE_TEMPLATES[id].group === 'manual')],
        ['general', TEMPLATE_IDS.filter((id) => !PAGE_TEMPLATES[id].group && id !== 'custom')],
      ].map(([group, ids]) => (
        <section key={group} className="doc-libgroup">
          <h3>{dt('tpl.group.' + group)}</h3>
          <ul className="doc-presetgrid">
            {ids.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  className="doc-preset"
                  onClick={() => onAdd(id)}
                  title={dt('tpl.' + id)}
                >
                  <TemplateThumb id={id} />
                  <span>{dt('tpl.' + id)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="doc-libgroup">
        <h3>{dt('tpl.custom')}</h3>
        <ul className="doc-presetgrid">
          {custom.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="doc-preset"
                onClick={() => onAddCustom(t.id)}
                title={t.name}
              >
                <span className="doc-presetsvg doc-presetsvg--custom" aria-hidden="true">
                  <Icon type="file" size={22} />
                </span>
                <span>{t.name}</span>
              </button>
              <button
                type="button"
                className="doc-star"
                aria-label={dt('lib.delete')}
                title={dt('lib.delete')}
                onClick={() => onDeleteCustom(t.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <form
          className="doc-pad doc-savecomp"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !canSave) return;
            onSaveCurrent(name.trim());
            setName('');
          }}
        >
          <input
            type="text"
            value={name}
            placeholder={dt('tpl.name')}
            aria-label={dt('tpl.name')}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="doc-btn" disabled={!name.trim() || !canSave}>
            {dt('tpl.saveCurrent')}
          </button>
        </form>
      </section>
    </section>
  );
}

function TemplateThumb({ id }) {
  const items = PAGE_TEMPLATES[id].items;
  return (
    <svg viewBox="0 0 210 297" className="doc-presetsvg doc-tplsvg" aria-hidden="true">
      <rect x="0" y="0" width="210" height="297" className="is-sheet" />
      {items.map((it, i) =>
        it.kind === 'text' ? (
          <rect
            key={i}
            x={it.x}
            y={it.y}
            width={Math.min(170, (it.text.length * (it.fontSize || 14)) / 4)}
            height={(it.fontSize || 14) / 2.5}
            className="is-text"
          />
        ) : (
          <rect
            key={i}
            x={it.x}
            y={it.y}
            width={it.w ?? 180}
            height={it.h ?? 100}
            className={`is-${it.kind}`}
            style={
              it.fill || it.stroke
                ? { fill: it.fill || 'none', ...(it.stroke ? { stroke: it.stroke } : {}) }
                : undefined
            }
          />
        ),
      )}
    </svg>
  );
}
