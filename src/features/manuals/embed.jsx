// Manual CMS inside the InkDesk overlay window (Manuals mode). App lazy-loads
// this module, so the drawing overlay starts without the CMS code and fonts.
import React, { useEffect, useMemo, useRef } from 'react';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/noto-sans-jp/400.css';
import '@fontsource/noto-sans-jp/500.css';
import '@fontsource/noto-sans-jp/700.css';
import './templates/pages.css';
import './manuals.css';
import ManualsApp from './ManualsApp.jsx';
import { ManualsHost } from './host.js';

export default function ManualsLayer({ hidden = false, onClose, onCapture }) {
  const layer = useRef(null);
  const host = useMemo(
    () => ({ embedded: true, close: onClose, capture: onCapture }),
    [onClose, onCapture],
  );
  // Keyboard focus starts inside the CMS (not on the hidden drawing canvas).
  useEffect(() => {
    if (!hidden && !layer.current.contains(document.activeElement)) layer.current.focus();
  }, [hidden]);
  // `hidden`: a "Capture from InkDesk" snip is running; the CMS stays mounted
  // (its page waits for the result) but out of sight.
  return (
    <div className="mc-layer" ref={layer} tabIndex={-1} hidden={hidden}>
      <ManualsHost.Provider value={host}>
        <ManualsApp />
      </ManualsHost.Provider>
    </div>
  );
}
