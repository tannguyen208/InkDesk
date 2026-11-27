// Narrow Windows FFI; no input injection, hooks, policy changes or UIAccess bypass.
module.exports = function createNative(koffi = require('koffi')) {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw new Error('Live Zoom requires native x64 Windows; WOW64 is unsupported.');
  const mag = koffi.load('Magnification.dll'),
    user = koffi.load('user32.dll'),
    kernel = koffi.load('kernel32.dll'),
    adv = koffi.load('advapi32.dll');
  const fn = (lib, signature) => lib.func(signature);
  const api = {
    initialize: fn(mag, 'int __stdcall MagInitialize()'),
    uninitialize: fn(mag, 'int __stdcall MagUninitialize()'),
    getVisual: fn(
      mag,
      'int __stdcall MagGetFullscreenTransform(_Out_ float *scale, _Out_ int *x, _Out_ int *y)',
    ),
    setVisual: fn(mag, 'int __stdcall MagSetFullscreenTransform(float scale, int x, int y)'),
    getInput: fn(
      mag,
      'int __stdcall MagGetInputTransform(_Out_ int *enabled, _Out_ uint8_t *source, _Out_ uint8_t *destination)',
    ),
    setInput: fn(
      mag,
      'int __stdcall MagSetInputTransform(int enabled, const uint8_t *source, const uint8_t *destination)',
    ),
    cursor: fn(user, 'int __stdcall GetPhysicalCursorPos(_Out_ int *point)'),
    metrics: fn(user, 'int __stdcall GetSystemMetrics(int index)'),
    foreground: fn(user, 'void * __stdcall GetForegroundWindow()'),
    restoreForeground: fn(user, 'int __stdcall SetForegroundWindow(void *window)'),
    process: fn(kernel, 'void * __stdcall GetCurrentProcess()'),
    openToken: fn(
      adv,
      'int __stdcall OpenProcessToken(void *process, uint32_t access, _Out_ void **token)',
    ),
    tokenInfo: fn(
      adv,
      'int __stdcall GetTokenInformation(void *token, int type, _Out_ uint8_t *info, uint32_t size, _Out_ uint32_t *returned)',
    ),
    close: fn(kernel, 'int __stdcall CloseHandle(void *handle)'),
    error: fn(kernel, 'uint32_t __stdcall GetLastError()'),
  };
  const requireSuccess = (ok, name) => {
    if (!ok) throw new Error(`${name} failed (Windows error ${api.error()})`);
  };
  requireSuccess(api.initialize(), 'MagInitialize');
  const rectBuffer = (rect) => {
    const b = Buffer.alloc(16);
    ['left', 'top', 'right', 'bottom'].forEach((key, index) =>
      b.writeInt32LE(rect[key], index * 4),
    );
    return b;
  };
  const readRect = (b) =>
    Object.fromEntries(
      ['left', 'top', 'right', 'bottom'].map((key, index) => [key, b.readInt32LE(index * 4)]),
    );
  return {
    capability() {
      const token = [null],
        info = Buffer.alloc(4),
        returned = [0];
      requireSuccess(api.openToken(api.process(), 8, token), 'OpenProcessToken');
      try {
        requireSuccess(
          api.tokenInfo(token[0], 26, info, 4, returned),
          'GetTokenInformation(TokenUIAccess)',
        );
      } finally {
        api.close(token[0]);
      }
      return {
        uiAccess: !!info.readUInt32LE(),
        architecture: process.arch,
        bounds: { x: 0, y: 0, width: api.metrics(0), height: api.metrics(1) },
      };
    },
    snapshot() {
      const scale = [1],
        x = [0],
        y = [0],
        enabled = [0],
        source = Buffer.alloc(16),
        destination = Buffer.alloc(16);
      requireSuccess(api.getVisual(scale, x, y), 'MagGetFullscreenTransform');
      requireSuccess(api.getInput(enabled, source, destination), 'MagGetInputTransform');
      return {
        visual: { scale: scale[0], x: x[0], y: y[0] },
        input: {
          enabled: !!enabled[0],
          source: readRect(source),
          destination: readRect(destination),
        },
      };
    },
    setVisual(view) {
      requireSuccess(api.setVisual(view.scale, view.x, view.y), 'MagSetFullscreenTransform');
    },
    setInput(input) {
      requireSuccess(
        api.setInput(
          input.enabled ? 1 : 0,
          rectBuffer(input.source),
          rectBuffer(input.destination),
        ),
        'MagSetInputTransform',
      );
    },
    cursor() {
      const point = [0, 0];
      requireSuccess(api.cursor(point), 'GetPhysicalCursorPos');
      return { x: point[0], y: point[1] };
    },
    foreground: () => api.foreground(),
    restoreForeground: (hwnd) => !hwnd || !!api.restoreForeground(hwnd),
    dispose: () => requireSuccess(api.uninitialize(), 'MagUninitialize'),
  };
};
