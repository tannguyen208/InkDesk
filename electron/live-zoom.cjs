const { zoomAt, panBy, inputRectangles } = require('./zoom-geometry.cjs');
const { fork } = require('node:child_process');
const path = require('node:path');
function armWatchdog(previous, onLost = () => {}) {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(__dirname, 'magnification-watchdog.cjs'), [], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Magnification recovery watchdog did not start'));
    }, 3000);
    const fail = (error) => {
      clearTimeout(timeout);
      reject(error);
    };
    child.once('error', fail);
    child.once('exit', (code) => {
      if (!ready) fail(new Error('Watchdog exited: ' + code));
      else if (!disarmed) onLost();
    });
    let ready = false,
      disarmed = false;
    child.on('message', (message) => {
      if (message.type === 'armed') {
        ready = true;
        clearTimeout(timeout);
        resolve({
          disarm: () => {
            disarmed = true;
            if (child.connected) child.send({ type: 'disarm' });
          },
        });
      } else if (message.type === 'error') {
        child.kill();
        fail(new Error(message.message));
      }
    });
    child.send({ type: 'arm', previous });
  });
}
module.exports = function createLiveZoom({
  native,
  displayCount = () => 1,
  publish = () => {},
  watchdog = armWatchdog,
}) {
  let mode = 'NORMAL',
    view = { scale: 1, x: 0, y: 0 },
    previous = null,
    guard = null,
    foreground = null,
    lastError = null,
    bounds = null,
    pan = null,
    busy = false,
    generation = 0;
  const capabilities = () => {
    try {
      if (!native) throw new Error('Windows magnification backend is unavailable.');
      const info = native.capability();
      if (!info.uiAccess)
        throw new Error(
          'Live Zoom requires a signed UIAccess host in a secure install location. Local unsigned Electron cannot route magnified mouse input safely. Static Capture remains available.',
        );
      if (displayCount() !== 1)
        throw new Error(
          'Live Zoom is currently restricted to one monitor; multi-monitor and mixed-DPI input mapping is not certified.',
        );
      return { available: true, ...info };
    } catch (error) {
      return { available: false, reason: error.message };
    }
  };
  const state = () => ({
    mode,
    view: { ...view },
    capabilities: capabilities(),
    error: lastError,
    panActive: !!pan,
  });
  const emit = () => {
    publish(state());
    return state();
  };
  const restore = () => {
    generation++;
    pan = null;
    if (previous) {
      const errors = [];
      try {
        native.setVisual(previous.visual);
      } catch (error) {
        errors.push(error.message);
      }
      try {
        native.setInput(previous.input);
      } catch (error) {
        errors.push(error.message);
      }
      if (errors.length) {
        lastError = 'Native restore failed: ' + errors.join('; ');
        emit();
        throw new Error(lastError);
      }
      previous = null;
      guard?.disarm();
      guard = null;
    }
    mode = 'NORMAL';
    view = { scale: 1, x: 0, y: 0 };
    return emit();
  };
  const apply = (next) => {
    if (previous && view.scale === next.scale && view.x === next.x && view.y === next.y) return;
    try {
      native.setInput({ enabled: true, ...inputRectangles(next, bounds) });
      native.setVisual(next);
      const actual = native.snapshot();
      const expected = inputRectangles(next, bounds);
      const matchesRect = (a, b) =>
        ['left', 'top', 'right', 'bottom'].every((key) => a[key] === b[key]);
      if (
        Math.abs(actual.visual.scale - next.scale) > 0.001 ||
        actual.visual.x !== next.x ||
        actual.visual.y !== next.y ||
        !actual.input.enabled ||
        !matchesRect(actual.input.source, expected.source) ||
        !matchesRect(actual.input.destination, expected.destination)
      )
        throw new Error('Windows magnification read-back did not match the requested transform.');
      view = next;
    } catch (error) {
      lastError = error.message;
      restore();
      throw error;
    }
  };
  return {
    state,
    capabilities,
    async enter(next = 'LIVE_ZOOM_INTERACT') {
      if (!['LIVE_ZOOM_INTERACT', 'LIVE_ZOOM_DRAW', 'LIVE_ZOOM_PAN'].includes(next))
        throw new Error('Invalid Live Zoom mode');
      if (busy) throw new Error('Live Zoom transition is already in progress');
      if (previous) {
        mode = next;
        pan = null;
        emit();
        if (next === 'LIVE_ZOOM_INTERACT' && !native.restoreForeground(foreground)) {
          lastError =
            'Windows denied focus restoration; select the target application using Alt+Tab.';
          emit();
        }
        return state();
      }
      const capability = capabilities();
      if (!capability.available) {
        lastError = capability.reason;
        emit();
        throw new Error(lastError);
      }
      busy = true;
      lastError = null;
      const enteringGeneration = generation;
      try {
        const snapshot = native.snapshot();
        if (snapshot.visual.scale !== 1 || snapshot.input.enabled)
          throw new Error(
            'Another desktop magnifier is active; close it before starting InkDesk Live Zoom.',
          );
        foreground = native.foreground();
        bounds = capability.bounds;
        guard = await watchdog(snapshot, () => {
          lastError = 'Recovery watchdog exited unexpectedly';
          try {
            restore();
          } catch (error) {
            console.error(error);
          }
        });
        if (generation !== enteringGeneration) {
          guard.disarm();
          guard = null;
          throw new Error('Live Zoom activation was cancelled');
        }
        previous = snapshot;
        view = { scale: 1, x: bounds.x, y: bounds.y };
        apply(zoomAt(view, 2, native.cursor(), bounds));
        mode = next;
        return emit();
      } catch (error) {
        lastError = error.message;
        if (previous) restore();
        else emit();
        throw error;
      } finally {
        busy = false;
      }
    },
    exit: restore,
    zoom(scale) {
      if (!previous) throw new Error('Live Zoom is not active');
      apply(zoomAt(view, scale, native.cursor(), bounds));
      return emit();
    },
    panStart() {
      if (mode !== 'LIVE_ZOOM_PAN') throw new Error('Pan mode does not own input');
      pan = { cursor: native.cursor(), view: { ...view } };
      return emit();
    },
    panTick() {
      if (!pan) return;
      const cursor = native.cursor();
      apply(panBy(pan.view, cursor.x - pan.cursor.x, cursor.y - pan.cursor.y, bounds));
      return emit();
    },
    panEnd() {
      pan = null;
      return emit();
    },
    dispose() {
      restore();
      native?.dispose();
    },
  };
};
