// Screen recording of the overlay's monitor (desktop + drawings), for short
// demo clips. The renderer records with MediaRecorder from getDisplayMedia;
// this module decides what getDisplayMedia may capture and saves the clip.
//
// getDisplayMedia is only granted right after the overlay asked to record
// (`arm`, single use, a few seconds), only to the overlay window, and only for
// the monitor the overlay covers — never a picker, never another page.
//
// Factory-injected (desktopCapturer, dialog, shell, ...) so tests can drive it.
const path = require('node:path');

const ARM_MS = 8000;
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm' };

/** "InkDesk 2026-12-05 14.03.07" (local time). */
function clipName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `InkDesk ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}.${p(now.getMinutes())}.${p(now.getSeconds())}`;
}

/** File extension for a recorder MIME type ('video/mp4;codecs=avc1' → 'mp4'). */
function extensionFor(mimeType) {
  const base = String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  return TYPES[base] || null;
}

module.exports = function createScreenRecorder({
  win,
  desktopCapturer,
  dialog,
  shell,
  app,
  fs = require('node:fs/promises'),
  display = () => null,
  now = () => Date.now(),
}) {
  let armedUntil = 0;
  const saved = new Set();

  /** The overlay asks to record: the next getDisplayMedia (within ARM_MS) is granted. */
  function arm() {
    armedUntil = now() + ARM_MS;
    return true;
  }

  /** session.setDisplayMediaRequestHandler handler. */
  async function handleRequest(request, callback) {
    const fromOverlay =
      !win.isDestroyed() &&
      request?.frame &&
      win.webContents.mainFrame &&
      request.frame === win.webContents.mainFrame;
    const armed = now() <= armedUntil;
    armedUntil = 0;
    if (!fromOverlay || !armed) return callback({});
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 0, height: 0 },
      });
      const id = display()?.id;
      const source =
        sources.find((s) => id !== undefined && String(s.display_id) === String(id)) || sources[0];
      callback(source ? { video: source } : {});
    } catch {
      callback({});
    }
  }

  /** Saves a finished clip ({ data: ArrayBuffer | Uint8Array, mimeType }). */
  async function save({ data, mimeType } = {}) {
    const ext = extensionFor(mimeType);
    if (!ext) throw new Error('Unsupported video format');
    const bytes = Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data || []);
    if (!bytes.length) throw new Error('The recording is empty');
    if (bytes.length > MAX_BYTES) throw new Error('The recording is too large');
    const result = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('videos'), `${clipName(new Date(now()))}.${ext}`),
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (result.canceled || !result.filePath) return { status: 'canceled' };
    const filePath = result.filePath.toLowerCase().endsWith(`.${ext}`)
      ? result.filePath
      : `${result.filePath}.${ext}`;
    await fs.writeFile(filePath, bytes);
    saved.add(path.resolve(filePath));
    return { status: 'saved', filePath, name: path.basename(filePath), bytes: bytes.length };
  }

  /** Opens or reveals a clip this session saved (never an arbitrary path). */
  async function open(filePath, reveal = false) {
    const resolved = path.resolve(String(filePath));
    if (!saved.has(resolved)) throw new Error('Not a saved recording');
    if (reveal) return shell.showItemInFolder(resolved);
    const error = await shell.openPath(resolved);
    if (error) throw new Error(error);
    return true;
  }

  return { arm, handleRequest, save, open };
};

module.exports.clipName = clipName;
module.exports.extensionFor = extensionFor;
