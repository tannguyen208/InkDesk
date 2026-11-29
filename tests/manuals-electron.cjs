// Manual CMS in real Electron (no overlay): the CMS window, preload bridge,
// IPC, inkdesk-asset:// protocol and first-run seeding to disk.
// Run after `npm run build`:  npx electron tests/manuals-electron.cjs
const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const manuals = require('../electron/manuals.cjs');

const work = path.resolve(__dirname, '../work/manuals-electron');
app.setPath('userData', path.join(work, 'userData'));
manuals.registerAssetScheme(protocol);

const checks = [];
const check = (label, value) => {
  if (!value) throw new Error('FAIL: ' + label);
  checks.push(label);
  console.log('PASS: ' + label);
};

app.whenReady().then(async () => {
  try {
    await fs.rm(work, { recursive: true, force: true });
    await fs.mkdir(work, { recursive: true });
    const trashed = [];
    const root = path.join(app.getPath('userData'), 'manuals');
    // The standalone CMS page (manuals.html, the same page the PDF print view
    // uses); in the app the CMS is a mode of the overlay window.
    const win = new BrowserWindow({
      width: 1360,
      height: 860,
      show: false,
      webPreferences: {
        preload: path.resolve(__dirname, '../electron/preload.cjs'),
        contextIsolation: true,
        sandbox: true,
      },
    });
    manuals.registerManualIpc({
      ipcMain,
      protocol,
      store: manuals.createManualStore({
        root,
        user: 'electron-test',
        trash: async (folder) => trashed.push(folder),
      }),
      isTrusted: (event) => event.sender === win.webContents,
      openWindow: () => {},
    });
    await win.loadFile(path.resolve(__dirname, '../dist/manuals.html'), { hash: '/manuals' });
    const run = (code) => win.webContents.executeJavaScript(code);
    const waitFor = async (code, ms = 15000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await run(code)) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    };
    check(
      'CMS window lists the seeded sample manual',
      await waitFor(
        "[...document.querySelectorAll('.mc-table tbody tr')].some(r => r.innerText.includes('3Dイラスト 基本操作マニュアル'))",
      ),
    );
    check(
      'the preload bridge is the Electron backend (no browser banner)',
      !(await run("!!document.querySelector('.mc-banner')")),
    );
    const folders = (await fs.readdir(root, { withFileTypes: true })).filter((d) =>
      d.isDirectory(),
    );
    check('the sample manual is stored on disk', folders.length === 1);
    const doc = JSON.parse(
      await fs.readFile(path.join(root, folders[0].name, 'manual.json'), 'utf8'),
    );
    check(
      'stored manual has 5 chapters, 7 pages and its author',
      doc.chapters.length === 5 &&
        doc.chapters.reduce((n, c) => n + c.pages.length, 0) === 7 &&
        doc.createdBy === 'electron-test',
    );
    const asset = Object.values(doc.assets)[0];
    const loaded = await run(`new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth + 'x' + img.naturalHeight);
      img.onerror = () => resolve('error');
      img.src = 'inkdesk-asset://m/${doc.id}/${asset.file}';
    })`);
    check('screenshots load over inkdesk-asset:// under the page CSP', loaded === '640x400');
    check(
      'Inter and Noto Sans JP are loaded from the bundle',
      await waitFor(
        "document.fonts.check('13px Inter') && document.fonts.check('600 13px \"Noto Sans JP\"', '基本') && [...document.fonts].some(f => f.family.includes('Noto Sans JP') && f.status === 'loaded')",
      ),
    );
    // Editor: screenshots render on the canvas, edits autosave to disk.
    await run(`location.hash = '#/manuals/${doc.id}'`);
    check(
      'the editor renders the screenshot from inkdesk-asset:// on the A4 canvas',
      await waitFor(
        "(() => { const img = document.querySelector('.mc-canvas .pg-shot img'); return !!img && img.complete && img.naturalWidth === 640; })()",
      ),
    );
    await run(`(() => {
      const input = [...document.querySelectorAll('.mc-props label')].find((l) => l.textContent === 'Page title' || l.textContent === 'Tên trang')?.control;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '起動と配置 (Electron)');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    check(
      'the edit shows on the canvas',
      await waitFor(
        "document.querySelector('.mc-canvas .pg-pagetitle')?.textContent === '起動と配置 (Electron)'",
      ),
    );
    check(
      'autosave reports Saved',
      await waitFor("!!document.querySelector('.mc-savestatus.is-saved')", 5000),
    );
    const savedDoc = JSON.parse(
      await fs.readFile(path.join(root, folders[0].name, 'manual.json'), 'utf8'),
    );
    check(
      'autosave wrote the edit to manual.json through IPC',
      savedDoc.chapters[0].pages[0].title === '起動と配置 (Electron)' &&
        savedDoc.updatedAt > doc.updatedAt,
    );
    // Paste a screenshot: it is copied into the manual's assets folder via IPC.
    const assetsBefore = await fs.readdir(path.join(root, folders[0].name, 'assets'));
    await run(`(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 150;
      canvas.getContext('2d').fillRect(0, 0, 300, 150);
      return new Promise((resolve) => canvas.toBlob((blob) => {
        const data = new DataTransfer();
        data.items.add(new File([blob], 'clip.png', { type: 'image/png' }));
        document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
        resolve(true);
      }, 'image/png'));
    })()`);
    check(
      'a pasted screenshot replaces the page image',
      await waitFor("document.querySelector('.mc-canvas .pg-shot img')?.naturalWidth === 300"),
    );
    check(
      'autosave reports Saved after the paste',
      await waitFor("!!document.querySelector('.mc-savestatus.is-saved')", 5000),
    );
    const assetsAfter = await fs.readdir(path.join(root, folders[0].name, 'assets'));
    const pastedDoc = JSON.parse(
      await fs.readFile(path.join(root, folders[0].name, 'manual.json'), 'utf8'),
    );
    const pastedImage = pastedDoc.chapters[0].pages[0].images[0];
    check(
      'the pasted PNG is stored in the assets folder and referenced by the page',
      assetsAfter.length === assetsBefore.length + 1 &&
        pastedDoc.assets[pastedImage.assetId]?.file.endsWith('.png') &&
        pastedImage.naturalWidth === 300 &&
        pastedImage.annotations.length === 3,
    );
    const image = await win.webContents.capturePage();
    await fs.writeFile(path.join(work, 'editor.png'), image.toPNG());
    await fs.writeFile(
      path.join(work, 'report.json'),
      JSON.stringify({ passed: true, checks }, null, 2),
    );
    console.log(`\nmanuals-electron: ${checks.length} checks passed`);
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
