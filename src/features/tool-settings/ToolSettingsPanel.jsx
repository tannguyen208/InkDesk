import React from 'react';
import { toolTitle } from './settingsLabels.js';
import Icon, { iconPaths } from '../../shared/ui/Icon.jsx';
import { t, useLanguage } from '../../shared/i18n/index.js';

export default function ToolSettingsPanel({
  tool = 'selection',
  native = false,
  badge,
  selected = false,
  children,
  footer,
}) {
  useLanguage();
  const title = toolTitle(tool);
  return (
    <section
      className={`tool-settings-panel ${native ? 'native-tool-settings' : 'listing-inspector'}`}
      aria-label={t('tools.panelAria', { tool: title })}
      data-viewport-ui="side"
      data-viewport-ui-name="stylesPanel"
    >
      <header className="tool-settings-header">
        <span className="tool-settings-symbol" aria-hidden="true">
          {/* The active tool's own glyph; generic sliders for anything else. */}
          <Icon type={iconPaths[tool] ? tool : 'sliders'} size={18} />
        </span>
        <div>
          <small title={t('tools.header')}>{t('tools.header')}</small>
          <strong title={title}>{title}</strong>
        </div>
        {badge && (
          <span className="tool-settings-badge" title={badge}>
            {badge}
          </span>
        )}
      </header>
      <div className="tool-settings-content">{children}</div>
      <footer className="tool-settings-footer">
        {footer}
        <p>
          <span aria-hidden="true">●</span>{' '}
          {selected ? t('tools.editingSelection') : t('tools.sizePerStroke')}
        </p>
      </footer>
    </section>
  );
}

// The SDK adapter renders its own action controls inside this same component.
// No React DOM is moved and native actions/history remain intact.
window.__INKDESK_TOOL_SETTINGS_PANEL = ToolSettingsPanel;
