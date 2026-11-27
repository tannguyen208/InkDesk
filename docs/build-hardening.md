# InkDesk 1.0.0 — Chống dịch ngược & integrity khi đóng gói

**2026-11-27 — đã triển khai, build và kiểm thử end-to-end trên Windows 11 x64.** Khác với nhiều doc trong `docs/`, trạng thái ở đây KHÔNG phải "source đã đổi nhưng chưa build": ba lớp dưới đã được đóng gói thật bằng `npm run package`, exe đã khởi động và chạy thật, koffi nạp native thành công. Bằng chứng kiểm thử ở cuối.

Thay đổi nằm trọn trong `scripts/package.cjs`. `npm run dev` / `npm run build` / `npm start` **không bị ảnh hưởng** — hardening chỉ áp dụng cho bản portable.

## Mục tiêu và giới hạn (thành thật)

Không có cơ chế nào làm Electron bất khả xâm phạm: JS cuối cùng vẫn phải giải mã để chạy trong V8, nên mọi thứ ship xuống máy người dùng đều trích xuất được. Ba lớp này **nâng chi phí/công sức** của người tò mò và chặn chỉnh sửa/giả mạo, chứ không phải mã hóa tuyệt đối. Cụ thể sau khi áp dụng:

- `app.asar` vẫn có thể `npx asar extract` để ĐỌC, nhưng **không sửa lại rồi chạy được** vì integrity + `OnlyLoadAppFromAsar`.
- Bundle renderer trong `dist` vẫn là JavaScript đã minify (Vite/esbuild). Muốn bảo vệ main process mạnh hơn cần Lớp 4 (bytenode / V8 bytecode) — chưa làm.

## Ba lớp đã áp dụng

### 1. Đóng gói ASAR

`dist` + `electron/*.cjs` + `assets` + `node_modules/{koffi,@koromix}` được gom vào `resources/app.asar` (không còn cây file nguồn trần). Native addon `koffi.node` được tách ra `resources/app.asar.unpacked` bằng glob `unpack: '**/*.node'` — bắt buộc, vì module native không `dlopen` được từ bên trong archive. Thư mục staging `resources/app` bị xóa sau khi đóng gói.

koffi tự dò đường dẫn `…/@koromix/koffi-win32-x64/win32_x64/koffi.node` bằng `fs.existsSync` + load; Electron vá fs/dlopen để tự chuyển hướng đường dẫn asar sang bản `.unpacked`, nên cơ chế này hoạt động mà không cần sửa koffi.

### 2. ASAR integrity (nhúng vào `InkDesk.exe`)

Tái hiện đúng những gì `@electron/packager` (`dist/resedit.js` + `dist/platform.js`) làm:

- Tính `sha256(headerString)` với `headerString` lấy từ `getRawHeader(app.asar)` của `@electron/asar` — hash của **header asar**, không phải cả file.
- Nhúng vào exe một Win32 resource: type `INTEGRITY`, id `ELECTRONASAR`, nội dung JSON `[{"file":"resources\\app.asar","alg":"SHA256","value":"<hex>"}]`, dùng `resedit`.
- **Cạm bẫy đã xử lý:** `Buffer.from(str).buffer` trả về cả pool nội bộ 8KB của Node → resource thừa rác → Electron báo `Invalid integrity config: NOT a valid JSON` và kill app. Phải cắt đúng lát: `payload.buffer.slice(byteOffset, byteOffset + byteLength)`.

Khi bật, Electron kiểm tra hash header lúc chạy và **tự kết thúc app nếu asar bị sửa hoặc hash sai/thiếu**.

### 3. Electron Fuses (lật bit trên `InkDesk.exe`)

Qua `@electron/fuses` `flipFuses` (FuseVersion.V1), chạy **sau** bước resedit:

| Fuse | Đặt | Chặn |
|---|---|---|
| `RunAsNode` | OFF | chạy exe như Node.js thường để dump/exec code tùy ý |
| `EnableNodeOptionsEnvironmentVariable` | OFF | tiêm `NODE_OPTIONS` |
| `EnableNodeCliInspectArguments` | OFF | gắn debugger `--inspect` / `--inspect-brk` |
| `EnableEmbeddedAsarIntegrityValidation` | ON | bật kiểm tra hash header ở Lớp 2 |
| `OnlyLoadAppFromAsar` | ON | từ chối nạp app từ thư mục giải nén (đường lách integrity) |

Các fuse khác giữ mặc định của Electron.

## Quy trình build & ràng buộc

`npm run package` giờ thực hiện: copy runtime (tái dùng nếu `version` trùng để tránh khóa DLL) → **re-stamp `InkDesk.exe` tươi từ `electron.exe` gốc mỗi lần build** (để integrity + fuses khớp asar của build này) → dựng staging → đóng `app.asar` (+ unpack native) → nhúng integrity → lật fuses.

- **Phải đóng InkDesk đang chạy** trước khi build: exe bị re-stamp mỗi lần; nếu đang chạy sẽ báo rõ "InkDesk.exe đang bị khóa — hãy đóng InkDesk đang chạy rồi build lại".
- **Ký số:** resedit + fuses **làm mất chữ ký Authenticode** của exe. Nếu sau này ký `InkDesk.exe`, phải ký **sau** `npm run package`. Việc ký/cài native helper C# (xem [native-helper-deployment.md](native-helper-deployment.md)) là độc lập và **không bị ảnh hưởng**.

## Phụ thuộc

- `@electron/fuses@^1.8.0` — đã thêm vào devDependencies.
- `@electron/asar`, `resedit`, `@electron/packager` — đã có sẵn trong repo.

React/renderer đổi KHÔNG cần quan tâm phần này; chỉ cần đóng gói lại.

## Bằng chứng kiểm thử (2026-11-27)

Build thật rồi xác minh:

- `resources/app.asar` (~21 MB) tạo ra; `resources/app` đã xóa; `koffi.node` nằm trong `resources/app.asar.unpacked/node_modules/@koromix/koffi-win32-x64/win32_x64/`.
- Hash header `2fc845204280cc76088a923338c3f3ca2a1954f29c80af0e822db4d04021f5bd` khớp giữa giá trị nhúng trong exe và giá trị tính lại từ asar.
- Fuse wire đọc ra đúng: `RunAsNode=0`, `EnableNodeOptionsEnvironmentVariable=0`, `EnableNodeCliInspectArguments=0`, `EnableEmbeddedAsarIntegrityValidation=1`, `OnlyLoadAppFromAsar=1`.
- `InkDesk.exe` khởi động được từ asar có integrity (sau khi sửa lỗi JSON thừa rác). Chạy thật 7 giây không lỗi stderr; `gdi-capture.cjs` và `window-list.cjs` nạp lúc khởi động (gọi `koffi.load('user32.dll'/'gdi32.dll'…)`) → **koffi nạp native từ `.unpacked` thành công bên trong asar đã validate**.
- Smoke test (`--smoke-test`) chạy từ bản đóng gói sẽ lỗi khi ghi thư mục `work/` (vì `work/` trỏ vào asar read-only) — đây là giới hạn của harness test vốn thiết kế chạy từ source `electron .`, **không phải lỗi của app**.

## Bản cài đặt 1 file — NSIS installer (electron-builder) — 2026-11-27

**Đã build và kiểm thử.** `npm run installer` dựng một file duy nhất `release/InkDesk-Setup-1.0.0.exe` (~130 MB) để người dùng cài (có shortcut Desktop/Start Menu, uninstaller, cài per-user không cần admin). Cấu hình ở `electron-builder.yml`.

electron-builder tự áp **cùng mức bảo vệ** như `scripts/package.cjs`: đóng `app.asar`, `asarUnpack: '**/*.node'` cho koffi, nhúng ASAR integrity, và lật đúng 5 fuse (`runAsNode`/`enableNodeOptionsEnvironmentVariable`/`enableNodeCliInspectArguments` = off, `enableEmbeddedAsarIntegrityValidation`/`onlyLoadAppFromAsar` = on). Hai đường build tồn tại song song: `npm run package` (folder portable, hardening thủ công) và `npm run installer` (Setup.exe).

Điểm then chốt của cấu hình:

- `react`, `react-dom`, `@excalidraw/excalidraw` đã chuyển sang **devDependencies** (chúng được Vite bundle vào `dist`), nên electron-builder KHÔNG ship source của chúng; chỉ `koffi` (+ native `@koromix/koffi-win32-x64`) là runtime dependency đi vào asar.
- `files` khai báo hẹp (`dist`, `electron`, `assets`, `package.json`) để **không lọt `src/` của app** vào asar. (Trong asar có `node_modules/koffi/src/…` là source của koffi — third-party MIT, không phải IP của app.)
- `directories.output: release` vì mặc định electron-builder ghi vào `dist/` — trùng với Vite.
- `npmRebuild: false` vì koffi là prebuilt (cnoke), không để electron-builder rebuild.
- Icon installer dùng `assets/icon-installer.ico` 256×256 (phóng từ `icon.png` 64px — nên thay bằng nguồn 256px nét hơn khi có).

**Chưa ký số:** installer build ra là **unsigned** (`no code signing certificate configured, signing is skipped`) → Windows SmartScreen sẽ cảnh báo khi cài. Để ký, cấu hình cert trong `electron-builder.yml` (`win.signtoolOptions`/`certificateFile`…); electron-builder lật fuse **trước** rồi mới ký nên chữ ký vẫn hợp lệ.

Kiểm thử 2026-11-27: Setup.exe tạo ra; asar top-level chỉ gồm `assets, dist, electron, node_modules, package.json` (không có `src`); react/excalidraw source đã prune; fuse wire đọc đúng; `release/win-unpacked/InkDesk.exe` khởi động được từ asar có integrity (chạy thật 8s với `--user-data-dir` riêng, koffi nạp native OK, không lỗi integrity).

## 2026-11-27 — Installer 1.1.0 (`npm run installer`)

`InkDesk-Setup-1.1.0.exe` được build bằng electron-builder (`electron-builder.yml`: asar, ASAR integrity, fuses giống `scripts/package.cjs`; chưa ký số) và phát hành ở GitHub Release `v1.1.0`. Lưu ý: khi thư mục dự án quá sâu, bước NSIS báo `!include: could not open file …allowOnlyOneInstallerInstance.nsh` vì vượt giới hạn 260 ký tự của Windows. Build qua ổ ảo đường dẫn ngắn: `subst K: <thư mục dự án>`, chạy `npx electron-builder --win nsis` từ `K:\`, rồi `subst K: /d`.
