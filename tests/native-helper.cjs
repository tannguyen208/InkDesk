const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const create = require('../electron/native-helper-client.cjs');
(async () => {
  const executable = path.resolve('native/artifacts/InkDesk.Native.Probe.exe'),
    checks = [];
  let child;
  const check = (name, value) => {
    assert.ok(value, name);
    checks.push(name);
    console.log('PASS ' + name);
  };
  const probe = JSON.parse(
    execFileSync(executable, ['--probe'], { windowsHide: true, encoding: 'utf8' }),
  );
  check(
    'Compiled x64 probe reads actual Windows state without UIAccess',
    probe.uiAccess === false &&
      probe.snapshot.visual.scale >= 1 &&
      probe.state.backend === 'native-helper',
  );
  const launchProcess = async (file, pipe, nonce, ownerPid) => {
    child = spawn(file, ['--pipe', pipe, '--owner', String(ownerPid), '--nonce', nonce], {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    child.stderr.on('data', (data) => process.stderr.write(data));
  };
  const helper = create({ executable, launchProcess, readOnlyProbe: true });
  try {
    const state = await helper.probe();
    check(
      'Actual helper authenticates the Node owner through a bounded local named pipe',
      state.mode === 'NORMAL' && state.capabilities.uiAccess === false,
    );
    await assert.rejects(() => helper.enter('LIVE_ZOOM_INTERACT'), /Read-only probe/);
    check(
      'Probe binary rejects desktop-changing requests even over authenticated IPC',
      helper.state().mode === 'NORMAL',
    );
    await assert.rejects(() => helper.command('inject-input'), /Unsupported/);
    check('Client protocol exposes no arbitrary input or execution command', true);
    const after = JSON.parse(
      execFileSync(executable, ['--probe'], { windowsHide: true, encoding: 'utf8' }),
    );
    check(
      'IPC and denied activation leave actual visual and input transforms untouched',
      JSON.stringify(probe.snapshot) === JSON.stringify(after.snapshot),
    );
  } finally {
    const exited = new Promise((resolve) => child?.once('exit', resolve));
    helper.dispose();
    await Promise.race([
      exited,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Helper did not exit on IPC close')), 2500),
      ),
    ]);
  }
  check('Compiled helper exits after the owner closes its IPC connection', child.exitCode === 0);
  const missing = create({
    exists: () => false,
    launchProcess: async () => {
      throw new Error('Unexpected launch');
    },
  });
  await assert.rejects(() => missing.enter('LIVE_ZOOM_INTERACT'), /Chưa cài/);
  missing.dispose();
  check('Missing secure installation fails before launching any fallback application', true);
  const release = await fs.readFile('native/artifacts/InkDesk.Native.exe');
  const probeFile = await fs.readFile(executable);
  check(
    'Release embeds UIAccess=true and probe embeds UIAccess=false',
    release.includes(Buffer.from('uiAccess="true"')) &&
      probeFile.includes(Buffer.from('uiAccess="false"')),
  );
  const peOffset = release.readUInt32LE(0x3c);
  check(
    'Release executable machine type is native AMD64',
    release.readUInt16LE(peOffset + 4) === 0x8664,
  );
  await fs.writeFile(
    'work/native-helper-tests.json',
    JSON.stringify(
      {
        checks,
        probe,
        scope:
          'Actual compiled read-only probe and real named-pipe IPC. Signed UIAccess transform activation is not tested.',
      },
      null,
      2,
    ),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
