# Kiểm thử

Chạy các lệnh từ thư mục gốc dự án. Đây là hướng dẫn chạy lại; lần biên tập tài liệu không chạy các bộ kiểm thử ứng dụng.

## Kiểm thử tự động

```powershell
npm test
```

Cần cài dependencies bằng `npm ci`. Bộ mặc định dùng PGlite và dữ liệu tạm, không cần Docker. Một số bài cần mở HTTP loopback.

Để thử driver PostgreSQL thật, đặt `TEST_DATABASE_URL` trỏ tới database kiểm thử riêng trước khi chạy. Các bộ hỗ trợ biến này tạo schema tạm rồi dọn khi kết thúc; không dùng database production.

## Kiểm thử trình duyệt

Playwright không nằm trong dependencies mặc định. Cần cài module/runtime riêng; có thể đặt `PLAYWRIGHT_MODULE` trỏ tới module đó. Các bộ hỗ trợ Chrome qua `BROWSER_CHANNEL`; xem từng script để biết các tùy chọn cụ thể.

| Lệnh | Phạm vi |
| --- | --- |
| `node tests/browser-check.cjs` | Luồng demo và dữ liệu localStorage |
| `node tests/stage1-check.cjs` | Nghiệm thu demo, lưu trữ, bàn phím và nhiều kích thước |
| `node tests/theme-check.cjs` | Sáng/tối/theo máy và bố cục |
| `node tests/backend-browser-check.mjs` | Tài khoản, tin, ảnh, yêu thích và lỗi mạng |
| `node tests/marketplace-browser-check.mjs` | Hồ sơ, quản trị và các luồng marketplace |
| `node tests/social-browser-check.mjs` | Chat, giao dịch và quản trị báo cáo |

Các bộ demo/theme cần server demo đang chạy; backend/social có thiết lập database tạm riêng theo script. Không mặc định chạy mọi script lên database đang sử dụng. `BASE_URL`, nơi lưu ảnh/báo cáo và engine khác phụ thuộc từng bộ.

## Bằng chứng và giới hạn

Báo cáo cũ được giữ tại [docs/bao-cao](../bao-cao/); JSON và ảnh bằng chứng vẫn ở `tests/`. Các con số trong báo cáo chỉ áp dụng cho ngày, mã và môi trường đã ghi nhận. Cần nghiệm thu lại môi trường triển khai, S3/SMTP thật, sao lưu/phục hồi và thiết bị thực.
