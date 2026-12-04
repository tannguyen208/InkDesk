// Manual CMS → PDF. The CMS window sends the document it is editing (or a
// manual id, from the list); this module asks where to save, renders the
// manual in a hidden window with the same page templates and pagination as
// Preview (manuals.html#/print/<jobId>), waits for that window to report that
// layout, fonts and images are final, then prints it with Chromium's
// printToPDF (A4, backgrounds, bookmarks from headings, TOC links).
// Builder documents can also be saved as one self-contained HTML file (the
// same page markup plus a contents sidebar; electron/html-export.cjs).
//
// Factory-injected (BrowserWindow, dialog, shell, ...) so tests can drive it.
const path = require('node:path');
const crypto = require('node:crypto');
const { buildHtml, COLLECT_SCRIPT } = require('./html-export.cjs');

const READY_TIMEOUT_MS = 60000;
const ID = /^[a-z0-9][a-z0-9-]{5,63}$/;

/** "3Dイラスト 基本操作マニュアル Ver. 1.20.00" → a safe Windows file name. */
function safeFileName(name, ext = 'pdf') {
  const cleaned = String(name || 'manual')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 120);
  const base = cleaned || 'manual';
  return base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`;
}

/** Document Builder export options (sanitized; the print view re-checks them). */
function normalizeDocumentOptions(o = {}) {
  const int = (v, d) => (Number.isInteger(Number(v)) && Number(v) >= 1 ? Number(v) : d);
  return {
    range: ['all', 'current', 'selected', 'range', 'chapter', 'section'].includes(o.range)
      ? o.range
      : 'all',
    from: int(o.from, 1),
    to: int(o.to, 9999),
    pageIds: Array.isArray(o.pageIds)
      ? o.pageIds.filter((x) => typeof x === 'string').slice(0, 5000)
      : [],
    nodeId: typeof o.nodeId === 'string' ? o.nodeId : null,
    dpi: [96, 150, 300, 600].includes(Number(o.dpi)) ? Number(o.dpi) : 300,
    watermark: typeof o.watermark === 'string' ? o.watermark.slice(0, 60) : '',
    bookmarks: o.bookmarks !== false,
    format: o.format === 'html' ? 'html' : 'pdf',
  };
}

function normalizeOptions(options = {}) {
  return {
    cover: options.cover !== false,
    contents: options.contents !== false,
    support: options.support !== false,
    language: ['ja', 'en', 'vi'].includes(options.language) ? options.language : null,
  };
}

module.exports = function createManualExport({
  BrowserWindow,
  dialog,
  shell,
  app,
  fs = require('node:fs/promises'),
  store,
  devUrl,
  distDir,
  parentWindow = () => null,
  readyTimeoutMs = READY_TIMEOUT_MS,
}) {
  const jobs = new Map(); // jobId → { manual, options, window, ready, fail }
  const exported = new Set(); // files this session wrote (open/reveal is limited to them)

  function load(win, jobId) {
    if (devUrl) return win.loadURL(new URL(`manuals.html#/print/${jobId}`, devUrl).href);
    return win.loadFile(path.join(distDir, 'manuals.html'), { hash: `/print/${jobId}` });
  }

  const owns = (webContents) =>
    [...jobs.values()].some(
      (job) => job.window && !job.window.isDestroyed() && job.window.webContents === webContents,
    );

  /**
   * @param {{ manual?: object, manualId?: string, options?: object, fileName?: string }} request
   * @param {(stage: string) => void} progress  'save-dialog' | 'layout' | 'pdf' | 'write'
   * @returns {Promise<{ status: 'saved', filePath, pages, bytes } | { status: 'canceled' }>}
   */
  async function exportPdf(request = {}, progress = () => {}) {
    const manual = request.manual ?? (await store.get(String(request.manualId)));
    if (!manual || typeof manual !== 'object' || !ID.test(manual.id || ''))
      throw new Error('Invalid manual');
    const options =
      manual.kind === 'document'
        ? normalizeDocumentOptions(request.options)
        : normalizeOptions(request.options);
    const html = options.format === 'html';
    // The web manual's contents sidebar is built from the bookmark headings.
    if (html) options.bookmarks = true;
    const ext = html ? 'html' : 'pdf';

    progress('save-dialog');
    const result = await dialog.showSaveDialog(parentWindow(), {
      defaultPath: path.join(app.getPath('documents'), safeFileName(request.fileName, ext)),
      filters: [
        html ? { name: 'HTML', extensions: ['html', 'htm'] } : { name: 'PDF', extensions: ['pdf'] },
      ],
    });
    if (result.canceled || !result.filePath) return { status: 'canceled' };
    const extOk = html ? /\.html?$/i : /\.pdf$/i;
    const filePath = extOk.test(result.filePath) ? result.filePath : `${result.filePath}.${ext}`;

    const jobId = `job-${crypto.randomBytes(8).toString('hex')}`;
    let ready, fail;
    const readyPromise = new Promise((resolve, reject) => {
      ready = resolve;
      fail = reject;
    });
    const job = { manual, options, window: null, ready, fail };
    jobs.set(jobId, job);
    progress('layout');
    let timer;
    try {
      job.window = new BrowserWindow({
        show: false,
        width: 900,
        height: 1200,
        webPreferences: {
          preload: path.join(__dirname, 'preload.cjs'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      job.window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      job.window.webContents.on('will-navigate', (event) => event.preventDefault());
      job.window.webContents.on('render-process-gone', () =>
        fail(new Error('The print view stopped')),
      );
      await load(job.window, jobId);
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Laying out the pages took too long')),
          readyTimeoutMs,
        );
      });
      const info = await Promise.race([readyPromise, timeout]);

      if (html) {
        progress('html');
        const page = await job.window.webContents.executeJavaScript(COLLECT_SCRIPT);
        const text = buildHtml({
          title: manual.title || request.fileName,
          lang: manual.language,
          root: page?.root,
          outline: page?.outline,
        });
        progress('write');
        await fs.writeFile(filePath, text, 'utf8');
        exported.add(path.resolve(filePath));
        const bytes = Buffer.byteLength(text);
        return { status: 'saved', filePath, pages: info.pages, bytes, format: 'html' };
      }

      progress('pdf');
      const data = await job.window.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        generateDocumentOutline: true,
        generateTaggedPDF: true,
      });

      progress('write');
      await fs.writeFile(filePath, data);
      exported.add(path.resolve(filePath));
      return { status: 'saved', filePath, pages: info.pages, bytes: data.length, format: 'pdf' };
    } finally {
      clearTimeout(timer);
      jobs.delete(jobId);
      if (job.window && !job.window.isDestroyed()) job.window.destroy();
    }
  }

  return {
    exportPdf,
    owns,
    safeFileName,
    /** Print window asks for its job (document + options). */
    printJob(webContents, jobId) {
      const job = jobs.get(jobId);
      if (!job || job.window?.webContents !== webContents) throw new Error('Unknown print job');
      return { manual: job.manual, options: job.options };
    },
    printReady(webContents, jobId, info = {}) {
      const job = jobs.get(jobId);
      if (job && job.window?.webContents === webContents)
        job.ready({ pages: Number(info.pages) || 0 });
    },
    printFailed(webContents, jobId, message) {
      const job = jobs.get(jobId);
      if (job && job.window?.webContents === webContents)
        job.fail(new Error(String(message || 'The print view failed')));
    },
    /** Opens or reveals a PDF this session exported (never an arbitrary path). */
    async open(filePath, reveal = false) {
      const resolved = path.resolve(String(filePath));
      if (!exported.has(resolved)) throw new Error('Not an exported file');
      if (reveal) return shell.showItemInFolder(resolved);
      const error = await shell.openPath(resolved);
      if (error) throw new Error(error);
      return true;
    },
  };
};

module.exports.safeFileName = safeFileName;
