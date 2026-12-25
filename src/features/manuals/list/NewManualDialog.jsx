import React, { useEffect, useId, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import {
  DEFAULT_MANUAL_STYLE,
  MANUAL_STARTERS,
  MANUAL_STYLE_LIST,
  MANUAL_STYLES,
} from '../../document/model/templates.js';
import TemplateThumb from '../../document/panels/TemplateThumb.jsx';

/** The page sets a new manual can start with; '' = one blank page. */
export const STARTER_CHOICES = ['manual', 'manual-compact', 'manual-quick', ''];
const KEY = 'inkdesk.newManualStarter';
const STYLE_KEY = 'inkdesk.newManualStyle';
const label = { manual: 'full', 'manual-compact': 'compact', 'manual-quick': 'quick', '': 'blank' };

const remembered = () => {
  try {
    const v = localStorage.getItem(KEY);
    return STARTER_CHOICES.includes(v) ? v : 'manual';
  } catch {
    return 'manual';
  }
};

const rememberedStyle = () => {
  try {
    const v = localStorage.getItem(STYLE_KEY);
    return MANUAL_STYLES.includes(v) ? v : DEFAULT_MANUAL_STYLE;
  } catch {
    return DEFAULT_MANUAL_STYLE;
  }
};

/**
 * Modal that picks the starter page set and the style (the look of the
 * template pages) of a new manual (built on <dialog>).
 */
export default function NewManualDialog({ onCreate, onCancel }) {
  const mt = useMt();
  const ref = useRef(null);
  const titleId = useId();
  const styleId = useId();
  const [choice, setChoice] = useState(remembered);
  const [style, setStyle] = useState(rememberedStyle);
  const [filter, setFilter] = useState('');
  const styleName = (s) => (s.source ? s.name : mt(`newManual.style.${s.id}`));
  const query = filter.trim().toLowerCase();
  const shown = MANUAL_STYLE_LIST.filter(
    (s) =>
      !query ||
      s.id === style ||
      `${styleName(s)} ${s.id} ${s.layout}`.toLowerCase().includes(query),
  );
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.open && dialog.close();
  }, []);
  const create = () => {
    try {
      localStorage.setItem(KEY, choice);
      localStorage.setItem(STYLE_KEY, style);
    } catch {
      // Storage may be unavailable; the choice just isn't remembered.
    }
    onCreate(choice || null, style);
  };
  return (
    <dialog
      ref={ref}
      className="mc-dialog mc-dialog--wide"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onCancel();
      }}
    >
      <h2 id={titleId} className="mc-h2">
        {mt('newManual.title')}
      </h2>
      <p className="mc-muted">{mt('newManual.text')}</p>
      <div className="mc-starters" role="radiogroup" aria-labelledby={titleId}>
        {STARTER_CHOICES.map((id) => {
          const name = label[id];
          const pages = MANUAL_STARTERS[id]?.length || 1;
          return (
            <label key={name} className={`mc-starter${choice === id ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="starter"
                value={name}
                checked={choice === id}
                onChange={() => setChoice(id)}
                onDoubleClick={create}
              />
              <span className="mc-starter__text">
                <span className="mc-starter__name">
                  {mt(`newManual.${name}`)}
                  <span className="mc-starter__count">{mt('newManual.pages', { n: pages })}</span>
                </span>
                <span className="mc-starter__desc">{mt(`newManual.${name}Text`)}</span>
              </span>
            </label>
          );
        })}
      </div>
      <div className="mc-styles__head">
        <h3 id={styleId} className="mc-styles__title">
          {mt('newManual.style')}
          <span className="mc-starter__count">
            {mt('newManual.styleCount', { n: MANUAL_STYLES.length })}
          </span>
        </h3>
        <input
          type="search"
          className="mc-input mc-styles__filter"
          value={filter}
          placeholder={mt('newManual.styleFilter')}
          aria-label={mt('newManual.styleFilter')}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      <div className="mc-styles" role="radiogroup" aria-labelledby={styleId}>
        {shown.map((s) => (
          <label
            key={s.id}
            className={`mc-style${style === s.id ? ' is-selected' : ''}`}
            title={
              s.source
                ? mt('newManual.style.example', { name: s.name, source: s.source })
                : mt(`newManual.style.${s.id}Text`)
            }
          >
            <span className="mc-style__pages" aria-hidden="true">
              <TemplateThumb id="jpCover" style={s.id} className="mc-style__thumb" />
              <TemplateThumb id="jpStepsSplit" style={s.id} className="mc-style__thumb" />
            </span>
            <span className="mc-style__name">
              <input
                type="radio"
                name="style"
                value={s.id}
                checked={style === s.id}
                onChange={() => setStyle(s.id)}
                onDoubleClick={create}
              />
              <span className="mc-style__label">{styleName(s)}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="mc-dialog__actions">
        <button type="button" className="mc-btn" onClick={onCancel}>
          {mt('list.cancel')}
        </button>
        <button type="button" className="mc-btn mc-btn--primary" onClick={create} autoFocus>
          {mt('newManual.create')}
        </button>
      </div>
    </dialog>
  );
}
