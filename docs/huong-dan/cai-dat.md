# Cài đặt và chạy

Chạy PowerShell tại `D:\AniMarket`. Docker Compose quản lý cả web và PostgreSQL trong nhóm **animarket**. Mở Docker Desktop và chờ **Engine running**.

## Cài lần đầu

```powershell
cd D:\AniMarket
# Chỉ sao chép nếu chưa có .env.
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Không xóa hay làm trống volume đã tồn tại.
docker volume create animarket_data
npm run docker:up
```

Mở http://127.0.0.1:5173. Kiểm tra http://127.0.0.1:5173/api/health trả về `{"status":"ok"}`. Database mới chưa có tài khoản và tin đăng; đăng ký trên web để sử dụng.

Không cần `npm ci` trên Windows khi chỉ chạy bằng Docker. Image tự cài thư viện Linux, bao gồm sharp. Web đợi database healthy rồi tự chạy migration trước khi phục vụ. Sau khi sửa code, chạy lại lệnh bật để build và cập nhật image.

## Các lệnh chạy

| Việc | Lệnh |
| --- | --- |
| Bật/cập nhật cả web và DB | `npm run docker:up` |
| Dừng cả hai, giữ dữ liệu | `npm run docker:down` |
| Xem trạng thái | `npm run docker:ps` |
| Theo dõi log | `npm run docker:logs` |
| Xem 80 dòng log web | `docker compose --env-file .env -f database/compose.yaml logs --tail 80 web` |
| Chạy migration thủ công trong web đang chạy | `docker compose --env-file .env -f database/compose.yaml exec web npm run db:migrate` |
| Cấp admin cho tài khoản đã đăng ký | `docker compose --env-file .env -f database/compose.yaml exec web npm run db:admin -- EMAIL` |

Web chạy nền nên đóng terminal vẫn chạy. Ctrl+C khi xem log chỉ dừng xem log. Có thể Start/Stop cả nhóm animarket trong Docker Desktop. Khi Quit Docker Desktop, môi trường Docker dừng; mở lại Docker rồi dùng lệnh bật ở trên.

Các lệnh npm cần Node.js 22+ trên máy. Nếu không cài Node/npm trên máy, gọi Docker trực tiếp:

```powershell
docker compose --env-file .env -f database/compose.yaml up -d --build --wait
docker compose --env-file .env -f database/compose.yaml down
```

## Database cũ và dữ liệu cần giữ

Compose dùng **postgres:16-alpine**, gắn external volume **animarket_data** tại `/var/lib/postgresql/data`. Đây là volume đã kiểm tra trên container thủ công `animarket-postgres` của máy này. External volume không bị xóa bởi compose down.

Trước khi chuyển đã sao lưu database tại `.data/backups/animarket-before-compose.dump`. Giữ container `animarket-postgres` ở trạng thái dừng; không bật cùng DB Compose vì hai container dùng chung dữ liệu. Không gắn dữ liệu PostgreSQL 16 trực tiếp sang PostgreSQL 17.

Máy khác có volume hoặc bind mount khác thì phải kiểm tra `docker inspect TEN_CONTAINER` và sửa volumes trước khi chạy. Tạo volume mới không tự chuyển dữ liệu từ container khác. Không xóa volume animarket_data nếu cần giữ database.

Ảnh được gắn từ `.data/uploads`, thư thử từ `.data/mail`; sao lưu hai thư mục này cùng database. File `.env` được đưa vào container khi chạy, không copy vào image. Compose hiện dành cho local: lưu ảnh local, email outbox không gửi Internet.

## Cấu hình kết nối

- Trình duyệt tới web: `http://127.0.0.1:5173`.
- Web trong Docker tới database: `db:5432`.
- Công cụ database trên Windows: `127.0.0.1:5433`.

`.env` vẫn giữ DATABASE_URL cho chế độ Node trên Windows. Compose ghi đè URL trong container bằng tài khoản local animarket, database animarket. Nếu database dùng mật khẩu khác, thêm `DOCKER_DATABASE_URL=postgresql://USER:PASSWORD@db:5432/DATABASE` vào `.env`; mã hóa ký tự đặc biệt trong URL. Thay POSTGRES_PASSWORD không đổi mật khẩu của database đã tồn tại. Mật khẩu mẫu chỉ dùng local.

## Phát triển bằng Node.js ngoài Docker (tùy chọn)

```powershell
npm run docker:down
npm ci
npm run db:up
npm run db:migrate
npm start
```

`.env` cần DATABASE_URL trỏ tới `127.0.0.1:5433`, HOST=127.0.0.1, PORT=5173, APP_ORIGIN=http://127.0.0.1:5173. Ctrl+C dừng web; `npm run db:down` dừng riêng DB. Trước khi quay lại Docker, dừng web Node để giải phóng cổng 5173.

## Xử lý lỗi

- Cổng 5173 bị chiếm: dừng terminal npm start bằng Ctrl+C.
- Cổng 5433 bị chiếm: dừng container thủ công hoặc dự án khác đang dùng cổng này.
- Thiếu external volume: trên máy mới dùng docker volume create animarket_data; nếu cần dữ liệu cũ, kiểm tra đúng volume trước.
- Không kết nối database: xem docker:ps và docker:logs; trong Docker phải dùng host db, cổng 5432.
- Không dùng Live Server cổng 5500 cho backend.
