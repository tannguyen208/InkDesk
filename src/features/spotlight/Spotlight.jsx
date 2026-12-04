import React, { useEffect, useRef } from 'react';
import { spotlightBackground } from './spotlight.js';

const uiScale = () => {
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-k'));
  return Number.isFinite(k) && k > 0 ? k : 1;
};

/**
 * Dims the overlay except a circle around the pointer. Paint-only: it never
 * takes pointer events. The circle moves once per frame, without re-rendering.
 */
export default function Spotlight({ settings }) {
  const layer = useRef(null);
  const point = useRef({ x: innerWidth / 2, y: innerHeight / 2 });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    let frame = 0;
    const scale = uiScale();
    const paint = () => {
      frame = 0;
      if (layer.current)
        layer.current.style.background = spotlightBackground(
          point.current,
          settingsRef.current,
          scale,
        );
    };
    const move = (event) => {
      point.current = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(paint);
    };
    paint();
    // Mouse moves arrive also while the overlay lets clicks through to the
    // desktop (Electron forwards them).
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('mousemove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('mousemove', move);
    };
  }, []);

  useEffect(() => {
    if (layer.current)
      layer.current.style.background = spotlightBackground(point.current, settings, uiScale());
  }, [settings]);

  return <div className="spotlight-layer" ref={layer} aria-hidden="true" />;
}
