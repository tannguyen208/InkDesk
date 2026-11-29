// Render assets/icon.svg into the app's icon files. Run with Electron:
//   npx electron scripts/make-icons.cjs
// Writes assets/icon.png (256 px, window/tray/README) and assets/icon.ico +
// assets/icon-installer.ico (16-256 px). ICO entries below 256 px are stored as
// 32-bit BMP (DIB): NSIS cannot read PNG-compressed icons at those sizes.
const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = path.join(ROOT, 'assets', 'icon.svg');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
const RENDER = 1024;

function dib(image, size) {
  // BGRA top-down from Electron -> bottom-up DIB with an empty AND mask.
  const bgra = image.toBitmap();
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++)
    bgra.copy(pixels, (size - 1 - y) * size * 4, y * size * 4, (y + 1) * size * 4);
  const maskRow = Math.ceil(size / 32) * 4;
  return Buffer.concat([header, pixels, Buffer.alloc(maskRow * size)]);
}

function ico(entries) {
  const head = Buffer.alloc(6 + 16 * entries.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(entries.length, 4);
  let offset = head.length;
  entries.forEach(({ size, data }, index) => {
    const at = 6 + index * 16;
    head.writeUInt8(size >= 256 ? 0 : size, at);
    head.writeUInt8(size >= 256 ? 0 : size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...entries.map((entry) => entry.data)]);
}

app.whenReady().then(async () => {
  const svg = fs.readFileSync(SOURCE, 'utf8');
  const win = new BrowserWindow({
    width: RENDER,
    height: RENDER,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });
  win.webContents.setZoomFactor(1);
  const html = `<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden">
    <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${RENDER}" height="${RENDER}" style="display:block"></body></html>`;
  await win.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'));
  await new Promise((resolve) => setTimeout(resolve, 300));
  let full = await win.webContents.capturePage({ x: 0, y: 0, width: RENDER, height: RENDER });
  if (full.getSize().width !== RENDER)
    full = full.resize({ width: RENDER, height: RENDER, quality: 'best' });
  const at = (size) =>
    nativeImage.createFromBitmap(
      full.resize({ width: size, height: size, quality: 'best' }).toBitmap(),
      { width: size, height: size },
    );
  const entries = ICO_SIZES.map((size) => {
    const image = at(size);
    return { size, data: size >= 256 ? image.toPNG() : dib(image, size) };
  });
  const icon = ico(entries);
  fs.writeFileSync(path.join(ROOT, 'assets', 'icon.ico'), icon);
  fs.writeFileSync(path.join(ROOT, 'assets', 'icon-installer.ico'), icon);
  fs.writeFileSync(path.join(ROOT, 'assets', 'icon.png'), at(256).toPNG());
  console.log(`icons written: ${ICO_SIZES.join(', ')} px (${icon.length} bytes ICO)`);
  app.quit();
});
