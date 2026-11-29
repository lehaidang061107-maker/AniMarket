# Thực hành backend AniMarket

## Địa chỉ và cách mở

- Web và API: http://127.0.0.1:5173 (chạy `npm start`).
- PostgreSQL: 127.0.0.1:5433, database `animarket`.
- Cổng 5500 của VS Code Live Server chỉ phục vụ file, không chạy API. Mở web ở 5500 sẽ không đăng nhập hoặc đăng tin được.

## Mỗi lần bắt đầu

Mở Docker Desktop và chờ Engine running. Trong Terminal:

```sh
cd /Users/HaiDang/Documents/AniMarket
docker compose -f database/compose.yaml up -d db
docker compose -f database/compose.yaml ps
npm start
```

Giữ Terminal này mở. Dùng Terminal thứ hai cho các lệnh bên dưới.

## Kiểm tra API

API là địa chỉ giao diện dùng để trao đổi với backend. GET đọc dữ liệu; POST gửi dữ liệu mới; PATCH sửa; DELETE xóa.

```sh
curl -i http://127.0.0.1:5173/api/health
curl -s 'http://127.0.0.1:5173/api/listings?limit=3' | python3 -m json.tool
curl -s 'http://127.0.0.1:5173/api/listings?q=Luffy' | python3 -m json.tool
```

Health cần trả HTTP 200 và `{"status":"ok"}`. Danh sách có `items`, `page`, `limit`, `total`. Đặt URL chứa `?` hoặc `&` trong dấu nháy khi dùng Terminal zsh.

Có thể kiểm tra khi thao tác web: Chrome → Command+Option+I → Network → Fetch/XHR. Bấm đăng ký / đăng nhập / đăng tin; chọn yêu cầu để xem Payload (dữ liệu gửi), Status (mã kết quả) và Response (phản hồi). Không chia sẻ mật khẩu, cookie hoặc token khi gửi ảnh chụp.

| HTTP | Ý nghĩa |
| --- | --- |
| 200 / 201 | Thành công / tạo mới thành công |
| 204 | Thành công, không có nội dung trả về |
| 400 | Dữ liệu nhập chưa hợp lệ |
| 401 | Chưa đăng nhập hoặc phiên hết hạn |
| 403 | Không có quyền hoặc yêu cầu khác origin |
| 404 | Không tìm thấy API / tin |
| 409 | Dữ liệu trùng, ví dụ email đã đăng ký |
| 429 | Quá nhiều yêu cầu; đợi một phút |
| 500 / 503 | Lỗi máy chủ / backend chưa sẵn sàng |

## Các thao tác Docker thường dùng

Chạy trong thư mục dự án:

```sh
docker compose -f database/compose.yaml ps
docker compose -f database/compose.yaml logs --tail=50 db
docker compose -f database/compose.yaml stop db
docker compose -f database/compose.yaml up -d db
```

Lần lượt: xem trạng thái, xem 50 dòng log, dừng PostgreSQL, bật lại PostgreSQL. Dừng rồi bật lại giữ dữ liệu. Khi xem trên Docker Desktop, vào Containers, mở nhóm `animarket`, chọn `db` để xem trạng thái / Logs.

Kết thúc làm việc: Ctrl+C trong Terminal chạy `npm start`, sau đó `docker compose -f database/compose.yaml stop db`.

## Vào PostgreSQL và đọc SQL

```sh
docker compose -f database/compose.yaml exec db psql -U animarket -d animarket
```

Khi thấy `animarket=#`, bạn đang ở bên trong PostgreSQL, nhập SQL hoặc lệnh psql dưới đây (không nhập lệnh Docker tại dấu nhắc này):

```sql
\dt
\d users
\d listings
SELECT current_database();
SELECT id, email, display_name, created_at FROM users ORDER BY created_at DESC;
SELECT id, name, price, status FROM listings ORDER BY created_at DESC LIMIT 10;
SELECT count(*) AS so_tin FROM listings;
SELECT name, price FROM listings WHERE price <= 500000 ORDER BY price ASC;
```

- `\dt`: danh sách bảng; `\d users`: cấu trúc bảng users.
- `SELECT`: đọc; `FROM`: từ bảng; `WHERE`: điều kiện; `ORDER BY`: sắp xếp; `LIMIT`: giới hạn số dòng.
- Câu SQL kết thúc bằng `;`. Nếu dấu nhắc thành `animarket-#`, thường bạn chưa kết thúc câu lệnh. Bấm Ctrl+C để hủy câu đang nhập rồi nhập lại.
- Nếu hiện `(END)`, bấm `q` để thoát màn hình xem kết quả.
- Nhập `\q` để thoát PostgreSQL, trở lại Terminal.

Nên tạo / sửa / xóa tin bằng giao diện hoặc API để backend kiểm tra quyền và quan hệ ảnh. Các ví dụ SQL trên chỉ đọc dữ liệu.

## Xem bằng Beekeeper Studio

Tạo kết nối PostgreSQL (TCP):

| Trường | Giá trị |
| --- | --- |
| Host | 127.0.0.1 |
| Port | 5433 |
| User | animarket |
| Password | animarket_local_only |
| Database | animarket |

Đây là mật khẩu phát triển cục bộ trong Compose. Chọn kiểm tra kết nối rồi kết nối; mở bảng `users`, `listings`, `uploads`, `favorites`. Nếu có trình soạn thảo SQL, dùng các câu SELECT ở trên. Không cần nhập password_hash hoặc token_hash để đọc dữ liệu nghiệp vụ.
