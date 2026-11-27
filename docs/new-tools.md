# Công cụ mới trong InkDesk 1.0.0

Bấm F1 để hiện InkDesk. Chọn công cụ trên dock hoặc dùng phím tắt khi InkDesk đang nhận bàn phím. Esc ẩn app và giữ nét vẽ; F1 hiện lại.

| Công cụ       | Phím    | Cách dùng                                                                                                                                                                                                       |
| ------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bucket fill   | B       | Chọn màu Background và kiểu Fill ở bảng bên trái, rồi click bên trong một vùng kín tạo bởi các nét vẽ InkDesk. Có thể tô nhiều vùng liên tiếp. Ctrl+Z hoàn tác.                                                 |
| Laser pointer | K       | Giữ chuột trái và kéo để tạo mũi tên dùng chung cấu hình Arrow: màu nét/nền, fill, độ dày, kiểu nét, độ nhám, đầu mũi tên, kiểu mũi tên và opacity. Thả chuột: tự ẩn sau 1,2 giây, không lưu/xuất thành nét vẽ. |
| Frame         | F       | Kéo một khung bao quanh các hình; các hình được đưa vào frame của Excalidraw. Dùng V để chọn và di chuyển frame cùng nội dung.                                                                                  |
| Chèn ảnh      | 9       | Chọn một hoặc nhiều ảnh trong hộp chọn file; SDK chèn ảnh vào canvas. Dùng V để di chuyển, đổi kích thước hoặc xóa. Ảnh được nhúng trong file .excalidraw và bản tự lưu.                                        |
| Draw to shape | Shift+X | Giữ chuột và phác một hình đơn giản rồi thả để SDK nhận dạng thành vector. Dùng V để chỉnh sửa kết quả; Ctrl+Z nếu nhận dạng chưa đúng.                                                                         |

Bucket fill xử lý vùng kín trong scene vector của InkDesk, không tô pixel của desktop hoặc nội dung ứng dụng Windows bên dưới. Một đường hở có thể không tạo được vùng tô. Draw to shape là nhận dạng hình học gốc của SDK, không phải chuyển mọi hình vẽ thành hình chính xác.

Dock có nhãn phím dưới nút, thu nhỏ cho laptop. Bảng cấu hình bên trái cũng thu gọn; canvas vẫn bằng kích thước desktop và chữ mặc định vẫn 14px. Các phím công cụ chỉ có hiệu lực khi InkDesk nhận input, không phải hotkey toàn Windows.

## Phiên bản SDK và kiểm tra

Ghim bản thử nghiệm chính thức `@excalidraw/excalidraw@0.18.0-9fbeaed` (17/11/2026) vì bản stable 0.18.1 chưa có bucketfill/autoshape. Tái sử dụng cả 5 công cụ gốc, không thay renderer. InkDesk vẫn là 1.0.0 và tiếp tục chạy local hot reload; không tạo bộ cài EXE mới.

`tests/new-tools.cjs` kiểm tra phím tắt, tô vùng kín/Undo/Redo, frame chứa hình, laser có vệt hiển thị rồi tự biến mất, nhận dạng hình chữ nhật, ảnh có binary file và dock ở 1280×720/1366×768. Các bộ kiểm tra hiện có bao phủ nét vẽ, canvas cố định, live renderer và ảnh chụp kèm annotation. Hộp chọn ảnh được kiểm tra qua trình duyệt với input file fallback; không khẳng định đã kiểm thử mọi định dạng ảnh hay mọi hình nhận dạng. Đây không phải kiểm thử Windows LiveZoom trên desktop thật.

Nguồn SDK: https://github.com/excalidraw/excalidraw — giấy phép MIT.

Nút Screenshot trên dock thay cho Zoom vùng: kéo chọn vùng (hoặc chọn một hình chữ nhật có sẵn rồi bấm Screenshot), ảnh chụp mở ngay trong chế độ vẽ trên ảnh. Lưu PNG kèm nét vẽ để xuất ảnh ở độ phân giải gốc; Đóng ảnh để trở về scene desktop. Clear all trên dock chỉ còn icon thùng rác, giữ tooltip và Ctrl+Z. tests/screenshot.cjs kiểm tra luồng chụp, vẽ ngay, xuất, phục hồi scene và lỗi chụp.

Ảnh chụp tự căn giữa và fit vào vùng còn trống trong popup, có chừa chỗ cho thanh công cụ/bảng chỉnh nét. Resize cửa sổ sẽ fit lại. Nút Vừa cửa sổ đưa ảnh về vị trí giữa sau khi zoom/pan thủ công; ảnh và nét vẽ xuất vẫn giữ độ phân giải gốc.

Bucket fill, Laser pointer, Frame, Chèn ảnh và Draw to shape nằm trong nút dấu ba chấm → Công cụ khác. Chọn công cụ sẽ đóng menu để vẽ ngay. Phím B/K/F/9/Shift+X vẫn hoạt động khi InkDesk nhận bàn phím; thanh công cụ chính giữ 9 công cụ cơ bản.

Bố cục mới: ngay sau Tẩy là nút ba chấm dọc, tiếp theo là vạch phân cách và Screenshot. Ba chấm dọc chỉ mở Công cụ khác với đúng 5 công cụ. Nút Settings ở hàng đầu chỉ có Phím tắt; các mục mở/lưu/xuất, xóa nét và Live Zoom đã được gỡ khỏi menu này. Clear all, Screenshot và phím tắt hiện có vẫn giữ nguyên.

Laser arrow update (2026-11-25): source only; no build or tests run for this change. The SDK adapter changes only laser geometry and expiry, preserving lasso, eraser and draw-to-shape trails. Existing verification descriptions above predate this update.

Laser settings follow-up: uses the native Arrow factory and ShapeCache/Rough SVG renderer, with the Arrow property controls exposed while Laser is selected. Each gesture snapshots Arrow settings; existing temporary arrows keep their own appearance. Fade occurs during the final 250 ms of the 1200 ms lifetime after release. No build or tests run for this source change.
