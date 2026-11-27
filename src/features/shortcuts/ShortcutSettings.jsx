import React, { useEffect, useState } from 'react';
import Icon from '../../shared/ui/Icon.jsx';
import ShortcutRecorder, { Keys } from './ShortcutRecorder.jsx';
import { normalizeAccelerator } from './keys.js';
import { t, useLanguage } from '../../shared/i18n/index.js';

const ORDER = ['show', 'hide', 'restore', 'clearAll', 'drawToggle', 'drawOn'];

// One row per configurable shortcut: label, current keys and a "change" button.
export function ShortcutRow({ label, accelerator, conflict, onEdit }) {
  return (
    <div className={`shortcut-row ${conflict ? 'has-conflict' : ''}`}>
      <span className="shortcut-row-label">{label}</span>
      <span className="shortcut-row-keys">
        <Keys accelerator={accelerator} />
      </span>
      <button
        type="button"
        className="shortcut-edit"
        aria-label={t('shortcut.edit', { label })}
        title={conflict ? t('shortcut.conflictTitle') : t('shortcut.editTitle')}
        onClick={onEdit}
      >
        <Icon type="settings" size={14} />
      </button>
    </div>
  );
}

// Global InkDesk shortcuts (main process), editable by pressing the new keys.
export default function ShortcutSettings({ desktop }) {
  useLanguage();
  const [state, setState] = useState(null),
    [editing, setEditing] = useState(null);
  useEffect(() => {
    if (!desktop?.getShortcuts) return;
    let alive = true;
    desktop
      .getShortcuts()
      .then((value) => alive && setState(value))
      .catch(() => {});
    const off = desktop.onShortcuts?.((value) => setState(value));
    return () => {
      alive = false;
      off?.();
    };
  }, [desktop]);
  if (!state) return null;
  const conflicts = new Set(state.conflicts.map(normalizeAccelerator));
  return (
    <div className="shortcut-list" aria-label={t('shortcut.list')}>
      {ORDER.filter((action) => action in state.config).map((action) => (
        <ShortcutRow
          key={action}
          label={t('shortcut.' + action)}
          accelerator={state.config[action]}
          conflict={conflicts.has(normalizeAccelerator(state.config[action]))}
          onEdit={() => setEditing(action)}
        />
      ))}
      {editing && (
        <ShortcutRecorder
          desktop={desktop}
          title={t('shortcut.' + editing)}
          current={state.config[editing]}
          defaultValue={state.defaults[editing]}
          onSave={async (accelerator) => setState(await desktop.setShortcut(editing, accelerator))}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
