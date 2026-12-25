import React from 'react';
import { DOCK_VIEWS } from './dockView.js';

// InkDesk rows in the main canvas's right-click menu (SDK hook:
// scripts/context-menu.mjs). From the bottom up: Quit (red), Check for updates
// (desktop app only), Settings, Manuals
// (opens the Manual CMS window), then
// "Toolbar" with one icon per view (Full / Mini / Custom) on its right.
// The SDK's own grid toggle is dropped: Grid lines live in Settings.
const SEPARATOR = 'separator';

const VIEW_ICONS = {
  full: (
    <>
      <rect x="2.5" y="8.5" width="19" height="7" rx="1.5" />
      <path d="M6 12h.01M9.5 12h.01M13 12h.01M16.5 12h.01" />
    </>
  ),
  mini: (
    <>
      <rect x="2.5" y="3.5" width="19" height="17" rx="2" strokeDasharray="2 2.5" />
      <rect x="14.5" y="5.5" width="5" height="5" rx="1" fill="currentColor" />
    </>
  ),
  custom: (
    <>
      <rect x="2.5" y="8.5" width="8" height="7" rx="1.5" />
      <rect x="13.5" y="8.5" width="8" height="7" rx="1.5" />
    </>
  ),
};

function ViewIcon({ view }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {VIEW_ICONS[view]}
    </svg>
  );
}

const isMainCanvasMenu = (items, app) =>
  Boolean(app?.excalidrawContainerRef?.current?.closest?.('.canvas-host')) &&
  items.some((item) => item?.name === 'selectAll') &&
  !items.some((item) => item?.name === 'cut');

// ctx() returns the current { t, view, chooseView, openSettings, quit, onOpen }.
export function buildDockContextItems(items, app, ctx) {
  if (!Array.isArray(items) || !isMainCanvasMenu(items, app)) return items;
  const { t, view, chooseView, openSettings, openManuals, checkForUpdates, quit, onOpen } = ctx();
  onOpen?.();
  const action = (name, label, run, className = '') => ({
    name,
    inkdeskRender: ({ key, onClose }) => (
      <li key={key} data-testid={name} onClick={() => onClose(run)}>
        <button type="button" className={`context-menu-item ${className}`}>
          <div className="context-menu-item__label">{label}</div>
          <kbd className="context-menu-item__shortcut" />
        </button>
      </li>
    ),
  });
  const toolbar = {
    name: 'inkdeskToolbar',
    inkdeskRender: ({ key, onClose }) => (
      <li key={key} data-testid="inkdeskToolbar">
        <div className="context-menu-item inkdesk-context-toolbar">
          <div className="context-menu-item__label">{t('dockView.title')}</div>
          <span
            className="inkdesk-context-views"
            role="radiogroup"
            aria-label={t('dockView.title')}
          >
            {DOCK_VIEWS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={view === option}
                title={t('dockView.' + option)}
                aria-label={t('dockView.' + option)}
                onClick={() => onClose(() => chooseView(option))}
              >
                <ViewIcon view={option} />
              </button>
            ))}
          </span>
        </div>
      </li>
    ),
  };
  return [
    ...items.filter((item) => item?.name !== 'gridMode'),
    SEPARATOR,
    toolbar,
    ...(openManuals ? [action('inkdeskManuals', t('dock.manuals'), openManuals)] : []),
    action('inkdeskSettings', t('dock.settings'), openSettings),
    ...(checkForUpdates ? [action('inkdeskUpdate', t('dock.checkUpdates'), checkForUpdates)] : []),
    SEPARATOR,
    action('inkdeskQuit', t('dock.quit'), quit, 'dangerous'),
  ];
}

export function installDockContextMenu(ctx) {
  window.__INKDESK_CONTEXT_MENU = (items, app) => buildDockContextItems(items, app, ctx);
  return () => {
    delete window.__INKDESK_CONTEXT_MENU;
  };
}
