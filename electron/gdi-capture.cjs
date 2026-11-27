// Region-only Windows capture: no screen thumbnails, resize or PNG encoding.
module.exports = function createGdiCapture(koffi = require('koffi')) {
  const user = koffi.load('user32.dll'),
    gdi = koffi.load('gdi32.dll'),
    dwm = koffi.load('dwmapi.dll');
  const api = {
    getDC: user.func('void * __stdcall GetDC(void *window)'),
    releaseDC: user.func('int __stdcall ReleaseDC(void *window, void *dc)'),
    createDC: gdi.func('void * __stdcall CreateCompatibleDC(void *dc)'),
    deleteDC: gdi.func('int __stdcall DeleteDC(void *dc)'),
    createBitmap: gdi.func(
      'void * __stdcall CreateCompatibleBitmap(void *dc, int width, int height)',
    ),
    select: gdi.func('void * __stdcall SelectObject(void *dc, void *object)'),
    deleteObject: gdi.func('int __stdcall DeleteObject(void *object)'),
    bitBlt: gdi.func(
      'int __stdcall BitBlt(void *dest, int dx, int dy, int width, int height, void *source, int sx, int sy, uint32_t operation)',
    ),
    getBits: gdi.func(
      'int __stdcall GetDIBits(void *dc, void *bitmap, uint32_t first, uint32_t lines, _Out_ uint8_t *pixels, _Inout_ uint8_t *info, uint32_t usage)',
    ),
    flush: dwm.func('int32_t __stdcall DwmFlush(void)'),
    gdiFlush: gdi.func('int __stdcall GdiFlush(void)'),
  };
  return {
    flush: () => {
      api.flush();
    },
    capture({ x, y, width, height }) {
      if (
        ![x, y, width, height].every(Number.isInteger) ||
        width < 1 ||
        height < 1 ||
        width * height > 64_000_000
      )
        throw new Error('Vùng chụp vượt giới hạn.');
      let dc, memory, bitmap, previous;
      try {
        dc = api.getDC(null);
        if (!dc) throw new Error('Không mở được màn hình Windows.');
        memory = api.createDC(dc);
        if (!memory) throw new Error('Không tạo được bộ đệm chụp.');
        bitmap = api.createBitmap(dc, width, height);
        if (!bitmap) throw new Error('Không tạo được ảnh chụp.');
        previous = api.select(memory, bitmap);
        if (!previous || previous === -1n) throw new Error('Không chọn được bộ đệm ảnh.');
        if (!api.bitBlt(memory, 0, 0, width, height, dc, x, y, 0x40cc0020))
          throw new Error('Windows từ chối chụp vùng này.');
        api.gdiFlush();
        api.select(memory, previous);
        previous = null;
        const info = Buffer.alloc(44);
        info.writeUInt32LE(40, 0);
        info.writeInt32LE(width, 4);
        info.writeInt32LE(-height, 8);
        info.writeUInt16LE(1, 12);
        info.writeUInt16LE(32, 14);
        info.writeUInt32LE(width * height * 4, 20);
        const pixels = Buffer.allocUnsafe(width * height * 4);
        if (api.getBits(memory, bitmap, 0, height, pixels, info, 0) !== height)
          throw new Error('Không đọc đủ pixel màn hình.');
        // Windows BI_RGB is BGRA, with undefined alpha. Deliver opaque RGBA.
        for (let i = 0; i < pixels.length; i += 4) {
          const b = pixels[i];
          pixels[i] = pixels[i + 2];
          pixels[i + 2] = b;
          pixels[i + 3] = 255;
        }
        return { rgba: pixels, pixelWidth: width, pixelHeight: height };
      } finally {
        if (previous && memory) api.select(memory, previous);
        if (bitmap) api.deleteObject(bitmap);
        if (memory) api.deleteDC(memory);
        if (dc) api.releaseDC(null, dc);
      }
    },
  };
};
