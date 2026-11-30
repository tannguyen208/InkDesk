import React, { useEffect, useId, useState } from 'react';
import { UNIT_DIGITS, fromMm, round, toMm } from '../model/units.js';

/**
 * Numeric input committed on Enter or blur (Escape restores). With `unit`,
 * `value` is in mm and the field shows and accepts the display unit.
 * Arrow keys step by `step` (Shift ×10).
 */
export function NumberField({
  label,
  value,
  onCommit,
  unit = null,
  suffix,
  min = -Infinity,
  max = Infinity,
  step = 1,
  digits,
  disabled = false,
  compact = false,
  title,
  allowEmpty = false,
}) {
  const id = useId();
  const places = digits ?? (unit ? UNIT_DIGITS[unit] : 2);
  const shown =
    value === null || value === undefined || Number.isNaN(value)
      ? ''
      : String(round(unit ? fromMm(value, unit) : value, places));
  const [text, setText] = useState(shown);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(shown);
  }, [shown, editing]);
  const commit = (raw = text) => {
    if (allowEmpty && String(raw).trim() === '') {
      if (shown !== '') onCommit(null);
      return;
    }
    const parsed = Number.parseFloat(String(raw).replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      setText(shown);
      return;
    }
    const clamped = Math.min(max, Math.max(min, unit ? toMm(parsed, unit) : parsed));
    if (unit ? Math.abs(clamped - value) > 1e-9 : clamped !== value) onCommit(clamped);
    else setText(shown);
  };
  return (
    <label
      className={`doc-field${compact ? ' doc-field--compact' : ''}`}
      htmlFor={id}
      title={title}
    >
      <span className="doc-field__label">{label}</span>
      <span className="doc-field__input">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          aria-label={label || undefined}
          value={text}
          disabled={disabled}
          onFocus={(e) => {
            setEditing(true);
            e.target.select();
          }}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            setEditing(false);
            commit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit();
              e.currentTarget.select();
            } else if (e.key === 'Escape') {
              setText(shown);
              e.currentTarget.blur();
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const current = Number.parseFloat(String(text).replace(',', '.')) || 0;
              const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
              const nextText = String(round(current + delta, places));
              setText(nextText);
              commit(nextText);
            }
          }}
        />
        {(suffix ?? unit) && <span className="doc-field__suffix">{suffix ?? unit}</span>}
      </span>
    </label>
  );
}

export function SelectField({ label, value, onChange, options, disabled }) {
  const id = useId();
  return (
    <label className="doc-field" htmlFor={id}>
      <span className="doc-field__label">{label}</span>
      <select
        id={id}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Toggle({ label, checked, onChange, disabled }) {
  return (
    <label className="doc-toggle">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export function ColorField({ label, value, onChange }) {
  const id = useId();
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
  return (
    <label className="doc-field" htmlFor={id}>
      <span className="doc-field__label">{label}</span>
      <span className="doc-field__color">
        <input id={id} type="color" value={hex} onChange={(e) => onChange(e.target.value)} />
        <code>{hex.toUpperCase()}</code>
      </span>
    </label>
  );
}

export function Section({ title, children, actions }) {
  return (
    <section className="doc-section">
      <header className="doc-section__head">
        <h3>{title}</h3>
        {actions}
      </header>
      <div className="doc-section__body">{children}</div>
    </section>
  );
}
