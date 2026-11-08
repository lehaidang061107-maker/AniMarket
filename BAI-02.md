# Bài 02 — Tin đăng One Piece và ảnh thật

## Chạy phiên bản mới

1. Trong VS Code, mở `D:\AniMarket\AniMarket.code-workspace`.
2. Nếu server cũ đang chạy, chọn Terminal của nó rồi nhấn Ctrl+C. Việc này cần thiết vì máy chủ đã có thêm đường dẫn phục vụ ảnh và module mới.
3. Trong Terminal tại `D:\AniMarket`, chạy `node server.mjs`.
4. Mở http://127.0.0.1:5173 và nhấn Ctrl+F5.

## Thử các chức năng

1. Bấm Cosplay: có 4 tin One Piece, gồm trang phục Luffy, trang phục Zoro, tóc giả và mũ rơm.
2. Bấm ảnh hoặc tên một món: xem ảnh lớn, mô tả, tình trạng và thông tin người bán.
3. Bấm trái tim, sau đó Yêu thích: chỉ hiện các món đã lưu.
4. Bấm Đăng bán và chọn 1–3 ảnh JPG, PNG hoặc WebP; tối đa 5 MB mỗi ảnh.
5. Chọn Cosplay: form hiện thêm loại đồ, kích cỡ, số đo và các món đi kèm.
6. Điền các mục bắt buộc. Giá là số nguyên VND từ 1.000 đến 100.000.000. Mô tả tối thiểu 20 ký tự.
7. Đăng tin: trang tự chuyển sang Tin của tôi, bộ đếm danh mục được cập nhật.
8. Tải lại trang: tin và ảnh vẫn còn trên cùng trình duyệt và cùng địa chỉ web.
9. Xem chi tiết tin của bạn: thông tin liên hệ có thể bấm để gọi. Bạn có thể xóa tin sau khi xác nhận.

## Đọc code theo thứ tự

| File | Nội dung |
| --- | --- |
| catalog.mjs | 12 sản phẩm One Piece ban đầu, liên kết với ảnh trong assets |
| index.html | Form và các trường bổ sung của từng danh mục |
| listing-store.mjs | Quy tắc dữ liệu, đọc/lưu/xóa tin bằng localStorage |
| app.js | Nhận thao tác, xử lý ảnh, tạo dữ liệu, cập nhật giao diện |
| style.css | Bố cục máy tính/điện thoại và hộp đăng bán |
| server.mjs | Phục vụ ảnh và các module trên địa chỉ localhost |

Trong app.js, tìm `listingForm.addEventListener("submit"` để đọc luồng đăng tin: chặn tải lại trang → lấy FormData → tạo dữ liệu theo danh mục → kiểm tra và lưu → vẽ lại danh sách.

## Bài sửa nhỏ cho bạn

1. Mở index.html, tìm datalist có id `character-options`.
2. Thêm `<option value="Shanks"></option>`.
3. Lưu rồi tải lại web. Khi nhập tên nhân vật trong form đăng bán, kiểm tra gợi ý Shanks.

## Giới hạn hiện tại và bước tiếp theo

- Đây là ứng dụng frontend chạy cục bộ. Tin, ảnh và yêu thích nằm trên trình duyệt hiện tại; chưa có tài khoản, máy chủ dữ liệu, nhắn tin hoặc thanh toán trực tuyến.
- Không đổi qua lại giữa localhost và 127.0.0.1 hoặc đổi cổng nếu muốn thấy cùng dữ liệu, vì mỗi địa chỉ có bộ nhớ riêng.
- Tối đa 20 tin của bạn; nếu bộ nhớ đầy, form giữ nguyên và báo lỗi để bạn giảm số ảnh hoặc xóa tin cũ.
- Các tin ban đầu và giá là dữ liệu dựng cho giao diện, không phải hàng có sẵn do các cửa hàng nguồn ảnh rao bán trên AniMarket. Không có số điện thoại giả hoặc đánh giá giao dịch giả.
- Ảnh sản phẩm tải về từ các trang trong `assets/sources.json`, giữ nguyên dấu hiệu bản quyền trong ảnh. Đây là nguồn tham chiếu ảnh cho bản cục bộ, không phải xác nhận quyền sử dụng thương mại. Khi vận hành thật, dùng ảnh của người bán hoặc tài nguyên đã được cấp quyền.
- Bước tiếp theo: kết nối tài khoản và cơ sở dữ liệu để người khác xem được tin của bạn, sau đó xây luồng liên hệ và quản lý giao dịch.
