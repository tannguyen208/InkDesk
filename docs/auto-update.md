# Cập nhật theo yêu cầu (user-requested update)

Cập nhật 2026-12-25: **đầu ra installer chuyển sang `release/<version>/`** (`directories.output: release/${version}` trong `electron-builder.yml`); các bản cũ trong `release/` đã được xếp vào thư mục theo phiên bản. Quy trình phát hành bên dưới đã sửa theo. Chưa chạy `npm run installer` với cấu hình mới.

Trạng thái 2026-12-04: **đã sửa source, có unit test (`tests/updater.cjs`, 46 check); đã thử mục Cài đặt → Cập nhật trên Electron thật (bản dev); đã build installer 1.2.0; chưa thử cập nhật thật từ GitHub Releases (cần bản 1.2.1 trở lên).**

## Người dùng thấy gì

- Tray → **Kiểm tra cập nhật…**, chuột phải lên canvas → **Kiểm tra cập nhật…**, hoặc **Cài đặt → Cập nhật → Kiểm tra cập nhật**.
- **Cài đặt → Cập nhật** có hai lựa chọn, lưu ở `updateMode` trong `%APPDATA%\inkdesk\settings.json` (cùng file với ngôn ngữ):
  - **Chỉ khi tôi bấm** (`manual`, mặc định): InkDesk chỉ liên hệ GitHub khi người dùng bấm.
  - **Tự động kiểm tra khi mở app** (`startup`): kiểm tra một lần, khoảng 15 giây sau khi mở app. Nếu không có bản mới, mất mạng hoặc là bản portable thì app im lặng; chỉ khi có bản mới mới hiện hộp thoại "Đã có InkDesk X".
- Ở cả hai chế độ, InkDesk không bao giờ tự tải hay tự cài khi chưa được đồng ý.
- Các bước: kiểm tra → "Đã có InkDesk X" (Tải về / Xem thay đổi / Để sau) → tải về (tiến độ hiện ở tooltip của tray) → "Khởi động lại" hoặc "Để sau" (bản mới được cài khi thoát InkDesk).
- Trước khi cài, renderer lưu nét vẽ giống như khi đóng app bình thường (`window:flush`), sau đó các lệnh ghi recovery/last-removed đang chờ được chạy xong. Tiếp theo là cài im lặng và mở lại app.
- Bản portable (`npm run package`) và bản dev không tự cập nhật được: app báo như vậy và đưa nút mở trang Releases.

## Code

- `electron/updater.cjs`: luồng hội thoại, dùng `electron-updater` (GitHub provider, `autoDownload = false`, `autoInstallOnAppQuit = true`). App chỉ tự cập nhật khi `resources/app-update.yml` tồn tại.
- `electron/main.cjs`: mục trên tray, IPC `update:check` / `update:set-mode` (chỉ nhận từ cửa sổ overlay), `update:state`, và `scheduleStartupCheck()` (không chạy ở các chế độ smoke/dev-check/background-check).
- `electron/preload.cjs`: `window.inkdesk.checkForUpdates()`, `getUpdateState()`, `setUpdateMode()`.
- `src/features/updates/UpdateSettings.jsx`: mục **Cập nhật** trong Cài đặt (radio chọn chế độ, phiên bản, nút kiểm tra).
- `src/features/toolbar/dockContextMenu.jsx`: mục `inkdeskUpdate` trong menu chuột phải.
- Chuỗi dịch: `electron/i18n.cjs` (`tray.update`, `update.*`), `src/shared/i18n/locales/*` (`dock.checkUpdates`).

## Quy trình phát hành (bắt buộc để bản đã cài thấy bản mới)

1. Tăng `version` trong `package.json` (semver; tag GitHub là `v<version>`) và viết release notes `docs/releases/v<version>.md` (100% tiếng Anh, cũng là nội dung GitHub release).
2. `npm run installer`. Lệnh này có `--publish never`, nên không tự upload. Mọi file của lần build nằm trong **`release/<version>/`** (ví dụ `release/1.5.0/`):
   - `InkDesk-Setup-<version>.exe`
   - `InkDesk-Setup-<version>.exe.blockmap`
   - `latest.yml`
   - `win-unpacked/`, `builder-debug.yml` (chỉ để kiểm tra, không upload)

   Mỗi phiên bản có thư mục riêng nên bản cũ không bị ghi đè hay lẫn `latest.yml`.
3. Tạo GitHub Release `v<version>` (không phải draft hay prerelease) và upload **cả ba** file `.exe`, `.exe.blockmap`, `latest.yml` từ `release/<version>/`, ví dụ:

   ```powershell
   gh release create v1.5.0 --title "InkDesk 1.5.0" --notes-file docs/releases/v1.5.0.md --latest `
     release/1.5.0/InkDesk-Setup-1.5.0.exe release/1.5.0/InkDesk-Setup-1.5.0.exe.blockmap release/1.5.0/latest.yml
   ```

   Thiếu `latest.yml` thì app sẽ báo lỗi "Cannot find latest.yml". Luôn lấy `latest.yml` trong đúng thư mục phiên bản đang phát hành: nó chứa SHA-512 của installer đó.
4. electron-updater kiểm tra SHA-512 của file tải về theo `latest.yml`. Installer hiện chưa ký số, nên không có bước kiểm tra publisher. Nếu sau này ký số, hãy thêm `publisherName` vào `win` trong `electron-builder.yml`.

Các bản đã cài trước tính năng này (≤ 1.1.1) không có updater: người dùng cần cài tay bản đầu tiên có tính năng này.
