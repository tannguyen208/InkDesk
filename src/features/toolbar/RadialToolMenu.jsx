import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './ToolbarIcon.jsx';
import { toolAccents } from './toolbarConfig.js';
import { t } from '../../shared/i18n/index.js';

// Radial tool picker opened by holding the middle mouse button (wheel) on the
// overlay. Selection sits in the middle; the drawing tools are round buttons on
// a ring, each with its own accent color so it can be found at a glance.
//
// Releasing the wheel leaves the menu open (it opens with Selection right
// under the pointer, so a release must never count as a pick). Clicking a tool
// picks it and closes the menu; a click outside, Esc or the close pill close it.
// [type, shortcut]; accents come from toolbarConfig.toolAccents.
export const radialTools = [
  ['freedraw', 'P'],
  ['line', 'L'],
  ['arrow', 'A'],
  ['rectangle', 'R'],
  ['ellipse', 'O'],
  ['text', 'T'],
  ['listing', '⇧L'],
  ['eraser', 'E'],
  ['laser', 'K'],
];
const CENTER = ['selection', 'V'];
const iconFor = (type) => (type === 'freedraw' ? 'pen' : type);

export default function RadialToolMenu({ at, active, onPick, onClose }) {
  const root = useRef(null);
  const [hover, setHover] = useState(null);
  const [shift, setShift] = useState({ x: 0, y: 0 });

  // Keep the whole ring (and its labels) on screen near the edges.
  useLayoutEffect(() => {
    const box = root.current?.getBoundingClientRect();
    if (!box) return;
    const margin = 8;
    const dx =
      box.left < margin
        ? margin - box.left
        : box.right > innerWidth - margin
          ? innerWidth - margin - box.right
          : 0;
    const dy =
      box.top < margin
        ? margin - box.top
        : box.bottom > innerHeight - margin
          ? innerHeight - margin - box.bottom
          : 0;
    setShift({ x: dx, y: dy });
  }, [at.x, at.y]);

  useEffect(() => {
    root.current?.querySelector('.radial-center')?.focus({ preventScroll: true });
    // The wheel release that follows the opening hold is swallowed.
    const up = (event) => {
      if (event.button !== 1) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const key = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('pointerup', up, true);
    window.addEventListener('keydown', key, true);
    window.inkdesk?.setRadialActive?.(true);
    return () => {
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('keydown', key, true);
      window.inkdesk?.setRadialActive?.(false);
    };
  }, [onClose]);

  const step = 360 / radialTools.length;
  const button = ([type, key], style, className = '') => {
    const label = t('tool.' + type);
    const on = active === type;
    return (
      <button
        key={type}
        type="button"
        data-radial-tool={type}
        className={`radial-item ${className} ${on ? 'active' : ''} ${hover === type ? 'hover' : ''}`}
        style={{ '--accent': toolAccents[type], ...style }}
        title={`${label} · ${key}`}
        aria-label={label}
        aria-pressed={on}
        onPointerEnter={() => setHover(type)}
        onPointerLeave={() => setHover((h) => (h === type ? null : h))}
        onFocus={(event) => event.target.matches(':focus-visible') && setHover(type)}
        onClick={() => onPick(type)}
      >
        <Icon type={iconFor(type)} strokeWidth={2} />
        <kbd aria-hidden="true">{key}</kbd>
      </button>
    );
  };
  const hoverLabel = hover ? t('tool.' + hover) : t('radial.hint');

  return (
    <div
      className="radial-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          onClose();
        }
      }}
      // Pointer down outside the menu (any button) already closed it.
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        ref={root}
        className="radial-menu"
        role="menu"
        aria-label={t('radial.title')}
        style={{ left: at.x + shift.x, top: at.y + shift.y }}
        onKeyDown={(event) => {
          // Arrow keys walk around the ring.
          const items = [...root.current.querySelectorAll('.radial-item')];
          const index = items.indexOf(document.activeElement);
          const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
          if (!delta) return;
          event.preventDefault();
          items[(index + delta + items.length) % items.length]?.focus();
        }}
      >
        <button
          type="button"
          className="radial-close"
          title={t('radial.close')}
          aria-label={t('radial.close')}
          onClick={onClose}
        >
          <Icon type="close" strokeWidth={2} />
          <kbd aria-hidden="true">Esc</kbd>
        </button>
        <div className="radial-ring" aria-hidden="true" />
        {radialTools.map((tool, index) =>
          button(tool, { '--angle': `${index * step - 90}deg`, '--i': index }),
        )}
        {button(CENTER, null, 'radial-center')}
        <div className="radial-label" aria-live="polite">
          {hoverLabel}
        </div>
      </div>
    </div>
  );
}
