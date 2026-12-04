# InkDesk 1.1.0 — Desktop Overlay

## Có gì mới trong 1.1.0

- **Thanh công cụ mới:** bỏ header; thanh chỉ còn một hàng công cụ, đầu hàng có tay nắm **⋮⋮**. **Bấm ⋮⋮** để mở menu (Cài đặt, Đường lưới, chế độ thanh, Thu nhỏ vào góc, Thoát InkDesk); **kéo ⋮⋮** để di chuyển thanh. Bàn phím: chọn ⋮⋮ rồi Enter/Space; phím mũi tên để di chuyển.
- **3 chế độ thanh công cụ** (menu ⋮⋮ hoặc Cài đặt → Thanh công cụ): **Đầy đủ**; **Thu nhỏ** (gom thành icon bút ở góc trên bên phải, bấm để mở, tự thu lại khi bắt đầu vẽ); **Tùy chỉnh** (bật/tắt từng nút trong 16 nút).
- **Đường lưới:** Cài đặt → Hiển thị → **Đường lưới** (hoặc menu ⋮⋮), ô 10 / 20 / 40 px. Khi kéo hình, mép trái / tâm / mép phải (và trên / giữa / dưới) **phía bạn nắm** tự bám vào lưới; giữ **Ctrl** khi kéo để di chuyển tự do. Công tắc "Grid" cũ đổi tên thành **Thước tọa độ**.
- **Chữ dễ đọc trên mọi máy:** chữ nhỏ nhất 11 px; kích thước giao diện tự bù theo mật độ điểm ảnh thật của màn hình nên không đổi khi bạn đổi scale/độ phân giải Windows; font giao diện đóng gói sẵn.
- **Độ dày nét 6 px** (bút 3 px). Nút Xóa hết chuyển xuống cuối hàng công cụ; chữ "Ctrl Z / Ctrl ⇧ Z" dưới nút hoàn tác/làm lại đã bỏ (phím tắt xem trong Cài đặt → Phím khi vẽ).
- **Zoom:** chế độ **Ảnh chụp màn hình** là chế độ zoom; **Live Zoom** hiện ở dạng _Sắp ra mắt_, app không còn dò native helper khi khởi động (hết lỗi "Chưa cài InkDesk Native helper…").
- **Sửa lỗi:** ảnh chụp màn hình lại vào clipboard và được lưu vào `Pictures\Screenshots`.
- **Đã bỏ:** nút, phím `Ctrl+Alt+T` và mục tray "Vẽ ↔ dùng desktop". `Ctrl+Alt+D` (hiện và bật vẽ) vẫn dùng được.

Chi tiết: [release notes 1.1.0](docs/releases/v1.1.0.md). Các mục "Cập nhật source…" bên dưới là lịch sử phát triển; khi mâu thuẫn, phần **Có gì mới trong 1.1.0** ở trên là hành vi hiện tại.

**Cấu trúc code:** xem [feature modules và quy ước format](docs/code-structure.md). Chạy `npm run format` để format code hoặc `npm run format:check` để kiểm tra theo `.prettierrc`.

## Cập nhật source hiện tại — chạy local

**Phím tắt hiện tại:** Esc lưu bản vẽ gần nhất, xóa nét trên desktop và ảnh chụp, rồi ẩn InkDesk chạy nền. F11 hiện app. Shift+F11 hiện app và khôi phục bản đã xóa gần nhất; không nhân đôi các item đang tồn tại. Esc trên canvas trống giữ lại bản khôi phục trước. Ctrl+F11 thay Ctrl+F1 để Clear all. X hoặc Thoát ở khay hệ thống mới đóng app hoàn toàn. Nếu DemoPepper đang giữ F11, hãy giải phóng phím đó; InkDesk báo khi không đăng ký được phím.

**Bảng thuộc tính hiện tại:** tất cả công cụ dùng chung component và các control với Listing, chỉ hiện tùy chọn phù hợp từng công cụ. Kích thước chi tiết như đầu mũi tên, đầu tròn, bo góc và nét đứt được chốt theo mức zoom lúc tạo item, cùng chính sách độ dày nét. Các ghi chú triển khai cũ bên dưới là lịch sử; xem [cập nhật hiện tại](docs/current-update.md). Bản này đã build, chưa kiểm thử thao tác Windows trực tiếp.

**Bảng thuộc tính:** đã thay popup Kiểu nét bằng bảng Excalidraw gốc ghim bên trái, luôn mở khi vẽ/chọn đối tượng. Có Stroke, Background, Fill, Stroke width/style, Sloppiness, Edges, Opacity và Layers theo công cụ đang dùng. Xem [ghi chú bảng thuộc tính](docs/excalidraw-properties.md).

**Lịch sử (Live Zoom hiện tạm ẩn — Sắp ra mắt):** đã build native helper riêng để Live Zoom nằm trong InkDesk. App hiện dùng helper thay vì tự mở Windows Magnifier. Helper đã ký và cài trong Program Files sau khi được đồng ý; Windows đã xác nhận chữ ký Valid và UIAccess=true. Máy hiện có 2 màn hình, còn lượt test zoom đầu tiên cần 1 màn hình hoạt động. Xem [triển khai native helper](docs/native-helper-deployment.md). Giao diện vẫn dùng `npm run dev` và hot reload.

**Lịch sử — cập nhật Live Zoom local:** nút Live Zoom hiện mở Windows Magnifier có sẵn; dùng Win +/− để zoom, Ctrl+Alt+mũi tên để pan, Ctrl+Shift+4 để đổi vẽ/tương tác, Win+Esc để tắt Magnifier. Xem [hướng dẫn và giới hạn chế độ này](docs/system-magnifier-local.md). Backend Windows API riêng của InkDesk vẫn cần UIAccess như mô tả bên dưới.

Chạy `npm run dev` ngay trong thư mục này để mở Electron với hot reload. Không cần build EXE. Xem [cách dùng các mode và phím tắt](docs/modes-and-shortcuts.md), [audit](docs/feature-audit.md), [kiến trúc](docs/live-zoom-architecture.md) và [checklist Windows / giới hạn](docs/windows-acceptance.md).

Đã thêm Static Capture có vẽ/chỉnh sửa, zoom/pan và lưu PNG kèm nét vẽ. Native Live Zoom có kiểm tra quyền và phục hồi trạng thái, nhưng máy chạy local hiện **không có UIAccess**, nên chưa bật hoặc xác minh tương tác desktop đang phóng đại. Các ghi chú portable, smoke test và benchmark bên dưới mô tả bản nền trước thay đổi Live Zoom; không phải kết quả kiểm thử Live Zoom mới.

Ứng dụng chỉ vẽ trực tiếp lên desktop Windows. Mở ứng dụng là bật lớp trong suốt phủ màn hình chứa con trỏ, luôn ở trên cửa sổ thông thường và chọn sẵn bút. Không còn chế độ bảng vẽ riêng.

## Chạy

Tải **`InkDesk-Setup-1.2.0.exe`** ở trang [Releases](https://github.com/tannguyen208/InkDesk/releases) rồi chạy. App cài cho riêng tài khoản (không cần quyền admin), tạo lối tắt Desktop / Start Menu và có trình gỡ cài đặt. Cài đè lên 1.0.0 vẫn giữ bản vẽ và cài đặt. Bộ cài chưa ký số nên Windows SmartScreen có thể cảnh báo lần đầu: chọn _More info → Run anyway_. Không cần Node.js. Dành cho Windows 10/11 x64.

Từ 1.2.0, cập nhật bằng **Tray → Kiểm tra cập nhật…**, **chuột phải lên canvas → Kiểm tra cập nhật…** hoặc **Cài đặt → Cập nhật**. Trong **Cài đặt → Cập nhật** có thể chọn **Chỉ khi tôi bấm** (mặc định) hoặc **Tự động kiểm tra khi mở app**. InkDesk chỉ tải và cài khi bạn đồng ý.

Bản portable (`npm run package`) vẫn dùng được: giữ nguyên các DLL và thư mục đi kèm rồi mở `InkDesk.exe`.

Bản hiện tại đã chạy kiểm thử Electron và chụp vùng Windows thực tế. Nếu máy khác chặn ứng dụng bằng Application Control, quản trị viên vẫn cần xét duyệt; ứng dụng không thay đổi chính sách bảo mật.

## Giao diện mới

- Bỏ khung cửa sổ, trang chào, thanh trạng thái và bộ giao diện bảng vẽ toàn màn hình.
- Thanh công cụ một hàng, nổi trên desktop. Cỡ chữ và nút tính theo kích thước thật trên màn hình (chữ nhỏ nhất 11 px), không đổi theo scale/độ phân giải Windows. Canvas và tọa độ nét vẽ vẫn giữ nguyên kích thước màn hình.
- Kéo tay nắm **⋮⋮** để đổi vị trí; vị trí được nhớ qua lần mở sau. Bấm ⋮⋮ để mở menu (Cài đặt, Đường lưới, chế độ thanh, Thu nhỏ vào góc, Thoát).
- Chế độ **Thu nhỏ** thay cho nút thu gọn cũ: thanh gom thành icon ở góc trên bên phải.
- Chọn, bút, chữ nhật, thoi, elip, mũi tên, bút laser, đường thẳng, văn bản, Listing, tẩy; menu ⋮ "Công cụ khác" có đổ màu, khung, chèn ảnh, vẽ thành hình; chụp màn hình; hoàn tác/làm lại; xóa hết.
- Bảng thuộc tính bên trái: màu, nền, tô, độ dày 1 / 2 / 4 / 6 px, kiểu nét, độ phác, góc, độ mờ, lớp.

## Canvas vẽ chính cố định theo desktop

Canvas vẽ trên desktop có width/height bằng toàn bộ màn hình chứa ứng dụng, không dành chiều cao cho thanh công cụ nổi. Đây là mặt phẳng vẽ chính, độc lập với popup Zoom vùng.

- Viewport của canvas chính cố định tại tọa độ (0, 0), tỉ lệ 1:1.
- Lăn chuột, Ctrl+lăn chuột, chuột giữa, Space+kéo và phím H không cuộn/pan canvas hoặc làm lệch nét vẽ khỏi desktop.
- Đổi kích thước/độ phân giải desktop sẽ cập nhật kích thước canvas và giữ nguyên tọa độ đối tượng.
- Mở file hoặc khôi phục bản tự lưu luôn đưa viewport về cố định; các cử chỉ bị chặn không tạo bước Undo.
- Chức năng phóng to một vùng nằm riêng trong popup Zoom vùng.

## Zoom vùng và Clear all

**Zoom vùng:** bấm biểu tượng kính lúp trên thanh công cụ, kéo một hình chữ nhật bao quanh phần desktop cần xem rồi thả chuột. Ứng dụng chụp vùng đó và mở popup có chiều rộng/cao bằng đúng desktop hiện tại. Kích thước popup luôn giữ theo màn hình; chỉ ảnh bên trong thay đổi tỉ lệ. Popup không có cuộn dọc hoặc ngang, kể cả khi zoom tối đa. Khi ảnh vượt khung, phần ngoài khung được cắt; kéo ảnh để di chuyển vùng xem, không dùng scroll. Vừa màn hình đưa ảnh về giữa.

- Có nút tăng/giảm zoom, Vừa màn hình, kéo ảnh để di chuyển và Chọn vùng khác.
- Windows chụp trực tiếp đúng vùng pixel bằng GDI, không lấy thumbnail toàn màn hình rồi resize/crop. Không có chờ cố định 160 ms ở đường chụp native. DPI và tọa độ màn hình được chuyển bằng API Windows của Electron.
- Pixel RGBA gốc được chuyển thẳng vào một canvas; thay đổi zoom chỉ đổi kích thước hiển thị, không chạy worker, sharpen, resample hoặc mã hóa PNG lại. Khi phóng lớn, hiển thị cạnh pixel rõ thay vì làm mềm nội suy. Ảnh chụp không tạo thêm chi tiết ngoài nguồn.
- Nút **1:1** hiển thị một pixel ảnh tương ứng một pixel màn hình. Nút **Lưu PNG gốc** lưu đúng kích thước pixel nguồn, độc lập với mức zoom, không nén JPEG.
- Nếu không tải được module chụp Windows, ứng dụng dùng đường chụp Electron dự phòng, có thể chậm hơn. GDI dùng ảnh SDR 8 bit; nội dung HDR, video tăng tốc hoặc được bảo vệ có thể khác kết quả Snipping Tool.
- Nếu đang chọn đúng một hình chữ nhật đã vẽ, bấm Zoom vùng để phóng to khu vực tương ứng mà không cần kéo lại.
- Esc hủy chọn vùng hoặc đóng popup; nút X cũng đóng popup.
- Vùng dưới 12 × 12 px được bỏ qua; kéo lại một vùng lớn hơn.
- Đây là ảnh chụp tại thời điểm chọn, không phải video/live zoom. Chọn vùng khác để lấy ảnh mới.
- Khi chụp, InkDesk tạm ẩn lớp vẽ để loại thanh công cụ và các nét chú thích khỏi ảnh. Ảnh nằm trong bộ nhớ popup và chỉ được ghi file khi bấm Lưu PNG gốc; không tự lưu, không đồng bộ và không gửi ra ngoài. Đóng popup sẽ bỏ ảnh.
- Tọa độ được đổi theo kích thước ảnh chụp thực tế, có xử lý DPI và màn hình nằm ở tọa độ desktop âm.
- Chụp nội dung được bảo vệ hoặc Windows secure desktop có thể thất bại. Nếu chụp lỗi, lớp vẽ được hiện lại và thông báo lỗi được hiển thị.

**Clear all:** nút thùng rác ở cuối hàng công cụ (bật/tắt được trong chế độ Tùy chỉnh). Bấm để xóa toàn bộ nét vẽ hiện tại; Ctrl+Z hoặc nút Hoàn tác khôi phục được. Menu Xóa nét vẽ dùng cùng hành vi.

## Thao tác desktop

Từ 1.1.0 không còn chế độ "Vẽ ↔ Thao tác desktop" (nút, phím `Ctrl+Alt+T` và mục tray đã bỏ). Để dùng ứng dụng bên dưới, nhấn **Esc** để lưu bản vẽ và ẩn InkDesk; **F11** hiện lại, **Shift+F11** hiện lại kèm bản vẽ vừa ẩn. `Ctrl+Alt+D` hiện InkDesk và bật vẽ.

Lớp vẽ phủ một màn hình mỗi lần, là màn hình chứa con trỏ khi mở ứng dụng. Không phủ Windows secure desktop/UAC và không đảm bảo phủ nội dung độc quyền toàn màn hình. PNG/SVG từ menu chỉ chứa nét vẽ. Nút Lưu PNG gốc trong popup lưu nội dung desktop đã chụp.

## Phím tắt

| Phím                                         | Chức năng                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| F11 / Shift+F11                              | Hiện InkDesk / Hiện và khôi phục bản vừa ẩn                                   |
| Esc                                          | Lưu bản vẽ, xóa và ẩn InkDesk                                                 |
| Ctrl+F11                                     | Xóa hết                                                                       |
| Ctrl+Alt+D                                   | Hiện InkDesk và bật vẽ                                                        |
| Ctrl+S / Ctrl+O                              | Lưu / Mở `.excalidraw`                                                        |
| Ctrl+Z / Ctrl+Shift+Z                        | Hoàn tác / Làm lại                                                            |
| V / P / R / D / O / A / K / L / T / E        | Chọn / Bút / Chữ nhật / Thoi / Elip / Mũi tên / Bút laser / Đường / Chữ / Tẩy |
| Shift+L                                      | Listing (đánh số)                                                             |
| B / F / 9 / Shift+X                          | Đổ màu / Khung / Chèn ảnh / Vẽ thành hình                                     |
| Ctrl+4 · Ctrl+lăn chuột · Ctrl+Alt+lên/xuống | Zoom ảnh chụp màn hình (200% ↔ 100%, từng nấc)                                |
| Giữ Ctrl khi kéo                             | Kéo tự do khi đang bật Đường lưới                                             |
| Delete / Ctrl+D / Ctrl+G                     | Xóa chọn / Nhân bản / Nhóm                                                    |
| Enter / Space khi chọn ⋮⋮                    | Mở menu thanh công cụ                                                         |
| Phím mũi tên khi chọn ⋮⋮                     | Di chuyển thanh công cụ bằng bàn phím                                         |

Các phím toàn hệ thống đổi được trong Cài đặt → Phím tắt. Biểu tượng khay hệ thống có lệnh hiện InkDesk và thoát. Nếu phím tắt toàn hệ thống bị chiếm, ứng dụng sẽ thông báo.

## Lưu dữ liệu

Tự lưu cục bộ bản làm việc gần nhất trong thư mục dữ liệu Electron, thường là `%APPDATA%\inkdesk\recovery.excalidraw`. Bản tự lưu được đọc lại với nền trong suốt. Dùng Lưu để giữ nhiều bản riêng. PNG/SVG của nét vẽ có nền trong suốt; PNG gốc trong popup giữ nền desktop. Đóng ứng dụng bình thường sẽ chờ lưu; tắt cưỡng bức hoặc mất điện có thể mất thay đổi mới nhất.

Hoạt động offline, font được đóng gói sẵn, không có tài khoản/cộng tác online/đồng bộ đám mây hoặc AI.

## Chạy local với hot reload

Trong thư mục mã nguồn InkDesk, chạy:

```powershell
npm install
npm run dev
```

Ứng dụng desktop Electron tự mở và kết nối Vite tại 127.0.0.1 (mặc định cổng 5173; tự chọn cổng kế tiếp nếu bị chiếm). Không cần build giao diện hoặc đóng gói EXE cho chế độ này.

- Sửa `src/App.jsx`, các component hoặc CSS: React Fast Refresh cập nhật giao diện và giữ instance trình vẽ.
- Sửa `electron/*.cjs`, gồm preload: tiến trình Electron tự đóng qua luồng lưu bản vẽ rồi khởi động lại.
- Nếu code Electron có lỗi khởi động, sửa file để dev runner thử lại.
- Đóng ứng dụng hoặc Ctrl+C trong terminal sẽ dừng phiên dev. Chỉ mở một phiên InkDesk dùng cùng dữ liệu mỗi lần.
- `npm run dev:web` chỉ chạy Vite cho kiểm thử giao diện trong trình duyệt, không cung cấp các API chụp desktop của Electron.

## Mã nguồn và kiểm thử

Yêu cầu Node.js 24, npm, Windows x64 để build. Cần mạng khi cài dependency lần đầu.

```powershell
npm install
node node_modules/electron/install.js
npm run build
npm start
npm run package
```

`npm run package` sao chép runtime Electron nguyên bản và tạo thư mục portable có tên phiên bản cạnh mã nguồn. Runtime chưa được ký bằng chứng chỉ phát hành riêng.

Kiểm thử đã thực hiện: renderer production trong Chrome, logic main-process và GDI với API giả lập, rồi Electron/GDI thực tế trên Windows. Kiểm thử renderer xác nhận pixel canvas giữ nguyên RGB nguồn, zoom không dựng lại bitmap và PNG lưu đúng độ phân giải gốc. Native smoke test đã qua. Preview trong bài test trình duyệt dùng ảnh mẫu.

Benchmark thực tế tại máy kiểm thử: chụp các vùng từ 160×120 đến 1000×584 DIP mất 26–64 ms; cơ chế cũ mất khoảng 1,5–2,6 giây. Popup vùng 600×400 DIP hiện bitmap sau khoảng 65 ms, phần vẽ canvas khoảng 1,8 ms. Đây là số đo trên máy kiểm thử, chưa phải phép đo đối chiếu trực tiếp Microsoft Snipping Tool. Kết quả phụ thuộc DPI, màn hình, driver, HDR và cấu hình máy.

- `npm run test:local`: chạy toàn bộ kiểm thử main-process / logic (gồm chế độ zoom, cỡ UI theo DPI, chế độ thanh công cụ, bám lưới và clipboard ảnh chụp).
- `npm run test:main`: kiểm thử logic main-process.
- `npm run test:capture`: kiểm thử crop vùng, DPI, đường chụp trực tiếp và phục hồi sau lỗi.
- `node tests/gdi.cjs`: kiểm thử BGRA→RGBA, cấu trúc bitmap và giải phóng tài nguyên GDI.
- `npm run benchmark:capture`: chạy benchmark native và popup, chỉ lưu số đo, không ghi ảnh desktop.
- Chạy `npx vite preview --host 127.0.0.1 --port 4174`, rồi `npm run test:renderer` ở terminal khác: kiểm thử renderer bằng Chrome tại vị trí cài đặt chuẩn.
- `npm test`: kiểm thử Electron thực tế, chỉ chạy trên máy cho phép Electron.

`vite.config.js` loại bỏ URL font CDN dự phòng của SDK 0.18.1. `scripts/assets.cjs` copy font vào `dist/fonts`. Khi nâng SDK cần kiểm tra lại phần này.

## Nguồn và giấy phép

InkDesk dùng Excalidraw SDK 0.18.1 (https://github.com/excalidraw/excalidraw), React, Electron (https://www.electronjs.org/) và Koffi 3.3.8 (https://koffi.dev/, MIT) để gọi GDI Windows. Đây là ứng dụng độc lập, không phải bản phát hành chính thức của FlowInk hoặc Excalidraw. Không dùng mã nguồn/tài nguyên FlowInk.

Xem `THIRD-PARTY-NOTICES.txt`, `InkDesk-LICENSE.txt`, `LICENSE`, `LICENSES.chromium.html` và `resources/app/assets/font-licenses` trong bản portable.
