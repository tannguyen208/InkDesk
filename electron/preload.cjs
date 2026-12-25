const { contextBridge, ipcRenderer } = require('electron');
const commandListeners = new Set(),
  queuedCommands = [];
ipcRenderer.on('command', (_event, command) => {
  if (!commandListeners.size) {
    queuedCommands.push(command);
    if (queuedCommands.length > 20) queuedCommands.shift();
  } else for (const callback of commandListeners) callback(command);
});
contextBridge.exposeInMainWorld('inkdesk', {
  isTest: process.argv.includes('--inkdesk-test'),
  selectDisplay: (id) => ipcRenderer.invoke('overlay:display', id),
  getLiveZoom: () => ipcRenderer.invoke('live:get'),
  liveZoom: (action, value) => ipcRenderer.invoke('live:command', { action, value }),
  setLiveShortcuts: (config) => ipcRenderer.invoke('live:shortcuts', config),
  getZoomMode: () => ipcRenderer.invoke('zoom-mode:get'),
  getUiScale: () => ipcRenderer.invoke('ui:scale'),
  onUiScale: (callback) => {
    const fn = (_event, state) => callback(state);
    ipcRenderer.on('ui:scale', fn);
    return () => ipcRenderer.removeListener('ui:scale', fn);
  },
  setZoomMode: (mode) => ipcRenderer.invoke('zoom-mode:set', String(mode)),
  setLanguage: (code) => ipcRenderer.invoke('app:language', String(code)),
  getShortcuts: () => ipcRenderer.invoke('shortcuts:get'),
  setShortcut: (action, accelerator) =>
    ipcRenderer.invoke('shortcuts:set', { action, accelerator }),
  captureShortcuts: (value) => ipcRenderer.invoke('shortcuts:capture', value === true),
  onShortcuts: (callback) => {
    const fn = (_event, state) => callback(state);
    ipcRenderer.on('shortcuts:changed', fn);
    return () => ipcRenderer.removeListener('shortcuts:changed', fn);
  },
  onLiveZoom: (callback) => {
    const fn = (_event, state) => callback(state);
    ipcRenderer.on('live:changed', fn);
    return () => ipcRenderer.removeListener('live:changed', fn);
  },
  onLiveError: (callback) => {
    const fn = (_event, message) => callback(message);
    ipcRenderer.on('live:error', fn);
    return () => ipcRenderer.removeListener('live:error', fn);
  },
  getMode: () => ipcRenderer.invoke('mode:get'),
  togglePassThrough: () => ipcRenderer.invoke('pass:toggle'),
  startDrawing: () => ipcRenderer.invoke('pass:draw'),
  setInteractiveRegions: (regions) => ipcRenderer.send('overlay:regions', regions),
  setInteractionLock: (value) => ipcRenderer.send('overlay:lock', value),
  captureRegion: (rect) => ipcRenderer.invoke('zoom:capture', rect),
  // Screen recording: arm, then getDisplayMedia; save the finished clip.
  armRecording: () => ipcRenderer.invoke('record:arm'),
  saveRecording: (clip) => ipcRenderer.invoke('record:save', clip),
  openRecording: (filePath, reveal = false) =>
    ipcRenderer.invoke('record:open', String(filePath), reveal === true),
  setSnipActive: (value) => ipcRenderer.send('snip:active', value === true),
  setListingActive: (value) => ipcRenderer.send('listing:active', value === true),
  setRadialActive: (value) => ipcRenderer.send('radial:active', value === true),
  listSnipWindows: () => ipcRenderer.invoke('snip:windows'),
  snipOutput: (content, save = true) => ipcRenderer.invoke('snip:output', { content, save }),
  // Asks the main process to run the update flow (native dialogs).
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  // Settings → Updates: { mode: 'manual' | 'startup', current, supported, … }.
  getUpdateState: () => ipcRenderer.invoke('update:state'),
  setUpdateMode: (mode) => ipcRenderer.invoke('update:set-mode', String(mode)),
  hide: () => ipcRenderer.invoke('window:hide'),
  close: () => ipcRenderer.send('window:close'),
  onBeforeClose: (callback) => {
    const fn = () => Promise.resolve(callback()).finally(() => ipcRenderer.send('window:flushed'));
    ipcRenderer.on('window:flush', fn);
    return () => ipcRenderer.removeListener('window:flush', fn);
  },
  open: () => ipcRenderer.invoke('file:open'),
  save: (content, name, extension) => ipcRenderer.invoke('file:save', { content, name, extension }),
  readLastRemoved: () => ipcRenderer.invoke('removed:read'),
  writeLastRemoved: (content) => ipcRenderer.invoke('removed:write', content),
  completeStash: (id, error) => ipcRenderer.send('scene:stash-complete', { id, error }),
  readRecovery: () => ipcRenderer.invoke('recovery:read'),
  writeRecovery: (content) => ipcRenderer.invoke('recovery:write', content),
  onMode: (callback) => {
    const fn = (_event, mode) => callback(mode);
    ipcRenderer.on('mode:changed', fn);
    return () => ipcRenderer.removeListener('mode:changed', fn);
  },
  // Manual CMS (manuals.html). The main process only answers these from the
  // CMS window, except openWindow (used by the overlay's dock menu).
  manuals: {
    openWindow: () => ipcRenderer.invoke('manuals:open-window'),
    // Manual CMS mode of the overlay window (true = Manuals, false = drawing).
    setMode: (value) => ipcRenderer.invoke('manuals:mode', value === true),
    user: () => ipcRenderer.invoke('manuals:user'),
    list: () => ipcRenderer.invoke('manuals:list'),
    get: (id) => ipcRenderer.invoke('manuals:get', String(id)),
    create: (doc) => ipcRenderer.invoke('manuals:create', doc),
    save: (doc) => ipcRenderer.invoke('manuals:save', doc),
    duplicate: (id, options) => ipcRenderer.invoke('manuals:duplicate', String(id), options),
    remove: (id) => ipcRenderer.invoke('manuals:remove', String(id)),
    addAsset: (id, asset) => ipcRenderer.invoke('manuals:asset-add', String(id), asset),
    readAsset: (id, file) => ipcRenderer.invoke('manuals:asset-read', String(id), String(file)),
    isSeeded: () => ipcRenderer.invoke('manuals:seeded'),
    markSeeded: () => ipcRenderer.invoke('manuals:mark-seeded'),
    // PDF export (CMS window) and the hidden print window's job protocol.
    exportPdf: (request) => ipcRenderer.invoke('manuals:export', request),
    onExportProgress: (callback) => {
      const fn = (_event, progress) => callback(progress);
      ipcRenderer.on('manuals:export-progress', fn);
      return () => ipcRenderer.removeListener('manuals:export-progress', fn);
    },
    // { manual | manualId, fileName } → TOON export of that one manual.
    exportToon: (request = {}) => ipcRenderer.invoke('manuals:export-toon', request),
    // Pick a .toon / .json file and add it as a new manual.
    importToon: () => ipcRenderer.invoke('manuals:import-toon'),
    // Generate with AI (Claude → manual spec in TOON). The key stays in main.
    ai: {
      status: () => ipcRenderer.invoke('manuals:ai-status'),
      configure: (update) => ipcRenderer.invoke('manuals:ai-configure', update),
      pickSources: () => ipcRenderer.invoke('manuals:ai-pick-sources'),
      generate: (request) => ipcRenderer.invoke('manuals:ai-generate', request),
      generatePage: (request) => ipcRenderer.invoke('manuals:ai-generate-page', request),
      cancel: (requestId) => ipcRenderer.invoke('manuals:ai-cancel', String(requestId)),
      saveToon: (request) => ipcRenderer.invoke('manuals:ai-save-toon', request),
      onProgress: (callback) => {
        const fn = (_event, progress) => callback(progress);
        ipcRenderer.on('manuals:ai-progress', fn);
        return () => ipcRenderer.removeListener('manuals:ai-progress', fn);
      },
    },
    openExported: (filePath, reveal = false) =>
      ipcRenderer.invoke('manuals:export-open', String(filePath), reveal === true),
    printJob: (jobId) => ipcRenderer.invoke('manuals:print-job', String(jobId)),
    printReady: (jobId, info) => ipcRenderer.invoke('manuals:print-ready', String(jobId), info),
    printFailed: (jobId, message) =>
      ipcRenderer.invoke('manuals:print-failed', String(jobId), String(message)),
  },
  onCommand: (callback) => {
    commandListeners.add(callback);
    for (const command of queuedCommands.splice(0)) callback(command);
    return () => commandListeners.delete(callback);
  },
});
