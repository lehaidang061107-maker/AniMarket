# Công nghệ và cấu hình

## Thành phần

| Thành phần | Công nghệ / nơi xử lý |
| --- | --- |
| Giao diện | HTML, CSS, JavaScript ES Modules; không framework, không build |
| Web và API | Node.js 22+, `node:http`; `backend/server.mjs` |
| Database | PostgreSQL qua `pg`; migration 001–004 trong `database/migrations/` |
| Môi trường phát triển | Docker Compose chạy web và PostgreSQL 16; external volume `animarket_data` |
| Ảnh | `sharp` kiểm tra, thu nhỏ và mã hóa lại; lưu local hoặc S3 qua `@aws-sdk/client-s3` |
| Email | Outbox cục bộ hoặc SMTP qua `nodemailer` |
| Demo | `localStorage`; không có quyền sở hữu theo tài khoản |
| Kiểm thử | `node:test`, PGlite; script trình duyệt dùng Playwright cài riêng |

Frontend gọi API cùng origin bằng cookie phiên. Backend kiểm tra quyền trên máy chủ. PGlite dùng cho kiểm thử, không phải database của website đang chạy.

## Biến môi trường

Nguồn cấu hình mẫu: [`.env.example`](../../.env.example). Không đưa `.env`, mật khẩu hay token lên Git.

| Biến | Cấu hình phát triển | Vai trò |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL ở `127.0.0.1:5433/animarket` | Không đặt thì chạy demo |
| `PORT`, `HOST` | `5173`, `127.0.0.1` | Địa chỉ web |
| `APP_ORIGIN` | `http://127.0.0.1:5173` | Kiểm tra Origin của yêu cầu ghi |
| `STORAGE_DRIVER` | `local` hoặc `s3` | Nơi lưu ảnh |
| `UPLOAD_DIR` | `.data/uploads` | Ảnh local |
| `MAIL_DRIVER` | `outbox` hoặc `smtp` | Cách gửi email |
| `MAIL_OUTBOX_DIR` | `.data/mail` | Thư thử dạng JSON, không gửi Internet |
| `SEED_DEMO` | `false` | Cho phép seed DB phát triển trống khi chủ động đặt `true` |

S3 dùng `S3_BUCKET`, `S3_REGION`, tùy chọn endpoint và credentials chuẩn AWS. SMTP dùng các biến trong file mẫu. Kho ảnh thật và nhà cung cấp email thật cần nghiệm thu trước phát hành.

## Lệnh npm

| Lệnh | Tác dụng |
| --- | --- |
| `npm ci` | Cài đúng dependencies trong lockfile |
| `npm start` | Chạy web và API trực tiếp trên máy, ngoài Docker |
| `npm run docker:up` / `npm run docker:down` | Build/bật hoặc dừng cả web và DB; giữ dữ liệu |
| `npm run docker:ps` / `npm run docker:logs` | Xem trạng thái / theo dõi log Docker |
| `npm run db:up` / `npm run db:down` | Bật/tắt database do Compose quản lý; không áp dụng cho container tạo thủ công |
| `npm run db:migrate` | Tạo/cập nhật bảng; chạy lại không xóa dữ liệu |
| `npm run db:admin -- EMAIL` | Cấp quyền admin cho tài khoản đã đăng ký |
| `npm run db:user -- EMAIL TEN` | Tạo tài khoản/token thử API; không thay thế đăng ký có mật khẩu trên web |
| `npm run db:seed` | Nạp tin minh họa khi được bật và DB chưa có tin |
| `npm test` | Chạy kiểm thử tự động |

## Dữ liệu cần giữ

- PostgreSQL: tài khoản, phiên, tin, liên kết ảnh, yêu thích, báo cáo, chat và giao dịch.
- `.data/uploads`: file ảnh khi dùng local; cần sao lưu cùng database.
- `.data/mail`: thư phát triển có link xác minh/khôi phục riêng tư.
- `frontend/assets`: ảnh demo; nguồn ảnh trong `sources.json`.

Chi tiết API và ràng buộc: [Backend](backend.md). Cách đọc database và sao lưu: [Thực hành](thuc-hanh.md).
