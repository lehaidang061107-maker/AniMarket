# Tech stack AniMarket

## Tổng quan

| Lớp | Công nghệ | Ghi chú |
| --- | --- | --- |
| Giao diện | HTML5, CSS3, JavaScript thuần (ES Modules) | Không có framework, không có bước build |
| Lưu trữ phía trình duyệt | `localStorage` | Chế độ demo khi chưa cấu hình database |
| Máy chủ web + API | Node.js 22+ (`node:http`, `node:fs/promises`) | `backend/server.mjs`, mã API trong `backend/` |
| Cơ sở dữ liệu | PostgreSQL 17 (`postgres:17-alpine`) | Kết nối bằng thư viện `pg` |
| Container | Docker Desktop + Docker Compose | Chỉ chạy PostgreSQL, khai báo trong `database/compose.yaml` |
| Xử lý ảnh | `sharp` | Thu nhỏ, nén ảnh tải lên |
| Lưu ảnh | Ổ đĩa cục bộ (`.data/uploads`) hoặc S3 (`@aws-sdk/client-s3`) | Chọn bằng `STORAGE_DRIVER` |
| Email | Hộp thư thử (`.data/mail`) hoặc SMTP (`nodemailer`) | Chọn bằng `MAIL_DRIVER` |
| Kiểm thử | `node:test`, PGlite (`@electric-sql/pglite`), Playwright | PGlite là PostgreSQL nhúng cho test, không cần Docker |
| Xem dữ liệu | Beekeeper Studio, `psql` | Không bắt buộc để web chạy |
| Chia sẻ tạm | Cloudflare Quick Tunnel (`cloudflared`) | Tạo link HTTPS `.trycloudflare.com` |

## Thư viện npm

| Gói | Vai trò |
| --- | --- |
| `pg` | Driver PostgreSQL, pool kết nối |
| `sharp` | Đọc, thu nhỏ, nén ảnh |
| `@aws-sdk/client-s3` | Lưu ảnh vào bucket S3 khi triển khai |
| `nodemailer` | Gửi email xác minh / đặt lại mật khẩu qua SMTP |
| `@electric-sql/pglite` (dev) | PostgreSQL nhúng dùng trong kiểm thử |

## Cấu trúc chính

```text
AniMarket/
├── frontend/                # FE — giao diện chạy trên trình duyệt
│   ├── index.html           # Cấu trúc trang và form đăng bán
│   ├── style.css            # Giao diện và bố cục responsive
│   ├── app.js               # Tìm kiếm, lọc, yêu thích, chi tiết và đăng tin
│   ├── *-ui.mjs             # Module giao diện: chat, giao dịch, đơn hàng
│   ├── api-client.mjs       # Gọi API, tải ảnh và xử lý lỗi HTTP
│   └── assets/              # Ảnh sản phẩm và sources.json ghi nguồn ảnh
├── shared/                  # Dùng chung cho cả FE và BE
│   ├── price.mjs            # Đọc và hiển thị giá dạng k / tr
│   ├── catalog.mjs          # Dữ liệu sản phẩm mẫu
│   ├── listing-store.mjs    # Kiểm tra dữ liệu và lưu/xóa tin cục bộ
│   └── market-filters.mjs   # Quy tắc tìm kiếm, lọc và sắp xếp
├── backend/                 # BE — Node.js
│   ├── server.mjs           # Máy chủ web + API, cổng 5173
│   ├── api.mjs, *-routes.mjs# Định tuyến API
│   ├── auth, chat, trades…  # Nghiệp vụ: tài khoản, chat, giao dịch, lưu ảnh
│   ├── database.mjs         # Kết nối PostgreSQL và chạy migration
│   ├── cli.mjs              # Lệnh migrate / user / admin / seed
│   └── scripts/             # Script tạo dữ liệu kiểm thử
├── database/                # DB — PostgreSQL
│   ├── compose.yaml         # Docker Compose chạy PostgreSQL 17
│   └── migrations/*.sql     # Cấu trúc bảng
├── tests/                   # Kiểm thử tự động và trình duyệt
├── docs/, docx/             # Tài liệu
└── .env.example             # Mẫu biến môi trường
```

## Biến môi trường

Sao chép `.env.example` thành `.env`. Các biến chính:

| Biến | Mặc định phát triển | Ý nghĩa |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://animarket:animarket_local_only@127.0.0.1:5433/animarket` | Chuỗi kết nối PostgreSQL. Bỏ trống thì web chạy chế độ demo |
| `PORT` / `HOST` | `5173` / `127.0.0.1` | Địa chỉ máy chủ web |
| `APP_ORIGIN` | `http://127.0.0.1:5173` | Origin được phép gọi API; đổi khi chia sẻ qua Cloudflare |
| `STORAGE_DRIVER` | `local` | `local` hoặc `s3` |
| `UPLOAD_DIR` | `.data/uploads` | Thư mục ảnh khi dùng `local` |
| `MAIL_DRIVER` | `outbox` | `outbox` (lưu file) hoặc `smtp` |
| `SEED_DEMO` | `false` | Đặt `true` chỉ khi muốn nạp tin mẫu vào DB trống |

## Lệnh npm

| Lệnh | Tác dụng |
| --- | --- |
| `npm ci` | Cài thư viện |
| `npm start` | Chạy web + API |
| `npm run db:up` / `npm run db:down` | Bật / tắt PostgreSQL trong Docker |
| `npm run db:migrate` | Tạo / cập nhật bảng PostgreSQL |
| `npm run db:admin -- EMAIL` | Cấp quyền quản trị cho tài khoản đã đăng ký |
| `npm run db:user -- EMAIL TÊN` | Tạo tài khoản và token API thử |
| `npm run db:seed` | Nạp tin mẫu (cần `SEED_DEMO=true`, DB chưa có tin) |
| `npm test` | Chạy kiểm thử tự động |

Hướng dẫn cài đặt database và Docker: [GHI-CHU.md](GHI-CHU.md).
