import React from 'react';
import { useDt } from '../i18n.js';
import { ALIGN, JUSTIFY, LAYOUT_MODES, SIZING, itemOf, layoutOf } from '../model/layout.js';
import { NumberField, SelectField, Toggle, Section } from './fields.jsx';

/**
 * Auto-layout inspector: the selected container's layout, and the selected
 * element's settings as an item of its container.
 */
export default function LayoutPanel({ selected, parent, unit, actions }) {
  const dt = useDt();
  if (!selected.length) return <p className="doc-muted doc-pad">{dt('layout.none')}</p>;
  if (selected.length > 1)
    return (
      <div className="doc-pad">
        <button type="button" className="doc-btn" onClick={actions.wrapSelection}>
          {dt('layout.wrapSelection')}
        </button>
      </div>
    );
  const el = selected[0];
  const layout = layoutOf(el);
  const parentLayout = parent ? layoutOf(parent) : null;
  const item = itemOf(el);
  const L = (patch) => actions.setLayout({ ...layout, ...patch });
  const I = (patch) => actions.setItem({ ...item, ...patch });
  const opt = (prefix, list) => list.map((v) => [v, dt(prefix + v)]);
  const tracks = (value) => (value ? value.join(' ') : '');
  const parseTracks = (text) => {
    const list = text
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0);
    return list.length ? list : null;
  };
  const optionalMm = (label, key) => (
    <NumberField
      label={label}
      value={item[key] ?? NaN}
      unit={unit}
      min={0}
      allowEmpty
      onCommit={(v) => I({ [key]: v })}
    />
  );
  const row =
    layout &&
    (layout.mode === 'horizontal' ||
      layout.mode === 'flow' ||
      (layout.mode === 'flex' && layout.direction === 'row'));
  return (
    <>
      {layout ? (
        <Section title={dt('layout.container')}>
          <SelectField
            label={dt('layout.mode')}
            value={layout.mode}
            onChange={(mode) => L({ mode })}
            options={opt('layout.mode.', LAYOUT_MODES)}
          />
          {layout.mode === 'flex' && (
            <SelectField
              label={dt('layout.direction')}
              value={layout.direction}
              onChange={(direction) => L({ direction })}
              options={opt('layout.direction.', ['row', 'column'])}
            />
          )}
          {['horizontal', 'vertical', 'flex', 'flow'].includes(layout.mode) && (
            <Toggle
              label={dt('layout.reverse')}
              checked={layout.reverse}
              onChange={(reverse) => L({ reverse })}
            />
          )}
          {layout.mode === 'flex' && (
            <Toggle
              label={dt('layout.wrap')}
              checked={layout.wrap}
              onChange={(wrap) => L({ wrap })}
            />
          )}
          {layout.mode !== 'absolute' && (
            <>
              <div className="doc-row2">
                <NumberField
                  label={dt('layout.gap')}
                  value={layout.gap}
                  unit={unit}
                  min={0}
                  onCommit={(gap) => L({ gap })}
                />
                <NumberField
                  label={row ? dt('layout.columnGap') : dt('layout.rowGap')}
                  value={(row ? layout.columnGap : layout.rowGap) ?? NaN}
                  unit={unit}
                  min={0}
                  allowEmpty
                  onCommit={(v) => L(row ? { columnGap: v } : { rowGap: v })}
                />
                {(layout.mode === 'grid' || layout.wrap || layout.mode === 'flow') && (
                  <NumberField
                    label={row ? dt('layout.rowGap') : dt('layout.columnGap')}
                    value={(row ? layout.rowGap : layout.columnGap) ?? NaN}
                    unit={unit}
                    min={0}
                    allowEmpty
                    onCommit={(v) => L(row ? { rowGap: v } : { columnGap: v })}
                  />
                )}
              </div>
              <SelectField
                label={dt('layout.justify')}
                value={layout.justify}
                onChange={(justify) => L({ justify })}
                options={opt('align.', JUSTIFY)}
              />
              <SelectField
                label={dt('layout.align')}
                value={layout.align}
                onChange={(align) => L({ align })}
                options={opt('align.', ALIGN)}
              />
            </>
          )}
          <span className="doc-field__label">{dt('layout.padding')}</span>
          <div className="doc-row2">
            {['top', 'bottom', 'left', 'right'].map((side) => (
              <NumberField
                key={side}
                label={dt('page.' + side)}
                value={layout.padding[side]}
                unit={unit}
                min={0}
                onCommit={(v) => L({ padding: { ...layout.padding, [side]: v } })}
              />
            ))}
          </div>
          {layout.mode === 'grid' && (
            <>
              <div className="doc-row2">
                <NumberField
                  label={dt('layout.columns')}
                  value={layout.columns}
                  digits={0}
                  min={1}
                  max={24}
                  onCommit={(v) => L({ columns: Math.round(v), columnSizes: null })}
                />
                <NumberField
                  label={dt('layout.rows')}
                  value={layout.rows}
                  digits={0}
                  min={0}
                  max={48}
                  onCommit={(v) => L({ rows: Math.round(v), rowSizes: null })}
                />
              </div>
              <label className="doc-field">
                <span className="doc-field__label">{dt('layout.columnSizes')}</span>
                <input
                  key={tracks(layout.columnSizes)}
                  type="text"
                  defaultValue={tracks(layout.columnSizes)}
                  onBlur={(e) => L({ columnSizes: parseTracks(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
              </label>
              <label className="doc-field">
                <span className="doc-field__label">{dt('layout.rowSizes')}</span>
                <input
                  key={tracks(layout.rowSizes)}
                  type="text"
                  defaultValue={tracks(layout.rowSizes)}
                  onBlur={(e) => L({ rowSizes: parseTracks(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
              </label>
              <p className="doc-muted doc-small">{dt('layout.tracksHint')}</p>
              <SelectField
                label={dt('layout.autoFlow')}
                value={layout.autoFlow}
                onChange={(autoFlow) => L({ autoFlow })}
                options={opt('layout.direction.', ['row', 'column'])}
              />
              <Toggle
                label={dt('layout.autoFit')}
                checked={layout.autoFit}
                onChange={(autoFit) => L({ autoFit, autoFill: false })}
              />
              <Toggle
                label={dt('layout.autoFill')}
                checked={layout.autoFill}
                onChange={(autoFill) => L({ autoFill, autoFit: false })}
              />
              {(layout.autoFit || layout.autoFill) && (
                <NumberField
                  label={dt('layout.minColumn')}
                  value={layout.minColumnWidth}
                  unit={unit}
                  min={1}
                  onCommit={(minColumnWidth) => L({ minColumnWidth })}
                />
              )}
            </>
          )}
          {layout.mode !== 'absolute' && layout.mode !== 'grid' && (
            <div className="doc-row2">
              <SelectField
                label={dt('layout.sizeW')}
                value={layout.sizing.width}
                onChange={(width) => L({ sizing: { ...layout.sizing, width } })}
                options={opt('sizing.', ['fixed', 'hug'])}
              />
              <SelectField
                label={dt('layout.sizeH')}
                value={layout.sizing.height}
                onChange={(height) => L({ sizing: { ...layout.sizing, height } })}
                options={opt('sizing.', ['fixed', 'hug'])}
              />
            </div>
          )}
          <button type="button" className="doc-linkbtn" onClick={actions.unmake}>
            {dt('layout.unmake')}
          </button>
        </Section>
      ) : (
        el.type === 'rectangle' && (
          <div className="doc-pad">
            <button type="button" className="doc-btn" onClick={actions.makeContainer}>
              {dt('layout.makeContainer')}
            </button>
          </div>
        )
      )}
      {parent && (
        <Section title={dt('layout.item', { parent: parent.name || dt('preset.container') })}>
          {parentLayout && parentLayout.mode !== 'absolute' && (
            <>
              <div className="doc-row2">
                <SelectField
                  label={dt('layout.width')}
                  value={item.sizing.width}
                  onChange={(width) => I({ sizing: { ...item.sizing, width } })}
                  options={opt('sizing.', SIZING)}
                />
                <SelectField
                  label={dt('layout.height')}
                  value={item.sizing.height}
                  onChange={(height) => I({ sizing: { ...item.sizing, height } })}
                  options={opt('sizing.', SIZING)}
                />
                {item.sizing.width === 'percent' && (
                  <NumberField
                    label={dt('layout.percentW')}
                    value={item.percentWidth}
                    suffix="%"
                    digits={1}
                    min={1}
                    max={100}
                    onCommit={(percentWidth) => I({ percentWidth })}
                  />
                )}
                {item.sizing.height === 'percent' && (
                  <NumberField
                    label={dt('layout.percentH')}
                    value={item.percentHeight}
                    suffix="%"
                    digits={1}
                    min={1}
                    max={100}
                    onCommit={(percentHeight) => I({ percentHeight })}
                  />
                )}
              </div>
              {parentLayout.mode !== 'grid' && parentLayout.mode !== 'overlay' && (
                <div className="doc-row2">
                  <NumberField
                    label={dt('layout.grow')}
                    value={item.grow}
                    digits={2}
                    min={0}
                    onCommit={(grow) => I({ grow })}
                  />
                  <NumberField
                    label={dt('layout.shrink')}
                    value={item.shrink}
                    digits={2}
                    min={0}
                    onCommit={(shrink) => I({ shrink })}
                  />
                  <NumberField
                    label={dt('layout.basis')}
                    value={item.basis ?? NaN}
                    unit={unit}
                    min={0}
                    allowEmpty
                    onCommit={(basis) => I({ basis })}
                  />
                </div>
              )}
              <SelectField
                label={dt('layout.alignSelf')}
                value={item.alignSelf}
                onChange={(alignSelf) => I({ alignSelf })}
                options={opt('align.', ['auto', ...ALIGN])}
              />
              <div className="doc-row2">
                {optionalMm(dt('layout.minW'), 'minWidth')}
                {optionalMm(dt('layout.maxW'), 'maxWidth')}
                {optionalMm(dt('layout.minH'), 'minHeight')}
                {optionalMm(dt('layout.maxH'), 'maxHeight')}
              </div>
              {parentLayout.mode === 'grid' && (
                <div className="doc-row2">
                  <NumberField
                    label={dt('layout.colSpan')}
                    value={item.colSpan}
                    digits={0}
                    min={1}
                    max={24}
                    onCommit={(v) => I({ colSpan: Math.round(v) })}
                  />
                  <NumberField
                    label={dt('layout.rowSpan')}
                    value={item.rowSpan}
                    digits={0}
                    min={1}
                    max={48}
                    onCommit={(v) => I({ rowSpan: Math.round(v) })}
                  />
                </div>
              )}
              <span className="doc-field__label">{dt('layout.margin')}</span>
              <div className="doc-row2">
                {['top', 'bottom', 'left', 'right'].map((side) => (
                  <NumberField
                    key={side}
                    label={dt('page.' + side)}
                    value={item.margin[side]}
                    unit={unit}
                    min={0}
                    onCommit={(v) => I({ margin: { ...item.margin, [side]: v } })}
                  />
                ))}
              </div>
            </>
          )}
          <button type="button" className="doc-btn" onClick={actions.detach}>
            {dt('layout.detach')}
          </button>
        </Section>
      )}
    </>
  );
}
