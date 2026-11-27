import { t } from '../../shared/i18n/index.js';

// Capture the rendered ink bitmap before the native window is hidden. This
// includes committed drawing elements while excluding toolbars, handles and
// the hover-only Listing preview, which live outside the static canvas.
export async function snapshotDesktopInk(host, rect, hasElements) {
  if (!hasElements) return null;
  await new Promise((resolve) => {
    let first,
      second,
      finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      resolve();
    };
    const timer = setTimeout(done, 80);
    first = requestAnimationFrame(() => {
      second = requestAnimationFrame(done);
    });
  });
  const source = host?.querySelector('canvas.excalidraw__canvas.static');
  if (!source || !source.width || !source.height) throw new Error(t('capture.noInk'));
  const bounds = source.getBoundingClientRect();
  if (!bounds.width || !bounds.height) throw new Error(t('capture.notReady'));
  const scaleX = source.width / bounds.width,
    scaleY = source.height / bounds.height;
  const ink = document.createElement('canvas');
  ink.width = Math.max(1, Math.round(rect.width * scaleX));
  ink.height = Math.max(1, Math.round(rect.height * scaleY));
  ink
    .getContext('2d')
    .drawImage(
      source,
      Math.round((rect.x - bounds.left) * scaleX),
      Math.round((rect.y - bounds.top) * scaleY),
      ink.width,
      ink.height,
      0,
      0,
      ink.width,
      ink.height,
    );
  return ink;
}

export async function mergeDesktopInk(image, ink) {
  if (!ink) return image;
  const canvas = document.createElement('canvas');
  canvas.width = image.pixelWidth;
  canvas.height = image.pixelHeight;
  const context = canvas.getContext('2d', { alpha: false });
  if (image.rgba) {
    const source = image.rgba.data || image.rgba;
    const bytes = ArrayBuffer.isView(source)
      ? new Uint8ClampedArray(source.buffer, source.byteOffset, source.byteLength)
      : Uint8ClampedArray.from(source);
    if (bytes.length !== canvas.width * canvas.height * 4) throw new Error(t('capture.incomplete'));
    context.putImageData(new ImageData(bytes, canvas.width, canvas.height), 0, 0);
  } else {
    const bitmap = new Image();
    bitmap.src = image.dataUrl;
    await bitmap.decode();
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }
  context.drawImage(ink, 0, 0, canvas.width, canvas.height);
  return {
    ...image,
    dataUrl: undefined,
    rgba: context.getImageData(0, 0, canvas.width, canvas.height).data,
    includesAnnotations: true,
  };
}
