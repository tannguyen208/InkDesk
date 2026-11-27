import React, { useState, useEffect } from 'react';
import SettingsIcon from '../../shared/ui/SettingsIcon.jsx';
import { removeListingItem, setListingNote } from './listing.js';
import { t, useLanguage } from '../../shared/i18n/index.js';
const Glyph = ({ path }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);
function ListingNote({ api, item }) {
  const [value, setValue] = useState(item.note);
  useEffect(() => setValue(item.note), [item.note]);
  return (
    <input
      aria-label={t('notes.note', { n: item.number })}
      value={value}
      placeholder={t('notes.placeholder')}
      maxLength={2000}
      onChange={(event) => {
        setValue(event.target.value);
        setListingNote(api, item.id, event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
export function ListingNotes({ api, items, onClose }) {
  useLanguage();
  return (
    <div className="listing-notes">
      <header>
        <div>
          <strong>{t('notes.title')}</strong>
          <span>{t('notes.count', { n: items.length })}</span>
        </div>
        <button aria-label={t('notes.closeAria')} title={t('notes.close')} onClick={onClose}>
          <SettingsIcon name="close" />
        </button>
      </header>
      {items.length === 0 ? (
        <p>{t('notes.empty')}</p>
      ) : (
        <ol>
          {items.map((item) => (
            <li key={item.id}>
              <span className="listing-note-number" style={{ borderColor: item.strokeColor }}>
                #{item.number}
              </span>
              <ListingNote api={api} item={item} />
              <button
                className="listing-note-remove"
                aria-label={t('notes.remove', { n: item.number })}
                title={t('notes.removeTitle')}
                onClick={() => removeListingItem(api, item.id)}
              >
                <Glyph path="M4 7h16M9 3h6M6 7l1 14h10l1-14M10 11v6M14 11v6" />
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
