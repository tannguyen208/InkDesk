const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const createUpdater = require('../electron/updater.cjs');
const i18n = require('../electron/i18n.cjs');

// User-requested update flow (electron/updater.cjs) against a fake
// electron-updater, fake dialogs and a fake resources folder.
(async () => {
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  const work = path.resolve(__dirname, '../work/updater-tests');
  const installed = path.join(work, 'installed'),
    portable = path.join(work, 'portable');
  fs.mkdirSync(installed, { recursive: true });
  fs.mkdirSync(portable, { recursive: true });
  fs.writeFileSync(path.join(installed, 'app-update.yml'), 'provider: github\n');

  function setup({ packaged = true, resources = installed, answers = [], remote = null } = {}) {
    const asked = [],
      opened = [],
      status = [],
      events = [];
    const fake = new EventEmitter();
    let loads = 0;
    Object.assign(fake, {
      async checkForUpdates() {
        events.push('check');
        if (remote instanceof Error) throw remote;
        return remote
          ? { isUpdateAvailable: true, updateInfo: { version: remote } }
          : { isUpdateAvailable: false, updateInfo: { version: '1.1.0' } };
      },
      async downloadUpdate() {
        events.push('download');
        fake.emit('download-progress', { percent: 42.4 });
        if (fake.failDownload) throw new Error('net::ERR_INTERNET_DISCONNECTED');
      },
      quitAndInstall(silent, runAfter) {
        events.push(`install:${silent}:${runAfter}`);
      },
    });
    const updater = createUpdater({
      app: { isPackaged: packaged, getVersion: () => '1.1.0' },
      dialog: {
        async showMessageBox(...args) {
          const options = args[args.length - 1];
          asked.push(options);
          return { response: answers.length ? answers.shift() : (options.cancelId ?? 0) };
        },
      },
      shell: { openExternal: async (url) => opened.push(url) },
      t: i18n.t,
      onStatus: (text) => status.push(text),
      flushBeforeInstall: async () => events.push('flush'),
      loadUpdater: () => {
        loads++;
        return fake;
      },
      resourcesPath: resources,
      log: { error() {}, info() {}, warn() {} },
    });
    return { updater, fake, asked, opened, status, events, loads: () => loads };
  }

  // Portable / dev copies never touch electron-updater.
  {
    const s = setup({ resources: portable, answers: [0] });
    check('Portable copy is reported as unsupported', (await s.updater.check()) === 'unsupported');
    check('Portable copy does not load electron-updater', s.loads() === 0);
    check(
      'Portable copy can open the latest release page',
      s.opened[0] === 'https://github.com/tannguyen208/InkDesk/releases/latest',
    );
    const dev = setup({ packaged: false });
    check('Dev run is reported as unsupported', (await dev.updater.check()) === 'unsupported');
  }

  // Up to date.
  {
    const s = setup();
    check('No newer release reports "latest"', (await s.updater.check()) === 'latest');
    check('Latest dialog names the current version', /1\.1\.0/.test(s.asked[0].detail));
    check('Nothing is downloaded when up to date', !s.events.includes('download'));
    check('Auto download stays off', s.fake.autoDownload === false);
    check('Tray status is restored after checking', s.status.at(-1) === null);
  }

  // Available, user declines.
  {
    const s = setup({ remote: '1.2.0', answers: [2] });
    check('Declining the new version downloads nothing', (await s.updater.check()) === 'declined');
    check('Offer names the new version', /1\.2\.0/.test(s.asked[0].message));
    check('Declined download stays not downloaded', !s.events.includes('download'));
  }

  // "What's new" opens the release page, then the offer returns.
  {
    const s = setup({ remote: '1.2.0', answers: [1, 2] });
    await s.updater.check();
    check(
      "What's new opens the release tag page",
      s.opened[0] === 'https://github.com/tannguyen208/InkDesk/releases/tag/v1.2.0',
    );
    check("The offer is shown again after What's new", s.asked.length === 2);
  }

  // Download, restart later, then restart from a second request.
  {
    const s = setup({ remote: '1.2.0', answers: [0, 1] });
    check('Restart later keeps the download', (await s.updater.check()) === 'deferred');
    check(
      'Download progress reaches the tray tooltip',
      s.status.some((x) => /42%/.test(x)),
    );
    check('Install on quit is enabled after "Later"', s.fake.autoInstallOnAppQuit === true);
    check(
      'Nothing installs before the user agrees',
      !s.events.some((e) => e.startsWith('install')),
    );
    s.asked.length = 0;
    s.events.length = 0;
    // Asking again while ready skips the check and offers the restart.
    const outcome = await s.updater.check();
    check('A second request offers the downloaded update', outcome === 'deferred');
    check('A second request does not check again', !s.events.includes('check'));
  }

  // Download and restart now: flush first, then silent install + relaunch.
  {
    const s = setup({ remote: '1.2.0', answers: [0, 0] });
    check('Restart now installs', (await s.updater.check()) === 'installing');
    check(
      'The drawing is flushed before the installer runs',
      s.events.join(',') === 'check,download,flush,install:true:true',
    );
    check('Requests while installing are ignored', (await s.updater.check()) === 'busy');
    s.fake.emit('error', new Error('installer missing'));
    check('A failed install start leaves the download ready', s.updater.state().state === 'ready');
  }

  // Network errors.
  {
    const s = setup({ remote: new Error('net::ERR_NAME_NOT_RESOLVED\nstack…'), answers: [1] });
    check('Check errors are reported', (await s.updater.check()) === 'failed');
    check(
      'Only the first line of the error is shown',
      /ERR_NAME_NOT_RESOLVED/.test(s.asked[0].detail) && !/stack/.test(s.asked[0].detail),
    );
    check('State returns to idle after a check error', s.updater.state().state === 'idle');
    const d = setup({ remote: '1.2.0', answers: [0, 1] });
    d.fake.failDownload = true;
    check('Download errors are reported', (await d.updater.check()) === 'failed');
    check('State returns to idle after a download error', d.updater.state().state === 'idle');
  }

  // Concurrent requests while checking.
  {
    const s = setup({ remote: '1.2.0', answers: [2] });
    let release;
    s.fake.checkForUpdates = () =>
      new Promise((resolve) => {
        release = () => resolve({ isUpdateAvailable: false });
      });
    const first = s.updater.check();
    check('A second request while checking is "busy"', (await s.updater.check()) === 'busy');
    release();
    check('The first request still completes', (await first) === 'latest');
  }

  // Update mode (Settings → Updates) and the quiet startup check.
  {
    const settingsFile = path.join(work, 'settings.json');
    fs.writeFileSync(settingsFile, JSON.stringify({ language: 'en' }));
    const timers = [];
    const make = (opts) => {
      const s = setup(opts);
      const u = createUpdater({
        app: { isPackaged: opts.packaged ?? true, getVersion: () => '1.2.0' },
        dialog: {
          async showMessageBox(options) {
            s.asked.push(options);
            return { response: options.cancelId ?? 0 };
          },
        },
        shell: { openExternal: async () => {} },
        t: i18n.t,
        loadUpdater: () => s.fake,
        resourcesPath: opts.resources ?? installed,
        settingsFile,
        setTimer: (fn, delay) => timers.push({ fn, delay }),
        log: { error() {}, info() {}, warn() {} },
      });
      return { ...s, u };
    };
    const a = make({ remote: null });
    check('Update mode defaults to manual', a.u.getMode() === 'manual');
    check('Manual mode schedules no startup check', a.u.scheduleStartupCheck() === false);
    check(
      'state() reports mode, version and support',
      a.u.state().mode === 'manual' &&
        a.u.state().current === '1.2.0' &&
        a.u.state().supported === true,
    );
    a.u.setMode('startup');
    const saved = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    check(
      'Mode is saved next to the language',
      saved.updateMode === 'startup' && saved.language === 'en',
    );
    check(
      'Unknown modes are rejected',
      (() => {
        try {
          a.u.setMode('always');
          return false;
        } catch {
          return true;
        }
      })(),
    );
    check(
      'Startup mode schedules one check',
      a.u.scheduleStartupCheck(1000) === true && timers.length === 1,
    );
    // Quiet check, no update: no dialog at all.
    timers[0].fn();
    await new Promise((r) => setImmediate(r));
    check(
      'Quiet check with no update shows no dialog',
      a.asked.length === 0 && a.events.includes('check'),
    );

    const offline = make({ remote: new Error('net::ERR_INTERNET_DISCONNECTED') });
    check(
      'Quiet check failure is silent',
      (await offline.u.check({ quiet: true })) === 'failed' && offline.asked.length === 0,
    );

    const newer = make({ remote: '1.3.0' });
    check(
      'Quiet check with a newer version asks the user',
      (await newer.u.check({ quiet: true })) === 'declined' &&
        /1\.3\.0/.test(newer.asked[0].message),
    );
    check('Quiet check downloads nothing on its own', !newer.events.includes('download'));

    const portableStartup = make({ remote: '1.3.0', resources: portable });
    check(
      'Portable copies never schedule a startup check',
      portableStartup.u.scheduleStartupCheck() === false,
    );
    check(
      'Quiet check on a portable copy is silent',
      (await portableStartup.u.check({ quiet: true })) === 'unsupported' &&
        portableStartup.asked.length === 0,
    );
  }

  // Every key the updater uses exists in every main-process language.
  {
    const source = fs.readFileSync(path.resolve(__dirname, '../electron/updater.cjs'), 'utf8');
    const keys = [...new Set([...source.matchAll(/t\('([\w.]+)'/g)].map((m) => m[1]))];
    for (const lang of ['vi', 'en', 'ja']) {
      i18n.setLanguage(lang);
      const missing = keys.filter((key) => i18n.t(key) === key);
      check(`Updater strings exist in ${lang}`, missing.length === 0);
    }
    i18n.setLanguage('vi');
  }

  console.log(`\n${checks.length} updater checks passed.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
