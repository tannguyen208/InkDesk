import React, { useState } from 'react';
import { useDt } from '../i18n.js';
import { nextVersion } from '../model/variables.js';
import Icon from '../../../shared/ui/Icon.jsx';

const today = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Revision history (改訂履歴). Releasing a version appends a row and sets
 * document.version / document.releaseDate, so covers, footers and the
 * revision page ({{revision.version}} …) update together.
 */
export function RevisionsSection({ revisions, version, onRelease, onRemove }) {
  const dt = useDt();
  const suggested = revisions.length ? nextVersion(version) : version || '1.0';
  const [draft, setDraft] = useState(null);
  const form = draft || { version: suggested, date: today(), note: '' };
  const set = (patch) => setDraft({ ...form, ...patch });
  return (
    <section className="doc-section">
      <header className="doc-section__head">
        <h3>{dt('rev.title')}</h3>
      </header>
      <div className="doc-section__body">
        <p className="doc-muted doc-small">{dt('rev.hint')}</p>
        {revisions.length > 0 && (
          <ol className="doc-revlist">
            {revisions.map((r) => (
              <li key={r.version} className="doc-revrow">
                <strong>{r.version}</strong>
                <span className="doc-muted">{r.date}</span>
                <span className="doc-revrow__note">{r.note}</span>
                <button
                  type="button"
                  className="doc-iconbtn"
                  aria-label={dt('rev.remove', { version: r.version })}
                  title={dt('rev.remove', { version: r.version })}
                  onClick={() => onRemove(r.version)}
                >
                  <Icon type="close" size={12} strokeWidth={2} />
                </button>
              </li>
            ))}
          </ol>
        )}
        <form
          className="doc-revform"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.version.trim()) return;
            onRelease({
              ...form,
              note: form.note.trim() || (revisions.length ? '' : dt('rev.firstNote')),
            });
            setDraft(null);
          }}
        >
          <label className="doc-field">
            <span className="doc-field__label">{dt('rev.version')}</span>
            <input
              type="text"
              value={form.version}
              onChange={(e) => set({ version: e.target.value })}
            />
          </label>
          <label className="doc-field">
            <span className="doc-field__label">{dt('rev.date')}</span>
            <input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="doc-field doc-revform__note">
            <span className="doc-field__label">{dt('rev.note')}</span>
            <input
              type="text"
              value={form.note}
              placeholder={revisions.length ? '' : dt('rev.firstNote')}
              onChange={(e) => set({ note: e.target.value })}
            />
          </label>
          <button type="submit" className="doc-btn doc-btn--primary doc-revform__submit">
            {dt('rev.release')}
          </button>
        </form>
      </div>
    </section>
  );
}
