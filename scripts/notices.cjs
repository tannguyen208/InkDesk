const fs = require('node:fs/promises');
const path = require('node:path');
(async () => {
  const root = path.resolve(__dirname, '..');
  const lock = JSON.parse(await fs.readFile(path.join(root, 'package-lock.json'), 'utf8'));
  let text =
    'INKDESK — THIRD-PARTY NOTICES\n\nThis application embeds Excalidraw 0.18.1 (MIT), React and React DOM (MIT), the Electron runtime (MIT), and icon geometry from Lucide (ISC). The Manual CMS bundles the Inter and Noto Sans JP fonts (SIL OFL 1.1).\nElectron and Chromium licenses are shipped separately in LICENSE and LICENSES.chromium.html in the portable runtime.\nFont files distributed with Excalidraw retain their original licenses; see each font attribution below.\n\n';
  text += await fs.readFile(path.join(root, 'assets/EXCALIDRAW-LICENSE.txt'), 'utf8');
  text +=
    '\n\n' +
    '='.repeat(72) +
    '\n' +
    (await fs.readFile(path.join(root, 'assets/LUCIDE-LICENSE.txt'), 'utf8'));
  for (const [directory, pkg] of Object.entries(lock.packages)) {
    if (!directory || pkg.dev) continue;
    const location = path.join(root, directory);
    try {
      const info = JSON.parse(await fs.readFile(path.join(location, 'package.json'), 'utf8'));
      text += `\n\n${'='.repeat(72)}\n${info.name} ${info.version}\nLicense: ${typeof info.license === 'object' ? JSON.stringify(info.license) : info.license || 'See upstream'}\n`;
      const entries = await fs.readdir(location);
      for (const filename of entries.filter((name) =>
        /^(license|licence|copying|notice)([.-]|$)/i.test(name),
      )) {
        const stat = await fs.stat(path.join(location, filename));
        if (stat.isFile() && stat.size < 500000)
          text +=
            '\n' + filename + '\n' + (await fs.readFile(path.join(location, filename), 'utf8'));
      }
    } catch {}
  }
  const fonts = path.join(root, 'assets/font-licenses');
  try {
    for (const filename of await fs.readdir(fonts))
      text += '\n\n' + filename + '\n' + (await fs.readFile(path.join(fonts, filename), 'utf8'));
  } catch {}
  await fs.writeFile(path.join(root, 'THIRD-PARTY-NOTICES.txt'), text);
})();
