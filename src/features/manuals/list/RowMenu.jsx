import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreIcon } from '../shared/icons.jsx';
import Icon from '../../../shared/ui/Icon.jsx';

/**
 * "•••" button with a popup menu. Keyboard: Enter/Space/ArrowDown opens and
 * focuses the first item, arrows move, Escape/Tab close and return focus.
 *
 * The menu is portaled to .mc-root with position: fixed. Inside the table it
 * was clipped: .mc-tablewrap has overflow-x: auto, which forces overflow-y to
 * auto too, so menus of the last rows (or of a short list) were cut off.
 * It opens below the button, or above when there is no room, and closes on
 * scroll / resize instead of drifting away from its row.
 */
export default function RowMenu({ label, items, buttonRef, className = 'mc-iconbtn' }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const button = useRef(null),
    menu = useRef(null);
  const id = useId();
  const focusItem = (index) => {
    const nodes = menu.current?.querySelectorAll('[role="menuitem"]');
    if (nodes?.length) nodes[(index + nodes.length) % nodes.length].focus();
  };
  // Place the menu next to the button before paint (measured, so it can flip).
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const anchor = button.current?.getBoundingClientRect();
    const box = menu.current?.getBoundingClientRect();
    if (!anchor || !box) return;
    const gap = 4,
      margin = 8;
    const below = anchor.bottom + gap;
    const top =
      below + box.height > window.innerHeight - margin && anchor.top - gap - box.height >= margin
        ? anchor.top - gap - box.height
        : Math.max(margin, Math.min(below, window.innerHeight - margin - box.height));
    const left = Math.max(
      margin,
      Math.min(anchor.right - box.width, window.innerWidth - margin - box.width),
    );
    setPosition({ top, left });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    focusItem(0);
    const close = (event) => {
      if (!menu.current?.contains(event.target) && !button.current?.contains(event.target))
        setOpen(false);
    };
    // A fixed menu would stay put while its row scrolls away.
    const dismiss = (event) => {
      if (!menu.current?.contains(event.target)) setOpen(false);
    };
    const resize = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', resize);
    };
  }, [open]);
  const onMenuKey = (event) => {
    const nodes = [...menu.current.querySelectorAll('[role="menuitem"]')];
    const index = nodes.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') focusItem(index + 1);
    else if (event.key === 'ArrowUp') focusItem(index - 1);
    else if (event.key === 'Home') focusItem(0);
    else if (event.key === 'End') focusItem(-1);
    else if (event.key === 'Escape' || event.key === 'Tab') {
      setOpen(false);
      button.current?.focus();
    } else return;
    event.preventDefault();
  };
  return (
    <div className="mc-rowmenu">
      <button
        ref={(node) => {
          button.current = node;
          if (buttonRef) buttonRef.current = node;
        }}
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <MoreIcon />
      </button>
      {open &&
        createPortal(
          <ul
            ref={menu}
            id={id}
            role="menu"
            className="mc-menu"
            style={
              position
                ? { top: position.top, left: position.left }
                : { top: 0, left: 0, visibility: 'hidden' }
            }
            onKeyDown={onMenuKey}
          >
            {items.map((item) => (
              <li key={item.label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={`mc-menu__item${item.danger ? ' is-danger' : ''}`}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                >
                  {item.icon && <Icon type={item.icon} size={15} strokeWidth={2} />}
                  {item.label}
                </button>
              </li>
            ))}
          </ul>,
          button.current?.closest('.mc-root') || document.body,
        )}
    </div>
  );
}
