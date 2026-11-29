// Development runtime named InkDesk instead of Electron.
//
// `electron .` runs node_modules/electron/dist/electron.exe, so Windows (Task
// Manager, taskbar, firewall prompts) shows "Electron" and the atom icon.
// This mirrors that runtime into work/runtime/<version>/ (hard links, so no
// extra disk space) with its own InkDesk.exe: the InkDesk icon and version
// strings, edited with resedit. Packaged builds are branded by
// electron-builder / scripts/package.cjs and do not use this.
//
//   node scripts/dev-runtime.cjs [args...]   run InkDesk.exe with args
//   require('./dev-runtime.cjs').brandedElectron()   path for spawn()
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const ICON = path.join(ROOT, 'assets', 'icon.ico');
const APP_VERSION = require('../package.json').version;
const BRAND = {
  FileDescription: 'InkDesk',
  FileVersion: APP_VERSION,
  ProductVersion: APP_VERSION,
  ProductName: 'InkDesk',
  CompanyName: 'InkDesk',
  InternalName: 'InkDesk',
  OriginalFilename: 'InkDesk.exe',
};

function mirror(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name),
      target = path.join(to, entry.name);
    if (entry.isDirectory()) mirror(source, target);
    else if (entry.name !== 'electron.exe' && !fs.existsSync(target)) {
      try {
        fs.linkSync(source, target);
      } catch {
        fs.copyFileSync(source, target);
      }
    }
  }
}

// Icon + version strings on an exe's resources (also used by scripts/package.cjs).
function applyBrand(ResEdit, res) {
  const icons = ResEdit.Data.IconFile.from(fs.readFileSync(ICON)).icons.map((icon) => icon.data);
  for (const group of ResEdit.Resource.IconGroupEntry.fromEntries(res.entries))
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      group.id,
      group.lang,
      icons,
    );
  const [major, minor, patch] = APP_VERSION.split('.').map(Number);
  for (const info of ResEdit.Resource.VersionInfo.fromEntries(res.entries)) {
    info.setFileVersion(major, minor, patch, 0);
    info.setProductVersion(major, minor, patch, 0);
    for (const language of info.getAvailableLanguages()) info.setStringValues(language, BRAND);
    info.outputToResourceEntries(res.entries);
  }
}

function brand(electronExe, output) {
  const ResEdit = require('resedit');
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(electronExe));
  const res = ResEdit.NtExecutableResource.from(exe);
  applyBrand(ResEdit, res);
  res.outputResource(exe);
  fs.writeFileSync(output, Buffer.from(exe.generate()));
}

function brandedElectron() {
  const electronExe = require('electron');
  if (process.platform !== 'win32') return electronExe;
  const version = require('electron/package.json').version;
  const target = path.join(ROOT, 'work', 'runtime', version);
  const exe = path.join(target, 'InkDesk.exe'),
    stampFile = path.join(target, '.inkdesk-brand');
  const stamp =
    version +
    ':' +
    APP_VERSION +
    ':' +
    crypto.createHash('sha256').update(fs.readFileSync(ICON)).digest('hex');
  try {
    if (fs.existsSync(exe) && fs.readFileSync(stampFile, 'utf8') === stamp) return exe;
  } catch {}
  try {
    mirror(path.dirname(electronExe), target);
    brand(electronExe, exe);
    fs.writeFileSync(stampFile, stamp);
    return exe;
  } catch (error) {
    // Never block development on branding: fall back to the stock runtime.
    console.warn(
      'InkDesk dev runtime: branding failed, using electron.exe (' + error.message + ')',
    );
    return electronExe;
  }
}

module.exports = { brandedElectron, applyBrand };

if (require.main === module) {
  const { spawn } = require('node:child_process');
  const child = spawn(brandedElectron(), process.argv.slice(2), { cwd: ROOT, stdio: 'inherit' });
  child.on('exit', (code) => process.exit(code ?? 0));
}
