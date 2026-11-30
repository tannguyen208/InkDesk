import React, { useState } from 'react';
import { useDt } from '../i18n.js';
import { PX_PER_MM } from '../model/units.js';
import { ANCHORS, anchorPoint } from '../model/coords.js';
import { canStretch, resizeAboutAnchor } from '../model/transform.js';
import { NumberField, Toggle, Section } from './fields.jsx';
import Icon from '../../../shared/ui/Icon.jsx';

const DEG = 180 / Math.PI;

/**
 * Precise position, size, rotation, layer and lock of the selection, in the
 * display unit, relative to the page (and its ruler origin). X / Y are the
 * chosen reference point of the (unrotated) box.
 *
 * `selection` = { elements, box: { x, y, width, height } canvas units, page | null }
 */
export default function TransformPanel({ selection, unit, actions }) {
  const dt = useDt();
  const [anchor, setAnchor] = useState(0);
  const [keepRatio, setKeepRatio] = useState(false);
  if (!selection) return <p className="doc-muted doc-pad">{dt('transform.none')}</p>;
  const { elements, box, page } = selection;
  const single = elements.length === 1 ? elements[0] : null;
  const [ax, ay] = ANCHORS[anchor];
  const origin = page
    ? { x: page.x + page.rulerOrigin.x * PX_PER_MM, y: page.y + page.rulerOrigin.y * PX_PER_MM }
    : { x: 0, y: 0 };
  const point = anchorPoint(box, ax, ay);
  const local = { x: (point.x - origin.x) / PX_PER_MM, y: (point.y - origin.y) / PX_PER_MM };
  const locked = elements.every((e) => e.locked);
  const stretch = single && canStretch(single);
  const ratio = keepRatio || (single && !stretch);
  const setSize = (field) => (mm) => {
    const next = resizeAboutAnchor(box, field, mm * PX_PER_MM, ax, ay, ratio);
    actions.resize(single.id, next);
  };
  const angle = single ? (single.angle || 0) * DEG : 0;
  const button = (icon, label, onClick) => (
    <button
      type="button"
      className="doc-iconbtn"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <Icon type={icon} size={15} strokeWidth={2} />
    </button>
  );
  return (
    <>
      <p className="doc-muted doc-pad doc-small">
        {elements.length > 1 ? dt('transform.multi', { n: elements.length }) + ' · ' : ''}
        {page ? dt('transform.page', { page: page.name }) : dt('transform.workspace')}
      </p>
      <Section title={dt('transform.position')}>
        <div className="doc-transform">
          <div
            className="doc-anchor"
            role="radiogroup"
            aria-label={dt('transform.anchor')}
            title={dt('transform.anchor')}
          >
            {ANCHORS.map((_, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={anchor === i}
                aria-label={`${dt('transform.anchor')} ${i + 1}`}
                className={anchor === i ? 'is-on' : ''}
                onClick={() => setAnchor(i)}
              />
            ))}
          </div>
          <div className="doc-row2">
            <NumberField
              label={dt('transform.x')}
              value={local.x}
              unit={unit}
              disabled={locked}
              onCommit={(mm) => actions.move((mm - local.x) * PX_PER_MM, 0)}
            />
            <NumberField
              label={dt('transform.y')}
              value={local.y}
              unit={unit}
              disabled={locked}
              onCommit={(mm) => actions.move(0, (mm - local.y) * PX_PER_MM)}
            />
          </div>
        </div>
      </Section>
      <Section title={dt('transform.size')}>
        <div className="doc-row2">
          <NumberField
            label={dt('transform.w')}
            value={box.width / PX_PER_MM}
            unit={unit}
            min={0.01}
            disabled={!single || locked}
            onCommit={setSize('width')}
          />
          <NumberField
            label={dt('transform.h')}
            value={box.height / PX_PER_MM}
            unit={unit}
            min={0.01}
            disabled={!single || locked}
            onCommit={setSize('height')}
          />
        </div>
        {single && stretch && (
          <Toggle label={dt('transform.keepRatio')} checked={keepRatio} onChange={setKeepRatio} />
        )}
        {single && !stretch && <p className="doc-muted doc-small">{dt('transform.textRatio')}</p>}
        <NumberField
          label={dt('transform.rotation')}
          value={angle}
          suffix="°"
          digits={2}
          disabled={!single || locked || single.type === 'frame'}
          onCommit={(deg) => actions.rotate(deg / DEG)}
        />
      </Section>
      <Section title={dt('transform.layer')}>
        <div className="doc-btnrow">
          {button('chevron-up', dt('transform.front'), () => actions.reorder('front'))}
          {button('arrow-right', dt('transform.forward'), () => actions.reorder('forward'))}
          {button('arrow-left', dt('transform.backward'), () => actions.reorder('backward'))}
          {button('chevron-down', dt('transform.back'), () => actions.reorder('back'))}
          <div className="doc-spacer" />
          <button
            type="button"
            className={`doc-iconbtn${locked ? ' is-on' : ''}`}
            aria-pressed={locked}
            title={locked ? dt('transform.locked') : dt('transform.lock')}
            aria-label={dt('transform.lock')}
            onClick={() => actions.lock(!locked)}
          >
            <Icon type={locked ? 'lock' : 'unlock'} size={15} strokeWidth={2} />
          </button>
        </div>
      </Section>
    </>
  );
}
