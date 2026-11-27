const path = require('node:path');
const fs = require('node:fs/promises');

// Use Windows' own trusted accessibility application. InkDesk never borrows its
// token, changes UIAccess policy, injects input or writes magnification settings.
module.exports = function createSystemMagnifier({
  openPath,
  native,
  onChange = () => {},
  windowsDirectory = process.env.SystemRoot,
  exists = fs.access,
}) {
  let mode = 'NORMAL',
    notice = null,
    busy = false,
    generation = 0;
  const executable = windowsDirectory && path.join(windowsDirectory, 'System32', 'Magnify.exe');
  const state = () => {
    let view = null;
    if (mode !== 'NORMAL') {
      try {
        view = native?.snapshot().visual || null;
      } catch {}
    }
    return {
      mode,
      backend: 'windows-magnifier',
      view,
      notice,
      controls: 'windows',
      capabilities: {
        available: !!executable,
        backend: 'windows-magnifier',
        nativeControl: false,
        reason:
          'Bản local dùng Windows Magnifier. Windows quản lý zoom/pan/input; InkDesk giữ các công cụ vẽ.',
      },
    };
  };
  const emit = () => {
    const value = state();
    onChange(value);
    return value;
  };
  return {
    state,
    async enter(next) {
      if (!['LIVE_ZOOM_INTERACT', 'LIVE_ZOOM_DRAW'].includes(next))
        throw new Error(
          'Windows Magnifier pan: dùng Ctrl+Alt+phím mũi tên hoặc di chuyển con trỏ.',
        );
      if (!executable) throw new Error('Không tìm thấy thư mục Windows.');
      if (busy) throw new Error('Đang mở Windows Magnifier, vui lòng chờ.');
      if (mode === 'NORMAL') {
        const pending = generation;
        busy = true;
        try {
          await exists(executable);
          const error = await openPath(executable);
          if (error) throw new Error('Không mở được Windows Magnifier: ' + error);
          if (pending !== generation)
            throw new Error(
              'Đã hủy chuyển chế độ InkDesk. Nếu Magnifier đã mở, nhấn Win+Esc để đóng.',
            );
        } finally {
          busy = false;
        }
      }
      mode = next;
      notice = null;
      return emit();
    },
    leave() {
      generation++;
      mode = 'NORMAL';
      notice = 'Đã thoát chế độ InkDesk. Nhấn Win+Esc để đóng Windows Magnifier và tắt phóng đại.';
      // Magnifier may have been in use before InkDesk. Its lifetime and settings
      // belong to Windows/the user; do not kill it or restore guessed transforms.
      return emit();
    },
    dispose() {
      generation++;
      mode = 'NORMAL';
    },
  };
};
