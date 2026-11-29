import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { watch } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
// Runtime named and iconed InkDesk (not Electron) in Task Manager / taskbar.
const { brandedElectron } = require('./dev-runtime.cjs');
const runtime = brandedElectron();
execFileSync(process.execPath, [path.join(root, 'scripts/assets.cjs')], {
  cwd: root,
  stdio: 'inherit',
  windowsHide: true,
});
const server = await createServer({ root, server: { host: '127.0.0.1', port: 5173 } });
await server.listen();
const url = server.resolvedUrls.local.find((value) => value.startsWith('http://127.0.0.1:'));
if (!url) throw new Error('Vite did not provide a loopback URL.');
let child,
  stopping = false,
  restarting = false,
  restartTimer,
  verify = process.argv.includes('--verify');
const electronDir = path.join(root, 'electron'),
  contents = new Map();
for (const file of await readdir(electronDir, { recursive: true })) {
  if (file.endsWith('.cjs'))
    contents.set(file, await readFile(path.join(electronDir, file), 'utf8'));
}
console.log('InkDesk hot reload: ' + url);
console.log('UI: React Fast Refresh. electron/*.cjs: graceful restart. Ctrl+C: stop.');

function launch() {
  child = spawn(
    runtime,
    [
      root,
      ...(verify ? ['--verify-dev'] : []),
      ...(process.argv.includes('--verify-background') ? ['--verify-background'] : []),
    ],
    {
      cwd: root,
      env: { ...process.env, INKDESK_DEV_URL: url },
      stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
      windowsHide: true,
    },
  );
  console.log('Electron desktop PID: ' + child.pid);
  child.on('message', (message) => {
    if (message?.type === 'inkdesk:dev-ready') console.log('InkDesk desktop ready: ' + message.url);
    if (message?.type === 'inkdesk:dev-verified') {
      verify = false;
      console.log('Hot reload verification passed; starting normal desktop session.');
      requestRestart();
    }
  });
  child.on('error', (error) => {
    console.error(error);
    shutdown(1);
  });
  child.on('exit', (code) => {
    child = null;
    if (restarting && !stopping) {
      restarting = false;
      launch();
    } else if (code && !stopping)
      console.error('Electron stopped with an error. Fix an electron/*.cjs file to restart.');
    else shutdown(code || 0);
  });
}
function stopChild(type) {
  const current = child;
  if (!current) return;
  try {
    current.send({ type });
  } catch {}
  setTimeout(() => {
    if (child === current && !current.killed) current.kill();
  }, 8000).unref();
}
function requestRestart() {
  if (stopping || restarting) return;
  restarting = true;
  console.log('Restarting Electron after saving the working scene…');
  if (!child) {
    restarting = false;
    launch();
    return;
  }
  stopChild('inkdesk:dev-restart');
}
const watcher = watch(electronDir, { recursive: true }, async (_event, file) => {
  if (!file?.endsWith('.cjs')) return;
  let current;
  try {
    current = await readFile(path.join(electronDir, file), 'utf8');
  } catch {
    current = null;
  }
  if (contents.get(file) === current) return;
  contents.set(file, current);
  clearTimeout(restartTimer);
  restartTimer = setTimeout(requestRestart, 250);
});
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  clearTimeout(restartTimer);
  watcher.close();
  if (child) {
    stopChild('inkdesk:dev-stop');
    await new Promise((resolve) => child.once('exit', resolve));
  }
  await server.close();
  process.exitCode = code;
}
process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());
launch();
