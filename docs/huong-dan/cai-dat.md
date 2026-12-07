# Cài đặt và chạy

Các lệnh dưới đây dùng PowerShell tại `D:\AniMarket`. Cần Node.js 22 trở lên. PostgreSQL có thể chạy bằng Docker hoặc được cài riêng; Docker trong dự án chỉ phục vụ database, website chạy bằng Node.js.

## 1. Cài thư viện

```powershell
cd D:\AniMarket
npm ci
```

Chỉ cần cài lại khi mới tải dự án hoặc dependencies thay đổi. Dừng server trước khi chạy `npm ci` để tránh Windows khóa file `sharp`.

## 2. Tạo PostgreSQL thủ công trong Docker Desktop

Nếu đã tạo container `animarket-postgres` thì chỉ cần bật nó, không tạo lại.

1. Mở Docker Desktop, chờ **Engine running**.
2. Trong **Images**, tải `postgres:16-alpine`, chọn **Run → Optional settings**. Đây là phiên bản đang dùng trên máy phát triển này.
3. Tạo thư mục `D:\AniMarket\.data\postgres`, điền cấu hình:

| Mục | Giá trị |
| --- | --- |
| Container name | `animarket-postgres` |
| Host port → container port | `5433` → `5432` |
| Volumes: Host path | `D:\AniMarket\.data\postgres` |
| Volumes: Container path | `/var/lib/postgresql/data` |
| Environment: `POSTGRES_USER` | `animarket` |
| Environment: `POSTGRES_PASSWORD` | `animarket_local_only` |
| Environment: `POSTGRES_DB` | `animarket` |

4. Nhấn **Run**, mở **Logs**, chờ `database system is ready to accept connections`.

Host path là thư mục Windows, không nhập tên volume vào ô này. Dữ liệu được lưu trong thư mục đã gắn. Không xóa thư mục khi muốn giữ database. Mật khẩu mẫu chỉ dành cho phát triển cục bộ; thay bằng mật khẩu riêng nếu dùng ngoài môi trường này.

### Cách khác: Docker Compose

Chỉ chọn một cách chạy database trên cổng 5433. Nếu đang dùng container thủ công ở trên, không chạy thêm Compose.

```powershell
npm run db:up
docker compose -f database/compose.yaml ps
```

Chờ trạng thái **healthy**. Compose dùng `postgres:17-alpine`, nhóm `animarket`, container `animarket-db-1` và named volume `animarket_postgres_data`. Đây là database riêng với container thủ công; không gắn dữ liệu PostgreSQL 16 trực tiếp sang 17.

Nếu cài PostgreSQL trực tiếp trên Windows hoặc dùng dịch vụ có sẵn, tạo user/database riêng rồi dùng chuỗi kết nối tương ứng ở bước 3.

## 3. Cấu hình kết nối

Nếu chưa có `.env`, chạy:

```powershell
Copy-Item .env.example .env
```

Kiểm tra các giá trị:

```dotenv
DATABASE_URL=postgresql://animarket:animarket_local_only@127.0.0.1:5433/animarket
PORT=5173
HOST=127.0.0.1
APP_ORIGIN=http://127.0.0.1:5173
STORAGE_DRIVER=local
MAIL_DRIVER=outbox
```

User, mật khẩu, cổng và tên database phải khớp lúc tạo PostgreSQL. `.env` đã được loại khỏi Git. Xem [các biến cấu hình](../ky-thuat/cong-nghe.md).

## 4. Tạo bảng và chạy web

```powershell
npm run db:migrate
npm start
```

Terminal cần hiện **Backend: PostgreSQL**. Mở http://127.0.0.1:5173/api/health; kết quả đúng là `{"status":"ok"}`. Sau đó mở http://127.0.0.1:5173 → **Đăng nhập → Chưa có tài khoản? Đăng ký**. Database mới chưa có tin; đăng ký và đăng tin để thử.

Không dùng Live Server cổng 5500 để chạy backend. Sau khi thay `.env` hoặc code backend, dừng và khởi động lại server; tải lại trang Chrome bằng **Ctrl+Shift+R**.

## Mỗi lần làm việc

| Việc | Container tạo thủ công | Docker Compose |
| --- | --- | --- |
| Bật database | Docker Desktop → Start `animarket-postgres` | `npm run db:up` |
| Chạy web | `npm start` | `npm start` |
| Dừng web | Ctrl+C trong terminal | Ctrl+C trong terminal |
| Dừng database | Docker Desktop → Stop | `npm run db:down` |

Dừng database không xóa dữ liệu. Khi code có migration mới, chạy `npm run db:migrate` trước khi khởi động web. Không dùng `down --volumes` nếu muốn giữ dữ liệu của Compose.

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| Không thấy nút đăng nhập | Kiểm tra health; `BACKEND_NOT_CONFIGURED` nghĩa là server chưa đọc cấu hình. Kiểm tra `.env`, chạy lại `npm start`, tải lại Chrome |
| `ECONNREFUSED` cổng 5433 | Bật PostgreSQL và kiểm tra port mapping |
| `password authentication failed` | Đối chiếu mật khẩu với database đã tạo; sửa `.env` không đổi mật khẩu trong database |
| `relation ... does not exist` | Chạy `npm run db:migrate` |
| `EADDRINUSE` cổng 5173 | Dừng server cũ bằng Ctrl+C trước khi chạy lại |
| Docker báo cổng 5433 đã dùng | Kiểm tra có đang chạy cả container thủ công và Compose không |
| `EPERM` tại file `sharp` | Dừng server rồi chạy lại `npm ci` |
| `Class extends value undefined` khi chạy npm | npm có thể hỏng thư viện nội bộ; sửa/cài lại npm hoặc Node.js rồi chạy `npm ci` |

Để thử demo không có database, bỏ cấu hình `DATABASE_URL` rồi khởi động lại server. Demo lưu dữ liệu trong trình duyệt và ẩn đăng nhập.
