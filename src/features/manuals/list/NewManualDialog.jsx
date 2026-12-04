import React, { useEffect, useId, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import { MANUAL_STARTERS } from '../../document/model/templates.js';

/** The page sets a new manual can start with; '' = one blank page. */
export const STARTER_CHOICES = ['manual', 'manual-compact', 'manual-quick', ''];
const KEY = 'inkdesk.newManualStarter';
const label = { manual: 'full', 'manual-compact': 'compact', 'manual-quick': 'quick', '': 'blank' };

const remembered = () => {
  try {
    const v = localStorage.getItem(KEY);
    return STARTER_CHOICES.includes(v) ? v : 'manual';
  } catch {
    return 'manual';
  }
};

/** Modal that picks the starter page set of a new manual (built on <dialog>). */
export default function NewManualDialog({ onCreate, onCancel }) {
  const mt = useMt();
  const ref = useRef(null);
  const titleId = useId();
  const [choice, setChoice] = useState(remembered);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.open && dialog.close();
  }, []);
  const create = () => {
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      // Storage may be unavailable; the choice just isn't remembered.
    }
    onCreate(choice || null);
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
