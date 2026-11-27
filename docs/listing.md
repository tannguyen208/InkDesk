# Listing trong InkDesk

Bấm icon Listing hoặc **Shift+L** khi InkDesk đang nhận bàn phím để bật đánh số. Công cụ có trên desktop và trong chế độ vẽ trên ảnh chụp. Khi nhập ghi chú, phím tắt không đổi công cụ.

## Bảng cài đặt bên trái

Listing dùng bảng trắng bên trái theo cùng vị trí và tỷ lệ với bảng chỉnh nét. Không còn popup “ĐÁNH DẤU VỊ TRÍ”. Có các nhóm Stroke, Background, Fill, Stroke width/style, Sloppiness, Font family, Font size, Radius, Text align, Opacity và Layers. Font weight để Auto theo font gốc. Mặc định nét liền, nét mượt, số ở giữa. Các cài đặt được nhớ trên máy và dùng chung giữa desktop/ảnh chụp, áp dụng cho điểm tiếp theo.

- Bấm màu trong Stroke/Background hoặc dùng ô màu tùy chọn. Ô nền trong suốt tắt tô nền.
- Font size có S/M/L/XL và ô nhập số; Radius thay đổi bán kính. Vòng tự nới nếu số không vừa.
- Layers chỉ có hiệu lực khi có đối tượng được chọn; dùng V để chọn và thao tác các lớp trong bảng gốc.
- Vẫn có nút ẩn/hiện bảng chỉnh nét. Bật Listing sẽ hiện lại bảng.

Hai nút cuối bảng:

1. **Ghi chú**: mở popup con cạnh bảng để nhập ghi chú từng số. Nội dung cập nhật vào scene ngay khi nhập.
2. **Exports**: mở hộp lưu JSON cho scene và các listing/ghi chú hiện tại.

Dùng V hoặc công cụ vẽ khác để dừng đánh số. Undo/Redo xử lý cả số lẫn vòng tròn. Clear all xóa scene desktop; số bắt đầu lại từ 1 sau khi không còn điểm nào. Các điểm là ellipse và text gắn/nhóm trong scene.

## Dữ liệu xuất

JSON chứa toàn bộ scene, ảnh nhúng nếu có, `inkdesk.listingSettings` và `inkdesk.listing`: ID, số, nhãn, ghi chú, tọa độ tâm, bán kính thực, màu, font/căn chữ, kiểu nét/tô và thời điểm tạo. Bỏ qua các điểm đã xóa. Vị trí được lấy từ hình hiện tại sau khi di chuyển.

`coordinateSpace: desktop` là pixel giao diện của canvas desktop; `capture` là tọa độ trên ảnh trước zoom/pan. Kích thước ảnh gốc và kích thước scene được lưu để quy đổi. PNG ảnh chụp vẫn chứa vòng tròn và số; ghi chú nằm trong JSON.

Thay đổi giao diện và Shift+L trong lượt này chỉ sửa code; không chạy test/build theo yêu cầu người dùng.

## Giới hạn bố cục panel

Bảng Listing dùng kích thước pixel thực, không nhân zoom hai lần. Chỉ phần nội dung được cuộn; Ghi chú/Exports luôn ở chân bảng. Popup Ghi chú được đặt cạnh bảng và tránh thanh công cụ; màn hình hẹp chỉ hiện một panel tại một thời điểm. Vùng trong suốt của khung chứa không giữ chuột. Ô Size/Radius giữ giá trị đang nhập và chỉ giới hạn số khi kết thúc nhập. Các chỉnh sửa bố cục này chưa được chạy test/build theo yêu cầu người dùng.

## Mặc định, kích thước và preview

Khi chuyển sang Listing, màu viền/nền trở về đỏ #e03131, số trắng #ffffff và chữ đậm 700. Sidebar có Width/Height riêng (20–320 px), không bắt buộc hai chiều bằng nhau. Kích thước được giữ giữa các lần dùng; hình tự nới khi số không vừa. Font bold dùng định danh font nội bộ để đồng nhất phép đo, canvas và xuất SVG/PNG.

Khi hover canvas, marker tiếp theo xuất hiện mờ theo con trỏ và cập nhật với cài đặt hiện tại. Đây là lớp hiển thị riêng, không nằm trong scene, Undo hay dữ liệu xuất. Click mới tạo annotation. Preview ẩn khi rời canvas, chuyển công cụ hoặc thao tác trên sidebar.

Mỗi dòng Ghi chú có nút thùng rác: xóa điểm cùng text số và ghi chú, Ctrl+Z khôi phục được. Các sửa đổi này chỉ thay code, chưa chạy test/build.

## Kích thước chính xác

Mặc định mới là hình tròn 12 × 12 px, được đặt lại khi chuyển sang Listing. Preview và điểm mới dùng chung kích thước và cách đo/căn chữ; không tự nới width/height để chứa số. Chữ trắng bold được tự co để vừa kích thước đã chọn. Shape và số là hai phần tử chung nhóm, không dùng bound-label có cơ chế tự giãn hình của SDK. Liên kết markerId giữ việc xuất JSON/xóa ghi chú và vẫn đọc được marker cũ.

Đã sửa bước đọc cỡ font cho chuỗi bold 700: lấy cỡ px, không lấy weight làm font-size. Settings cũ được chuyển về mặc định 12 × 12 một lần để không giữ kích thước lỗi trước đó. Chưa chạy test/build theo yêu cầu trước của người dùng.

Width mặc định hiện là 16 px, Height giữ 12 px. Cả hai điều khiển bằng thanh range 4–320 px, bước 1 px, có hiển thị giá trị và cập nhật preview ngay. Các marker đã vẽ không đổi kích thước. Chỉ sửa code, không chạy test/build.

Mặc định hiện tại là 16 × 16 px. Width/Height có cả thanh kéo và ô nhập số đồng bộ, giới hạn 4–320 px. Không chạy test/build trong lượt chỉnh sửa này.

Screenshot hiện ghép cả các annotation đang hiển thị (hình, nét, chữ, Listing) vào ảnh chụp. Lớp ink được lấy từ canvas trước khi ẩn cửa sổ, rồi ghép lên ảnh desktop ở độ phân giải gốc. Không chụp toolbar/panel/selection handles hoặc hover preview. Scene desktop vẫn giữ nguyên; bản chụp được mở để tiếp tục vẽ lên ảnh. Không chạy test/build trong lượt sửa này.
