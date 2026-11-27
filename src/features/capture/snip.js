import { t } from '../../shared/i18n/index.js';

// Snipping Tool style helpers: the whole screen is frozen once when a snip
// starts, and every mode (rectangle, freeform, window, full screen, fixed
// size) is cropped from that frozen bitmap instead of capturing again.

export function imageToCanvas(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.pixelWidth;
  canvas.height = image.pixelHeight;
  const context = canvas.getContext('2d');
  if (image.rgba) {
    const source = image.rgba.data || image.rgba;
    const bytes = ArrayBuffer.isView(source)
      ? new Uint8ClampedArray(source.buffer, source.byteOffset, source.byteLength)
      : Uint8ClampedArray.from(source);
    if (bytes.length !== canvas.width * canvas.height * 4) throw new Error(t('capture.incomplete'));
    context.putImageData(new ImageData(bytes, canvas.width, canvas.height), 0, 0);
    return Promise.resolve(canvas);
  }
  const bitmap = new Image();
  bitmap.src = image.dataUrl;
  return bitmap.decode().then(() => {
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  });
}

export const boundsOf = (points) => {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

// Crop `rect` (overlay DIP) from the frozen screen. With `points` (freeform),
// pixels outside the outline become white, as in Snipping Tool.
export function cropFrozen(frozen, rect, points) {
  const sx = frozen.pixelWidth / frozen.width,
    sy = frozen.pixelHeight / frozen.height;
  const left = Math.max(0, Math.min(frozen.pixelWidth - 1, Math.round(rect.x * sx))),
    top = Math.max(0, Math.min(frozen.pixelHeight - 1, Math.round(rect.y * sy)));
  const width = Math.max(1, Math.min(frozen.pixelWidth - left, Math.round(rect.width * sx))),
    height = Math.max(1, Math.min(frozen.pixelHeight - top, Math.round(rect.height * sy)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.save();
  if (points?.length > 2) {
    context.beginPath();
    points.forEach((p, index) =>
      context[index ? 'lineTo' : 'moveTo'](p.x * sx - left, p.y * sy - top),
    );
    context.closePath();
    context.clip();
  }
  context.drawImage(frozen.canvas, left, top, width, height, 0, 0, width, height);
  context.restore();
  return {
    canvas,
    image: {
      rgba: context.getImageData(0, 0, width, height).data,
      width: width / sx,
      height: height / sy,
      pixelWidth: width,
      pixelHeight: height,
      includesAnnotations: true,
      backend: frozen.backend,
    },
  };
}

export async function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function canvasToBase64(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(t('error.png'));
  return blobToBase64(blob);
}

// SVG path for "everything except the hole", used with fill-rule evenodd to
// dim the frozen screen outside the current selection.
export function dimPath(width, height, hole) {
  const outer = `M0 0H${width}V${height}H0Z`;
  if (!hole) return outer;
  if (Array.isArray(hole))
    return hole.length > 1 ? outer + 'M' + hole.map((p) => `${p.x} ${p.y}`).join('L') + 'Z' : outer;
  const { x, y, width: w, height: h } = hole;
  return `${outer}M${x} ${y}H${x + w}V${y + h}H${x}Z`;
}
