# Ghi chú chạy AniMarket

## Kết nối PostgreSQL trong Beekeeper Studio

| Mục | Giá trị |
| --- | --- |
| Loại kết nối | Postgres |
| Host | `127.0.0.1` |
| Port | `5433` |
| User | `animarket` |
| Password | `animarket_local_only` |
| Database | `animarket` |

Mật khẩu trên chỉ dành cho database phát triển trên máy, theo `compose.yaml`.

## Mỗi lần mở dự án

1. Mở Docker Desktop, chờ Engine running.
2. Mở Terminal trong VS Code, tại thư mục AniMarket:

   ```sh
   docker compose up -d db
   npm start
   ```

3. Mở web tại http://127.0.0.1:5173 — cổng 5500 của Live Server không chạy backend.

Giữ Terminal chạy web mở. Không cần mở Beekeeper để web hoạt động; Beekeeper chỉ dùng để xem dữ liệu.

Kiểm tra API: http://127.0.0.1:5173/api/health — kết quả đúng là `{"status":"ok"}`.

## Khi kết thúc

- Bấm Ctrl+C trong Terminal đang chạy web.
- Nếu muốn dừng PostgreSQL, chạy `docker compose stop db`. Dữ liệu vẫn được giữ.

Hướng dẫn thêm: [API, Docker và SQL](docs/thao-tac-backend.md).

## Chia sẻ cho người khác mạng bằng Cloudflare

Chia sẻ tạm bằng Quick Tunnel không cần tài khoản Cloudflare. Máy đã cài `cloudflared`.

1. Bật Docker / PostgreSQL và chạy web bằng `npm start` trong Terminal thứ nhất.
2. Mở Terminal thứ hai, chạy:

   ```sh
   cloudflared tunnel --url http://127.0.0.1:5173
   ```

3. Tìm link HTTPS kết thúc bằng `.trycloudflare.com` trong kết quả. Link do Cloudflare cấp, không tự đặt.
4. Trong Terminal thứ nhất, bấm Ctrl+C, rồi chạy lại với link vừa được cấp, ví dụ:

   ```sh
   APP_ORIGIN=https://LINK-THAT-DUOC-CAP.trycloudflare.com npm start
   ```

   Thay toàn bộ URL ví dụ bằng link thật. Dùng URL thuần, không dán dạng Markdown `[link](link)`.

5. Gửi link HTTPS đó cho người khác. Họ truy cập dữ liệu của website đang chạy trên máy bạn; các quyền tài khoản vẫn áp dụng.

Giữ Docker, web và tunnel chạy trong lúc chia sẻ. Ctrl+C trong Terminal chạy cloudflared để ngắt chia sẻ. Link có thể đổi mỗi lần tạo tunnel mới; khi đó phải cập nhật APP_ORIGIN và khởi động lại web. Khi trở về dùng cục bộ, dừng server chia sẻ rồi chạy `npm start` bình thường.

Tài liệu: https://try.cloudflare.com/

## Chức năng mới ngày 09/11/2026

- Chạy `npm run db:migrate` sau khi cập nhật code.
- Bấm tên tài khoản để mở hồ sơ, lịch sử giao dịch, đơn cũ hoặc quản trị (nếu có quyền).
- Mở tin thật của tài khoản khác → **Nhắn người bán**. Người bán tạo đề nghị; người mua đồng ý mới giữ hàng. Hai bên xác nhận mới tính hoàn thành. Chưa thu tiền online.
- **Đã xem** lưu lịch sử xem riêng; **Tin nhắn** có chữ / ảnh, chặn và báo cáo. Giỏ hàng đã bỏ, đơn cũ được giữ.
- Hướng dẫn thử từng bước: [Chat và giao dịch](docs/chat-va-giao-dich.md).
- Cấp quyền quản trị cho tài khoản bạn chọn: `npm run db:admin -- EMAIL_DA_DANG_KY`, rồi tải lại web. Không có mật khẩu quản trị mặc định.
- Email thử được lưu riêng trong `.data/mail`; chưa gửi thật nếu chưa cấu hình SMTP. Mở file JSON của đúng người nhận trong VS Code, dùng trường `url` để xác minh / đặt lại mật khẩu. Không chia sẻ file hoặc URL khôi phục.
- Hướng dẫn đầy đủ: [Chức năng MVP](docs/huong-dan-mvp.md).
