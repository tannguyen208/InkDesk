// Screen recording: who may capture (electron/screen-recorder.cjs), saving
// and opening clips, and the renderer helpers (src/features/recording).
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const createScreenRecorder = require('../electron/screen-recorder.cjs');

const checks = [];
const check = (label, value) => {
  assert.ok(value, label);
  checks.push(label);
  console.log('PASS: ' + label);
};

(async () => {
  const R = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/recording/recording.js')).href
  );

  // ── Renderer helpers ──
  check(
    'MP4 is preferred, WebM is the fallback',
    R.pickRecordingType((t) => t.startsWith('video/')) === 'video/mp4;codecs=avc1' &&
      R.pickRecordingType((t) => t.startsWith('video/webm')) === 'video/webm;codecs=vp9' &&
      R.pickRecordingType(() => false) === null &&
      R.pickRecordingType(() => {
        throw new Error('x');
      }) === null,
  );
  check(
    'elapsed time reads m:ss, then h:mm:ss',
    R.formatElapsed(0) === '0:00' &&
      R.formatElapsed(65_400) === '1:05' &&
      R.formatElapsed(3_725_000) === '1:02:05',
  );
  check('clips stop on their own after 5 minutes', R.MAX_RECORDING_MS === 300000);

  // ── Main process ──
  check(
    'clip names carry the local date and time',
    createScreenRecorder.clipName(new Date(2026, 11, 5, 14, 3, 7)) ===
      'InkDesk 2026-12-05 14.03.07',
  );
  check(
    'file extensions come from the recorder type',
    createScreenRecorder.extensionFor('video/mp4;codecs=avc1') === 'mp4' &&
      createScreenRecorder.extensionFor('video/webm') === 'webm' &&
      createScreenRecorder.extensionFor('image/gif') === null,
  );

  let clock = 1000;
  const mainFrame = { id: 'overlay' };
  const win = { isDestroyed: () => false, webContents: { mainFrame } };
  const written = new Map();
  let dialogOptions;
  const opened = [];
  const sources = [
    { id: 'screen:1', display_id: '11' },
    { id: 'screen:2', display_id: '22' },
  ];
  const recorder = createScreenRecorder({
    win,
    desktopCapturer: { getSources: async () => sources },
    dialog: {
      showSaveDialog: async (_w, options) => {
        dialogOptions = options;
        return { canceled: false, filePath: path.join('C:\\Videos', 'demo') };
      },
    },
    shell: {
      openPath: async (p) => {
        opened.push(['open', p]);
        return '';
      },
      showItemInFolder: (p) => opened.push(['reveal', p]),
    },
    app: { getPath: () => 'C:\\Videos' },
    fs: { writeFile: async (file, data) => written.set(file, data) },
    display: () => ({ id: 22 }),
    now: () => clock,
  });
  const ask = (frame) => new Promise((resolve) => recorder.handleRequest({ frame }, resolve));

  check('without arming, capture is refused', Object.keys(await ask(mainFrame)).length === 0);
  recorder.arm();
  check('another page is refused even when armed', !(await ask({ id: 'other' })).video);
  recorder.arm();
  const granted = await ask(mainFrame);
  check('armed, the overlay gets the monitor it covers', granted.video?.id === 'screen:2');
  check('arming is single use', !(await ask(mainFrame)).video);
  recorder.arm();
  clock += 9000;
  check('arming expires after a few seconds', !(await ask(mainFrame)).video);

  const saved = await recorder.save({
    data: new Uint8Array([1, 2, 3]).buffer,
    mimeType: 'video/mp4',
  });
  check(
    'a clip is saved to Videos with its extension',
    saved.status === 'saved' &&
      saved.filePath.endsWith('demo.mp4') &&
      dialogOptions.defaultPath.startsWith('C:\\Videos') &&
      dialogOptions.defaultPath.endsWith('.mp4') &&
      written.get(saved.filePath).length === 3,
  );
  await assert.rejects(recorder.save({ data: new ArrayBuffer(0), mimeType: 'video/mp4' }), /empty/);
  await assert.rejects(
    recorder.save({ data: new Uint8Array([1]), mimeType: 'text/html' }),
    /format/,
  );
  checks.push('empty clips and other formats are refused');

  await recorder.open(saved.filePath);
  await recorder.open(saved.filePath, true);
  check(
    'saved clips can be opened or shown in their folder',
    opened.map(([a]) => a).join() === 'open,reveal',
  );
  await assert.rejects(recorder.open('C:\\Windows\\system32\\calc.exe'), /Not a saved recording/);
  checks.push('other paths are never opened');

  console.log(`\n${checks.length} screen recorder checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
