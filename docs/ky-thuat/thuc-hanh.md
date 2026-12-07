# Thực hành API và PostgreSQL

Hoàn thành [cài đặt](../huong-dan/cai-dat.md). Các lệnh dùng PowerShell và container thủ công `animarket-postgres`. Với Compose, thay `docker exec animarket-postgres` bằng `docker compose -f database/compose.yaml exec db`.

## Kiểm tra API

```powershell
Invoke-RestMethod http://127.0.0.1:5173/api/health
Invoke-RestMethod 'http://127.0.0.1:5173/api/listings?limit=3'
```

Health trả `status: ok`; danh sách có `items`, `page`, `limit`, `total`. Trên Chrome, nhấn **Ctrl+Shift+I → Network → Fetch/XHR** để xem yêu cầu: Payload là dữ liệu gửi, Response là phản hồi. Không chia sẻ mật khẩu, cookie hoặc token.

| HTTP | Ý nghĩa |
| --- | --- |
| 200 / 201 / 204 | Thành công / tạo mới / không có nội dung |
| 400 | Dữ liệu nhập sai |
| 401 / 403 | Chưa đăng nhập, hết phiên / không có quyền hoặc sai origin |
| 404 / 409 | Không tìm thấy / xung đột dữ liệu |
| 429 | Quá giới hạn yêu cầu |
| 500 / 503 | Lỗi máy chủ / backend chưa sẵn sàng |

## Đọc dữ liệu bằng SQL

```powershell
docker exec -it animarket-postgres psql -U animarket -d animarket
```

Tại dấu nhắc `animarket=#`, chạy:

```sql
\dt
\d users
SELECT current_database();
SELECT version FROM schema_migrations ORDER BY version;
SELECT id, email, display_name, created_at FROM users ORDER BY created_at DESC;
SELECT id, name, price, status FROM listings ORDER BY created_at DESC LIMIT 10;
```

`\dt` liệt kê bảng; `\d` xem cấu trúc. SQL kết thúc bằng `;`. Nhấn `q` nếu thấy `(END)`, dùng `\q` để thoát. Tạo/sửa/xóa qua web hoặc API để backend kiểm tra quyền và quan hệ ảnh.

## Xem bằng Beekeeper Studio

Tạo kết nối PostgreSQL: host `127.0.0.1`, port `5433`, user và database `animarket`, mật khẩu đã đặt khi tạo database. Beekeeper chỉ dùng để xem dữ liệu, không cần mở để website hoạt động.

## Sao lưu và khôi phục

Dùng file trong container rồi sao chép ra Windows để tránh khác biệt mã hóa/chuyển hướng PowerShell:

```powershell
docker exec animarket-postgres pg_dump -U animarket -d animarket -f /tmp/animarket-backup.sql
docker cp animarket-postgres:/tmp/animarket-backup.sql .data/animarket-backup.sql
```

Sao lưu database cùng `.data/uploads`. Backup có dữ liệu tài khoản; lưu riêng, không commit Git. Cần quy trình sao lưu nhất quán khi website có ghi dữ liệu.

Để nạp vào database khôi phục **trống** `animarket_restore` do bạn đã tạo:

```powershell
docker cp .data/animarket-backup.sql animarket-postgres:/tmp/animarket-restore.sql
docker exec animarket-postgres psql -v ON_ERROR_STOP=1 -U animarket -d animarket_restore -f /tmp/animarket-restore.sql
```

Kiểm tra dữ liệu đã phục hồi trước khi chuyển kết nối website. Quy trình cần được nghiệm thu trên môi trường đích.

## Chia sẻ tạm bằng Cloudflare

Nếu đã cài `cloudflared`, bật web/database rồi chạy trong terminal thứ hai:

```powershell
cloudflared tunnel --url http://127.0.0.1:5173
```

Lấy URL HTTPS `.trycloudflare.com` được cấp. Trong terminal web, dừng server rồi đặt origin đúng URL thật:

```powershell
$env:APP_ORIGIN = 'https://URL-THAT.trycloudflare.com'
npm start
```

Link chia sẻ truy cập dữ liệu website trên máy bạn. Giữ database, web và tunnel chạy. Dừng tunnel bằng Ctrl+C. Khi trở lại dùng local, dừng web, chạy `Remove-Item Env:APP_ORIGIN` trong terminal đó rồi `npm start` để dùng lại cấu hình `.env`. URL tunnel có thể đổi giữa các lần chạy.
