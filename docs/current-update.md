# Cập nhật InkDesk hiện tại

- Esc lưu bản khôi phục xuống last-removed.json trong thư mục dữ liệu app trước khi xóa toàn bộ nét desktop và đóng ảnh chụp, sau đó thoát zoom và ẩn cửa sổ. Lưu thất bại sẽ báo lỗi và không xóa nét.
- F11 hiện app; Shift+F11 hiện app và khôi phục bản bị xóa bởi Esc gần nhất, bao gồm ảnh chụp và annotation. Các item mới vẫn được giữ; ID đã tồn tại không bị nhân đôi. Canvas trống không ghi đè bản khôi phục. Nếu ảnh hiện tại có annotation mới, đóng ảnh đó rồi Shift+F11 để phục hồi ảnh cũ.
- Ctrl+F11 Clear all trên desktop; Ctrl+Z hoàn tác. Các phím F1 trước đây chuyển thành F11.
- Tất cả tool settings sử dụng ListingInspector với cùng bảng màu, nhóm nút, field và shell. Tùy chọn riêng được đưa vào cùng panel. Các action vẫn qua action manager của editor.
- Tọa độ hình giữ trong hệ tọa độ desktop; camera thay đổi theo zoom. Mỗi item lưu zoom lúc tạo. Độ dày, đầu mũi tên và đầu tròn, bo góc, khoảng nét đứt và họa tiết fill lấy kích thước riêng theo zoom lúc tạo: tạo ở 200% dùng 60% kích thước trên màn hình so với tạo ở 100%. Zoom sau đó không sửa metadata các item cũ.

Đã build package 1.0.0; chưa thực hiện kiểm thử UI trực tiếp. Các tài liệu khác có mô tả F1 hoặc Esc giữ nét thuộc hành vi cũ, được thay thế bởi tài liệu này.

Kiểm tra thủ công: vẽ desktop và ảnh chụp → Esc → F11 (trống) → Shift+F11 (phục hồi); Esc lần nữa trên canvas trống phải giữ backup; vẽ thêm rồi khôi phục hai lần phải giữ nét mới và không nhân đôi. Kiểm tra trường hợp phím F11 bị app khác giữ. Kiểm tra các đầu arrow, circle, bo góc ở 100% và 200%, đồng thời mở bảng settings từng tool và Listing.

## 2026-11-27 — Chụp màn hình kiểu Snipping Tool (source đã sửa, đã build `dist/`; chưa test thủ công trên Electron thật)

- Bấm Chụp màn hình: đóng băng toàn màn hình (desktop + nét vẽ) một lần, làm tối nền, rồi chọn vùng trên ảnh đóng băng.
- Thanh mode nhỏ ở giữa cạnh trên: Hình chữ nhật / Cửa sổ / Toàn màn hình (chụp ngay) / Tự do (lasso, ngoài đường bao tô trắng) / Kích thước cố định (W × H + cỡ có sẵn) / nút X.
- Mode Cửa sổ: rê chuột tô sáng cửa sổ trên cùng dưới con trỏ (liệt kê cửa sổ bằng Win32 qua koffi, `electron/window-list.cjs`), click để chụp.
- Esc khi đang chọn vùng: hủy snip (không xóa nét/ẩn app).
- Mỗi lần chụp: tự copy vào clipboard và tự lưu `Pictures\Screenshots\Screenshot YYYY-MM-DD HHmmss.png`, sau đó mở Static Capture.
- Static Capture: thêm Cắt / Bỏ cắt, Copy (Ctrl+C khi không chọn nét nào); Lưu PNG và Copy xuất đúng vùng đã cắt.
- `tests/screenshot.cjs` và `tests/static-capture.cjs` còn kiểm tra hành vi cũ (chụp live đúng vùng chọn, overlay hiện tức thì) nên fail; chưa cập nhật.

## 2026-11-27 — Chế độ zoom dạng adapter: Live Zoom / Ảnh chụp màn hình (source đã sửa, đã build `dist/`; chưa test thủ công trên Electron thật)

- Settings → Chế độ zoom: chọn 1 trong 2 mode, lưu ở `%APPDATA%\inkdesk\zoom-mode.json` (main process giữ mode hiện tại).
- Adapter: `electron/zoom-modes.cjs` (main, interface `intercept / onShow / deactivate`) và `src/features/zoom-modes/zoomModes.js` (renderer, interface `show / command` + thông tin hiển thị). App và `live-integration.cjs` chỉ gọi adapter đang chọn.
- Mode 1 Live Zoom: giữ nguyên như cũ.
- Mode 2 Ảnh chụp màn hình: khi bật app / F11 / tray, chụp toàn màn hình ở độ phân giải vật lý (GDI) rồi mở ảnh 1:1 phủ màn hình; vẽ, Listing/ghi chú, zoom (Ctrl+wheel, phím Zoom in/out của Live Zoom, phím bật Live Zoom = 200% quanh con trỏ ↔ 1:1) trên ảnh. Esc hoặc nút "Kết thúc" = lưu last-removed + xóa ảnh + ẩn; Shift+F11 mở lại ảnh và annotation (không chụp ảnh mới).
- Chuyển từ Live Zoom sang mode khác sẽ thoát Live Zoom trước.
- Kiểm chứng: script Playwright tạm (mock) cho chọn mode, mở 1:1, zoom toggle, kết thúc + khôi phục đều qua. `live-integration` fail ở assertion "Local Live Zoom opens Windows backend…" giống trước khi thay đổi. `listing`/`screenshot`/`static-capture` fail do test kéo chuột trước khi màn hình đóng băng hiện ra (thay đổi snip trước đó).

## 2026-11-27 (sửa) — Image editor là màn hình phụ; Esc reset tất cả (source đã sửa, đã build + package; chưa test thủ công trên Electron thật)

- Mở app / F11 / tray luôn vào overlay vẽ chính, ở cả hai mode. Mode "Ảnh chụp màn hình" không còn tự chụp khi hiện app.
- Mode 2 chỉ chụp khi bật zoom: Ctrl+4 (phím bật Live Zoom) mở ảnh ở 200% quanh con trỏ, Win+Alt+lăn chuột mở ở 125% rồi zoom ±25%/nấc. Bấm lại Ctrl+4 hoặc nút "Quay lại màn hình chính" để về overlay chính.
- Esc: lưu last-removed, xóa nét, đóng ảnh, thoát zoom, ẩn app; mở lại là overlay chính trống. Shift+F11 mở lại phiên cuối (kể cả ảnh).
- Đổi mode trong Settings khi đang mở ảnh snapshot sẽ đóng ảnh.
- Nguyên nhân lỗi cũ: tiến trình InkDesk mở từ 11:08 vẫn ở mode snapshot trong bộ nhớ, và bản trước tự chụp mỗi lần F11, editor không có nút quay lại.

## 2026-11-27 (làm lại) — Tách Zoom và Image editor (source đã sửa, đã build + package; chưa test thủ công trên Electron thật)

Hai tính năng độc lập:

1. Zoom (tính năng chính, Settings → Chế độ zoom, adapter `electron/zoom-modes.cjs` + `src/features/zoom-modes/`):
   - Live Zoom: như cũ.
   - Ảnh chụp màn hình: khi mở app / F11 / tray, chụp màn hình độ phân giải gốc và đặt làm nền của chính giao diện vẽ (`desktopSnapshot.jsx`, nằm ngoài scene Excalidraw nên không vào autosave/undo/export). Dock, công cụ vẽ, Listing dùng như bình thường. Zoom/pan camera canvas chính: Ctrl+lăn chuột, lăn chuột (pan), chuột giữa hoặc Space+kéo (pan), Ctrl+4 (200% ↔ 1:1), phím Zoom in/out, Ctrl+= / Ctrl+- / Ctrl+0, Win+Alt+lăn chuột. Không zoom nhỏ hơn 1:1, không pan ra ngoài ảnh. Esc: lưu last-removed (kèm ảnh nền), xóa nét, bỏ ảnh, về 1:1, ẩn. Shift+F11: khôi phục ảnh nền + nét. Không mở image editor.
2. Image editor (Static Capture): chỉ mở sau khi Chụp màn hình (Snipping Tool). Ở mode Ảnh chụp, chụp màn hình cắt từ ảnh đang hiển thị (theo zoom hiện tại), không chụp desktop thật.

Gỡ bỏ các thay đổi trước đã gắn mode Ảnh chụp vào image editor (biến thể `snapshot` của StaticCapture, nút "Kết thúc"/"Quay lại").

## 2026-11-27 — Đồng bộ UI + Bút laser trên dock (source đã sửa, đã build + package; chưa test thủ công trên Electron thật)

- Bút laser (K) chuyển từ "Công cụ khác" ra hàng công cụ chính, ngay sau Mũi tên. Laser đã dùng chung bảng cài đặt và cách vẽ của mũi tên (đầu/cuối, cong/gấp khúc, rồi tự mờ đi).
- Image editor: bỏ thanh trên tối màu và toolbar/zoom/undo gốc của Excalidraw; thay bằng dock giống UI chính (cùng class, icon, phím tắt, menu "Công cụ khác"), nút zoom −/%/+/vừa cửa sổ, ẩn/hiện bảng nét, Cắt, Copy, Lưu PNG, Đóng. Bảng cài đặt nét cùng vị trí và kích thước như UI chính. Nền editor dùng màu blueprint.
- Thanh chụp màn hình: sửa nút mode đang chọn bị mất icon; khung và nút dùng cùng style với dock.
- Thông báo lỗi/trạng thái, khung "đang chụp", Listing notes (UI chính và editor) chuyển sang style blueprint.
- `tests/new-tools.cjs` còn kiểm tra "9 công cụ chính + Listing" nên fail (giờ là 10 vì có laser); chưa cập nhật test.

## 2026-11-27 — Hết chớp khi chụp + một thang cỡ UI (source đã sửa, đã build + package; chưa test thủ công trên app đóng gói)

- Chụp màn hình (mode Ảnh chụp khi mở app, và Chụp màn hình) không còn ẩn/hiện overlay: `electron/capture.cjs` bật `setContentProtection` (WDA_EXCLUDEFROMCAPTURE, Windows 10 2004+) trong lúc chụp GDI để overlay không vào ảnh, rồi trả lại trạng thái cũ. Windows cũ hơn hoặc không có GDI vẫn dùng cách ẩn/hiện. Đã kiểm tra bằng Electron thật trên máy dev (build 26300): 0 lần hide/show, overlay không có trong ảnh, ~22 ms.
- Một thang cỡ cho mọi màn hình (cuối `styles/index.css`, biến `--ui-*` theo px hiển thị, mỗi vùng tự chia cho zoom của nó): icon 16px, nút 32px (công cụ có phím tắt 32×40), nút tùy chọn 28px, chữ 13/12/11/10/9px, font Cascadia Mono. Áp cho dock UI chính, dock image editor, thanh chụp, Settings/Công cụ khác/Listing notes, bảng cài đặt nét. Đo lại bằng Playwright: tất cả các vùng cùng cỡ.
- Icon dạng chấm (⋮, ⋯, tay nắm) vẽ bằng chấm tròn để thấy rõ ở 16px. Hàng tiêu đề dock cao 44px để nút không tràn.
- Bảng cài đặt nét rộng hơn (4 nút 28px mỗi hàng).

## 2026-11-27 — Phím tắt công cụ (source đã sửa, đã build + package; chưa test thủ công trên app đóng gói)

- V · P · R · D · O · A · K · L · T · E (và B · F · 9 · Shift+X) do InkDesk tự xử lý theo phím vật lý (`event.code`, `toolForKeyEvent` trong `toolbarConfig.js`), giống hệt bấm nút trên dock (tool khóa, áp style mặc định). Chạy ở UI chính và image editor, kể cả khi focus đang ở dock và khi bộ gõ tiếng Việt đổi ký tự. Không chặn khi đang gõ chữ/ô nhập, khi có Ctrl/Alt.
- Nguyên nhân lỗi: image editor dùng phím tắt gốc của Excalidraw, chỉ nhận khi focus nằm trong canvas; dock mới nằm ngoài canvas nên sau khi bấm dock mọi phím đều không chạy. Bấm tool trên dock editor giờ trả focus về canvas.
- Thang cỡ UI có bản gọn cho màn ≤1366×800 (icon 14, nút 26/30, tùy chọn 24, chữ 12/11/10/9/8) để dock vẫn thấp hơn 70px như trước; vẫn đồng nhất giữa mọi màn hình.

## 2026-11-27 — UI nhỏ hơn 30% (source đã sửa, đã build + package; chưa test thủ công trên app đóng gói)

- Biến `--ui-k: 0.7` (cuối `styles/index.css`) nhân toàn bộ thang cỡ UI (icon, nút, chữ) và zoom của dock, panel, bảng cài đặt nét, popup tùy chọn, nên khoảng cách cũng nhỏ theo. Đổi `--ui-k` để chỉnh cỡ toàn app.
- Màn lớn: icon ~11px, nút ~22px, chữ ~8px; màn ≤1366×800: icon ~10px, nút ~18px.
- `placeControlPanel` (shared/layout/panelLayout.js) tính theo zoom của panel để Settings/Công cụ khác/Listing notes vẫn đặt đúng chỗ.
