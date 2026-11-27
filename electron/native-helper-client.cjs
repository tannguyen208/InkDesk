const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

function launch(executable, pipe, nonce, ownerPid = process.pid) {
  const literal = (value) => "'" + String(value).replaceAll("'", "''") + "'";
  const script = `$ErrorActionPreference='Stop';Start-Process -FilePath ${literal(executable)} -ArgumentList @('--pipe',${literal(pipe)},'--owner','${ownerPid}','--nonce',${literal(nonce)}) -WorkingDirectory ${literal(path.dirname(executable))} -WindowStyle Hidden -ErrorAction Stop`;
  return new Promise((resolve, reject) =>
    execFile(
      path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64'),
      ],
      { windowsHide: true, timeout: 10000 },
      (error) =>
        error
          ? reject(new Error('Cannot launch signed native helper: ' + error.message))
          : resolve(),
    ),
  );
}
module.exports = function createHelper({
  onChange = () => {},
  onGesture = () => {},
  // Called after every successful handshake, including a relaunch after the
  // previous helper process was lost; per-process helper state (mouse gesture
  // scope) must be sent again.
  onConnect = () => {},
  // Called when the connection drops while Live Zoom was active (not via exit),
  // with the last known live state, so the owner can re-enter at that zoom.
  onLost = () => {},
  log = () => {},
  externalVisual = false,
  getOverlayWindow = () => null,
  executable = path.join(
    process.env.ProgramFiles || 'C:\\Program Files',
    'InkDesk',
    'Native',
    'InkDesk.Native.exe',
  ),
  launchProcess = launch,
  exists = fs.existsSync,
  ownerPid = process.pid,
  readOnlyProbe = false,
} = {}) {
  let socket = null,
    connecting = null,
    heartbeat = null,
    disposed = false,
    sequence = 0,
    latest = null,
    error = null,
    generation = 0;
  const pending = new Map();
  const state = () =>
    latest
      ? { ...latest, error: error || latest.error, backend: 'native-helper' }
      : {
          mode: 'NORMAL',
          view: { scale: 1, x: 0, y: 0 },
          backend: 'native-helper',
          capabilities: {
            available: exists(executable),
            reason: exists(executable)
              ? 'Native helper will verify UIAccess on activation.'
              : 'Chưa cài InkDesk Native helper đã ký vào Program Files. Xem hướng dẫn triển khai helper.',
          },
          error,
        };
  const update = (value) => {
    const changed = JSON.stringify(latest) !== JSON.stringify(value);
    latest = value;
    if (changed) onChange(state());
    return state();
  };
  const close = (message) => {
    log('helper connection closed: ' + message);
    clearInterval(heartbeat);
    heartbeat = null;
    for (const item of pending.values()) {
      clearTimeout(item.timer);
      item.reject(new Error(message));
    }
    pending.clear();
    socket?.destroy();
    socket = null;
    const lost = latest && latest.mode !== 'NORMAL' ? { ...latest } : null;
    if (latest) latest = { ...latest, mode: 'NORMAL', view: { scale: 1, x: 0, y: 0 } };
    error = message;
    if (!disposed) onChange(state());
    if (!disposed && lost) onLost(lost);
  };
  function request(op, values = {}) {
    if (!socket || socket.destroyed)
      return Promise.reject(new Error('Native helper is not connected'));
    const id = ++sequence,
      owner = socket;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Native helper response timed out'));
        // A request from a connection replaced by reset() must not tear down
        // the new connection.
        if (socket === owner)
          close('Native helper connection timed out; helper recovery is triggered.');
      }, 3000);
      pending.set(id, { resolve, reject, timer });
      socket.write(JSON.stringify({ id, op, ...values }) + '\n');
    });
  }
  async function connect() {
    if (disposed) throw new Error('Native helper client is disposed');
    if (connecting) return connecting;
    if (socket && !socket.destroyed) return;
    if (!exists(executable)) throw new Error(state().capabilities.reason);
    connecting = (async () => {
      const name = 'InkDesk-' + crypto.randomBytes(16).toString('hex'),
        nonce = crypto.randomBytes(32).toString('hex');
      await launchProcess(executable, name, nonce, ownerPid);
      await new Promise((resolve, reject) => {
        const deadline = Date.now() + 4000;
        let buffer = '',
          ready = false;
        const handshakeTimeout = setTimeout(() => {
          socket?.destroy();
          socket = null;
          reject(new Error('Native helper handshake timed out'));
        }, 4200);
        const attempt = () => {
          if (disposed) {
            reject(new Error('Native helper client was disposed'));
            return;
          }
          const connection = net.createConnection('\\\\.\\pipe\\' + name);
          connection.once('error', (failure) => {
            if (ready) {
              close(failure.message);
              return;
            }
            connection.destroy();
            if (Date.now() < deadline) setTimeout(attempt, 60);
            else
              reject(
                new Error(
                  'Cannot connect to UIAccess helper. Verify its trusted signature, Program Files installation and Windows launch approval.',
                ),
              );
          });
          connection.once('connect', () => {
            socket = connection;
            connection.write(JSON.stringify({ nonce }) + '\n');
          });
          connection.on('data', (bytes) => {
            buffer += bytes.toString('utf8');
            if (buffer.length > 65536) {
              connection.destroy();
              if (socket === connection) socket = null;
              reject(new Error('Oversized helper response'));
              return;
            }
            let end;
            while ((end = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, end);
              buffer = buffer.slice(end + 1);
              let value;
              try {
                value = JSON.parse(line);
              } catch {
                close('Malformed native helper response');
                reject(new Error('Malformed native helper response'));
                return;
              }
              if (!ready) {
                if (!value.ready || value.protocol !== 1) {
                  reject(new Error('Unsupported native helper protocol'));
                  connection.destroy();
                  if (socket === connection) socket = null;
                  return;
                }
                ready = true;
                clearTimeout(handshakeTimeout);
                error = null;
                update(value.state);
                resolve();
                log('helper connected (mode ' + value.state?.mode + ')');
                // After `connecting` settles, so onConnect's own commands reuse this socket.
                setImmediate(() => {
                  if (!disposed && socket === connection) onConnect();
                });
              } else {
                if (value.eventType === 'mouse-wheel') {
                  onGesture(value);
                  continue;
                }
                if (value.eventType === 'state') {
                  update(value.state);
                  continue;
                }
                const item = pending.get(value.id);
                if (!item) continue;
                pending.delete(value.id);
                clearTimeout(item.timer);
                if (value.ok) item.resolve(update(value.state));
                else {
                  // The helper restores itself before replying with an error;
                  // adopt its state so Electron does not keep a stale LIVE mode.
                  if (value.state) update(value.state);
                  item.reject(new Error(value.error));
                }
              }
            }
          });
          connection.once('close', () => {
            if (ready && socket === connection)
              close(
                'Native helper disconnected; its owner/heartbeat recovery restores the desktop.',
              );
          });
        };
        attempt();
      });
      let lastPing = 0,
        pinging = false;
      heartbeat = setInterval(() => {
        const fast = latest?.mode === 'LIVE_ZOOM_PAN',
          now = Date.now();
        if (pinging || now - lastPing < (fast ? 30 : 1000)) return;
        lastPing = now;
        pinging = true;
        request('ping')
          .catch((failure) => close(failure.message))
          .finally(() => {
            pinging = false;
          });
      }, 33);
      heartbeat.unref();
    })();
    try {
      await connecting;
    } finally {
      connecting = null;
    }
  }
  return {
    state,
    async enter(mode, initialScale = 1) {
      const enteringGeneration = generation;
      await connect();
      if (generation !== enteringGeneration) throw new Error('Live Zoom activation was cancelled');
      if (!readOnlyProbe && !state().capabilities.unscaledOverlay)
        throw new Error(
          'Helper đang cài chưa hỗ trợ zoom giữ nguyên UI. Cần build, ký và cập nhật InkDesk Native helper.',
        );
      if (!readOnlyProbe && !state().capabilities.available)
        throw new Error(state().capabilities.reason);
      if (externalVisual && !state().capabilities.externalVisual)
        throw new Error('Cần cập nhật helper để giữ InkDesk phía trên vùng zoom.');
      return request('enter', {
        mode,
        initialScale,
        externalVisual,
        overlayWindow: getOverlayWindow(),
      });
    },
    async command(action, value) {
      if (action === 'exit') {
        generation++;
        if (!socket || socket.destroyed) return state();
        return request('exit');
      }
      if (action === 'pan-end' && state().mode === 'NORMAL') return state();
      await connect();
      if (action === 'gestures-enabled')
        return request('gestures', { enabled: Boolean(value), overlayWindow: getOverlayWindow() });
      if (action === 'zoom') return request('zoom', { scale: value });
      if (['pan-start', 'pan-end'].includes(action)) return request(action);
      throw new Error('Unsupported helper action');
    },
    async probe() {
      await connect();
      return request('state');
    },
    async reset() {
      generation++;
      clearInterval(heartbeat);
      heartbeat = null;
      try {
        if (socket && !socket.destroyed) await request('exit');
      } finally {
        for (const item of pending.values()) {
          clearTimeout(item.timer);
          item.reject(new Error('Native helper connection was reset'));
        }
        pending.clear();
        socket?.end();
        socket = null;
        latest = null;
        error = null;
        onChange(state());
      }
    },
    dispose() {
      generation++;
      disposed = true;
      clearInterval(heartbeat);
      socket?.end();
      socket = null;
    },
  };
};
