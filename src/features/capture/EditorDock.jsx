// The floating editor dock (same markup, classes, icons and shortcuts as the
// main UI dock): title, zoom controls, host-specific header actions, the
// drawing tools with Listing, more tools, pan, undo / redo. Shared by Static
// Capture and the Document Builder so both editors have one toolbar.
import React, { useState } from 'react';
import { t, useLanguage } from '../../shared/i18n/index.js';
import Icon from '../../shared/ui/Icon.jsx';
import { tools, extraTools, accentStyle } from '../toolbar/toolbarConfig.js';

export default function EditorDock({
  title,
  modeLabel,
  ready = true,
  zoomLevel = 1,
  onZoomOut,
  onZoomReset,
  onZoomIn,
  onFit,
  fitDisabled = false,
  headerActions = null,
  activeTool,
  pan = false,
  listingActive = false,
  toolsLocked = false,
  onSelectTool,
  onListing,
  onPan,
  onUndo,
  onRedo,
  className = '',
}) {
  useLanguage();
  const [moreTools, setMoreTools] = useState(false);
  const select = (type) => {
    setMoreTools(false);
    onSelectTool(type);
  };
  return (
    <div className={`dock-position capture-dock-position ${className}`}>
      <nav className="floating-dock capture-dock" aria-label={title}>
        <div className="dock-header">
          <div className="drag-handle capture-dock-title">
            <span className="logo">
              <Icon type="image" />
            </span>
            <strong>InkDesk</strong>
            <span className="live-dot" />
            <span className="mode-label">{modeLabel}</span>
          </div>
          <div className="header-actions">
            <button
              className="icon-button"
              title={t('zoom.out')}
              aria-label={t('zoom.out')}
              onClick={onZoomOut}
            >
              <Icon type="minus" />
            </button>
            <button
              className="capture-zoom-level"
              title="100%"
              aria-label={t('zoom.level')}
              onClick={onZoomReset}
            >
              {Math.round(zoomLevel * 100)}%
            </button>
            <button
              className="icon-button"
              title={t('zoom.in')}
              aria-label={t('zoom.in')}
              onClick={onZoomIn}
            >
              <Icon type="plus" />
            </button>
            <button
              className="icon-button"
              title={t('capture.fit')}
              aria-label={t('capture.fit')}
              disabled={fitDisabled}
              onClick={onFit}
            >
              <Icon type="fit" />
            </button>
            {headerActions && <span className="separator" />}
            {headerActions}
          </div>
        </div>
        <div className="tool-row">
          <div className="drawing-tools">
            {tools.map(([type, key]) => {
              const label = t('tool.' + type);
              const on = !pan && !toolsLocked && !listingActive && activeTool === type;
              return (
                <React.Fragment key={type}>
                  {type === 'eraser' && onListing && (
                    <button
                      className={`tool-button has-shortcut listing-tool ${listingActive ? 'active' : ''}`}
                      style={accentStyle('listing')}
                      title={t('tool.listing') + ' · N / Shift+L'}
                      aria-label={t('tool.listing')}
                      aria-pressed={listingActive}
                      disabled={!ready}
                      onClick={onListing}
                    >
                      <Icon type="listing" />
                      <kbd className="tool-shortcut" aria-hidden="true">
                        ⇧ L
                      </kbd>
                    </button>
                  )}
                  <button
                    className={`tool-button has-shortcut ${on ? 'active' : ''}`}
                    style={accentStyle(type)}
                    title={`${label} · ${key}`}
                    aria-label={label}
                    aria-pressed={on}
                    disabled={!ready}
                    onClick={() => select(type)}
                  >
                    <Icon type={type === 'freedraw' ? 'pen' : type} />
                    <kbd className="tool-shortcut" aria-hidden="true">
                      {key}
                    </kbd>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
          <button
            className={`tool-button more-tools ${moreTools ? 'active' : ''}`}
            title={t('dock.moreTools')}
            aria-label={t('dock.moreTools')}
            aria-expanded={moreTools}
            onClick={() => setMoreTools((value) => !value)}
          >
            <Icon type="moreVertical" />
          </button>
          <span className="separator" aria-hidden="true" />
          <button
            className={`tool-button ${pan ? 'active' : ''}`}
            title={t('capture.pan') + ' · Space'}
            aria-label={t('capture.pan')}
            aria-pressed={pan}
            onClick={onPan}
          >
            <Icon type="pan" />
          </button>
          <span className="separator" />
          <button
            className="icon-button history-button"
            title={t('dock.undo') + ' · Ctrl+Z'}
            aria-label={t('dock.undo')}
            onClick={onUndo}
          >
            <Icon type="undo" />
          </button>
          <button
            className="icon-button history-button"
            title={t('dock.redo') + ' · Ctrl+Shift+Z'}
            aria-label={t('dock.redo')}
            onClick={onRedo}
          >
            <Icon type="redo" />
          </button>
        </div>
      </nav>
      {moreTools && (
        <section
          className="floating-panel panel-tools capture-more-tools"
          aria-label={t('panel.moreTools')}
        >
          <div className="panel-title">{t('panel.moreTools').toUpperCase()}</div>
          <div className="menu-grid extra-tools">
            {extraTools.map(([type, key]) => (
              <button
                key={type}
                className={activeTool === type && !pan ? 'active' : ''}
                style={accentStyle(type)}
                aria-label={t('tool.' + type)}
                aria-pressed={activeTool === type && !pan}
                title={t('tool.' + type) + ' · ' + key}
                onClick={() => select(type)}
              >
                <Icon type={type} />
                <span>{t('tool.' + type)}</span>
                <kbd>{key}</kbd>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
