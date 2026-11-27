const { t } = require('./i18n.cjs');
const os = require('node:os');
// WDA_EXCLUDEFROMCAPTURE exists from Windows 10 2004 (build 19041); before
// that, content protection paints the window black instead of hiding it.
function canExcludeFromCapture(win) {
  if (process.platform !== 'win32') return false;
  if (
    typeof win.setContentProtection !== 'function' ||
    typeof win.isContentProtected !== 'function'
  )
    return false;
  const [major, , build] = os.release().split('.').map(Number);
  return major > 10 || (major === 10 && build >= 19041);
}
// Capture only on an explicit region-zoom request. Images stay in memory.
module.exports = async function captureRegion(
  { win, screen, desktopCapturer, nativeCapture, shouldRestoreOverlay = () => true },
  rect,
) {
  if (
    !rect ||
    !['x', 'y', 'width', 'height'].every((key) => Number.isFinite(rect[key])) ||
    rect.width <= 0 ||
    rect.height <= 0
  )
    throw new Error(t('capture.invalidRegion'));
  const bounds = win.getBounds();
  const left = Math.max(0, Math.min(bounds.width, rect.x)),
    top = Math.max(0, Math.min(bounds.height, rect.y));
  const right = Math.max(0, Math.min(bounds.width, rect.x + rect.width)),
    bottom = Math.max(0, Math.min(bounds.height, rect.y + rect.height));
  if (right - left < 12 || bottom - top < 12) throw new Error(t('capture.tooSmall'));
  const display = screen.getDisplayMatching(bounds);
  const density = display.scaleFactor || 1;
  const started = performance.now();
  const nativeRegion = () => {
    const dip = {
      x: bounds.x + left,
      y: bounds.y + top,
      width: right - left,
      height: bottom - top,
    };
    const physical = screen.dipToScreenRect(win, dip);
    const result = nativeCapture.capture({
      x: Math.round(physical.x),
      y: Math.round(physical.y),
      width: Math.round(physical.width),
      height: Math.round(physical.height),
    });
    return {
      ...result,
      width: right - left,
      height: bottom - top,
      backend: 'windows-region',
      captureMs: performance.now() - started,
    };
  };
  // No flicker: instead of hiding the overlay, exclude it from capture
  // (WDA_EXCLUDEFROMCAPTURE, Windows 10 2004+). GDI then sees the desktop
  // behind it while the overlay stays on screen. A hidden overlay needs nothing.
  const visible = typeof win.isVisible === 'function' ? win.isVisible() : true;
  if (nativeCapture && (!visible || canExcludeFromCapture(win))) {
    if (!visible) {
      nativeCapture.flush();
      return nativeRegion();
    }
    const wasProtected = win.isContentProtected();
    try {
      if (!wasProtected) win.setContentProtection(true);
      nativeCapture.flush();
      return nativeRegion();
    } finally {
      if (!wasProtected && !win.isDestroyed()) win.setContentProtection(false);
    }
  }
  try {
    // Capture the desktop without overlay chrome; the renderer separately snapshots
    // the ink canvas and composites it back at the original pixel resolution.
    win.hide();
    if (nativeCapture) {
      // Wait for the hide to compose, rather than sleeping a fixed 160ms.
      nativeCapture.flush();
      return nativeRegion();
    }
    await new Promise((resolve) => setTimeout(resolve, 160));
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      fetchWindowIcons: false,
      thumbnailSize: {
        width: Math.round(display.bounds.width * density),
        height: Math.round(display.bounds.height * density),
      },
    });
    const source = sources.find((value) => String(value.display_id) === String(display.id));
    if (!source || source.thumbnail.isEmpty()) throw new Error(t('capture.denied'));
    const size = source.thumbnail.getSize();
    const scaleX = size.width / bounds.width,
      scaleY = size.height / bounds.height;
    const x = Math.floor(left * scaleX),
      y = Math.floor(top * scaleY);
    const crop = {
      x,
      y,
      width: Math.min(size.width - x, Math.ceil(right * scaleX) - x),
      height: Math.min(size.height - y, Math.ceil(bottom * scaleY) - y),
    };
    const image = source.thumbnail.crop(crop);
    return {
      dataUrl: image.toDataURL(),
      width: right - left,
      height: bottom - top,
      pixelWidth: crop.width,
      pixelHeight: crop.height,
      backend: 'electron-fallback',
      captureMs: performance.now() - started,
    };
  } finally {
    if (!win.isDestroyed() && shouldRestoreOverlay()) {
      win.show();
      win.focus();
    }
  }
};
