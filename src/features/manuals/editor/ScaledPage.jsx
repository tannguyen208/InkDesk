import React, { useLayoutEffect, useRef, useState } from 'react';

// An A4 page is 210×297mm = 793.7×1122.5 CSS px. The editor shows it scaled
// to the available width (at most `maxWidth` px, ~640 in the design), with the
// exact same markup the PDF prints. A content page being edited may be taller
// than A4 (it overflows onto a second sheet); the frame grows with it.
export const A4_PX = { width: (210 * 96) / 25.4, height: (297 * 96) / 25.4 };

export default function ScaledPage({ maxWidth = 640, children }) {
  const host = useRef(null);
  const inner = useRef(null);
  const [scale, setScale] = useState(maxWidth / A4_PX.width);
  const [height, setHeight] = useState(A4_PX.height);
  useLayoutEffect(() => {
    const update = () => {
      const available = Math.max(240, host.current.clientWidth);
      setScale(Math.min(maxWidth, available) / A4_PX.width);
      setHeight(Math.max(A4_PX.height, inner.current.offsetHeight));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host.current);
    observer.observe(inner.current);
    return () => observer.disconnect();
  }, [maxWidth]);
  return (
    <div ref={host} className="mc-scaledhost">
      <div
        className="mc-scaledpage"
        style={{
          width: A4_PX.width * scale,
          height: height * scale,
          '--mc-page-scale': scale,
        }}
      >
        <div ref={inner} style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** A page at a given scale (Preview pages and thumbnails). */
export function FixedScalePage({ scale, children, className = '' }) {
  return (
    <div
      className={`mc-fixedpage ${className}`}
      style={{ width: A4_PX.width * scale, height: A4_PX.height * scale, '--mc-page-scale': scale }}
    >
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}
