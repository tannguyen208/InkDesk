import React from 'react';
import Icon from '../../shared/ui/Icon.jsx';
import { t, useLanguage } from '../../shared/i18n/index.js';

// Snipping Tool order: Rectangle, Window, Full screen, Freeform; InkDesk adds
// a fixed width × height frame at the end.
export const SHOT_MODES = ['rect', 'window', 'full', 'lasso', 'fixed'];
const MODE_ICONS = {
  rect: 'snipRect',
  window: 'snipWindow',
  full: 'snipFull',
  lasso: 'snipLasso',
  fixed: 'snipFixed',
};
const PRESETS = [
  [640, 480],
  [800, 600],
  [1280, 720],
  [1920, 1080],
];
const STORAGE_KEY = 'inkdesk.screenshot';
export const MIN_SHOT = 12;

// Last used mode and fixed size; rectangle by default. The old "free" mode
// was a rectangle drag.
export function readShotSettings() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const mode = value?.mode === 'free' ? 'rect' : value?.mode;
    if (SHOT_MODES.includes(mode))
      return {
        mode,
        width: Math.max(MIN_SHOT, Math.round(Number(value.width)) || 800),
        height: Math.max(MIN_SHOT, Math.round(Number(value.height)) || 600),
      };
  } catch {}
  return { mode: 'rect', width: 800, height: 600 };
}
export function writeShotSettings(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {}
}

function SizeInput({ label, value, max, onChange }) {
  return (
    <label className="shot-size-input" title={label}>
      <input
        type="number"
        inputMode="numeric"
        min={MIN_SHOT}
        max={max}
        value={value}
        aria-label={label}
        onChange={(event) => {
          const next = Math.round(Number(event.target.value));
          if (Number.isFinite(next) && next > 0) onChange(Math.min(max, next));
        }}
        onBlur={(event) => {
          const next = Math.round(Number(event.target.value));
          onChange(Math.max(MIN_SHOT, Math.min(max, Number.isFinite(next) ? next : MIN_SHOT)));
        }}
      />
    </label>
  );
}

// Compact bar at the top centre of the frozen screen, like the Snipping Tool
// overlay. Picking "Full screen" snips immediately. Pointer events stay inside
// the bar so they never start a selection underneath.
export default function ScreenshotPanel({
  settings,
  onChange,
  onCapture,
  onCancel,
  hideKey,
  windowsAvailable = true,
}) {
  useLanguage();
  const { mode, width, height } = settings;
  const stop = (event) => event.stopPropagation();
  return (
    <section
      className="screenshot-panel snip-bar"
      aria-label={t('shot.title')}
      onPointerDown={stop}
      onPointerMove={stop}
      onPointerUp={stop}
    >
      <div className="shot-modes" role="radiogroup" aria-label={t('shot.modes')}>
        {SHOT_MODES.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            aria-label={t('shot.' + value)}
            title={t('shot.' + value) + ' — ' + t('shot.' + value + 'Hint')}
            disabled={value === 'window' && !windowsAvailable}
            onClick={() => {
              onChange({ ...settings, mode: value });
              if (value === 'full') onCapture();
            }}
          >
            <Icon type={MODE_ICONS[value]} size={18} />
          </button>
        ))}
      </div>
      {mode === 'fixed' && (
        <div className="shot-size">
          <SizeInput
            label={t('shot.width')}
            value={width}
            max={innerWidth}
            onChange={(value) => onChange({ ...settings, width: value })}
          />
          <span className="shot-times">×</span>
          <SizeInput
            label={t('shot.height')}
            value={height}
            max={innerHeight}
            onChange={(value) => onChange({ ...settings, height: value })}
          />
          <select
            className="shot-presets"
            aria-label={t('shot.presets')}
            value={
              PRESETS.some(([w, h]) => w === width && h === height) ? width + 'x' + height : ''
            }
            onChange={(event) => {
              const [w, h] = event.target.value.split('x').map(Number);
              if (w && h) onChange({ ...settings, width: w, height: h });
            }}
          >
            <option value="">{t('shot.presets')}</option>
            {PRESETS.filter(([w, h]) => w <= innerWidth && h <= innerHeight).map(([w, h]) => (
              <option key={w + 'x' + h} value={w + 'x' + h}>
                {w}×{h}
              </option>
            ))}
          </select>
        </div>
      )}
      <span className="snip-divider" aria-hidden="true" />
      <button
        type="button"
        className="shot-close"
        aria-label={t('shot.cancel')}
        title={t('shot.cancel') + ' (' + hideKey + ')'}
        onClick={onCancel}
      >
        <Icon type="close" size={16} />
      </button>
    </section>
  );
}
