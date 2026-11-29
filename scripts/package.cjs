const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

// Harden the launcher executable: embed the ASAR header hash as a Win32 resource and
// flip Electron security fuses. Mirrors exactly what @electron/packager's resedit does,
// so an official Forge/Packager/Builder pipeline would produce the same artifact.
// MUST run after app.asar is final; it invalidates any Authenticode signature, so if the
// exe is ever signed, sign it only after this step.
async function hardenExecutable(exe, asarPath, relativeAsar) {
  const { getRawHeader } = await import('@electron/asar');
  const ResEdit = await import('resedit');
  const { NtExecutable, NtExecutableResource, Resource } = ResEdit;
  // Electron validates the hash of the ASAR *header* (not the whole file), SHA256.
  const { headerString } = getRawHeader(asarPath);
  const value = crypto.createHash('SHA256').update(headerString).digest('hex');

  const nt = NtExecutable.from(await fs.readFile(exe), { ignoreCert: true });
  const res = NtExecutableResource.from(nt);
  // InkDesk icon and version strings instead of Electron's.
  require('./dev-runtime.cjs').applyBrand(ResEdit, res);
  const versionInfo = Resource.VersionInfo.fromEntries(res.entries);
  if (versionInfo.length !== 1) throw new Error('Không đọc được version-info của InkDesk.exe.');
  const lang = versionInfo[0].getAllLanguagesForStringValues()[0];
  // Idempotent rebuilds: drop any integrity resource a previous run embedded.
  res.entries = res.entries.filter((e) => !(e.type === 'INTEGRITY' && e.id === 'ELECTRONASAR'));
  // Exact-length ArrayBuffer: Buffer.from(str).buffer would expose Node's whole 8KB pool and
  // append garbage after the JSON, which Electron rejects as "Invalid integrity config".
  const payload = Buffer.from(
    JSON.stringify([{ file: relativeAsar, alg: 'SHA256', value }]),
    'utf-8',
  );
  res.entries.push({
    type: 'INTEGRITY',
    id: 'ELECTRONASAR',
    bin: payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
    lang: lang.lang,
    codepage: lang.codepage,
  });
  res.outputResource(nt);
  await fs.writeFile(exe, Buffer.from(nt.generate()));

  const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
  await flipFuses(exe, {
    version: FuseVersion.V1,
    // Block running the binary as a plain Node.js process to dump/execute arbitrary code.
    [FuseV1Options.RunAsNode]: false,
    // Block NODE_OPTIONS injection.
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    // Block attaching a debugger via --inspect / --inspect-brk.
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    // Validate the ASAR header hash embedded above; Electron terminates on mismatch.
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    // Refuse to load the app from an unpacked folder (which would bypass the hash check).
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
  });
  return value;
}

(async () => {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw new Error('Build bản này trên Windows x64.');
  const root = path.resolve(__dirname, '..');
  const metadata = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
  const out = path.resolve(root, `../InkDesk-${metadata.version}-Windows-x64`);
  const runtime = path.join(root, 'node_modules/electron/dist');
  await fs.access(path.join(runtime, 'electron.exe'));
  await fs.mkdir(out, { recursive: true });
  // Reuse an identical runtime instead of replacing DLLs locked by an open app.
  let sameRuntime = false;
  try {
    sameRuntime =
      (await fs.readFile(path.join(out, 'version'), 'utf8')).trim() ===
      (await fs.readFile(path.join(runtime, 'version'), 'utf8')).trim();
    await fs.access(path.join(out, 'InkDesk.exe'));
  } catch {
    sameRuntime = false;
  }
  if (!sameRuntime) await fs.cp(runtime, out, { recursive: true });
  // Always re-stamp the launcher from the pristine template so integrity + fuses match this
  // build's asar. Overwriting fails if InkDesk is still running — close it first.
  await fs.rm(path.join(out, 'electron.exe'), { force: true });
  try {
    await fs.copyFile(path.join(runtime, 'electron.exe'), path.join(out, 'InkDesk.exe'));
  } catch (error) {
    if (error.code === 'EBUSY' || error.code === 'EPERM')
      throw new Error('InkDesk.exe đang bị khóa — hãy đóng InkDesk đang chạy rồi build lại.');
    throw error;
  }

  // Stage the app payload fresh, then seal it into app.asar.
  const app = path.join(out, 'resources/app');
  await fs.rm(app, { recursive: true, force: true });
  await fs.mkdir(app, { recursive: true });
  for (const folder of ['dist', 'electron', 'assets'])
    await fs.cp(path.join(root, folder), path.join(app, folder), { recursive: true });
  for (const name of ['koffi', '@koromix/koffi-win32-x64'])
    await fs.cp(path.join(root, 'node_modules', name), path.join(app, 'node_modules', name), {
      recursive: true,
    });
  await fs.writeFile(
    path.join(app, 'package.json'),
    JSON.stringify(
      {
        name: 'inkdesk',
        version: metadata.version,
        main: 'electron/main.cjs',
        description: metadata.description,
        license: 'MIT',
        dependencies: { koffi: metadata.dependencies.koffi },
      },
      null,
      2,
    ),
  );

  const asarPath = path.join(out, 'resources/app.asar');
  await fs.rm(asarPath, { force: true });
  await fs.rm(asarPath + '.unpacked', { recursive: true, force: true });
  const { createPackageWithOptions } = await import('@electron/asar');
  // Native addons (koffi.node) can't be loaded from inside the archive; unpack them.
  await createPackageWithOptions(app, asarPath, { unpack: '**/*.node' });
  await fs.rm(app, { recursive: true, force: true });

  const hash = await hardenExecutable(
    path.join(out, 'InkDesk.exe'),
    asarPath,
    'resources\\app.asar',
  );

  for (const file of ['HUONG-DAN.md', 'THIRD-PARTY-NOTICES.txt'])
    await fs.copyFile(path.join(root, file), path.join(out, file));
  await fs.copyFile(path.join(root, 'LICENSE'), path.join(out, 'InkDesk-LICENSE.txt'));
  console.log('Windows portable: ' + out);
  console.log('ASAR integrity (SHA256 header): ' + hash);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
