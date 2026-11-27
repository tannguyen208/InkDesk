import React, { useEffect, useRef, useState } from 'react';
import CompactOptions from '../../../shared/ui/CompactOptions.jsx';
import { t } from '../../../shared/i18n/index.js';
export function Options(props) {
  return <CompactOptions {...props} />;
}
export function Palette({ name, colors, value, onChange }) {
  const pickerValue = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
  return (
    <CompactOptions
      name={name}
      value={value}
      onChange={onChange}
      className="settings-color-options"
      options={colors.map((color) => ({
        value: color,
        label: color === 'transparent' ? t('color.transparent') : color,
        className: color === 'transparent' ? 'is-transparent' : '',
        style: { backgroundColor: color === 'transparent' ? undefined : color },
      }))}
      extra={
        <label className="settings-custom-color">
          {t('color.custom')}
          <input
            type="color"
            aria-label={t('color.customAria', { name })}
            value={pickerValue}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
      }
    />
  );
}
export function NumericField({ label, name, value, min, max, onChange }) {
  const [draft, setDraft] = useState(String(value)),
    focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(String(value));
  }, [value]);
  const commit = () => {
    focused.current = false;
    const n = draft.trim() === '' ? value : Number(draft);
    const next = Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : value;
    setDraft(String(next));
    onChange(next);
  };
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        aria-label={name}
        min={min}
        max={max}
        value={draft}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}
export function DimensionControl({ label, name, value, onChange }) {
  return (
    <div className="listing-dimension-control">
      <span>
        {label}
        <small>px</small>
      </span>
      <div>
        <input
          type="range"
          aria-label={t('field.adjust', { name: name.toLowerCase() })}
          min="4"
          max="320"
          step="1"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <NumericField label="" name={name} value={value} min={4} max={320} onChange={onChange} />
      </div>
    </div>
  );
}
export const Field = ({ label, children }) => (
  <fieldset>
    <legend>{label}</legend>
    {children}
  </fieldset>
);
