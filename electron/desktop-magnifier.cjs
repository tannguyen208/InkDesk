// Render in Electron's normal desktop window band, alongside its overlay.
// The UIAccess helper owns input mapping/gestures only, never this HWND.
module.exports = function createDesktopMagnifier({
  win,
  onError = () => {},
  enableCaptureExclusion = () => win.setContentProtection(true),
  koffi = require('koffi'),
}) {
  const user = koffi.load('user32.dll'),
    mag = koffi.load('Magnification.dll'),
    kernel = koffi.load('kernel32.dll'),
    dwm = koffi.load('dwmapi.dll');
  const rect = koffi.struct({
    left: 'int32_t',
    top: 'int32_t',
    right: 'int32_t',
    bottom: 'int32_t',
  });
  const api = {
    initialize: mag.func('int __stdcall MagInitialize()'),
    uninitialize: mag.func('int __stdcall MagUninitialize()'),
    create: user.func(
      'void * __stdcall CreateWindowExW(uint32_t ex,str16 cls,str16 title,uint32_t style,int x,int y,int width,int height,void *parent,void *menu,void *instance,void *param)',
    ),
    destroy: user.func('int __stdcall DestroyWindow(void *window)'),
    position: user.func(
      'int __stdcall SetWindowPos(void *window,void *after,int x,int y,int width,int height,uint32_t flags)',
    ),
    layered: user.func(
      'int __stdcall SetLayeredWindowAttributes(void *window,uint32_t color,uint8_t alpha,uint32_t flags)',
    ),
    setAffinity: user.func(
      'int __stdcall SetWindowDisplayAffinity(void *window,uint32_t affinity)',
    ),
    getAffinity: user.func(
      'int __stdcall GetWindowDisplayAffinity(void *window,_Out_ uint32_t *affinity)',
    ),
    filter: mag.func(
      'int __stdcall MagSetWindowFilterList(void *window,uint32_t mode,int count,void **windows)',
    ),
    transform: mag.func('int __stdcall MagSetWindowTransform(void *window,const float *matrix)'),
    source: mag.func('__stdcall', 'MagSetWindowSource', 'int', ['void *', rect]),
    invalidate: user.func('int __stdcall InvalidateRect(void *window,void *rect,int erase)'),
    adjacent: user.func('void * __stdcall GetWindow(void *window,uint32_t command)'),
    flush: dwm.func('int32_t __stdcall DwmFlush()'),
    error: kernel.func('uint32_t __stdcall GetLastError()'),
  };
  const check = (ok, name) => {
    if (!ok) throw Error(`${name} failed (Windows error ${api.error()})`);
  };
  check(api.initialize(), 'Initialize desktop visual');
  let host = null,
    control = null,
    timer = null,
    pumping = false,
    generation = 0,
    source = null,
    bounds = null,
    lastOrderCheck = 0,
    isolation = null;
  const overlay = () => {
    const buffer = win.getNativeWindowHandle();
    return buffer.length === 8 ? buffer.readBigUInt64LE() : BigInt(buffer.readUInt32LE());
  };
  const above = () => {
    const ink = overlay();
    let cursor = api.adjacent(host, 3);
    for (let i = 0; cursor && i < 1024; i++, cursor = api.adjacent(cursor, 3))
      if (cursor === ink) return true;
    return false;
  };
  const keepOrder = () => {
    if (!host || win.isDestroyed() || !win.isVisible()) return;
    if (!above()) {
      check(api.position(overlay(), -1n, 0, 0, 0, 0, 0x13), 'Keep InkDesk above magnifier');
      check(api.position(host, overlay(), 0, 0, 0, 0, 0x13), 'Keep magnifier below InkDesk');
      if (!above()) throw Error('Windows could not keep InkDesk above its zoom surface');
    }
    lastOrderCheck = Date.now();
  };
  const stop = () => {
    generation++;
    pumping = false;
    clearTimeout(timer);
    timer = null;
    if (host) api.destroy(host);
    host = control = source = bounds = null;
    isolation = null;
  };
  function create(nextBounds) {
    bounds = { ...nextBounds };
    const width = bounds.right - bounds.left,
      height = bounds.bottom - bounds.top;
    host = api.create(
      0x080800a8,
      'Static',
      'InkDesk Zoom Surface',
      0x80000000,
      bounds.left,
      bounds.top,
      width,
      height,
      null,
      null,
      null,
      null,
    );
    check(host, 'Create desktop visual host');
    check(api.layered(host, 0, 255, 2), 'Desktop visual alpha');
    control = api.create(
      0,
      'Magnifier',
      'InkDesk desktop',
      0x50000000,
      0,
      0,
      width,
      height,
      host,
      null,
      null,
      null,
    );
    check(control, 'Create desktop magnifier');
    if (api.filter(control, 0, 2, [host, overlay()])) isolation = 'magnifier-filter';
    else {
      const code = api.error();
      if (code !== 50) throw Error(`Exclude InkDesk windows failed (Windows error ${code})`);
      enableCaptureExclusion();
      const affinity = [0];
      check(api.getAffinity(overlay(), affinity), 'Read InkDesk exclusion');
      if (affinity[0] !== 0x11) throw Error('InkDesk capture exclusion is not enabled');
      check(api.setAffinity(host, 0x11), 'Exclude desktop visual host');
      check(api.getAffinity(host, affinity), 'Read desktop visual exclusion');
      if (affinity[0] !== 0x11) throw Error('Windows did not exclude the desktop visual host');
      const result = api.flush();
      if (result < 0) throw Error(`DWM composition failed (${result})`);
      isolation = 'display-affinity';
    }
  }
  // The windowed Magnifier control re-captures the desktop on every refresh, so
  // refresh cadence is what the user perceives as smoothness. A 16 ms Node
  // timer actually fires every ~31 ms on Windows' default 15.6 ms timer
  // resolution (measured avg 27 ms / 37 fps, uneven), which looks like
  // repeated snapshots. Instead, block in DwmFlush on a worker thread and
  // refresh once per display composition (vsync).
  const refresh = () => {
    if (win.isDestroyed() || !win.isVisible()) {
      stop();
      return false;
    }
    check(api.source(control, source), 'Refresh desktop visual');
    api.invalidate(control, null, 0);
    if (Date.now() - lastOrderCheck > 250) keepOrder();
    return true;
  };
  function startRefresh() {
    pumping = true;
    const run = generation;
    const vsync = typeof api.flush.async === 'function';
    const next = () => {
      if (run !== generation || !host) return;
      const started = Date.now();
      const after = (failed) => {
        if (run !== generation || !host) return;
        try {
          if (!refresh()) return;
        } catch (error) {
          stop();
          onError(error);
          return;
        }
        // DwmFlush returns immediately when composition is paused (e.g. the
        // display is off); fall back to a timer instead of spinning.
        if (failed || Date.now() - started < 4) {
          timer = setTimeout(next, 16);
          timer.unref?.();
        } else next();
      };
      if (vsync) api.flush.async((error, result) => after(Boolean(error) || result < 0));
      else after(true);
    };
    next();
  }
  function apply(state) {
    // At 100% there is nothing to magnify. Live Zoom modes stay at scale 1
    // (zooming out to 100%, or Ctrl+4 entering at 100%), and keeping the
    // magnifier surface there showed a full-screen re-capture of the desktop
    // instead of the real one: video, cursor and moving windows stuttered and
    // the capture work was wasted. Remove the surface so the real desktop shows;
    // it is recreated as soon as the zoom goes above 100%.
    if (state.mode === 'NORMAL' || !(Number(state.view?.scale) > 1.001)) {
      stop();
      return;
    }
    const nextBounds = state.desktopBounds;
    if (!nextBounds || !state.view) throw Error('Native helper did not supply monitor coordinates');
    try {
      if (host && JSON.stringify(bounds) !== JSON.stringify(nextBounds)) stop();
      const first = !host;
      if (first) create(nextBounds);
      const width = bounds.right - bounds.left,
        height = bounds.bottom - bounds.top,
        { scale, x, y } = state.view;
      source = {
        left: x,
        top: y,
        right: x + Math.round(width / scale),
        bottom: y + Math.round(height / scale),
      };
      check(api.transform(control, [scale, 0, 0, 0, scale, 0, 0, 0, 1]), 'Set desktop visual zoom');
      check(api.source(control, source), 'Set desktop visual source');
      // Show once. Zoom/pan updates never call Show or reactivate either HWND.
      if (first)
        check(
          api.position(host, overlay(), bounds.left, bounds.top, width, height, 0x50),
          'Place desktop visual below InkDesk',
        );
      keepOrder();
      api.invalidate(control, null, 0);
      if (!pumping) startRefresh();
    } catch (error) {
      stop();
      throw error;
    }
  }
  return {
    apply,
    stop,
    state: () => ({ isolation, visible: Boolean(host), overlayAboveHost: host ? above() : true }),
    dispose() {
      stop();
      api.uninitialize();
    },
  };
};
