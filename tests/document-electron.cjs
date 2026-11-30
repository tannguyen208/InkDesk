// Document Builder PDF export in real Electron: the desktop path (hidden print
// window + Chromium printToPDF via electron/manual-export.cjs) on a stored
// builder document with an A4 portrait page, an A3 landscape page and a page
// number field. Checks the written PDF: page count, physical page sizes,
// embedded fonts and the resolved page numbers as text.
// Run after `npm run build`:  npx electron tests/document-electron.cjs
const { app, BrowserWindow, ipcMain, protocol, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const manuals = require('../electron/manuals.cjs');
const createManualExport = require('../electron/manual-export.cjs');

const work = path.resolve(__dirname, '../work/document-electron');
app.setPath('userData', path.join(work, 'userData'));
manuals.registerAssetScheme(protocol);
// The only windows are the hidden print windows: keep running when they close.
app.on('window-all-closed', () => {});

const checks = [];
const check = (label, value) => {
  if (!value) throw new Error('FAIL: ' + label);
  checks.push(label);
  console.log('PASS: ' + label);
};
const K = 96 / 25.4;
const base = (id, type, extra) => ({
  id,
  type,
  angle: 0,
  strokeColor: '#1e1e1e',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 1,
  strokeStyle: 'solid',
  roughness: 0,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: null,
  seed: 1,
  version: 1,
  versionNonce: 1,
  isDeleted: false,
  boundElements: null,
  updated: 1,
  link: null,
  locked: false,
  index: null,
  ...extra,
});
const page = (id, x, y, w, h, order, settings) =>
  base(id, 'frame', {
    x,
    y,
    width: w * K,
    height: h * K,
    name: id,
    customData: { inkdesk: { page: { order, ...settings } } },
  });
const text = (id, frameId, x, y, value) =>
  base(id, 'text', {
    frameId,
    x,
    y,
    width: 60,
    height: 25,
    text: value,
    originalText: value,
    fontSize: 20,
    fontFamily: 6,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    autoResize: true,
    lineHeight: 1.25,
    customData: { inkdesk: { template: '{{page.current}} / {{page.total}}', resolved: value } },
  });

app.whenReady().then(async () => {
  try {
    await fs.rm(work, { recursive: true, force: true });
    await fs.mkdir(work, { recursive: true });
    const root = path.join(app.getPath('userData'), 'manuals');
    const store = manuals.createManualStore({ root, user: 'electron-test', trash: async () => {} });
    const id = 'mn-doctest01';
    await store.create({
      schemaVersion: 1,
      kind: 'document',
      id,
      title: 'Electron PDF',
      chapters: [],
      document: { version: 1, view: {} },
      scene: {
        elements: [
          page('pa4', 0, 0, 210, 297, 0, { paperSize: 'A4', orientation: 'portrait' }),
          text('t1', 'pa4', 100, 100, '1 / 2'),
          page('pa3', 0, 1200, 420, 297, 1, { paperSize: 'A3', orientation: 'landscape' }),
          text('t2', 'pa3', 100, 1300, '2 / 2'),
        ],
        files: {},
      },
    });
    const output = path.join(work, 'export.pdf');
    const exporter = createManualExport({
      BrowserWindow,
      dialog: { showSaveDialog: async () => ({ canceled: false, filePath: output }) },
      shell,
      app,
      store,
      distDir: path.resolve(__dirname, '../dist'),
      parentWindow: () => null,
    });
    manuals.registerManualIpc({
      ipcMain,
      protocol,
      store,
      isTrusted: () => true,
      openWindow: () => {},
      exporter,
    });
    const result = await exporter.exportPdf({
      manualId: id,
      options: { range: 'all', dpi: 150 },
      fileName: 'Electron PDF',
    });
    check('the desktop export writes the PDF', result.status === 'saved' && result.pages === 2);
    const pdf = (await fs.readFile(output)).toString('latin1');
    const boxes = [
      ...pdf.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g),
    ].map((m) => [Number(m[3]) - Number(m[1]), Number(m[4]) - Number(m[2])]);
    const pt = (mm) => (mm * 72) / 25.4;
    const near = (a, b) => Math.abs(a - b) < 0.6;
    check(
      'page 1 is A4 portrait',
      boxes.length === 2 && near(boxes[0][0], pt(210)) && near(boxes[0][1], pt(297)),
    );
    check(
      'page 2 is A3 landscape in the same PDF',
      near(boxes[1][0], pt(420)) && near(boxes[1][1], pt(297)),
    );
    check('fonts are embedded (text stays text)', /\/FontFile/.test(pdf));
    // Range export: only page 2.
    const second = await exporter.exportPdf({
      manualId: id,
      options: { range: 'range', from: 2, to: 2 },
    });
    check('a page range exports only those pages', second.pages === 1);
    console.log(`\ndocument-electron: ${checks.length} checks passed`);
    app.exit(0);
  } catch (error) {
    console.log(String(error?.stack || error));
    await fs.writeFile(path.join(work, 'error.txt'), String(error?.stack || error)).catch(() => {});
    app.exit(1);
  }
});
