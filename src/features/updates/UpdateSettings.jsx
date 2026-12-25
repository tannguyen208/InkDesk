import React, { useEffect, useState } from 'react';
import Icon from '../../shared/ui/Icon.jsx';
import { t, useLanguage } from '../../shared/i18n/index.js';

const MODES = [
  ['manual', 'download'],
  ['startup', 'redo'],
];

// Settings → Updates. The flow itself (dialogs, download, install) lives in
// the main process (electron/updater.cjs); this only picks the mode and
// starts a check. Hidden outside the desktop app (dev:web).
export default function UpdateSettings({ desktop }) {
  useLanguage();
  const [state, setState] = useState(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!desktop?.getUpdateState) return;
    let alive = true;
    desktop
      .getUpdateState()
      .then((value) => alive && setState(value))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [desktop]);
  if (!desktop?.getUpdateState || !state) return null;

  const chooseMode = (mode) => {
    if (mode === state.mode) return;
    setState({ ...state, mode });
    desktop
      .setUpdateMode(mode)
      .then(setState)
      .catch(() => desktop.getUpdateState().then(setState));
  };
  const checkNow = async () => {
    setBusy(true);
    try {
      await desktop.checkForUpdates();
      setState(await desktop.getUpdateState());
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h3 className="settings-heading">{t('updates.title')}</h3>
      <div
        className="zoom-mode-switch update-mode-switch"
        role="radiogroup"
        aria-label={t('updates.title')}
      >
        {MODES.map(([mode, icon]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            className="setting-switch"
            data-testid={`update-mode-${mode}`}
            aria-checked={state.mode === mode}
            onClick={() => chooseMode(mode)}
          >
            <Icon type={icon} size={18} />
            <span className="setting-switch-text">
              <strong>{t(`updates.${mode}`)}</strong>
              <small>{t(`updates.${mode}Hint`)}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="update-check-row">
        <span>
          {t('updates.current', { version: state.current })}
          {!state.supported && <small>{t('updates.unsupportedHint')}</small>}
        </span>
        <button
          type="button"
          className="update-check-button"
          data-testid="update-check-now"
          disabled={busy}
          onClick={checkNow}
        >
          {busy ? t('updates.checking') : t('updates.checkNow')}
        </button>
      </div>
    </>
  );
}
