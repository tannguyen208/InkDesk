import React, { useState } from 'react';
import { useDt } from '../i18n.js';
import { BUILTIN_VARIABLES } from '../model/variables.js';
import { isContainer, parentOf } from '../model/layout.js';
import Icon from '../../../shared/ui/Icon.jsx';

const TYPE_ICON = {
  rectangle: 'rectangle',
  ellipse: 'ellipse',
  diamond: 'diamond',
  arrow: 'arrow',
  line: 'line',
  freedraw: 'pen',
  text: 'text',
  image: 'image',
  frame: 'frame',
};

/** Layers of the current page, topmost first, nested under their containers. */
export function LayersPanel({ elements, page, selectedIds, actions }) {
  const dt = useDt();
  if (!page) return <p className="doc-muted doc-pad">{dt('page.none')}</p>;
  const onPage = elements.filter((e) => !e.isDeleted && e.frameId === page.id && !e.containerId);
  const byParent = new Map();
  for (const e of onPage) {
    const p = parentOf(e) && onPage.some((x) => x.id === parentOf(e)) ? parentOf(e) : null;
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(e);
  }
  const rows = [];
  const walk = (pid, depth) => {
    for (const e of [...(byParent.get(pid) || [])].reverse()) {
      rows.push({ e, depth });
      walk(e.id, depth + 1);
    }
  };
  walk(null, 0);
  const label = (e) => {
    if (e.type === 'text') return e.text.split('\n')[0].slice(0, 40) || dt('layers.text');
    const bound = elements.find((x) => x.containerId === e.id && !x.isDeleted);
    if (bound) return bound.text.split('\n')[0].slice(0, 40);
    if (isContainer(e))
      return (
        dt('preset.' + (e.customData.inkdesk.layout.role || 'container')) || dt('preset.container')
      );
    return dt('layers.type.' + e.type);
  };
  return (
    <section className="doc-layers" aria-label={dt('side.layers')}>
      {!rows.length && <p className="doc-muted doc-pad doc-small">{dt('layers.empty')}</p>}
      <ul className="doc-tree">
        {rows.map(({ e, depth }) => (
          <li
            key={e.id}
            className={`doc-treerow${selectedIds.has(e.id) ? ' is-active' : ''}`}
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={(ev) => actions.select(e.id, ev.shiftKey || ev.ctrlKey)}
          >
            <Icon type={TYPE_ICON[e.type] || 'rectangle'} size={14} strokeWidth={2} />
            <span className="doc-treetitle doc-treetitle--static">{label(e)}</span>
            {e.customData?.inkdesk?.inherited && (
              <span className="doc-badge" title={dt('layers.inherited')}>
                M
              </span>
            )}
            {e.customData?.inkdesk?.visibility && e.customData.inkdesk.visibility !== 'visible' && (
              <span className="doc-badge">
                {dt('vis.short.' + e.customData.inkdesk.visibility)}
              </span>
            )}
            <button
              type="button"
              className={`doc-iconbtn${e.locked ? ' is-on' : ''}`}
              title={e.locked ? dt('transform.locked') : dt('transform.lock')}
              aria-label={dt('transform.lock')}
              aria-pressed={!!e.locked}
              onClick={(ev) => {
                ev.stopPropagation();
                actions.lock(e.id, !e.locked);
              }}
            >
              <Icon type={e.locked ? 'lock' : 'unlock'} size={13} strokeWidth={2} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Document variables (built-in + custom), used by {{…}} fields. `used` lists
 * the variables the pages' fields use ([{ key, fallback }]): they are listed
 * even before they are set, with the fallback the pages show as placeholder.
 */
export function VariablesSection({ variables, onChange, title, hint, used = [] }) {
  const dt = useDt();
  const [name, setName] = useState('');
  const fallback = new Map(used.map((u) => [u.key, u.fallback]));
  const keys = [
    ...new Set([
      ...(hint ? [] : BUILTIN_VARIABLES),
      ...used.map((u) => u.key),
      ...Object.keys(variables),
    ]),
  ];
  const set = (key, value) => onChange({ ...variables, [key]: value });
  return (
    <section className="doc-section">
      <header className="doc-section__head">
        <h3>{title}</h3>
      </header>
      <div className="doc-section__body">
        {hint && <p className="doc-muted doc-small">{hint}</p>}
        {keys.map((key) => (
          <label key={key} className="doc-field doc-varrow">
            <span className="doc-field__label">
              <code>{`{{${key}}}`}</code>
            </span>
            <span className="doc-varrow__input">
              <input
                key={key + (variables[key] ?? '')}
                type="text"
                defaultValue={variables[key] ?? ''}
                placeholder={fallback.get(key) || ''}
                onBlur={(e) =>
                  e.target.value !== (variables[key] ?? '') && set(key, e.target.value)
                }
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
              {key in variables && (hint || !BUILTIN_VARIABLES.includes(key)) ? (
                <button
                  type="button"
                  className="doc-iconbtn"
                  aria-label={dt('vars.remove')}
                  title={dt('vars.remove')}
                  onClick={() => {
                    const { [key]: _removed, ...rest } = variables;
                    onChange(rest);
                  }}
                >
                  <Icon type="close" size={12} strokeWidth={2} />
                </button>
              ) : null}
            </span>
          </label>
        ))}
        <form
          className="doc-guideadd doc-guideadd--vars"
          onSubmit={(e) => {
            e.preventDefault();
            const key = name.trim().replace(/[^\w.-]/g, '');
            if (!key) return;
            set(key, variables[key] ?? '');
            setName('');
          }}
        >
          <input
            type="text"
            value={name}
            placeholder={dt('vars.name')}
            aria-label={dt('vars.name')}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="doc-btn">
            {dt('vars.add')}
          </button>
        </form>
      </div>
    </section>
  );
}
