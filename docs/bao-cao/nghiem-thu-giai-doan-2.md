# Nghiệm thu nền tảng backend — 08/11/2026

## Kết quả

- **32/32 kiểm thử đạt trên PGlite 0.3.16**, dùng PostgreSQL nhúng WASM, DB lưu ở thư mục tạm, HTTP thật và xử lý ảnh thật.
- **32/32 kiểm thử đạt trên PostgreSQL 18.6 độc lập tạm**, truy cập TCP loopback qua `pg` 8.23.1.
- Smoke test CLI và tiến trình server đạt: migration → cấp tài khoản thử → seed 15 tin mẫu → khởi động server → đọc danh sách và ảnh → dừng / khởi động lại server → dữ liệu và ảnh còn nguyên.
- Server vẫn phục vụ giao diện demo và không phục vụ `.env`, mã backend, migration, package hoặc thư mục dữ liệu riêng tư.

Môi trường: macOS arm64, Node.js 24.14.0, sharp 0.34.5. PostgreSQL độc lập được tải vào thư mục tạm qua `embedded-postgres` 18.6.0-beta.19, không cài dịch vụ hệ thống; cụm DB được dừng và xóa sau khi kiểm tra. Không tạo `.env` thật, không chuyển dữ liệu localStorage hoặc sửa giao diện.

## Phạm vi 17 nhóm tích hợp API

1. Migration chạy lặp lại, DB mới không tự có tin mẫu.
2. Thiếu token, token giả, token hết hạn; xác định đúng tài khoản.
3. Upload, mã hóa lại JPEG, ảnh chưa đăng chỉ chủ ảnh xem được; chặn ảnh hỏng, sai loại, SVG.
4. Tạo tin đúng chủ từ phiên; chặn giá sai và giả mạo seller ID; không lộ email/token.
5. Chặn sửa/xóa tin người khác, ảnh người khác và dùng ảnh của tin khác.
6. Tìm kiếm không dấu, lọc kết hợp, giá, phân trang, ký tự wildcard, chuỗi chèn SQL và bộ lọc lặp.
7. PATCH một phần, giữ chỗ có hạn, hết hạn mở lại, trạng thái bán và tồn kho nhất quán.
8. Yêu thích không trùng và đúng tài khoản.
9. Báo cáo đúng tài khoản, không tự báo cáo, không trùng.
10. Ảnh không hợp lệ không làm thay đổi tin cũ.
11. Lỗi ràng buộc SQL giữa transaction hoàn tác thay đổi trước đó.
12. Hai yêu cầu tạo tin đồng thời không thể gắn cùng ảnh vào hai tin.
13. Vượt quota upload không để lại file / metadata mới.
14. Đóng / mở lại DB giữ tin, yêu thích và ảnh; với PostgreSQL độc lập là đóng / mở lại pool kết nối.
15. Chặn JSON quá lớn, Origin ngoài cấu hình, file nội bộ; giao diện demo vẫn tải được.
16. Tin bị ẩn không xuất hiện công khai và ảnh trở lại riêng tư.
17. Xóa tin dọn quan hệ yêu thích / báo cáo; ảnh không còn công khai.

Ngoài ra có 13 kiểm thử logic cũ và 2 kiểm thử bao ngoài (luồng tích hợp và chế độ backend chưa cấu hình / giới hạn tần suất).

## Chạy lại

```sh
npm ci
npm test
```

Để chạy cùng bộ kiểm thử bằng PostgreSQL độc lập, cấu hình `TEST_DATABASE_URL` tới một DB thử nghiệm rồi chạy `npm test`. Kiểm thử tạo schema ngẫu nhiên, dùng schema đó và xóa khi xong; không chạy trên production. Thông tin kết nối không được ghi vào báo cáo.

Smoke test CLI: làm theo [hướng dẫn backend](../ky-thuat/backend.md), dùng DB phát triển trống, bật `SEED_DEMO=true` cho bước seed; dừng / khởi động lại `npm start` và kiểm tra `/api/health`, `/api/listings`, ảnh của tin. Việc seed là chủ động, không nằm trong bước khởi động bình thường.

## Giới hạn

- Chưa kiểm chứng bucket S3 thật, Docker Compose hoặc môi trường triển khai công khai. Compose chuẩn bị PostgreSQL 17; phiên nghiệm thu độc lập này dùng PostgreSQL 18.6.
- Chưa có đăng ký / đăng nhập giao diện, kết nối frontend, quản trị hoặc xác minh email / điện thoại; thuộc giai đoạn 3.
- Chưa có giỏ hàng, checkout, khóa tồn kho theo đơn, thanh toán hoặc đánh giá uy tín. Giữ chỗ hiện do chủ tin điều chỉnh.
- Cần dọn upload không còn sử dụng, phiên hết hạn; kiểm chứng sao lưu / phục hồi và giới hạn yêu cầu dùng chung trước mở công khai.
- Bộ Word phản ánh giai đoạn 1; xem [backend](../ky-thuat/backend.md), [lộ trình](../ke-hoach/lo-trinh.md) và báo cáo này cho phần phát triển tiếp theo.
