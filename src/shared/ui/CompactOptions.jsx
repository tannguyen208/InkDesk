import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SettingsIcon from './SettingsIcon.jsx';
import { t } from '../i18n/index.js';

// Fixed popular choices remain stable; the overflow button reflects a hidden selection.
export default function CompactOptions({
  name,
  value,
  options,
  onChange,
  className = '',
  extra,
  // How many choices stay inline; the rest go behind the "more" button.
  primaryCount = 3,
}) {
  const [open, setOpen] = useState(false),
    [position, setPosition] = useState({ left: 0, top: 0 });
  const anchor = useRef(null),
    popup = useRef(null),
    trigger = useRef(null),
    id = useId();
  const primary = options.slice(0, primaryCount),
    remaining = options.slice(primaryCount);
  const hidden =
    remaining.find((option) => option.value === value) ||
    (value !== undefined && !primary.some((option) => option.value === value)
      ? { label: 'Custom' }
      : null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchor.current?.getBoundingClientRect(),
        p = popup.current?.getBoundingClientRect();
      if (!a || !p) return;
      const left =
        a.right + 8 + p.width <= innerWidth - 8 ? a.right + 8 : Math.max(8, a.left - p.width - 8);
      setPosition({
        left: Math.max(8, Math.min(left, innerWidth - p.width - 8)),
        top: Math.max(8, Math.min(a.top, innerHeight - p.height - 8)),
      });
      window.dispatchEvent(new Event('inkdesk:settings-popup'));
    };
    place();
    popup.current?.querySelector('button:not(:disabled)')?.focus();
    const outside = (event) => {
      if (!anchor.current?.contains(event.target) && !popup.current?.contains(event.target))
        setOpen(false);
    };
    const dismiss = () => setOpen(false);
    // Scroll events arrive a frame late, so a scroll caused by opening the popup
    // (focus/scroll-into-view of a partly hidden "…" button) used to close it
    // immediately. Follow the anchor instead; close only once it is scrolled out
    // of its scroll container or the window.
    const scroll = (event) => {
      if (popup.current?.contains(event.target)) return;
      const a = anchor.current?.getBoundingClientRect();
      const box =
        event.target instanceof Element && event.target.contains(anchor.current)
          ? event.target.getBoundingClientRect()
          : { top: 0, left: 0, bottom: innerHeight, right: innerWidth };
      const visible =
        a &&
        a.height > 0 &&
        a.bottom > box.top &&
        a.top < box.bottom &&
        a.right > box.left &&
        a.left < box.right;
      if (visible) place();
      else dismiss();
    };
    const visibility = new MutationObserver(() => {
      if (
        !anchor.current?.getClientRects().length ||
        anchor.current?.closest('.app.properties-hidden')
      )
        dismiss();
    });
    const owner = anchor.current?.closest('.app');
    if (owner) visibility.observe(owner, { attributes: true, attributeFilter: ['class'] });
    // Native color dialogs temporarily blur the renderer. Keep their input mounted
    // until the dialog returns its change event.
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', scroll, true);
    return () => {
      visibility.disconnect();
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', scroll, true);
      requestAnimationFrame(() => window.dispatchEvent(new Event('inkdesk:settings-popup')));
    };
  }, [open]);
  useEffect(() => {
    if (open) window.dispatchEvent(new Event('inkdesk:settings-popup'));
  }, [open, position]);
  const choose = (option) => {
    onChange(option.value);
    setOpen(false);
    trigger.current?.focus();
  };
  const button = (option, inPopup = false) => (
    <button
      key={option.value}
      type="button"
      className={option.className || ''}
      style={option.style}
      title={option.label}
      aria-label={option.label}
      aria-pressed={value === undefined ? undefined : value === option.value}
      disabled={option.disabled}
      onClick={() => (inPopup ? choose(option) : onChange(option.value))}
    >
      {option.icon || option.text}
    </button>
  );
  return (
    <div
      ref={anchor}
      className={`listing-control-options compact-options ${className}`}
      role="group"
      aria-label={name}
    >
      {primary.map((option) => button(option))}
      {(remaining.length > 0 || extra) && (
        <button
          ref={trigger}
          type="button"
          className={`settings-view-more ${hidden ? 'has-selection' : ''}`}
          title={t('options.more') + (hidden ? ' · ' + hidden.label : '')}
          aria-label={t('options.moreAria', { name })}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="19" cy="12" r="1.7" />
          </svg>
        </button>
      )}
      {open &&
        createPortal(
          <section
            id={id}
            ref={popup}
            className="settings-overflow-popup"
            role="dialog"
            aria-label={name}
            style={position}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
                trigger.current?.focus();
              }
            }}
          >
            <header>
              <strong>{name}</strong>
              <button
                type="button"
                title={t('options.close')}
                aria-label={t('options.closeAria')}
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                <SettingsIcon name="close" />
              </button>
            </header>
            <div className={`listing-control-options settings-overflow-grid ${className}`}>
              {remaining.map((option) => button(option, true))}
            </div>
            {extra && <div className="settings-overflow-extra">{extra}</div>}
          </section>,
          document.body,
        )}
    </div>
  );
}
