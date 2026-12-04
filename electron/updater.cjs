const fs = require('node:fs');
const path = require('node:path');

// User-requested updates (tray "Check for updates…" and the canvas right-click
// menu). Nothing runs in the background: InkDesk only contacts GitHub Releases
// when the user asks, and every step (download, restart) needs a click.
//
// Only the NSIS install can update itself: electron-builder writes
// resources/app-update.yml from the `publish` block of electron-builder.yml.
// The portable folder (scripts/package.cjs) and dev runs have no such file, so
// they offer the Releases page instead.
const RELEASES_URL = 'https://github.com/tannguyen208/InkDesk/releases';

module.exports = function createUpdater({
  app,
  dialog,
  shell,
  t,
  // Window to attach dialogs to while it is visible (null when hidden).
  parentWindow = () => null,
  // Status text for the tray tooltip while downloading; null restores it.
  onStatus = () => {},
  // Resolves once the drawing and recovery data are written to disk.
  flushBeforeInstall = async () => {},
  loadUpdater = () => require('electron-updater').autoUpdater,
  resourcesPath = process.resourcesPath,
  log = console,
}) {
  // idle → checking → (downloading → ready) | idle
  let state = 'idle',
    percent = 0,
    readyVersion = null,
    updater = null;

  const canSelfUpdate = () => {
    if (!app.isPackaged || !resourcesPath) return false;
    try {
      return fs.existsSync(path.join(resourcesPath, 'app-update.yml'));
    } catch {
      return false;
    }
  };
  const currentVersion = () => {
    try {
      return app.getVersion();
    } catch {
      return '';
    }
  };
  // Returns the index of the clicked button.
  async function ask(options) {
    const parent = parentWindow();
    const box = { type: 'info', title: t('update.title'), noLink: true, ...options };
    const { response } = parent
      ? await dialog.showMessageBox(parent, box)
      : await dialog.showMessageBox(box);
    return response;
  }
  const openReleases = (version) =>
    shell.openExternal(version ? `${RELEASES_URL}/tag/v${version}` : `${RELEASES_URL}/latest`);

  function getUpdater() {
    if (updater) return updater;
    updater = loadUpdater();
    updater.autoDownload = false;
    // "Later" after a download: install when the user quits InkDesk.
    updater.autoInstallOnAppQuit = true;
    updater.allowPrerelease = false;
    updater.allowDowngrade = false;
    updater.logger = log;
    // An 'error' event with no listener would throw in the main process.
    // Check/download errors also reject their promises and are shown there;
    // an install that could not start leaves the download ready to retry.
    updater.on('error', (error) => {
      log.error?.('[updater]', error);
      if (state === 'installing') state = 'ready';
    });
    updater.on('download-progress', (progress) => {
      percent = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
      onStatus(t('update.downloadingTip', { percent }));
    });
    return updater;
  }

  async function offerRestart() {
    const restart = await ask({
      message: t('update.ready', { version: readyVersion }),
      detail: t('update.readyDetail'),
      buttons: [t('update.restart'), t('update.later')],
      defaultId: 0,
      cancelId: 1,
    });
    if (restart !== 0) return 'deferred';
    state = 'installing';
    await flushBeforeInstall();
    // Silent install over the existing one, then start the new version.
    getUpdater().quitAndInstall(true, true);
    return 'installing';
  }

  async function failed(error) {
    log.error?.('[updater]', error);
    const response = await ask({
      type: 'warning',
      message: t('update.failed'),
      detail: t('update.failedDetail', { message: String(error?.message || error).split('\n')[0] }),
      buttons: [t('update.openPage'), t('update.close')],
      defaultId: 1,
      cancelId: 1,
    });
    if (response === 0) await openReleases();
    return 'failed';
  }

  // The whole user-facing flow. Returns a short outcome for tests/IPC:
  // unsupported | busy | latest | declined | deferred | installing | failed.
  async function check() {
    if (state === 'checking' || state === 'downloading') {
      await ask({
        message: state === 'checking' ? t('update.checking') : t('update.busy', { percent }),
        buttons: [t('update.ok')],
      });
      return 'busy';
    }
    if (state === 'installing') return 'busy';
    if (state === 'ready') return offerRestart();
    if (!canSelfUpdate()) {
      const response = await ask({
        message: t('update.unsupported'),
        detail: t('update.unsupportedDetail', { version: currentVersion() }),
        buttons: [t('update.openPage'), t('update.close')],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) await openReleases();
      return 'unsupported';
    }

    state = 'checking';
    onStatus(t('update.checking'));
    let info;
    try {
      const result = await getUpdater().checkForUpdates();
      info = result?.isUpdateAvailable ? result.updateInfo : null;
    } catch (error) {
      state = 'idle';
      onStatus(null);
      return failed(error);
    }
    state = 'idle';
    onStatus(null);
    if (!info) {
      await ask({
        message: t('update.latest'),
        detail: t('update.latestDetail', { version: currentVersion() }),
        buttons: [t('update.ok')],
      });
      return 'latest';
    }

    let choice;
    do {
      choice = await ask({
        message: t('update.available', { version: info.version }),
        detail: t('update.availableDetail', { current: currentVersion() }),
        buttons: [t('update.download'), t('update.notes'), t('update.later')],
        defaultId: 0,
        cancelId: 2,
      });
      if (choice === 1) await openReleases(info.version);
    } while (choice === 1);
    if (choice !== 0) return 'declined';

    state = 'downloading';
    percent = 0;
    onStatus(t('update.downloadingTip', { percent }));
    try {
      await getUpdater().downloadUpdate();
    } catch (error) {
      state = 'idle';
      onStatus(null);
      return failed(error);
    }
    onStatus(null);
    state = 'ready';
    readyVersion = info.version;
    return offerRestart();
  }

  return {
    check,
    state: () => ({ state, percent, version: readyVersion, supported: canSelfUpdate() }),
    RELEASES_URL,
  };
};
