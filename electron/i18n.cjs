const fs = require('node:fs');
const path = require('node:path');

// Main-process strings (tray, dialogs, errors shown in the UI). The renderer
// owns the language choice and reports it via IPC; it is persisted in
// userData/settings.json so the tray is correct before the window loads.
const CATALOGS = {
  vi: {
    'tray.show': 'Hiện InkDesk ({key})',
    'tray.toggle': 'Vẽ ↔ dùng desktop ({key})',
    'tray.quit': 'Thoát',
    'tray.manuals': 'Tài liệu hướng dẫn',
    'manuals.windowTitle': 'InkDesk · Tài liệu hướng dẫn',
    'tray.tipDesktop': 'InkDesk · Đang dùng desktop',
    'tray.tipDraw': 'InkDesk · Đang vẽ',
    'startup.busy': 'Một số phím tắt đang bị ứng dụng khác dùng',
    'startup.busyDetail':
      '{keys}\nVẫn dùng được InkDesk từ biểu tượng ở khay hệ thống, hoặc đổi phím trong Cài đặt.',
    'startup.failed': 'InkDesk không khởi động được',
    'hide.busy': '{key} đang bị ứng dụng khác dùng.',
    'stash.timeout': 'Lưu nét trước khi xóa quá lâu, hãy thử lại.',
    'capture.busy': 'Đang chụp vùng khác, hãy chờ.',
    'capture.invalidRegion': 'Vùng chọn không hợp lệ.',
    'capture.tooSmall': 'Chọn vùng lớn hơn 12 × 12 px.',
    'capture.denied': 'Không chụp được màn hình. Hãy kiểm tra quyền chụp màn hình.',
    'file.tooLarge': 'File lớn hơn 100 MB.',
    'file.badFormat': 'Định dạng không hợp lệ.',
    'recovery.tooLarge': 'Bản khôi phục quá lớn.',
    'data.invalid': 'Dữ liệu không hợp lệ.',
    'shortcut.show': 'Hiện InkDesk',
    'shortcut.hide': 'Lưu, xóa và ẩn',
    'shortcut.restore': 'Hiện và khôi phục nét vừa xóa',
    'shortcut.clearAll': 'Xóa hết nét',
    'shortcut.drawToggle': 'Vẽ ↔ dùng desktop',
    'shortcut.drawOn': 'Hiện và bật vẽ',
    'live.toggle': 'Bật / tắt Live Zoom',
    'live.draw': 'Vẽ ↔ tương tác khi zoom',
    'live.zoomIn': 'Zoom + 25%',
    'live.zoomOut': 'Zoom − 25%',
    'sc.invalid': 'Phím tắt không hợp lệ: {key}',
    'sc.dupModifier': 'Phím bổ trợ bị lặp: {key}',
    'sc.unsupported': 'Không hỗ trợ phím: {key}',
    'sc.needModifier': 'Cần kèm Ctrl, Alt hoặc Win (trừ F1–F24{esc})',
    'sc.reserved': 'Phím này đã dùng trong trình vẽ (hoàn tác, lưu…)',
    'sc.duplicate': 'Trùng với phím "{label}"',
    'sc.busy': 'Phím "{key}" đang bị ứng dụng khác dùng',
    'sc.registerFailed': 'Không đăng ký được phím "{key}"',
  },
  en: {
    'tray.show': 'Show InkDesk ({key})',
    'tray.toggle': 'Draw ↔ use desktop ({key})',
    'tray.quit': 'Quit',
    'tray.manuals': 'Manuals',
    'manuals.windowTitle': 'InkDesk · Manuals',
    'tray.tipDesktop': 'InkDesk · Using the desktop',
    'tray.tipDraw': 'InkDesk · Drawing',
    'startup.busy': 'Some shortcuts are used by other apps',
    'startup.busyDetail':
      '{keys}\nYou can still use InkDesk from the tray icon, or change the keys in Settings.',
    'startup.failed': 'InkDesk could not start',
    'hide.busy': '{key} is used by another app.',
    'stash.timeout': 'Saving before clearing took too long; please try again.',
    'capture.busy': 'Another capture is in progress.',
    'capture.invalidRegion': 'Invalid selection.',
    'capture.tooSmall': 'Select an area larger than 12 × 12 px.',
    'capture.denied': 'Cannot capture the screen. Check the screen-capture permission.',
    'file.tooLarge': 'The file is larger than 100 MB.',
    'file.badFormat': 'Unsupported format.',
    'recovery.tooLarge': 'Recovery data is too large.',
    'data.invalid': 'Invalid data.',
    'shortcut.show': 'Show InkDesk',
    'shortcut.hide': 'Save, clear and hide',
    'shortcut.restore': 'Show and restore last cleared',
    'shortcut.clearAll': 'Clear all drawings',
    'shortcut.drawToggle': 'Draw ↔ use desktop',
    'shortcut.drawOn': 'Show and draw',
    'live.toggle': 'Toggle Live Zoom',
    'live.draw': 'Draw ↔ interact while zoomed',
    'live.zoomIn': 'Zoom + 25%',
    'live.zoomOut': 'Zoom − 25%',
    'sc.invalid': 'Invalid shortcut: {key}',
    'sc.dupModifier': 'Repeated modifier: {key}',
    'sc.unsupported': 'Unsupported key: {key}',
    'sc.needModifier': 'Add Ctrl, Alt or Win (except F1–F24{esc})',
    'sc.reserved': 'Already used by the editor (undo, save…)',
    'sc.duplicate': 'Same as "{label}"',
    'sc.busy': '"{key}" is used by another app',
    'sc.registerFailed': 'Cannot register "{key}"',
  },
  ja: {
    'tray.show': 'InkDesk を表示 ({key})',
    'tray.toggle': '描画 ↔ デスクトップ操作 ({key})',
    'tray.quit': '終了',
    'tray.manuals': 'マニュアル',
    'manuals.windowTitle': 'InkDesk · マニュアル',
    'tray.tipDesktop': 'InkDesk · デスクトップ操作中',
    'tray.tipDraw': 'InkDesk · 描画中',
    'startup.busy': '一部のショートカットは他のアプリで使用中です',
    'startup.busyDetail':
      '{keys}\nタスクトレイのアイコンから InkDesk を使えます。キーは設定で変更できます。',
    'startup.failed': 'InkDesk を起動できません',
    'hide.busy': '{key} は他のアプリで使用中です。',
    'stash.timeout': '消去前の保存に時間がかかりすぎました。もう一度お試しください。',
    'capture.busy': '別のキャプチャを実行中です。',
    'capture.invalidRegion': '無効な選択範囲です。',
    'capture.tooSmall': '12 × 12 px より大きい範囲を選択してください。',
    'capture.denied': '画面をキャプチャできません。画面キャプチャの権限を確認してください。',
    'file.tooLarge': 'ファイルが 100 MB を超えています。',
    'file.badFormat': '対応していない形式です。',
    'recovery.tooLarge': '復元データが大きすぎます。',
    'data.invalid': '無効なデータです。',
    'shortcut.show': 'InkDesk を表示',
    'shortcut.hide': '保存・消去して非表示',
    'shortcut.restore': '表示して直前の消去を復元',
    'shortcut.clearAll': 'すべて消去',
    'shortcut.drawToggle': '描画 ↔ デスクトップ操作',
    'shortcut.drawOn': '表示して描画',
    'live.toggle': 'ライブズームのオン / オフ',
    'live.draw': 'ズーム中の描画 ↔ 操作',
    'live.zoomIn': 'ズーム + 25%',
    'live.zoomOut': 'ズーム − 25%',
    'sc.invalid': '無効なショートカット: {key}',
    'sc.dupModifier': '修飾キーが重複しています: {key}',
    'sc.unsupported': '対応していないキー: {key}',
    'sc.needModifier': 'Ctrl、Alt、Win のいずれかが必要です (F1–F24{esc} を除く)',
    'sc.reserved': 'エディターで使用中のキーです (元に戻す、保存など)',
    'sc.duplicate': '「{label}」と重複しています',
    'sc.busy': '「{key}」は他のアプリで使用中です',
    'sc.registerFailed': '「{key}」を登録できません',
  },
};
let language = 'vi',
  file = null;

function t(key, params) {
  const text = CATALOGS[language]?.[key] ?? CATALOGS.vi[key] ?? key;
  return params ? text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '') : text;
}
function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    return {};
  }
}
module.exports = {
  t,
  getLanguage: () => language,
  init(app) {
    try {
      file = path.join(app.getPath('userData'), 'settings.json');
      const stored = readSettings().language;
      if (CATALOGS[stored]) language = stored;
    } catch {}
  },
  // Returns true when the language actually changed.
  setLanguage(code) {
    if (!CATALOGS[code]) throw new Error('Unsupported language');
    if (code === language) return false;
    language = code;
    if (file) {
      try {
        fs.writeFileSync(file, JSON.stringify({ ...readSettings(), language }, null, 2));
      } catch {}
    }
    return true;
  },
};
