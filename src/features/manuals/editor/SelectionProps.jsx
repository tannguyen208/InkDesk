import React from 'react';
import { useMt } from '../i18n.js';
import * as ops from '../model/ops.js';
import { markerNumbers } from '../model/numbering.js';
import { fromMarkup, toMarkup } from '../model/richText.js';
import { ANNOTATION_COLORS } from '../model/schema.js';
import { translate } from '../model/geometry.js';
import { NumberField, TextArea, TextField, Section } from './fields.jsx';

const pct = (v) => Math.round(v * 1000) / 10;

/** Selection tab: properties of the selected marker, box, arrow or text label. */
export default function SelectionProps({ page, annotationId, apply, onDelete }) {
  const mt = useMt();
  const found = page && annotationId ? ops.findAnnotation(page, annotationId) : null;
  if (!found) return <p className="mc-muted">{mt('props.nothingSelected')}</p>;
  const a = found.annotation;
  const set = (patch, coalesce) =>
    apply((m) => ops.updateAnnotation(m, page.id, a.id, patch), {
      coalesce: coalesce ? `${coalesce}:${a.id}` : null,
    });
  // Position fields keep the whole annotation on the image (same as dragging).
  const moveTo = (axis, value) => {
    const delta = value / 100 - a[axis];
    set(translate(a, axis === 'x' ? delta : 0, axis === 'y' ? delta : 0), `pos-${axis}`);
  };
  const colors = (
    <div className="mc-field">
      <span className="mc-field__label" id={`color-${a.id}`}>
        {mt('marker.color')}
      </span>
      <div className="mc-swatches" role="radiogroup" aria-labelledby={`color-${a.id}`}>
        {Object.entries(ANNOTATION_COLORS).map(([name, value]) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={a.color === value}
            aria-label={mt('color.' + name)}
            className="mc-swatch"
            style={{ background: value }}
            onClick={() => set({ color: value })}
          />
        ))}
      </div>
    </div>
  );
  const position = (
    <div className="mc-fieldgrid">
      <NumberField
        label="X"
        value={pct(a.x)}
        min={0}
        max={100}
        step={0.5}
        suffix="%"
        onChange={(v) => moveTo('x', v)}
      />
      <NumberField
        label="Y"
        value={pct(a.y)}
        min={0}
        max={100}
        step={0.5}
        suffix="%"
        onChange={(v) => moveTo('y', v)}
      />
    </div>
  );
  const remove = (
    <button
      type="button"
      className="mc-btn mc-btn--sm mc-btn--dangerline"
      onClick={() => onDelete(a.id)}
    >
      {mt('marker.delete')}
    </button>
  );

  if (a.type === 'marker') {
    const number = markerNumbers(page).get(a.id);
    const stepIndex = page.steps.findIndex((s) => s.markerId === a.id);
    const step = page.steps[stepIndex];
    return (
      <Section>
        <div className="mc-selhead">
          <span className="mc-selhead__marker" style={{ background: a.color }}>
            {number}
          </span>
          <span className="mc-selhead__title">{mt('tool.marker')}</span>
        </div>
        <div className="mc-fieldgrid">
          <NumberField
            label={mt('marker.number')}
            value={number}
            min={1}
            max={page.steps.length}
            onChange={(n) => step && apply((m) => ops.moveStep(m, page.id, step.id, n - 1))}
          />
          <NumberField
            label={mt('marker.size')}
            value={a.size}
            min={14}
            max={36}
            suffix="pt"
            onChange={(size) => set({ size }, 'size')}
          />
        </div>
        {position}
        {step && (
          <TextArea
            label={mt('marker.linkedStep')}
            value={toMarkup(step.richText)}
            rows={3}
            jp
            hint={mt('marker.linkedStepHint')}
            onChange={(v) =>
              apply((m) => ops.updateStep(m, page.id, step.id, fromMarkup(v)), {
                coalesce: `step:${step.id}`,
              })
            }
          />
        )}
        {colors}
        <div className="mc-chips">
          <span className="mc-chip">{mt('marker.filled')}</span>
          <span className="mc-chip">{mt('marker.autoNumber')}</span>
        </div>
        {remove}
      </Section>
    );
  }
  const stroke = (
    <NumberField
      label={mt('marker.stroke')}
      value={a.strokeWidth}
      min={1}
      max={8}
      step={0.5}
      suffix="pt"
      onChange={(strokeWidth) => set({ strokeWidth }, 'stroke')}
    />
  );
  if (a.type === 'box')
    return (
      <Section title={mt('tool.box')}>
        {colors}
        {stroke}
        {position}
        <div className="mc-fieldgrid">
          <NumberField
            label={mt('marker.width')}
            value={pct(a.w)}
            min={1}
            max={100 - pct(a.x)}
            step={0.5}
            suffix="%"
            onChange={(v) => set({ w: v / 100 }, 'w')}
          />
          <NumberField
            label={mt('marker.height')}
            value={pct(a.h)}
            min={1}
            max={100 - pct(a.y)}
            step={0.5}
            suffix="%"
            onChange={(v) => set({ h: v / 100 }, 'h')}
          />
        </div>
        {remove}
      </Section>
    );
  if (a.type === 'arrow')
    return (
      <Section title={mt('tool.arrow')}>
        {colors}
        {stroke}
        <div className="mc-fieldgrid">
          <NumberField
            label={mt('marker.startX')}
            value={pct(a.x)}
            min={0}
            max={100}
            step={0.5}
            suffix="%"
            onChange={(v) => set({ x: v / 100 }, 'x')}
          />
          <NumberField
            label={mt('marker.startY')}
            value={pct(a.y)}
            min={0}
            max={100}
            step={0.5}
            suffix="%"
            onChange={(v) => set({ y: v / 100 }, 'y')}
          />
          <NumberField
            label={mt('marker.endX')}
            value={pct(a.x2)}
            min={0}
            max={100}
            step={0.5}
            suffix="%"
            onChange={(v) => set({ x2: v / 100 }, 'x2')}
          />
          <NumberField
            label={mt('marker.endY')}
            value={pct(a.y2)}
            min={0}
            max={100}
            step={0.5}
            suffix="%"
            onChange={(v) => set({ y2: v / 100 }, 'y2')}
          />
        </div>
        {remove}
      </Section>
    );
  return (
    <Section title={mt('tool.text')}>
      <TextField
        label={mt('marker.text')}
        value={a.text}
        jp
        onChange={(text) => set({ text }, 'text')}
      />
      {colors}
      <NumberField
        label={mt('marker.fontSize')}
        value={a.size}
        min={7}
        max={28}
        suffix="pt"
        onChange={(size) => set({ size }, 'size')}
      />
      {position}
      {remove}
    </Section>
  );
}
