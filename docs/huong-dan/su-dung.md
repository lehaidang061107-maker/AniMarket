# Sử dụng website

Hoàn thành [cài đặt](cai-dat.md) và kiểm tra health trước khi dùng tài khoản.

## Tài khoản và đăng tin

1. Mở http://127.0.0.1:5173 → **Đăng nhập → Chưa có tài khoản? Đăng ký**. Mật khẩu từ 12 đến 128 ký tự.
2. Bấm **Đăng bán**, nhập thông tin và chọn 1–3 ảnh JPG/PNG/WebP, mỗi ảnh đầu vào tối đa 5 MB.
3. Giá từ 1.000 đến 100.000.000 VNĐ, hỗ trợ dạng `350k`, `3,5tr`; mô tả tối thiểu 20 ký tự.
4. Vào **Tin của tôi** để sửa, đổi trạng thái hoặc xóa; yêu thích được lưu theo tài khoản.

Demo không có đăng nhập; dữ liệu demo cũ không tự chuyển vào PostgreSQL.

## Hồ sơ và link chia sẻ

Bấm tên tài khoản → **Sửa hồ sơ** để cập nhật tên, giới thiệu và khu vực. Tên người bán trên tin lấy từ tài khoản, không lấy từ dữ liệu giả mạo của người gửi.

Mở tin → **Hồ sơ người bán** để xem thông tin công khai; email cá nhân không được trả ở hồ sơ công khai. **Sao chép link tin** tạo đường dẫn `/tin/UUID`; người khác có thể mở trực tiếp mà không cần tìm tin ở trang đầu. Trang người bán là `/nguoi-ban/UUID`.

Link localhost chỉ dùng trên cùng máy. Link chia sẻ Internet / hosting sẽ tính ở giai đoạn triển khai.

## Đăng bán và tồn kho

Form đăng tin có nguồn gốc, còn hộp, lỗi / thiếu sót, số lượng, trạng thái và thời hạn giữ chỗ. Giữ chỗ tối đa 7 ngày; tin đã bán có tồn kho 0. Tin bị quản trị viên ẩn vẫn có trong **Tin của tôi** với nhãn cảnh báo, không xuất hiện công khai và không cho người bán tự sửa / mở lại để vượt kiểm duyệt.

Tin mẫu có nhãn minh họa và không thể đặt hàng. Dùng hai tài khoản thật do bạn đăng ký để thử mua / bán; không mua tin của chính mình.

## Chat và ghi nhận mua / bán

Giỏ hàng và tạo đơn mới đã được thay bằng **Nhắn người bán** và đề nghị ngay trong chat. Xem [hướng dẫn chat và giao dịch](chat-va-giao-dich.md) để thử với hai tài khoản. Đơn cũ vẫn đọc và xử lý trong menu **Đơn cũ**, không cộng vào số giao dịch hai bên xác nhận.

## Báo cáo và quản trị

Người dùng mở tin của người khác → **Báo cáo tin**, nhập lý do cụ thể tối thiểu 10 ký tự. Mỗi tài khoản chỉ báo cáo một lần cho cùng tin. Báo cáo không tự ẩn tin hoặc tự trừ uy tín.

Không có tài khoản quản trị / mật khẩu cố định. Đăng ký tài khoản web của bạn, rồi người vận hành cấp quyền bằng CLI:

```sh
npm run db:admin -- EMAIL_TAI_KHOAN_CUA_BAN
```

Thay email ví dụ bằng email bạn đã đăng ký. Tải lại web, bấm tên tài khoản → **Quản lý báo cáo**. Chọn báo cáo, nhập ghi chú, xác nhận vi phạm và ẩn tin hoặc bỏ qua. Có thể lọc báo cáo đã xử lý để khôi phục tin sau khi nhập lý do. Mọi ẩn / khôi phục đều lưu `moderation_actions`; thành viên thường không gọi được API quản trị.

## Xác minh email và quên mật khẩu

Đã có luồng xác minh và đặt lại mật khẩu. Mặc định cục bộ dùng hộp thư phát triển: **chưa gửi email thật ra ngoài**.

- Xác minh: tên tài khoản → Sửa hồ sơ → Gửi email xác minh.
- Quên mật khẩu: cửa sổ Đăng nhập → Quên mật khẩu? → nhập email.
- Mở thư JSON mới nhất của đúng email trong `.data/mail` bằng VS Code, sao chép trường `url` vào trình duyệt. Không chia sẻ thư hoặc link đặt lại mật khẩu.
- Xác minh có hạn 60 phút; đặt lại mật khẩu 30 phút. Link một lần, DB chỉ lưu bản băm token. Gửi lại tạo link mới và vô hiệu hóa link cũ cùng loại.
- Sau khi đặt mật khẩu mới, mọi phiên cũ bị thu hồi. Đăng nhập lại với mật khẩu mới.
- API không trả token hoặc đường dẫn khôi phục; thư thử không nằm trong danh sách file web được phục vụ.

Khi có dịch vụ gửi email, cấu hình `.env` theo phần SMTP trong `.env.example`. Dùng SMTP 465 (TLS ngay) hoặc 587 (bắt buộc STARTTLS), không tắt xác minh chứng chỉ. Khi `NODE_ENV=production`, hộp thư thử bị vô hiệu; phải cấu hình SMTP để gửi thư. Chưa nghiệm thu nhà cung cấp email thật trong lần phát triển này.

Tham khảo cấu hình: https://nodemailer.com/smtp

## API mới

| Phương thức | Đường dẫn | Quyền |
| --- | --- | --- |
| GET / PATCH | `/api/me/profile` | Chính chủ |
| GET | `/api/sellers/:id` và `/api/sellers/:id/listings` | Công khai |
| POST | `/api/auth/verification-request` | Đã đăng nhập |
| POST | `/api/auth/verify`, `/api/auth/reset-request`, `/api/auth/reset` | Link / email hợp lệ, giới hạn tần suất |
| GET | `/api/orders` | Đọc đơn cũ của mình |
| PATCH | `/api/orders/:id` | Người mua / người bán đúng vai trò và trạng thái |
| GET / PATCH | `/api/admin/reports`, `/api/admin/reports/:id` | Quản trị |
| PATCH | `/api/admin/listings/:id` | Quản trị; ẩn / khôi phục có lý do |

Các API giỏ hàng và `POST /api/orders` trả `410 CART_RETIRED`. API chat, giao dịch, đánh giá, tin đã xem và báo cáo trò chuyện được mô tả trong [hướng dẫn mới](chat-va-giao-dich.md).

## Kiểm tra

`npm test` kiểm tra quyền tài khoản, quản trị, chat / ảnh riêng tư, giữ món cuối cùng đồng thời, xác nhận hai bên, đánh giá, lịch sử và link khôi phục hết hạn / một lần.

Kiểm tra Chrome:

```sh
node tests/backend-browser-check.mjs
node tests/marketplace-browser-check.mjs
```

Cần Playwright, hỗ trợ `PLAYWRIGHT_MODULE` và `BROWSER_CHANNEL`. Các bài kiểm tra dùng DB tạm và tài khoản tạm riêng. Có kiểm tra thêm trên PostgreSQL Docker bằng schema tạm, không tạo tài khoản / đơn thử vào dữ liệu đang dùng.
