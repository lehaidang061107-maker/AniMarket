# AniMarket

Website mua bán figure, merchandise và cosplay. Giao diện dùng HTML/CSS/JavaScript thuần; backend Node.js kết nối PostgreSQL, không có bước build.

## Bắt đầu

- **Cài lần đầu:** [Cài đặt và chạy](docs/huong-dan/cai-dat.md), gồm tạo PostgreSQL thủ công trong Docker Desktop.
- **Dùng website:** [Tài khoản, tin đăng và quản trị](docs/huong-dan/su-dung.md), [chat và giao dịch](docs/huong-dan/chat-va-giao-dich.md).
- **Đọc toàn bộ tài liệu:** [Mục lục docs](docs/README.md).

Sau khi đã cài đặt, bật container database trong Docker Desktop rồi chạy:

```powershell
cd D:\AniMarket
npm start
```

Mở http://127.0.0.1:5173. Dừng web bằng **Ctrl+C**; dừng database bằng **Stop** trong Docker Desktop.

## Hai chế độ hoạt động

| Chế độ | Điều kiện | Dữ liệu và tính năng |
| --- | --- | --- |
| Demo | Chưa đặt `DATABASE_URL` | 15 tin minh họa; tin tự đăng và yêu thích lưu trong trình duyệt; không có đăng nhập |
| Backend | Có `.env`, PostgreSQL và đủ migration | Tài khoản, tin và ảnh trên server; chat, giao dịch, đánh giá và quản trị |

Dữ liệu demo không tự chuyển vào database. Database mới chưa có tin mẫu. Website chưa tích hợp thanh toán trực tuyến hoặc vận chuyển.

## Thư mục mã nguồn

| Thư mục | Nội dung |
| --- | --- |
| `frontend/` | Trang web, CSS, gọi API và các module giao diện |
| `backend/` | Server HTTP, API, tài khoản, ảnh, chat và giao dịch |
| `shared/` | Danh mục demo, giá, bộ lọc và quy tắc dữ liệu dùng chung |
| `database/` | Docker Compose và migration SQL |
| `tests/` | Kiểm thử và bằng chứng chạy thử |
| `docs/` | Hướng dẫn, kỹ thuật, kế hoạch và báo cáo |
| `docx/` | Tài liệu Word của bản demo cũ; có thể chưa phản ánh tính năng mới |

Chạy `npm test` để kiểm tra tự động. Xem [hướng dẫn kiểm thử](docs/ky-thuat/kiem-thu.md) để chạy các bộ trình duyệt.

Nguồn ảnh demo: [sources.json](frontend/assets/sources.json). Khi phát hành, dùng ảnh của người bán hoặc ảnh được cấp quyền phù hợp.
