import React, { useEffect, useRef, useState } from 'react';
import Icon from '../../shared/ui/Icon.jsx';
import { t } from '../../shared/i18n/index.js';

// Settings as a near full-screen sheet (DESIGN.md, warm-dark material): a
// header with the title, version and close button; a section index on the
// left; the sections as cards in flowing columns on the right. App positions
// the sheet (below the dock, right of the tool inspector when it is shown).
//
// sections: [{ id, icon, label, content, heading = true }]
export default function SettingsSheet({ sections, version, onClose }) {
  const body = useRef(null);
  const [current, setCurrent] = useState(sections[0]?.id);
  const [flash, setFlash] = useState(null);
  const flashTimer = useRef(null);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  // The index follows the scroll: the section whose card top passed the
  // body's top edge last is current (cards flow in columns, so compare tops
  // only among the cards that start above the fold).
  useEffect(() => {
    const host = body.current;
    if (!host) return;
    const update = () => {
      const top = host.getBoundingClientRect().top + 24;
      let id = sections[0]?.id;
      for (const card of host.querySelectorAll('[data-settings-section]')) {
        const box = card.getBoundingClientRect();
        if (box.top <= top && box.bottom > top) id = card.dataset.settingsSection;
      }
      if (host.scrollTop + host.clientHeight >= host.scrollHeight - 2 && host.scrollTop > 0)
        id = sections[sections.length - 1]?.id;
      setCurrent((value) => (host.scrollTop === 0 ? value : id));
    };
    host.addEventListener('scroll', update, { passive: true });
    return () => host.removeEventListener('scroll', update);
  }, [sections]);

  const jump = (id) => {
    const card = body.current?.querySelector(`[data-settings-section="${id}"]`);
    if (!card) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    card.querySelector('button, input, select, [tabindex]')?.focus({ preventScroll: true });
    setCurrent(id);
    setFlash(id);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 900);
  };

  return (
    <div className="settings-sheet">
      <header className="settings-sheet__header">
        <span className="settings-sheet__mark" aria-hidden="true">
          <Icon type="settings" size={18} />
        </span>
        <h2 className="settings-sheet__title">{t('panel.settings')}</h2>
        <span className="settings-sheet__version">InkDesk {version}</span>
        <button
          type="button"
          className="settings-sheet__close"
          title={t('settings.close')}
          aria-label={t('settings.close')}
          onClick={onClose}
        >
          <Icon type="close" size={16} />
        </button>
      </header>
      <div className="settings-sheet__layout">
        <nav className="settings-sheet__nav" aria-label={t('settings.sections')}>
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className="settings-sheet__navitem"
              aria-current={current === section.id ? 'true' : undefined}
              onClick={() => jump(section.id)}
            >
              <Icon type={section.icon} size={16} />
              <span>{section.label}</span>
            </button>
          ))}
        </nav>
        <div className="settings-sheet__body" ref={body}>
          <div className="settings-sheet__columns">
            {sections.map((section) => (
              <section
                key={section.id}
                className={`settings-card ${flash === section.id ? 'is-flash' : ''}`}
                data-settings-section={section.id}
                aria-label={section.label}
              >
                {section.heading !== false && (
                  <h3 className="settings-card__title">
                    <Icon type={section.icon} size={16} />
                    {section.label}
                  </h3>
                )}
                {section.content}
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
