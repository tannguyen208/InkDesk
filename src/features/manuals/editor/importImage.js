// Copies an image (file picker, drop, or clipboard paste) into the manual's
// asset folder and returns its Asset record. Size is measured in the renderer
// so annotations can keep relative coordinates.
import { api } from '../api.js';

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];
export const IMAGE_ACCEPT = IMAGE_TYPES.join(',');

function measure(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Not a readable image'));
    };
    image.src = url;
  });
}

/** @param {Blob} blob */
export async function importImage(manualId, blob) {
  if (!IMAGE_TYPES.includes(blob.type))
    throw new Error(`Unsupported image type: ${blob.type || '?'}`);
  const { width, height } = await measure(blob);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return api.addAsset(manualId, { bytes, mime: blob.type, width, height });
}
