import React from 'react';
import {
  Options,
  Palette,
  NumericField,
  DimensionControl,
  Field,
} from './components/SettingsFields.jsx';
import ToolSettingsPanel from './ToolSettingsPanel.jsx';
import CompactOptions from '../../shared/ui/CompactOptions.jsx';
import SettingsIcon from '../../shared/ui/SettingsIcon.jsx';
import { actionLabel } from './settingsLabels.js';
import { resolveListingStyle } from '../listing/listing.js';
import { t, useLanguage } from '../../shared/i18n/index.js';
const STROKES = ['#1e1e1e', '#e03131', '#1971c2', '#2f9e44', '#f08c00'];
const BACKGROUNDS = ['transparent', '#e03131', '#a5d8ff', '#b2f2bb', '#ffec99'];
const Glyph = ({ path }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);
export default function ListingInspector({
  api,
  items,
  next,
  settings,
  sourceColor,
  onSettingsChange,
  onNotes,
  onExport,
  native = false,
  tool = 'listing',
  features = {},
  onLayer,
  extraControls,
}) {
  useLanguage();
  const style = native ? settings : resolveListingStyle(settings, sourceColor, next);
  const change = onSettingsChange;
  const show = (key) => !native || Boolean(features[key]);
  const layers = (key, shift) => {
    if (onLayer) {
      onLayer(key, shift);
      return;
    }
    if (!api) return;
    const editor =
      document.querySelector('.static-capture .excalidraw') ||
      document.querySelector('.canvas-host .excalidraw');
    if (!editor) return;
    editor.focus();
    // Dispatch on the editor itself: the capture editor listens only on its
    // own container (handleKeyboardGlobally=false), so a document event
    // would miss it. The desktop editor still receives it by bubbling.
    editor.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        code: key === '[' ? 'BracketLeft' : 'BracketRight',
        ctrlKey: true,
        shiftKey: shift,
        bubbles: true,
      }),
    );
  };
  const hasSelection = Boolean(
    api && Object.values(api.getAppState().selectedElementIds).some(Boolean),
  );
  return (
    <ToolSettingsPanel
      tool={tool}
      native={native}
      badge={native ? null : '#' + next}
      selected={hasSelection}
      footer={
        !native && (
          <div className="listing-inspector-footer">
            <button
              title={actionLabel('notes')}
              aria-label={actionLabel('notes')}
              onClick={onNotes}
            >
              <SettingsIcon name="notes" />
              <span>{items.length}</span>
            </button>
            <button
              title={actionLabel('export')}
              aria-label={actionLabel('export')}
              onClick={onExport}
              disabled={!api}
            >
              <SettingsIcon name="export" />
            </button>
          </div>
        )
      }
    >
      <div className="listing-inspector-fields">
        {show('strokeColor') && (
          <Field label={t('field.stroke')}>
            <Palette
              name={t('field.strokeColor')}
              colors={STROKES}
              value={style.strokeColor}
              onChange={(strokeColor) => change({ strokeColor })}
            />
          </Field>
        )}
        {show('backgroundColor') && (
          <Field label={t('field.background')}>
            <Palette
              name={t('field.backgroundColor')}
              colors={BACKGROUNDS}
              value={style.backgroundColor}
              onChange={(backgroundColor) =>
                change(
                  backgroundColor === 'transparent'
                    ? { fillStyle: 'none' }
                    : {
                        backgroundColor,
                        fillStyle: settings.fillStyle === 'none' ? 'solid' : settings.fillStyle,
                      },
                )
              }
            />
          </Field>
        )}
        {show('fill') && (
          <Field label={t('field.fill')}>
            <Options
              name={t('field.fillStyle')}
              value={settings.fillStyle}
              options={[
                {
                  value: 'hachure',
                  label: t('fill.hachure'),
                  icon: <span className="listing-fill-chip hatch" />,
                },
                {
                  value: 'cross-hatch',
                  label: t('fill.cross'),
                  icon: <span className="listing-fill-chip cross" />,
                },
                {
                  value: 'solid',
                  label: t('fill.solid'),
                  icon: <span className="listing-fill-chip solid" />,
                },
              ]}
              onChange={(fillStyle) => change({ fillStyle })}
            />
          </Field>
        )}
        {show('strokeWidth') && (
          <Field label={t('field.strokeWidth')}>
            <Options
              name={t('field.strokeWidth')}
              value={settings.strokeWidth}
              primaryCount={4}
              options={[1, 2, 4, 6].map((value) => ({
                value,
                label: t('width.px', { n: value }),
                icon: (
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M5 12h14"
                      stroke="currentColor"
                      strokeWidth={value}
                      strokeLinecap="round"
                    />
                  </svg>
                ),
              }))}
              onChange={(strokeWidth) => change({ strokeWidth })}
            />
          </Field>
        )}
        {show('strokeStyle') && (
          <Field label={t('field.strokeStyle')}>
            <Options
              name={t('field.strokeStyle')}
              value={settings.strokeStyle}
              options={[
                { value: 'solid', label: t('style.solid'), icon: <Glyph path="M4 12h16" /> },
                {
                  value: 'dashed',
                  label: t('style.dashed'),
                  icon: (
                    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M4 12h16"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeDasharray="3 3"
                      />
                    </svg>
                  ),
                },
                {
                  value: 'dotted',
                  label: t('style.dotted'),
                  icon: (
                    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M4 12h16"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeDasharray="1 3"
                        strokeLinecap="round"
                      />
                    </svg>
                  ),
                },
              ]}
              onChange={(strokeStyle) => change({ strokeStyle })}
            />
          </Field>
        )}
        {show('sloppiness') && (
          <Field label={t('field.sloppiness')}>
            <Options
              name={t('field.sloppiness')}
              value={settings.roughness}
              options={[
                { value: 0, label: t('rough.smooth'), icon: <Glyph path="m3 15 7-5v4l10-5" /> },
                {
                  value: 1,
                  label: t('rough.hand'),
                  icon: <Glyph path="M3 15q4-9 7-3t5-1l5-2" />,
                },
                {
                  value: 2,
                  label: t('rough.sketch'),
                  icon: <Glyph path="m3 16 6-7-3 7 9-8-3 8 8-6" />,
                },
              ]}
              onChange={(roughness) => change({ roughness })}
            />
          </Field>
        )}
        {show('text') && (
          <Field label={t('field.fontFamily')}>
            <Options
              name={t('field.fontFamily')}
              value={settings.fontFamily}
              options={[
                { value: 5, label: t('font.hand'), text: '✎' },
                { value: 2, label: t('font.sans'), text: 'A' },
                { value: 3, label: t('font.mono'), text: '‹/›' },
                { value: 6, label: t('font.rounded'), text: 'ᴀ' },
              ]}
              onChange={(fontFamily) => change({ fontFamily })}
            />
          </Field>
        )}
        {show('text') && (
          <Field label={t('field.fontSize')}>
            <Options
              name={t('field.fontSize')}
              value={settings.fontSize}
              options={[
                { value: 14, label: t('size.s'), text: 'S' },
                { value: 20, label: t('size.m'), text: 'M' },
                { value: 28, label: t('size.l'), text: 'L' },
                { value: 36, label: t('size.xl'), text: 'XL' },
              ]}
              onChange={(fontSize) => change({ fontSize })}
            />
          </Field>
        )}
        {!native && (
          <div className="listing-dimension-ranges">
            <DimensionControl
              label={t('field.width')}
              name={t('field.width')}
              value={settings.width}
              onChange={(width) => change({ width })}
            />
            <DimensionControl
              label={t('field.height')}
              name={t('field.height')}
              value={settings.height}
              onChange={(height) => change({ height })}
            />
          </div>
        )}
        {show('text') && (
          <div className="listing-inspector-sizes listing-single-size">
            <NumericField
              label={t('field.fontSize')}
              name={t('fontSize.custom')}
              value={settings.fontSize}
              min={native ? 1 : 10}
              max={native ? 2000 : 48}
              onChange={(fontSize) => change({ fontSize })}
            />
            <span className="listing-size-hint">{t('listing.numberFits')}</span>
          </div>
        )}
        {show('textAlign') && (
          <Field label={t('field.textAlign')}>
            <Options
              name={t('align.horizontal')}
              value={settings.textAlign}
              options={[
                {
                  value: 'left',
                  label: t('align.left'),
                  icon: <Glyph path="M4 6h16M4 10h10M4 14h16M4 18h10" />,
                },
                {
                  value: 'center',
                  label: t('align.center'),
                  icon: <Glyph path="M4 6h16M7 10h10M4 14h16M7 18h10" />,
                },
                {
                  value: 'right',
                  label: t('align.right'),
                  icon: <Glyph path="M4 6h16M10 10h10M4 14h16M10 18h10" />,
                },
              ]}
              onChange={(textAlign) => change({ textAlign })}
            />
            <Options
              name={t('align.vertical')}
              value={settings.verticalAlign}
              options={[
                {
                  value: 'top',
                  label: t('align.top'),
                  icon: <Glyph path="M4 4h16M8 8h8v10H8z" />,
                },
                {
                  value: 'middle',
                  label: t('align.middle'),
                  icon: <Glyph path="M4 12h3m10 0h3M8 7h8v10H8z" />,
                },
                {
                  value: 'bottom',
                  label: t('align.bottom'),
                  icon: <Glyph path="M4 20h16M8 6h8v10H8z" />,
                },
              ]}
              onChange={(verticalAlign) => change({ verticalAlign })}
            />
          </Field>
        )}
        {!native && (
          <div className="listing-inspector-weight">
            {t('listing.fontWeight')} <span>{t('listing.bold')}</span>
          </div>
        )}
        {extraControls}
        {show('opacity') && (
          <Field label={t('field.opacity')}>
            <input
              className="listing-opacity"
              type="range"
              aria-label={t('field.opacity')}
              min="0"
              max="100"
              value={settings.opacity}
              onChange={(e) => change({ opacity: Number(e.target.value) })}
            />
            <div className="listing-opacity-labels">
              <span>0</span>
              <span>{settings.opacity}</span>
            </div>
          </Field>
        )}
        {show('layers') && (
          <Field label={t('field.layers')}>
            <CompactOptions
              name={t('field.layers')}
              options={[
                {
                  value: 'backward',
                  label: t('layer.backward'),
                  key: '[',
                  shift: false,
                  path: 'M12 4v16m-5-5 5 5 5-5',
                },
                {
                  value: 'forward',
                  label: t('layer.forward'),
                  key: ']',
                  shift: false,
                  path: 'M12 20V4m-5 5 5-5 5 5',
                },
                {
                  value: 'front',
                  label: t('layer.front'),
                  key: ']',
                  shift: true,
                  path: 'M12 21V8m-5 5 5-5 5 5M4 3h16',
                },
                {
                  value: 'back',
                  label: t('layer.back'),
                  key: '[',
                  shift: true,
                  path: 'M12 3v13m-5-5 5 5 5-5M4 21h16',
                },
              ].map((item) => ({
                ...item,
                disabled: !hasSelection,
                icon: <Glyph path={item.path} />,
              }))}
              onChange={(value) => {
                const item = {
                  backward: ['[', false],
                  forward: [']', false],
                  front: [']', true],
                  back: ['[', true],
                }[value];
                layers(...item);
              }}
            />
          </Field>
        )}
      </div>
    </ToolSettingsPanel>
  );
}
