import React, { useState } from 'react';
import { useDt } from '../i18n.js';
import { GRID_SPACINGS_MM } from '../model/units.js';
import { GRID_TYPES } from '../model/schema.js';
import {
  addGuide,
  clearGuides,
  duplicateGuide,
  moveGuide,
  removeGuide,
  setGuideLocked,
} from '../model/guides.js';
import { NumberField, SelectField, Toggle, ColorField, Section } from './fields.jsx';
import Icon from '../../../shared/ui/Icon.jsx';

const PERIODIC = new Set(['line', 'square', 'dot', 'custom', 'baseline']);

/** Grid, guides and ruler origin of the active page. */
export default function GridGuidesPanel({ page, unit, onChange, onApplyGridAll }) {
  const dt = useDt();
  const [axis, setAxis] = useState('x');
  const [position, setPosition] = useState(0);
  if (!page) return <p className="doc-muted doc-pad">{dt('page.none')}</p>;
  const g = page.grid;
  const grid = (patch) => onChange({ grid: { ...g, ...patch } });
  const guides = (list) => onChange({ guides: list });
  const preset =
    GRID_SPACINGS_MM.includes(g.spacingX) && g.spacingX === g.spacingY
      ? String(g.spacingX)
      : 'custom';
  const iconButton = (icon, label, onClick, pressed) => (
    <button
      type="button"
      className={`doc-iconbtn${pressed ? ' is-on' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <Icon type={icon} size={14} strokeWidth={2} />
    </button>
  );
  return (
    <>
      <Section title={dt('grid.title')}>
        <Toggle
          label={dt('grid.visible')}
          checked={g.visible}
          onChange={(visible) => grid({ visible })}
        />
        <Toggle
          label={dt('grid.snap')}
          checked={g.snapEnabled}
          onChange={(snapEnabled) => grid({ snapEnabled })}
        />
        <SelectField
          label={dt('grid.type')}
          value={g.type}
          onChange={(type) => grid({ type })}
          options={GRID_TYPES.map((t) => [t, dt('grid.type.' + t)])}
        />
        {PERIODIC.has(g.type) && (
          <>
            <SelectField
              label={dt('grid.spacing')}
              value={preset}
              onChange={(v) => v !== 'custom' && grid({ spacingX: Number(v), spacingY: Number(v) })}
              options={[
                ...GRID_SPACINGS_MM.map((s) => [String(s), `${s} mm`]),
                ['custom', dt('grid.type.custom')],
              ]}
            />
            <div className="doc-row2">
              {g.type !== 'baseline' && (
                <NumberField
                  label={dt('grid.spacingX')}
                  value={g.spacingX}
                  unit={unit}
                  min={0.1}
                  onCommit={(spacingX) => grid({ spacingX })}
                />
              )}
              <NumberField
                label={dt('grid.spacingY')}
                value={g.spacingY}
                unit={unit}
                min={0.1}
                onCommit={(spacingY) => grid({ spacingY })}
              />
              <NumberField
                label={dt('grid.major')}
                value={g.majorInterval}
                digits={0}
                min={1}
                max={100}
                onCommit={(v) => grid({ majorInterval: Math.round(v) })}
              />
              <NumberField
                label={dt('grid.subdivisions')}
                value={g.subdivisions}
                digits={0}
                min={1}
                max={20}
                onCommit={(v) => grid({ subdivisions: Math.round(v) })}
              />
              {g.type !== 'baseline' && (
                <NumberField
                  label={dt('grid.offsetX')}
                  value={g.offsetX}
                  unit={unit}
                  onCommit={(offsetX) => grid({ offsetX })}
                />
              )}
              <NumberField
                label={dt('grid.offsetY')}
                value={g.offsetY}
                unit={unit}
                onCommit={(offsetY) => grid({ offsetY })}
              />
            </div>
          </>
        )}
        {!PERIODIC.has(g.type) && (
          <div className="doc-row2">
            {(g.type === 'column' || g.type === 'modular') && (
              <NumberField
                label={dt('grid.columns')}
                value={g.columns}
                digits={0}
                min={1}
                max={48}
                onCommit={(v) => grid({ columns: Math.round(v) })}
              />
            )}
            {(g.type === 'row' || g.type === 'modular') && (
              <NumberField
                label={dt('grid.rows')}
                value={g.rows}
                digits={0}
                min={1}
                max={48}
                onCommit={(v) => grid({ rows: Math.round(v) })}
              />
            )}
            <NumberField
              label={dt('grid.gutter')}
              value={g.gutter}
              unit={unit}
              min={0}
              onCommit={(gutter) => grid({ gutter })}
            />
          </div>
        )}
        <div className="doc-row2">
          <ColorField
            label={dt('grid.majorColor')}
            value={g.majorColor}
            onChange={(majorColor) => grid({ majorColor })}
          />
          <ColorField
            label={dt('grid.minorColor')}
            value={g.minorColor}
            onChange={(minorColor) => grid({ minorColor })}
          />
          <NumberField
            label={dt('grid.opacity')}
            value={Math.round(g.opacity * 100)}
            suffix="%"
            digits={0}
            min={2}
            max={100}
            onCommit={(v) => grid({ opacity: v / 100 })}
          />
          <NumberField
            label={dt('grid.thickness')}
            value={g.thickness}
            suffix="px"
            digits={2}
            min={0.25}
            max={4}
            step={0.25}
            onCommit={(thickness) => grid({ thickness })}
          />
        </div>
        <button type="button" className="doc-btn" onClick={() => onApplyGridAll(g)}>
          {dt('grid.applyAll')}
        </button>
      </Section>
      <Section
        title={dt('guides.title')}
        actions={
          page.guides.some((x) => !x.locked) &&
          iconButton('trash', dt('guides.clear'), () => guides(clearGuides(page.guides)))
        }
      >
        <p className="doc-muted doc-small">{dt('guides.hint')}</p>
        <div className="doc-guideadd">
          <select
            value={axis}
            aria-label={dt('guides.title')}
            onChange={(e) => setAxis(e.target.value)}
          >
            <option value="x">{dt('guides.vertical')}</option>
            <option value="y">{dt('guides.horizontal')}</option>
          </select>
          <NumberField label="" value={position} unit={unit} compact onCommit={setPosition} />
          <button
            type="button"
            className="doc-btn"
            onClick={() => guides(addGuide(page.guides, axis, position))}
          >
            {dt('guides.add')}
          </button>
        </div>
        {!page.guides.length && <p className="doc-muted doc-small">{dt('guides.none')}</p>}
        <ul className="doc-guidelist">
          {page.guides.map((guide) => (
            <li key={guide.id}>
              <span className="doc-guideaxis">{guide.axis === 'x' ? 'X' : 'Y'}</span>
              <NumberField
                label=""
                compact
                value={guide.position}
                unit={unit}
                disabled={guide.locked}
                onCommit={(mm) => guides(moveGuide(page.guides, guide.id, mm))}
              />
              {iconButton('copy', dt('guides.duplicate'), () =>
                guides(duplicateGuide(page.guides, guide.id)),
              )}
              {iconButton(
                guide.locked ? 'lock' : 'unlock',
                guide.locked ? dt('guides.unlock') : dt('guides.lock'),
                () => guides(setGuideLocked(page.guides, guide.id, !guide.locked)),
                guide.locked,
              )}
              {iconButton('trash', dt('guides.delete'), () =>
                guides(removeGuide(page.guides, guide.id)),
              )}
            </li>
          ))}
        </ul>
      </Section>
      <Section
        title={dt('ruler.title')}
        actions={
          page.rulerOrigin.x || page.rulerOrigin.y ? (
            <button
              type="button"
              className="doc-linkbtn"
              onClick={() => onChange({ rulerOrigin: { x: 0, y: 0 } })}
            >
              {dt('ruler.reset')}
            </button>
          ) : null
        }
      >
        <div className="doc-row2">
          <NumberField
            label="X"
            value={page.rulerOrigin.x}
            unit={unit}
            onCommit={(x) => onChange({ rulerOrigin: { ...page.rulerOrigin, x } })}
          />
          <NumberField
            label="Y"
            value={page.rulerOrigin.y}
            unit={unit}
            onCommit={(y) => onChange({ rulerOrigin: { ...page.rulerOrigin, y } })}
          />
        </div>
      </Section>
    </>
  );
}
