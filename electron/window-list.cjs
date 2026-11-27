// Visible top-level windows in Z order (topmost first), for Snipping Tool style
// "Window" snips. Walks GetTopWindow/GetWindow (no callbacks) and reads the
// DWM extended frame bounds so the invisible resize borders are excluded.
// Returns physical screen rectangles; the caller converts them to DIP.
module.exports = function createWindowList(koffi = require('koffi')) {
  const user = koffi.load('user32.dll'),
    dwm = koffi.load('dwmapi.dll');
  const api = {
    top: user.func('void * __stdcall GetTopWindow(void *window)'),
    next: user.func('void * __stdcall GetWindow(void *window, uint32_t command)'),
    visible: user.func('int __stdcall IsWindowVisible(void *window)'),
    iconic: user.func('int __stdcall IsIconic(void *window)'),
    exStyle: user.func('int32_t __stdcall GetWindowLongW(void *window, int index)'),
    textLength: user.func('int __stdcall GetWindowTextLengthW(void *window)'),
    rect: user.func('int __stdcall GetWindowRect(void *window, _Out_ uint8_t *rect)'),
    owner: user.func(
      'uint32_t __stdcall GetWindowThreadProcessId(void *window, _Out_ uint8_t *pid)',
    ),
    attribute: dwm.func(
      'int32_t __stdcall DwmGetWindowAttribute(void *window, uint32_t attribute, _Out_ uint8_t *value, uint32_t size)',
    ),
  };
  const GW_HWNDNEXT = 2,
    GWL_EXSTYLE = -20,
    WS_EX_TOOLWINDOW = 0x80,
    WS_EX_NOACTIVATE = 0x08000000,
    DWMWA_EXTENDED_FRAME_BOUNDS = 9,
    DWMWA_CLOAKED = 14;
  const readRect = (buffer) => ({
    x: buffer.readInt32LE(0),
    y: buffer.readInt32LE(4),
    width: buffer.readInt32LE(8) - buffer.readInt32LE(0),
    height: buffer.readInt32LE(12) - buffer.readInt32LE(4),
  });
  return {
    list({ excludePid = process.pid, limit = 400 } = {}) {
      const windows = [];
      const pid = Buffer.alloc(4),
        cloaked = Buffer.alloc(4),
        rect = Buffer.alloc(16);
      let window = api.top(null);
      for (let guard = 0; window && guard < 4000 && windows.length < limit; guard++) {
        try {
          if (!api.visible(window) || api.iconic(window)) continue;
          const style = api.exStyle(window, GWL_EXSTYLE);
          if (style & WS_EX_TOOLWINDOW || style & WS_EX_NOACTIVATE) continue;
          if (api.textLength(window) <= 0) continue;
          api.owner(window, pid);
          if (pid.readUInt32LE(0) === excludePid) continue;
          cloaked.writeUInt32LE(0, 0);
          if (api.attribute(window, DWMWA_CLOAKED, cloaked, 4) === 0 && cloaked.readUInt32LE(0))
            continue;
          const ok =
            api.attribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, rect, 16) === 0 ||
            api.rect(window, rect);
          if (!ok) continue;
          const bounds = readRect(rect);
          if (bounds.width < 8 || bounds.height < 8) continue;
          windows.push(bounds);
        } finally {
          window = api.next(window, GW_HWNDNEXT);
        }
      }
      return windows;
    },
  };
};
