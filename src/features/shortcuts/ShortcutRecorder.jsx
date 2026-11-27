import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../shared/ui/Icon.jsx';
import { acceleratorFromEvent, acceleratorParts } from './keys.js';
import { t, useLanguage } from '../../shared/i18n/index.js';

const Keys = ({ accelerator }) =>
  acceleratorParts(accelerator).map((part, index) => (
    <React.Fragment key={index}>
      {index > 0 && <span className="shortcut-plus">+</span>}
      <kbd>{part}</kbd>
    </React.Fragment>
  ));
export { Keys };

// Small modal that records the next key combination the user presses.
// While open, the app's global hotkeys are released (desktop.captureShortcuts)
// so pressing e.g. F11 reaches this dialog instead of firing "show".
export default function ShortcutRecorder({
  desktop,
  title,
  current,
  defaultValue,
  onSave,
  onClose,
}) {
  useLanguage();
  const [value, setValue] = useState(''),
    [partial, setPartial] = useState([]),
    [error, setError] = useState(''),
    [saving, setSaving] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    window.__inkdeskRecordingShortcut = true;
    const capture = (on) => desktop?.captureShortcuts?.(on).catch(() => {});
    capture(true);
    const focus = () => capture(true);
    const down = (event) => {
      // Mouse use inside the dialog is normal; every key is a candidate shortcut.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      const result = acceleratorFromEvent(event);
      if (result.partial) {
        setPartial(result.partial);
        return;
      }
      setPartial([]);
      if (result.unsupported) {
        setError(t('recorder.unsupported', { key: result.unsupported }));
        return;
      }
      setError('');
      setValue(result.accelerator);
    };
    const up = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) setPartial([]);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('focus', focus);
    window.dispatchEvent(new Event('inkdesk:settings-popup'));
    dialog.current?.focus();
    return () => {
      window.__inkdeskRecordingShortcut = false;
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('focus', focus);
      capture(false);
      window.dispatchEvent(new Event('inkdesk:settings-popup'));
    };
  }, [desktop]);
  const save = async (accelerator) => {
    setSaving(true);
    setError('');
    try {
      await onSave(accelerator);
      onClose();
    } catch (failure) {
      // Electron prefixes IPC errors with the channel; show only the reason.
      setError(
        String(failure?.message || failure).replace(
          /^Error invoking remote method '[^']+': (Error: )?/,
          '',
        ),
      );
    } finally {
      setSaving(false);
    }
  };
  return createPortal(
    <div className="shortcut-recorder-backdrop">
      <section
        ref={dialog}
        tabIndex={-1}
        className="shortcut-recorder"
        role="dialog"
        aria-modal="true"
        aria-label={t('recorder.aria', { label: title })}
      >
        <header>
          <Icon type="keyboard" size={16} />
          <strong>{title}</strong>
          <button
            type="button"
            className="shortcut-recorder-close"
            aria-label={t('recorder.close')}
            onClick={onClose}
          >
            <Icon type="close" size={14} />
          </button>
        </header>
        <p>{t('recorder.prompt')}</p>
        <div
          className={`shortcut-capture ${value ? 'has-value' : ''} ${partial.length ? 'is-partial' : ''}`}
          role="textbox"
          aria-readonly="true"
          aria-label={t('recorder.field')}
          data-value={value}
        >
          {value ? (
            <Keys accelerator={value} />
          ) : partial.length ? (
            <>
              <Keys accelerator={partial.join('+')} />
              <span className="shortcut-plus">+ …</span>
            </>
          ) : (
            <span className="shortcut-waiting">{t('recorder.waiting')}</span>
          )}
        </div>
        <div className="shortcut-current">
          {t('recorder.current')} <Keys accelerator={current} />
        </div>
        {error && (
          <p className="shortcut-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button
            type="button"
            className="shortcut-secondary"
            disabled={saving || !defaultValue || defaultValue === current}
            onClick={() => save(defaultValue)}
            title={t('recorder.defaultTitle', { key: acceleratorParts(defaultValue).join(' + ') })}
          >
            {t('recorder.default')}
          </button>
          <span />
          <button type="button" className="shortcut-secondary" onClick={onClose}>
            {t('recorder.cancel')}
          </button>
          <button
            type="button"
            className="shortcut-primary"
            disabled={!value || saving}
            onClick={() => save(value)}
          >
            {t('recorder.ok')}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
