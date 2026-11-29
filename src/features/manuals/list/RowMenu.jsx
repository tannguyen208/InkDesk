import React, { useEffect, useId, useRef, useState } from 'react';
import { MoreIcon } from '../shared/icons.jsx';
import Icon from '../../../shared/ui/Icon.jsx';

/**
 * "•••" button with a popup menu. Keyboard: Enter/Space/ArrowDown opens and
 * focuses the first item, arrows move, Escape/Tab close and return focus.
 */
export default function RowMenu({ label, items, buttonRef, className = 'mc-iconbtn' }) {
  const [open, setOpen] = useState(false);
  const button = useRef(null),
    menu = useRef(null);
  const id = useId();
  const focusItem = (index) => {
    const nodes = menu.current?.querySelectorAll('[role="menuitem"]');
    if (nodes?.length) nodes[(index + nodes.length) % nodes.length].focus();
  };
  useEffect(() => {
    if (!open) return;
    focusItem(0);
    const close = (event) => {
      if (!menu.current?.contains(event.target) && !button.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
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
      {open && (
        <ul ref={menu} id={id} role="menu" className="mc-menu" onKeyDown={onMenuKey}>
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
        </ul>
      )}
    </div>
  );
}
