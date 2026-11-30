import React from 'react';
import { useDt } from '../i18n.js';
import { PAPER_NAMES, ORIENTATIONS } from '../model/units.js';
import { NumberField, SelectField, Toggle, ColorField, Section } from './fields.jsx';

/** Page settings of the active page. Every change is one undo step. */
export default function PageSettings({ page, unit, onChange }) {
  const dt = useDt();
  if (!page) return <p className="doc-muted doc-pad">{dt('page.none')}</p>;
  const margin = (side) => (value) => onChange({ margin: { ...page.margin, [side]: value } });
  return (
    <>
      <Section title={dt('tab.page')}>
        <label className="doc-field">
          <span className="doc-field__label">{dt('page.name')}</span>
          <input
            key={page.id + page.name}
            type="text"
            defaultValue={page.name}
            onBlur={(e) => e.target.value !== page.name && onChange({ name: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </label>
        <SelectField
          label={dt('page.size')}
          value={page.paperSize}
          onChange={(paperSize) => paperSize !== 'custom' && onChange({ paperSize })}
          options={PAPER_NAMES.map((n) => [n, n === 'custom' ? dt('paper.custom') : n])}
        />
        <div className="doc-segmented" role="radiogroup" aria-label={dt('toolbar.orientation')}>
          {ORIENTATIONS.map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={page.orientation === o}
              className={page.orientation === o ? 'is-on' : ''}
              onClick={() => page.orientation !== o && onChange({ orientation: o })}
            >
              {dt('orientation.' + o)}
            </button>
          ))}
        </div>
        <div className="doc-row2">
          <NumberField
            label={dt('page.width')}
            value={page.widthMm}
            unit={unit}
            min={1}
            max={5000}
            onCommit={(widthMm) => onChange({ widthMm })}
          />
          <NumberField
            label={dt('page.height')}
            value={page.heightMm}
            unit={unit}
            min={1}
            max={5000}
            onCommit={(heightMm) => onChange({ heightMm })}
          />
        </div>
        <ColorField
          label={dt('page.background')}
          value={page.background}
          onChange={(background) => onChange({ background })}
        />
        <Toggle
          label={dt('page.locked')}
          checked={page.locked}
          onChange={(locked) => onChange({ locked })}
        />
      </Section>
      <Section title={dt('page.margins')}>
        <div className="doc-row2">
          <NumberField
            label={dt('page.top')}
            value={page.margin.top}
            unit={unit}
            min={0}
            onCommit={margin('top')}
          />
          <NumberField
            label={dt('page.bottom')}
            value={page.margin.bottom}
            unit={unit}
            min={0}
            onCommit={margin('bottom')}
          />
          <NumberField
            label={dt('page.left')}
            value={page.margin.left}
            unit={unit}
            min={0}
            onCommit={margin('left')}
          />
          <NumberField
            label={dt('page.right')}
            value={page.margin.right}
            unit={unit}
            min={0}
            onCommit={margin('right')}
          />
        </div>
        <div className="doc-row2">
          <NumberField
            label={dt('page.bleed')}
            value={page.bleed}
            unit={unit}
            min={0}
            onCommit={(bleed) => onChange({ bleed })}
          />
          <NumberField
            label={dt('page.gutter')}
            value={page.gutter}
            unit={unit}
            min={0}
            onCommit={(gutter) => onChange({ gutter })}
          />
          <NumberField
            label={dt('page.safeArea')}
            value={page.safeArea}
            unit={unit}
            min={0}
            onCommit={(safeArea) => onChange({ safeArea })}
          />
        </div>
        <p className="doc-muted doc-small">{dt('page.marginsHint')}</p>
      </Section>
    </>
  );
}
