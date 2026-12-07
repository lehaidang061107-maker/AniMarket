# Rà soát code AniMarket — 08/11/2026

Đây là báo cáo lịch sử. Các mục “còn nên làm” phản ánh thời điểm rà soát; xem [lộ trình hiện tại](../ke-hoach/lo-trinh.md) để biết công việc tiếp theo.

## Phạm vi

Đọc frontend, gọi API, xác thực, phân quyền tin / ảnh, truy vấn PostgreSQL, validation, server phục vụ file, cấu hình và tài liệu. Sửa lỗi có thể tái hiện; giữ nguyên dữ liệu đang dùng và chế độ demo cục bộ.

## Lỗi đã sửa

| Vấn đề | Cách sửa |
| --- | --- |
| Sửa tin đã bán bị trống điện thoại vì API ẩn cả với chủ tin | Chỉ chủ tin được đọc số của chính mình; người khác vẫn nhận null khi tin đã bán. Kiểm tra ở cả API danh sách, chi tiết và kết quả cập nhật. |
| Đổi trạng thái nhưng danh sách vẫn giữ tin không còn khớp bộ lọc | Nạp lại trang dữ liệu sau cập nhật, giữ hộp chi tiết để có thể mở bán lại hoặc sửa. |
| Đăng nhập thành công nhưng lỗi tải yêu thích khiến giao diện dừng cập nhật | Hiển thị cảnh báo đồng bộ riêng; giữ tài khoản và các thao tác khác hoạt động. |
| Nút Thử lại sau lỗi kết nối ban đầu chỉ tải sản phẩm, không khôi phục tài khoản | Dùng chung luồng kết nối ban đầu / thử lại, đọc lại tài khoản, yêu thích và metadata. |
| Gọi danh sách có signal riêng làm mất timeout mặc định; upload không có timeout và báo lỗi mạng không thống nhất | Gom request JSON và upload vào một hàm HTTP chung, kết hợp signal hủy với timeout 30 giây. |
| Tải ảnh dùng chung quota 120 yêu cầu với API, có thể chặn duyệt nhiều trang bình thường | Tách ngân sách ảnh 600 lần / phút / IP và API 120 lần / phút / IP. Cả hai vẫn bị giới hạn. |
| Tab / Escape tác động nhầm hộp chi tiết nằm dưới cửa sổ đăng nhập | Đưa hộp tài khoản vào luồng quản lý hộp thoại và ưu tiên lớp trên. |
| Escape / bấm nền có thể đóng form trong khi đang xử lý / tải ảnh dù nút đóng bị khóa | Dùng chung điều kiện đóng cho Escape, sự kiện cancel và bấm nền. |
| Cache ảnh trong bộ nhớ giữ dữ liệu qua nhiều form | Xóa cache khi mở form mới và sau khi lưu thành công; vẫn giữ cache cho việc thử lại cùng form. |

## Code dư / tài liệu đã chỉnh

- Bỏ CSS lặp cho button disabled và pagination hidden (đã có quy tắc chung).
- Bỏ biến startupError giữ lỗi cũ sau khi thử lại; hiển thị lỗi hiện tại.
- Bỏ listener cancel trùng của form đăng tin, gom điều kiện đóng hộp thoại.
- Gom phần xử lý fetch, JSON lỗi và timeout; viết lại handler banner sản phẩm cho dễ đọc.
- Sửa README đang trỏ đến AniMarket.code-workspace không còn tồn tại; bổ sung cấu trúc backend và API client hiện tại.
- Giữ catalog.mjs, listing-store.mjs và các ảnh mẫu: chúng vẫn phục vụ chế độ demo, banner và các quy tắc kiểm tra. Thư viện S3 và PGlite vẫn có nơi sử dụng, không phải dependency dư.

## Kiểm tra

- 34/34 kiểm thử Node đạt với PostgreSQL nhúng PGlite trong thư mục tạm.
- Chrome / DB tạm riêng đạt: tài khoản, cookie, ảnh, vòng đời tin, yêu thích, quyền xem ở trình duyệt khác, phân trang, tìm kiếm, lọc sau đổi trạng thái, sửa tin đã bán, upload lỗi và thử lại, đồng bộ yêu thích lỗi / phục hồi kết nối, Tab / Escape và kích thước 320 / 390 / 768 / 1280px.
- Bộ kiểm tra Chrome cho chế độ demo localStorage đạt, gồm đăng / sửa / bán / mở bán / xóa, lỗi bộ nhớ, focus, bộ lọc và 4 kích thước màn hình.
- Không có ID HTML trùng hoặc file script / ảnh tham chiếu trực tiếp bị thiếu. Kiểm tra cú pháp JavaScript và git diff --check đạt.
- Bộ kiểm thử đợt này dùng database tạm, không tạo / xóa tài khoản hoặc tin trong database đang dùng.

## Còn nên làm

- app.js vẫn chứa cả xử lý demo và backend, khoảng 840 dòng. Có thể tách dần phần tài khoản, form đăng tin và hộp thoại thành module riêng khi mở rộng; chưa cần thay framework.
- Cần cơ chế dọn ảnh không còn gắn tin và phiên hết hạn. Hiện ảnh cũ tiếp tục tính quota của tài khoản; chưa tự xóa file để tránh mất dữ liệu ngoài ý muốn.
- Hoàn thiện xác minh email, quên mật khẩu, quản trị / báo cáo trên giao diện; đây là tính năng chưa làm, không nằm trong các lỗi vừa sửa.
- Trước triển khai công khai: nghiệm thu S3 thật, sao lưu / phục hồi, HTTPS và giới hạn yêu cầu dùng chung nếu chạy nhiều tiến trình. Chưa đánh giá trợ năng toàn diện hoặc thiết bị thật trong đợt này.
