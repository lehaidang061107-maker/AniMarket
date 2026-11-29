# Ghi chú chạy AniMarket

Công nghệ dùng trong dự án: [TECH_STACK.md](TECH_STACK.md).

## Hướng dẫn database (PostgreSQL) và Docker

### Cài lần đầu (chỉ làm một lần)

1. Cài Node.js 22 trở lên và Docker Desktop.
2. Mở Docker Desktop, chờ trạng thái **Engine running**.
3. Mở Terminal trong VS Code, tại thư mục AniMarket:

   ```sh
   cp .env.example .env
   npm ci
   docker compose -f database/compose.yaml up -d db
   docker compose -f database/compose.yaml ps
   npm run db:migrate
   ```

   - `cp .env.example .env`: tạo file cấu hình, đã có sẵn `DATABASE_URL` trỏ tới cổng 5433.
   - `docker compose -f database/compose.yaml up -d db`: tải image `postgres:17-alpine` (lần đầu hơi lâu) và bật PostgreSQL.
   - `docker compose -f database/compose.yaml ps`: cột STATUS cần hiện `healthy` rồi mới chạy migrate.
   - `npm run db:migrate`: tạo bảng. Thấy `Đã áp dụng migration PostgreSQL.` là xong.

4. Chạy `npm start`, mở http://127.0.0.1:5173 và đăng ký tài khoản.
5. (Tùy chọn) Cấp quyền quản trị: `npm run db:admin -- EMAIL_DA_DANG_KY`, rồi tải lại web.

### Mỗi lần mở dự án

1. Mở Docker Desktop, chờ Engine running.
2. Trong Terminal tại thư mục AniMarket:

   ```sh
   docker compose -f database/compose.yaml up -d db
   npm start
   ```

3. Mở web tại http://127.0.0.1:5173. Cổng 5500 của Live Server không chạy backend.

Giữ Terminal chạy web mở. Sau khi `git pull` hoặc cập nhật code, chạy thêm `npm run db:migrate` trước `npm start`.

Kiểm tra API: http://127.0.0.1:5173/api/health — kết quả đúng là `{"status":"ok"}`.

### Khi kết thúc

- Bấm Ctrl+C trong Terminal đang chạy web.
- Dừng PostgreSQL: `docker compose -f database/compose.yaml stop db`. Dữ liệu vẫn được giữ.

### Lệnh Docker thường dùng

| Lệnh | Tác dụng |
| --- | --- |
| `docker compose -f database/compose.yaml up -d db` | Bật PostgreSQL |
| `docker compose -f database/compose.yaml ps` | Xem trạng thái container |
| `docker compose -f database/compose.yaml logs --tail=50 db` | Xem 50 dòng log gần nhất |
| `docker compose -f database/compose.yaml stop db` | Dừng PostgreSQL, giữ dữ liệu |
| `docker compose -f database/compose.yaml exec db psql -U animarket -d animarket` | Vào PostgreSQL bằng dòng lệnh |
| `docker compose -f database/compose.yaml down -v` | **Xóa container và toàn bộ dữ liệu DB.** Chỉ dùng khi muốn làm lại từ đầu |

Dữ liệu nằm trong volume Docker `postgres_data`; ảnh tải lên nằm trong `.data/uploads`. Sau `docker compose -f database/compose.yaml down -v` phải chạy lại `docker compose -f database/compose.yaml up -d db` và `npm run db:migrate`.

### Kết nối PostgreSQL trong Beekeeper Studio

| Mục | Giá trị |
| --- | --- |
| Loại kết nối | Postgres |
| Host | `127.0.0.1` |
| Port | `5433` |
| User | `animarket` |
| Password | `animarket_local_only` |
| Database | `animarket` |

Mật khẩu trên chỉ dành cho database phát triển trên máy, theo `database/compose.yaml`. Không cần mở Beekeeper để web hoạt động; Beekeeper chỉ dùng để xem dữ liệu.

### Sao lưu và khôi phục

```sh
docker compose -f database/compose.yaml exec -T db pg_dump -U animarket animarket > backup.sql
docker compose -f database/compose.yaml exec -T db psql -U animarket -d animarket < backup.sql
```

Lệnh đầu xuất dữ liệu ra `backup.sql`; lệnh sau nạp lại vào DB trống. File backup chứa email và mật khẩu đã băm của người dùng, không commit lên git.

### Lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| `Cannot connect to the Docker daemon` | Docker Desktop chưa bật hoặc chưa Engine running |
| `port is already allocated` (5433) | Có dịch vụ khác dùng cổng 5433; tắt nó hoặc đổi cổng trong `database/compose.yaml` và `DATABASE_URL` |
| `ECONNREFUSED 127.0.0.1:5433` khi migrate / start | Chưa chạy `docker compose -f database/compose.yaml up -d db` hoặc DB chưa `healthy` |
| `Cần cấu hình DATABASE_URL trong .env.` | Chưa tạo `.env` từ `.env.example` |
| `relation "..." does not exist` | Chưa chạy `npm run db:migrate` |
| Web báo backend chưa sẵn sàng / không đăng nhập được | Đang mở cổng 5500, hoặc server chưa chạy; mở http://127.0.0.1:5173 |
| `EADDRINUSE` cổng 5173 | Server cũ còn chạy; Ctrl+C ở Terminal đó rồi chạy lại |

Hướng dẫn thêm về API, SQL: [Thực hành backend](docs/thao-tac-backend.md).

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

## Rà soát giai đoạn 3 — 09/11/2026

- Đạt 51 bài kiểm thử tự động; backend / social chạy lại trên PostgreSQL thật đạt 37 bài.
- Các luồng Chrome, demo và sáng / tối đạt. Đã sửa menu giao diện tràn ở màn hình 320px.
- Báo cáo và phạm vi còn cần thử: [Nghiệm thu giai đoạn 3](tests/acceptance-stage3.md).
