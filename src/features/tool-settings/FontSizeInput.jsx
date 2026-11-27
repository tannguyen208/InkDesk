import React, { useEffect, useRef, useState } from 'react';
import { t } from '../../shared/i18n/index.js';

export default function FontSizeInput({ value, onChange }) {
  const [draft, setDraft] = useState(value ?? '');
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value ?? '');
  }, [value]);
  return (
    <input
      id="font-size"
      type="number"
      min="8"
      max="96"
      step="1"
      value={draft}
      placeholder={t('fontSize.mixed')}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(event) => {
        setDraft(event.target.value);
        const number = event.target.valueAsNumber;
        if (Number.isFinite(number) && number >= 8 && number <= 96) onChange(number);
      }}
      onBlur={() => {
        focused.current = false;
        setDraft(value ?? '');
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
