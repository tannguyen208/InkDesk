import React, { useEffect, useRef, useState } from 'react';
import Icon from '../../shared/ui/Icon.jsx';
import { t } from '../../shared/i18n/index.js';

// Settings as a near full-screen sheet (DESIGN.md, warm-dark material): a
// header with the title, version and close button; a sidebar of sections on
// the left; only the chosen section on the right (vertical tabs). App
// positions the sheet (below the dock, right of the tool inspector when shown).
//
// sections: [{ id, icon, label, content, heading = true }]
// heading: false when the content already starts with its own heading (it is
// hidden, the panel title replaces it).
const STORAGE_KEY = 'inkdesk.settingsSection';
const readSaved = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

export default function SettingsSheet({ sections, version, onClose }) {
  const tabs = useRef(null);
  const [current, setCurrent] = useState(() => {
    const saved = readSaved();
    return sections.some((section) => section.id === saved) ? saved : sections[0]?.id;
  });
  const section = sections.find((item) => item.id === current) || sections[0];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, current);
    } catch {}
  }, [current]);

  // Focus starts on the selected tab so the keyboard can move right away.
  useEffect(() => {
    tabs.current?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
  }, []);

  const choose = (id, focus = false) => {
    setCurrent(id);
    if (focus)
      requestAnimationFrame(() =>
        tabs.current?.querySelector(`[data-section="${id}"]`)?.focus({ preventScroll: true }),
      );
  };
  // Up/Down (and Home/End) move between sections, as in a vertical tab list.
  const onTabKey = (event) => {
    const index = sections.findIndex((item) => item.id === current);
    const next = {
      ArrowDown: index + 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: sections.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    choose(sections[(next + sections.length) % sections.length].id, true);
  };

  const panelId = 'settings-panel-' + section.id;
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
        <div
          className="settings-sheet__nav"
          role="tablist"
          aria-orientation="vertical"
          aria-label={t('settings.sections')}
          ref={tabs}
          onKeyDown={onTabKey}
        >
          {sections.map((item) => {
            const selected = item.id === section.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={'settings-tab-' + item.id}
                data-section={item.id}
                className="settings-sheet__navitem"
                aria-selected={selected}
                aria-controls={selected ? panelId : undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => choose(item.id)}
              >
                <Icon type={item.icon} size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <div
          key={section.id}
          className="settings-sheet__body"
          role="tabpanel"
          id={panelId}
          aria-labelledby={'settings-tab-' + section.id}
          tabIndex={0}
        >
          <div className="settings-panel">
            <h3 className="settings-panel__title">
              <span className="settings-panel__icon" aria-hidden="true">
                <Icon type={section.icon} size={18} />
              </span>
              {section.label}
            </h3>
            <div
              className={`settings-panel__content ${section.heading === false ? 'has-own-heading' : ''}`}
              data-empty={t('settings.empty')}
            >
              {section.content}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
