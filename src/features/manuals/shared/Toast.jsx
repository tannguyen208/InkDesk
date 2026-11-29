import React, { useCallback, useEffect, useRef, useState } from 'react';

/** [toast, show(message, kind?)] — one message at a time, auto-hides after 4 s. */
export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(0);
  const show = useCallback((message, kind = 'info') => {
    clearTimeout(timer.current);
    setToast({ message, kind, key: Date.now() });
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [toast, show];
}

export function Toast({ toast }) {
  // The live region stays mounted so screen readers announce each message.
  return (
    <div className="mc-toastregion" role="status" aria-live="polite">
      {toast && (
        <div key={toast.key} className={`mc-toast mc-toast--${toast.kind}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
