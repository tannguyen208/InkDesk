import React, { useState } from 'react';
import ShortcutRecorder from '../shortcuts/ShortcutRecorder.jsx';
import { ShortcutRow } from '../shortcuts/ShortcutSettings.jsx';
import { formatAccelerator } from '../shortcuts/keys.js';
import { t, useLanguage } from '../../shared/i18n/index.js';

const LABEL_KEYS = {
  live: 'live.toggle',
  draw: 'live.draw',
  zoomIn: 'live.zoomIn',
  zoomOut: 'live.zoomOut',
};
const DEFAULTS = {
  live: 'CommandOrControl+4',
  draw: 'CommandOrControl+Shift+4',
  zoomIn: 'CommandOrControl+Alt+Up',
  zoomOut: 'CommandOrControl+Alt+Down',
};

// While Live Zoom is "coming soon" (snapshotOnly) these keys only drive snapshot
// zoom: `live` toggles 200% ↔ 100%, zoomIn/zoomOut step it; the Live-only
// draw ↔ interact key is hidden.
const SNAPSHOT_LABEL_KEYS = {
  live: 'zoomMode.toggleKey',
  zoomIn: 'live.zoomIn',
  zoomOut: 'live.zoomOut',
};

export default function LiveZoomShortcuts({ desktop, state, snapshotOnly = false }) {
  useLanguage();
  const [editing, setEditing] = useState(null),
    [notice, setNotice] = useState('');
  const config = state?.shortcuts;
  if (!config) return null;
  const labels = snapshotOnly ? SNAPSHOT_LABEL_KEYS : LABEL_KEYS;
  return (
    <div className="live-shortcuts">
      <h3 className="settings-heading">{t(snapshotOnly ? 'zoomMode.shortcuts' : 'live.title')}</h3>
      {state?.displays?.length > 1 && (
        <label>
          {t('live.display')}
          <select
            aria-label={t('live.display')}
            value={state.selectedDisplay ?? state.displays[0].id}
            onChange={async (event) => {
              try {
                await desktop.selectDisplay(event.target.value);
                setNotice(t('live.displayChanged'));
              } catch (error) {
                setNotice(error.message);
              }
            }}
          >
            {state.displays.map((display, index) => (
              <option key={display.id} value={display.id}>
                {display.label || t('live.displayN', { n: index + 1 })} ·{' '}
                {Math.round(display.scaleFactor * 100)}%
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="shortcut-list">
        {Object.entries(labels).map(([key, label]) => (
          <ShortcutRow
            key={key}
            label={t(label)}
            accelerator={config[key]}
            conflict={state?.conflicts?.includes(config[key])}
            onEdit={() => setEditing(key)}
          />
        ))}
      </div>
      {editing && (
        <ShortcutRecorder
          desktop={desktop}
          title={t(labels[editing])}
          current={config[editing]}
          defaultValue={DEFAULTS[editing]}
          onSave={async (accelerator) => {
            await desktop.setLiveShortcuts({ ...config, [editing]: accelerator });
            setNotice(t('live.saved'));
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {notice && <p role="status">{notice}</p>}
      {!!state?.conflicts?.length && (
        <p role="alert">
          {t('live.conflicts', {
            keys: state.conflicts.map((key) => formatAccelerator(key)).join(', '),
          })}
        </p>
      )}
    </div>
  );
}
