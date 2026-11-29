import React, { useEffect, useId, useRef } from 'react';

/** Modal confirm built on <dialog> (focus trap, Escape and backdrop from the browser). */
export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel,
  danger = false,
  onConfirm,
  onCancel,
  secondaryLabel,
  onSecondary,
}) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.open && dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="mc-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onCancel();
      }}
    >
      <h2 id={titleId} className="mc-h2 mc-jp">
        {title}
      </h2>
      <p className="mc-muted">{children}</p>
      <div className="mc-dialog__actions">
        <button type="button" className="mc-btn" onClick={onCancel} autoFocus>
          {cancelLabel}
        </button>
        {secondaryLabel && (
          <button type="button" className="mc-btn" onClick={onSecondary}>
            {secondaryLabel}
          </button>
        )}
        <button
          type="button"
          className={`mc-btn ${danger ? 'mc-btn--danger' : 'mc-btn--primary'}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
