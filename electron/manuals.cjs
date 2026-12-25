// Manual CMS storage (main process). Each manual is a folder:
//   <userData>/manuals/<manualId>/manual.json
//   <userData>/manuals/<manualId>/assets/<assetId>.<ext>
// The renderer owns the document schema (src/features/manuals/model/schema.js);
// this module stores whole documents, stamps authorship/time, copies image
// assets in and serves them on the inkdesk-asset:// protocol. Paths are built
// only from validated ids, never from renderer-supplied paths.
//
// createManualStore({ root, user, trash, now }) is pure Node and is what
// tests/manuals-store.cjs exercises; registerManualIpc wires it to Electron.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const ID = /^[a-z0-9][a-z0-9-]{5,63}$/;
const ASSET_FILE = /^[a-z0-9][a-z0-9-]{5,63}\.(png|jpg|webp|gif|svg)$/;
const MIME_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};
const EXT_MIME = Object.fromEntries(Object.entries(MIME_EXT).map(([m, e]) => [e, m]));
const MAX_DOCUMENT = 20 * 1024 * 1024;
const MAX_ASSET = 25 * 1024 * 1024;
const SCHEME = 'inkdesk-asset';

const newId = (prefix) =>
  `${prefix}-${Date.now().toString(36)}${crypto.randomBytes(6).toString('hex')}`;

function assertId(id, label = 'manual id') {
  if (typeof id !== 'string' || !ID.test(id)) throw new Error(`Invalid ${label}`);
  return id;
}

async function writeDurably(file, content) {
  const tmp = file + '.tmp',
    handle = await fs.open(tmp, 'w');
  try {
    await handle.writeFile(content);
    await handle.sync();
  } finally {
    await handle.close();
  }
  // Antivirus or the indexer can briefly lock the target on Windows.
  for (let attempt = 0; ; attempt++) {
    try {
      return await fs.rename(tmp, file);
    } catch (error) {
      if (attempt >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
    }
  }
}

function summarize(doc) {
  const chapters = Array.isArray(doc.chapters) ? doc.chapters : [];
  const contentPages = chapters.reduce(
    (sum, c) => sum + (Array.isArray(c?.pages) ? c.pages.length : 0),
    0,
  );
  return {
    id: doc.id,
    title: String(doc.title ?? ''),
    subtitle: String(doc.subtitle ?? ''),
    product: String(doc.product ?? ''),
    version: String(doc.version ?? ''),
    language: String(doc.language ?? 'ja'),
    status: String(doc.status ?? 'draft'),
    accentColor: String(doc.accentColor ?? '#2457D6'),
    kind: doc.kind === 'document' ? 'document' : 'manual',
    // Builder documents: page frames. Manuals: cover + contents + content
    // pages + Support & Legal (before pagination).
    pages:
      doc.kind === 'document'
        ? (Array.isArray(doc.scene?.elements) ? doc.scene.elements : []).filter(
            (e) => e && e.type === 'frame' && !e.isDeleted && !e.customData?.inkdesk?.page?.master,
          ).length
        : contentPages + 3,
    chapters: chapters.length,
    createdBy: String(doc.createdBy ?? ''),
    updatedBy: String(doc.updatedBy ?? ''),
    createdAt: String(doc.createdAt ?? ''),
    updatedAt: String(doc.updatedAt ?? ''),
  };
}

function createManualStore({ root, user = '', trash, now = () => new Date() }) {
  const dir = (id) => path.join(root, assertId(id));
  const docPath = (id) => path.join(dir(id), 'manual.json');
  const statePath = path.join(root, 'state.json');
  // One write at a time per manual; saves from a fast autosave never interleave.
  const queues = new Map();
  const serialize = (id, task) => {
    const run = (queues.get(id) || Promise.resolve()).catch(() => {}).then(task);
    queues.set(id, run);
    return run.finally(() => {
      if (queues.get(id) === run) queues.delete(id);
    });
  };

  async function exists(file) {
    try {
      await fs.access(file);
      return true;
    } catch {
      return false;
    }
  }

  async function read(id) {
    const content = await fs.readFile(docPath(id), 'utf8');
    const doc = JSON.parse(content);
    if (doc.id !== id) throw new Error('Manual id does not match its folder');
    return doc;
  }

  function serializeDoc(doc) {
    const content = JSON.stringify(doc, null, 1);
    if (Buffer.byteLength(content) > MAX_DOCUMENT) throw new Error('Manual is too large');
    return content;
  }

  function validateDoc(doc) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc))
      throw new Error('Manual must be an object');
    assertId(doc.id);
    if (!Array.isArray(doc.chapters)) throw new Error('Manual chapters must be an array');
  }

  return {
    root,
    user,
    async list() {
      await fs.mkdir(root, { recursive: true });
      const entries = await fs.readdir(root, { withFileTypes: true });
      const out = [];
      for (const entry of entries) {
        if (!entry.isDirectory() || !ID.test(entry.name)) continue;
        try {
          out.push(summarize(await read(entry.name)));
        } catch (error) {
          if (error.code === 'ENOENT') continue;
          out.push({ id: entry.name, title: entry.name, broken: String(error.message) });
        }
      }
      return out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    },
    get: (id) => read(id),
    async create(doc) {
      validateDoc(doc);
      return serialize(doc.id, async () => {
        if (await exists(dir(doc.id))) throw new Error('Manual already exists');
        const at = now().toISOString();
        const stored = {
          ...doc,
          createdBy: user,
          updatedBy: user,
          createdAt: at,
          updatedAt: at,
          assets: doc.assets || {},
        };
        const content = serializeDoc(stored);
        await fs.mkdir(path.join(dir(doc.id), 'assets'), { recursive: true });
        await writeDurably(docPath(doc.id), content);
        return stored;
      });
    },
    async save(doc) {
      validateDoc(doc);
      return serialize(doc.id, async () => {
        const previous = await read(doc.id);
        const stored = {
          ...doc,
          createdBy: previous.createdBy ?? user,
          createdAt: previous.createdAt ?? now().toISOString(),
          updatedBy: user,
          updatedAt: now().toISOString(),
        };
        await writeDurably(docPath(doc.id), serializeDoc(stored));
        return { updatedAt: stored.updatedAt, updatedBy: stored.updatedBy };
      });
    },
    async duplicate(id, { title } = {}) {
      const source = await read(id);
      const copyId = newId('mn');
      await fs.cp(dir(id), dir(copyId), {
        recursive: true,
        filter: (src) => !src.endsWith('.tmp'),
      });
      const at = now().toISOString();
      const copy = {
        ...source,
        id: copyId,
        title: typeof title === 'string' ? title : source.title,
        status: 'draft',
        createdBy: user,
        updatedBy: user,
        createdAt: at,
        updatedAt: at,
      };
      await writeDurably(docPath(copyId), serializeDoc(copy));
      return summarize(copy);
    },
    async remove(id) {
      const folder = dir(id);
      if (!(await exists(folder))) return false;
      // Recycle Bin, not a permanent delete.
      await trash(folder);
      return true;
    },
    async addAsset(id, { bytes, mime, width, height } = {}) {
      const ext = MIME_EXT[mime];
      if (!ext) throw new Error('Unsupported image type');
      const buffer = Buffer.from(bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes);
      if (!buffer.length || buffer.length > MAX_ASSET)
        throw new Error('Image is empty or too large');
      if (!(await exists(docPath(id)))) throw new Error('Manual not found');
      const assetId = newId('as');
      const file = `${assetId}.${ext}`;
      await fs.mkdir(path.join(dir(id), 'assets'), { recursive: true });
      await writeDurably(path.join(dir(id), 'assets', file), buffer);
      return {
        id: assetId,
        mime,
        width: Math.max(0, Math.round(Number(width) || 0)),
        height: Math.max(0, Math.round(Number(height) || 0)),
        file,
      };
    },
    /** Absolute path of an asset file, or null when the request is not valid. */
    assetPath(manualId, file) {
      if (!ID.test(manualId || '') || !ASSET_FILE.test(file || '')) return null;
      return path.join(root, manualId, 'assets', file);
    },
    /** Bytes of an asset (the screenshot editor needs the image data). */
    async readAsset(manualId, file) {
      const target = this.assetPath(manualId, file);
      if (!target) throw new Error('Invalid asset');
      return fs.readFile(target);
    },
    async isSeeded() {
      try {
        return JSON.parse(await fs.readFile(statePath, 'utf8')).seeded === true;
      } catch {
        return false;
      }
    },
    async markSeeded() {
      await fs.mkdir(root, { recursive: true });
      await writeDurably(statePath, JSON.stringify({ seeded: true }));
      return true;
    },
  };
}

/** Must run before app 'ready'. */
function registerAssetScheme(protocol) {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true },
    },
  ]);
}

/**
 * Wires the store to IPC and the asset protocol. `isTrusted(event)` limits
 * the channels to the Manual CMS / print windows.
 */
function registerManualIpc({ ipcMain, protocol, store, isTrusted, openWindow, exporter, ai }) {
  const handle = (channel, fn) =>
    ipcMain.handle(channel, async (event, ...args) => {
      if (!isTrusted(event)) throw new Error('Not allowed');
      return fn(...args);
    });
  handle('manuals:user', () => store.user);
  handle('manuals:list', () => store.list());
  handle('manuals:get', (id) => store.get(id));
  handle('manuals:create', (doc) => store.create(doc));
  handle('manuals:save', (doc) => store.save(doc));
  handle('manuals:duplicate', (id, options) => store.duplicate(id, options));
  handle('manuals:remove', (id) => store.remove(id));
  handle('manuals:asset-add', (id, asset) => store.addAsset(id, asset));
  handle('manuals:asset-read', (id, file) => store.readAsset(id, file));
  handle('manuals:seeded', () => store.isSeeded());
  handle('manuals:mark-seeded', () => store.markSeeded());
  // Opening the CMS window is allowed from the overlay too (dock menu).
  ipcMain.handle('manuals:open-window', () => openWindow());

  if (exporter) {
    // PDF export, requested by the CMS window; progress goes back to it.
    ipcMain.handle('manuals:export', async (event, request = {}) => {
      if (!isTrusted(event)) throw new Error('Not allowed');
      const requestId = String(request.requestId ?? '');
      return exporter.exportPdf(request, (stage) => {
        if (!event.sender.isDestroyed?.())
          event.sender.send('manuals:export-progress', { requestId, stage });
      });
    });
    handle('manuals:export-open', (filePath, reveal) => exporter.open(filePath, reveal === true));
    // One manual (the edited document, or a stored id) → one .toon text file.
    handle('manuals:export-toon', (request) => exporter.exportToon(request ?? {}));
    // A .toon (or JSON) file picked in an open dialog → a new manual.
    handle('manuals:import-toon', () => exporter.importToon());
    // The hidden print window: only it may read its job and report back.
    const printHandle = (channel, fn) =>
      ipcMain.handle(channel, async (event, ...args) => {
        if (!exporter.owns(event.sender)) throw new Error('Not allowed');
        return fn(event.sender, ...args);
      });
    printHandle('manuals:print-job', (sender, jobId) => exporter.printJob(sender, String(jobId)));
    printHandle('manuals:print-ready', (sender, jobId, info) =>
      exporter.printReady(sender, String(jobId), info),
    );
    printHandle('manuals:print-failed', (sender, jobId, message) =>
      exporter.printFailed(sender, String(jobId), message),
    );
  }

  if (ai) {
    // Generate with AI (electron/ai-generate.cjs): key/model settings, source
    // files picked in its own dialog, one streamed generation per request.
    handle('manuals:ai-status', () => ai.status());
    handle('manuals:ai-configure', (update) => ai.configure(update ?? {}));
    handle('manuals:ai-pick-sources', () => ai.pickSources());
    handle('manuals:ai-cancel', (requestId) => ai.cancel(requestId));
    handle('manuals:ai-save-toon', (request) => ai.saveToon(request ?? {}));
    ipcMain.handle('manuals:ai-generate-page', async (event, request = {}) => {
      if (!isTrusted(event)) throw new Error('Not allowed');
      const requestId = String(request.requestId ?? '');
      return ai.generatePage(request, (progress) => {
        if (!event.sender.isDestroyed?.())
          event.sender.send('manuals:ai-progress', { requestId, ...progress });
      });
    });
    ipcMain.handle('manuals:ai-generate', async (event, request = {}) => {
      if (!isTrusted(event)) throw new Error('Not allowed');
      const requestId = String(request.requestId ?? '');
      return ai.generate(request, (progress) => {
        if (!event.sender.isDestroyed?.())
          event.sender.send('manuals:ai-progress', { requestId, ...progress });
      });
    });
  }

  protocol.handle(SCHEME, async (request) => {
    const url = new URL(request.url);
    // inkdesk-asset://m/<manualId>/<file>
    const [manualId, file] = url.pathname.replace(/^\/+/, '').split('/');
    const target = url.hostname === 'm' ? store.assetPath(manualId, file) : null;
    if (!target) return new Response('Bad request', { status: 400 });
    try {
      const body = await fs.readFile(target);
      return new Response(body, {
        headers: {
          'content-type': EXT_MIME[path.extname(file).slice(1)],
          // SVG assets are shown as images only; never let them run anything.
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
          'x-content-type-options': 'nosniff',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

const assetUrl = (manualId, file) => `${SCHEME}://m/${manualId}/${file}`;

module.exports = {
  createManualStore,
  registerAssetScheme,
  registerManualIpc,
  summarize,
  assetUrl,
  SCHEME,
  MIME_EXT,
};
