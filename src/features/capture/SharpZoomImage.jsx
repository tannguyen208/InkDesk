import React, { useLayoutEffect, useRef } from 'react';
import { t } from '../../shared/i18n/index.js';

// Keep exactly one backing bitmap. Zoom only changes CSS/compositor scale.
export default function SharpZoomImage({ image, scale, onError }) {
  const canvas = useRef(null);
  useLayoutEffect(() => {
    const target = canvas.current,
      started = performance.now();
    let cancelled = false;
    const ready = () => {
      if (cancelled) return;
      target.dataset.render = 'native-pixels';
      target.dataset.renderPass = String(Number(target.dataset.renderPass || 0) + 1);
      target.dataset.renderMs = String(performance.now() - started);
    };
    target.dataset.render = 'loading';
    target.width = image.pixelWidth;
    target.height = image.pixelHeight;
    const context = target.getContext('2d', { alpha: false });
    if (image.rgba) {
      try {
        const source = image.rgba.data || image.rgba;
        const pixels =
          source instanceof Uint8Array
            ? new Uint8ClampedArray(source.buffer, source.byteOffset, source.byteLength)
            : Uint8ClampedArray.from(source);
        if (pixels.length !== target.width * target.height * 4)
          throw new Error(t('capture.incomplete'));
        context.putImageData(new ImageData(pixels, target.width, target.height), 0, 0);
        ready();
      } catch (error) {
        onError?.(error.message);
      }
    } else {
      const source = new Image();
      source.onload = () => {
        if (!cancelled) {
          context.drawImage(source, 0, 0);
          ready();
        }
      };
      source.onerror = () => {
        if (!cancelled) onError?.(t('capture.unreadable'));
      };
      source.src = image.dataUrl;
    }
    return () => {
      cancelled = true;
    };
  }, [image]);
  const width = image.width * scale,
    height = image.height * scale;
  const enlarged = width * (window.devicePixelRatio || 1) > image.pixelWidth + 0.5;
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={t('capture.contentAria')}
      data-native-zoom="true"
      style={{ width, height, imageRendering: enlarged ? 'pixelated' : 'auto' }}
    />
  );
}
