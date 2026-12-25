// HTML export of builder documents: the standalone page builder
// (electron/html-export.cjs) and the exporter's HTML path
// (electron/manual-export.cjs) driven with fake Electron APIs.
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildHtml, escapeHtml } = require('../electron/html-export.cjs');
const createManualExport = require('../electron/manual-export.cjs');

const checks = [];
const check = (label, value) => {
  assert.ok(value, label);
  checks.push(label);
  console.log('PASS: ' + label);
};

(async () => {
  // ── Standalone page ──
  const root =
    '<div class="dp-root"><section id="dp-p1" class="dp-page"></section><section id="dp-p2" class="dp-page"></section></div>';
  const page = buildHtml({
    title: '操作マニュアル <v1>',
    lang: 'ja',
    root,
    outline: [
      { pageId: 'dp-p1', depth: 0, label: '1 はじめに' },
      { pageId: 'dp-p2', depth: 1, label: '1.1 <Install>' },
      { pageId: '', depth: 0, label: 'dropped' },
    ],
  });
  check('a complete HTML document', page.startsWith('<!DOCTYPE html>') && page.includes('</html>'));
  check('the language is set', page.includes('<html lang="ja">'));
  check(
    'the title is escaped',
    page.includes('<title>操作マニュアル &lt;v1&gt;</title>') && !page.includes('<v1>'),
  );
  check('the pages are embedded as they were laid out', page.includes(root));
  check(
    'the contents sidebar links every bookmark to its page, by depth',
    page.includes('<li class="hx-d0"><a href="#dp-p1">1 はじめに</a></li>') &&
      page.includes('<li class="hx-d1"><a href="#dp-p2">1.1 &lt;Install&gt;</a></li>') &&
      !page.includes('dropped'),
  );
  check(
    'no scripts and no external resources',
    !/<script/i.test(page) && !/(src|href)="https?:/i.test(page),
  );
  check(
    'an unknown language falls back to Japanese',
    buildHtml({ root, lang: 'xx' }).includes('lang="ja"'),
  );
  check('escaping covers quotes', escapeHtml('"a" & b') === '&quot;a&quot; &amp; b');
  assert.throws(() => buildHtml({ title: 'x', root: '' }), /could not be read/);
  checks.push('missing pages are an error');

  // ── Exporter, HTML path ──
  const written = new Map();
  let savedDialog = null;
  let printed = 0;
  let exporter;
  class FakeWindow {
    constructor() {
      this.webContents = {
        setWindowOpenHandler() {},
        on() {},
        printToPDF: async () => {
          printed++;
          return Buffer.from('%PDF');
        },
        executeJavaScript: async () => ({
          root,
          outline: [{ pageId: 'dp-p1', depth: 0, label: 'Start' }],
        }),
      };
    }
    async loadFile(_file, { hash }) {
      const jobId = hash.split('/').pop();
      const job = exporter.printJob(this.webContents, jobId);
      this.options = job.options;
      exporter.printReady(this.webContents, jobId, { pages: 2 });
    }
    isDestroyed() {
      return false;
    }
    destroy() {}
  }
  let lastWindow;
  exporter = createManualExport({
    BrowserWindow: function (...args) {
      lastWindow = new FakeWindow(...args);
      return lastWindow;
    },
    dialog: {
      showSaveDialog: async (_parent, opts) => {
        savedDialog = opts;
        return { canceled: false, filePath: path.join('C:\\out', 'guide') };
      },
    },
    shell: {},
    app: { getPath: () => 'C:\\Docs' },
    fs: { writeFile: async (file, data) => written.set(file, data) },
    store: {},
    distDir: 'C:\\dist',
  });
  const manual = { id: 'mn-abc123', kind: 'document', title: 'User guide', language: 'en' };
  const stages = [];
  const result = await exporter.exportPdf(
    { manual, options: { format: 'html', bookmarks: false }, fileName: 'User guide' },
    (s) => stages.push(s),
  );
  check(
    'the save dialog offers an .html file',
    savedDialog.defaultPath.endsWith('User guide.html') &&
      savedDialog.filters[0].extensions.includes('html'),
  );
  check(
    'an HTML file is written (extension added) instead of a PDF',
    result.status === 'saved' &&
      result.format === 'html' &&
      result.filePath.endsWith('guide.html') &&
      printed === 0 &&
      written.get(result.filePath).includes('<a href="#dp-p1">Start</a>'),
  );
  check('bookmarks are forced on for the sidebar', lastWindow.options.bookmarks === true);
  check('progress reports the HTML stage', stages.join() === 'save-dialog,layout,html,write');
  const pdf = await exporter.exportPdf({ manual, options: {}, fileName: 'User guide' });
  check(
    'PDF stays the default',
    pdf.format === 'pdf' && pdf.filePath.endsWith('guide.pdf') && printed === 1,
  );
  check(
    'safe file names take the format extension',
    exporter.safeFileName('a/b', 'html') === 'a b.html' &&
      exporter.safeFileName('x.pdf') === 'x.pdf',
  );

  console.log(`\n${checks.length} HTML export checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
