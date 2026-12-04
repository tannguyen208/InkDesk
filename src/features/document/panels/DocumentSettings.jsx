import React from 'react';
import { useDt } from '../i18n.js';
import { UNITS } from '../model/units.js';
import { ARRANGEMENTS, OVERFLOW_MODES } from '../model/schema.js';
import { NumberField, SelectField, Toggle, Section } from './fields.jsx';

/** Document-wide editor settings: units, snapping, keyboard steps, page arrangement. */
export default function DocumentSettings({ view, onChange }) {
  const dt = useDt();
  const snapTo = (kind) => (on) => onChange({ snapTo: { ...view.snapTo, [kind]: on } });
  return (
    <>
      <Section title={dt('view.units')}>
        <SelectField
          label={dt('view.units')}
          value={view.unit}
          onChange={(unit) => onChange({ unit })}
          options={UNITS.map((u) => [u, u])}
        />
      </Section>
      <Section title={dt('view.snapping')}>
        <Toggle
          label={dt('toolbar.snap')}
          checked={view.snap}
          onChange={(snap) => onChange({ snap })}
        />
        <div className="doc-indent">
          <Toggle
            label={dt('view.snapGrid')}
            checked={view.snapTo.grid}
            disabled={!view.snap}
            onChange={snapTo('grid')}
          />
          <Toggle
            label={dt('view.snapGuides')}
            checked={view.snapTo.guides}
            disabled={!view.snap}
            onChange={snapTo('guides')}
          />
          <Toggle
            label={dt('view.snapMargins')}
            checked={view.snapTo.margins}
            disabled={!view.snap}
            onChange={snapTo('margins')}
          />
          <Toggle
            label={dt('view.snapPage')}
            checked={view.snapTo.page}
            disabled={!view.snap}
            onChange={snapTo('page')}
          />
          <Toggle
            label={dt('view.snapObjects')}
            checked={view.snapTo.objects}
            disabled={!view.snap}
            onChange={snapTo('objects')}
          />
        </div>
        <NumberField
          label={dt('view.threshold')}
          value={view.snapThreshold}
          suffix="px"
          digits={0}
          min={1}
          max={24}
          onCommit={(v) => onChange({ snapThreshold: Math.round(v) })}
        />
        <p className="doc-muted doc-small">{dt('view.snapHint')}</p>
        <SelectField
          label={dt('view.overflow')}
          value={view.overflow}
          onChange={(overflow) => onChange({ overflow })}
          options={OVERFLOW_MODES.map((m) => [m, dt('view.overflow.' + m)])}
        />
      </Section>
      <Section title={dt('view.nudge')}>
        <div className="doc-row2">
          <NumberField
            label={dt('view.nudge')}
            value={view.nudge}
            unit={view.unit}
            min={0.01}
            onCommit={(nudge) => onChange({ nudge })}
          />
          <NumberField
            label={dt('view.nudgeFast')}
            value={view.nudgeFast}
            unit={view.unit}
            min={0.01}
            onCommit={(nudgeFast) => onChange({ nudgeFast })}
          />
        </div>
      </Section>
      <Section title={dt('view.arrangement')}>
        <SelectField
          label={dt('view.arrangement')}
          value={view.arrangement}
          onChange={(arrangement) => onChange({ arrangement })}
          options={ARRANGEMENTS.map((a) => [a, dt('view.arrangement.' + a)])}
        />
        <div className="doc-row2">
          <NumberField
            label={dt('view.pageGap')}
            value={view.pageGap}
            unit={view.unit}
            min={0}
            onCommit={(pageGap) => onChange({ pageGap })}
          />
          {view.arrangement === 'grid' && (
            <NumberField
              label={dt('view.gridColumns')}
              value={view.gridColumns}
              digits={0}
              min={1}
              max={12}
              onCommit={(v) => onChange({ gridColumns: Math.round(v) })}
            />
          )}
        </div>
        <Toggle
          label={dt('view.clip')}
          checked={view.clip}
          onChange={(clip) => onChange({ clip })}
        />
      </Section>
    </>
  );
}
