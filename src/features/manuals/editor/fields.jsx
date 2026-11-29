import React, { useId, useState } from 'react';

// Labelled form controls for the properties panel. Each edit goes through
// `onChange`; callers pass a coalesce key so typing is one undo step.

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  jp = false,
  hint,
}) {
  const id = useId();
  return (
    <div className="mc-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        className={`mc-input${jp ? ' mc-jp' : ''}`}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="mc-field__hint">{hint}</span>}
    </div>
  );
}

export function TextArea({ label, value, onChange, rows = 4, jp = false, hint }) {
  const id = useId();
  return (
    <div className="mc-field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={rows}
        className={`mc-input mc-textarea${jp ? ' mc-jp' : ''}`}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="mc-field__hint">{hint}</span>}
    </div>
  );
}

export function SelectField({ label, value, onChange, options }) {
  const id = useId();
  return (
    <div className="mc-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="mc-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Section({ title, children }) {
  return (
    <section className="mc-propsection">
      {title && <h3 className="mc-eyebrow">{title}</h3>}
      {children}
    </section>
  );
}

/**
 * Numeric input. Commits while typing when the value is in range, and clamps
 * on blur, so intermediate keystrokes ("2" on the way to "20") are allowed.
 */
export function NumberField({ label, value, onChange, min, max, step = 1, suffix }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const inRange = (n) =>
    Number.isFinite(n) && (min === undefined || n >= min) && (max === undefined || n <= max);
  return (
    <div className="mc-field">
      <label htmlFor={id}>{label}</label>
      <div className="mc-inputwrap">
        <input
          id={id}
          type="number"
          className="mc-input"
          value={draft ?? value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            setDraft(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value !== '' && inRange(n)) onChange(n);
          }}
          onBlur={() => {
            if (draft === null) return;
            const n = Number(draft);
            setDraft(null);
            if (draft !== '' && Number.isFinite(n) && !inRange(n))
              onChange(Math.min(max ?? n, Math.max(min ?? n, n)));
          }}
        />
        {suffix && <span className="mc-inputwrap__suffix">{suffix}</span>}
      </div>
    </div>
  );
}
