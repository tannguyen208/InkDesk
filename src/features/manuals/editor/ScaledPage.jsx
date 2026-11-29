import React, { useLayoutEffect, useRef, useState } from 'react';

// An A4 page is 595×842pt = 793.33×1122.67 CSS px. The editor shows it scaled
// to the available width (at most `maxWidth` px, ~640 in the design), with the
// exact same markup the PDF prints.
export const A4_PX = { width: (595 * 4) / 3, height: (842 * 4) / 3 };

export default function ScaledPage({ maxWidth = 640, children }) {
  const host = useRef(null);
  const [scale, setScale] = useState(maxWidth / A4_PX.width);
  useLayoutEffect(() => {
    const element = host.current;
    const update = () => {
      const available = Math.max(240, element.clientWidth);
      setScale(Math.min(maxWidth, available) / A4_PX.width);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [maxWidth]);
  return (
    <div ref={host} className="mc-scaledhost">
      <div
        className="mc-scaledpage"
        style={{
          width: A4_PX.width * scale,
          height: A4_PX.height * scale,
          '--mc-page-scale': scale,
        }}
      >
        <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>{children}</div>
      </div>
    </div>
  );
}
