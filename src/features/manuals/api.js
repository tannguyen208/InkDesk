// Manual CMS data access. In Electron it calls the main process
// (window.inkdesk.manuals → electron/manuals.cjs). Without Electron
// (npm run dev:web, renderer tests against vite preview) it falls back to an
// in-browser store in localStorage with data: URLs for images, so the screens
// can be developed and tested in a plain browser.
import { normalizeManual } from './model/schema.js';
import { buildSampleManual } from './seed/sampleManual.js';

const bridge = typeof window !== 'undefined' ? window.inkdesk?.manuals : undefined;

function summarize(doc) {
  const pages = (doc.chapters || []).reduce((sum, c) => sum + (c.pages?.length || 0), 0);
  return {
    id: doc.id,
    title: doc.title,
    subtitle: doc.subtitle,
    product: doc.product,
    version: doc.version,
    language: doc.language,
    status: doc.status,
    accentColor: doc.accentColor,
    kind: doc.kind === 'document' ? 'document' : 'manual',
    // Builder documents: one page per page frame; manuals: cover + contents + pages + support.
    pages:
      doc.kind === 'document'
        ? (doc.scene?.elements || []).filter(
            (e) => e?.type === 'frame' && !e.isDeleted && !e.customData?.inkdesk?.page?.master,
          ).length
        : pages + 3,
    chapters: doc.chapters?.length || 0,
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function browserBackend() {
  const KEY = 'inkdesk.manuals.dev';
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || { manuals: {}, assets: {}, seeded: false };
    } catch {
      return { manuals: {}, assets: {}, seeded: false };
    }
  };
  const write = (state) => localStorage.setItem(KEY, JSON.stringify(state));
  const user = 'browser';
  const now = () => new Date().toISOString();
  const copy = (value) => structuredClone(value);
  const randomId = (prefix) =>
    `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return {
    kind: 'browser',
    user: async () => user,
    list: async () =>
      Object.values(read().manuals)
        .map(summarize)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))),
    get: async (id) => {
      const doc = read().manuals[id];
      if (!doc) throw new Error('Manual not found');
      return copy(doc);
    },
    create: async (doc) => {
      const state = read();
      if (state.manuals[doc.id]) throw new Error('Manual already exists');
      const at = now();
      const stored = {
        ...copy(doc),
        createdBy: user,
        updatedBy: user,
        createdAt: at,
        updatedAt: at,
      };
      state.manuals[doc.id] = stored;
      write(state);
      return copy(stored);
    },
    save: async (doc) => {
      const state = read();
      const previous = state.manuals[doc.id];
      if (!previous) throw new Error('Manual not found');
      const stored = {
        ...copy(doc),
        createdBy: previous.createdBy,
        createdAt: previous.createdAt,
        updatedBy: user,
        updatedAt: now(),
      };
      state.manuals[doc.id] = stored;
      write(state);
      return { updatedAt: stored.updatedAt, updatedBy: user };
    },
    duplicate: async (id, { title } = {}) => {
      const state = read();
      const source = state.manuals[id];
      if (!source) throw new Error('Manual not found');
      const at = now();
      const doc = {
        ...copy(source),
        id: randomId('mn'),
        title: title ?? source.title,
        status: 'draft',
        createdBy: user,
        updatedBy: user,
        createdAt: at,
        updatedAt: at,
      };
      state.manuals[doc.id] = doc;
      for (const [key, url] of Object.entries(state.assets))
        if (key.startsWith(id + '/')) state.assets[doc.id + key.slice(id.length)] = url;
      write(state);
      return summarize(doc);
    },
    remove: async (id) => {
      const state = read();
      if (!state.manuals[id]) return false;
      delete state.manuals[id];
      for (const key of Object.keys(state.assets))
        if (key.startsWith(id + '/')) delete state.assets[key];
      write(state);
      return true;
    },
    addAsset: async (id, { bytes, mime, width, height }) => {
      const blob = new Blob([bytes], { type: mime });
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      const assetId = randomId('as');
      const file = `${assetId}.${mime.split('/')[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg')}`;
      const state = read();
      state.assets[`${id}/${file}`] = url;
      write(state);
      return { id: assetId, mime, width, height, file };
    },
    assetUrl: (manualId, file) => read().assets[`${manualId}/${file}`] || '',
    isSeeded: async () => read().seeded,
    markSeeded: async () => {
      const state = read();
      state.seeded = true;
      write(state);
      return true;
    },
  };
}

function electronBackend() {
  return {
    kind: 'electron',
    ...bridge,
    assetUrl: (manualId, file) => `inkdesk-asset://m/${manualId}/${file}`,
  };
}

const backend = bridge ? electronBackend() : browserBackend();

export const api = {
  kind: backend.kind,
  user: () => backend.user(),
  list: () => backend.list(),
  get: async (id) => {
    const raw = await backend.get(id);
    if (raw?.kind === 'document') {
      const error = new Error('This is a Document Builder document');
      error.code = 'document';
      throw error;
    }
    return normalizeManual(raw);
  },
  /** The stored record as it is (Document Builder normalizes its own kind). */
  getRaw: (id) => backend.get(id),
  create: (doc) => backend.create(doc),
  save: (doc) => backend.save(doc),
  duplicate: (id, options) => backend.duplicate(id, options),
  remove: (id) => backend.remove(id),
  addAsset: (id, asset) => backend.addAsset(id, asset),
  /**
   * The image data of an Asset as a Blob (the screenshot editor needs the
   * bytes). In the app it is read by the main process over IPC: fetch() of
   * the inkdesk-asset: scheme is not allowed by the page's CSP.
   */
  assetBlob: async (manualId, asset) => {
    if (!asset) throw new Error('Missing image');
    if (bridge?.readAsset) {
      const bytes = await bridge.readAsset(manualId, asset.file);
      return new Blob([bytes], { type: asset.mime || 'image/png' });
    }
    return (await fetch(backend.assetUrl(manualId, asset.file))).blob();
  },
  /** URL for an Asset of a manual (inkdesk-asset:// in Electron). */
  assetUrl: (manualId, asset) => (asset ? backend.assetUrl(manualId, asset.file) : ''),
  /** PDF export runs in the desktop app only (Chromium printToPDF in the main process). */
  canExport: !!bridge?.exportPdf,
  exportPdf: (request) => {
    if (!bridge?.exportPdf) {
      const error = new Error('PDF export needs the InkDesk desktop app');
      error.code = 'unsupported';
      return Promise.reject(error);
    }
    return bridge.exportPdf(request);
  },
  /** One manual → one .toon file ({ manual } or { manualId }); desktop app only. */
  canExportToon: !!bridge?.exportToon,
  exportToon: (request = {}) => bridge.exportToon(request),
  /** .toon / .json file → a new manual (new id); desktop app only. */
  canImport: !!bridge?.importToon,
  importToon: () => bridge.importToon(),
  /** Generate with AI (Claude writes a manual spec in TOON); desktop app only. */
  ai: bridge?.ai ?? null,
  onExportProgress: (callback) => bridge?.onExportProgress?.(callback) ?? (() => {}),
  openExported: (filePath, reveal) => bridge.openExported(filePath, reveal),
  printJob: (jobId) => bridge.printJob(jobId),
  printReady: (jobId, info) => bridge.printReady(jobId, info),
  printFailed: (jobId, message) => bridge.printFailed(jobId, message),
};

/**
 * First run: create the sample manual once. Never again after the user
 * deletes it (the flag is stored with the manuals).
 */
let seeding = null;
export function ensureSeeded() {
  seeding ??= seed().finally(() => (seeding = null));
  return seeding;
}
async function seed() {
  if (await backend.isSeeded()) return false;
  const existing = await backend.list();
  if (!existing.length) {
    const user = await backend.user();
    const doc = await buildSampleManual({
      user,
      create: (manual) => backend.create(manual),
      addAsset: (id, asset) => backend.addAsset(id, asset),
    });
    await backend.save(doc);
  }
  await backend.markSeeded();
  return !existing.length;
}
