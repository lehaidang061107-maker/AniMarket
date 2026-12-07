# Nghiệm thu giai đoạn 1 AniMarket

Ngày kiểm chứng: **08/11/2026**, trên macOS. Phạm vi: bản cục bộ, dữ liệu trong localStorage; chưa có backend hoặc tài khoản.

## Kết luận

**Đạt nghiệm thu tự động cho bản cục bộ.** Không còn lỗi thất bại trong các bộ kiểm tra đã chạy. Có thể bắt đầu thiết kế backend; xác nhận trên Safari, điện thoại thật và đánh giá trợ năng toàn diện vẫn còn trước phát hành.

| Bộ kiểm tra | Môi trường | Kết quả |
| --- | --- | --- |
| `node --test tests/*.test.mjs` | Node.js | 13/13 đạt |
| `tests/browser-check.cjs` | Chrome | Luồng chính, ảnh phóng to và 4 kích thước đạt |
| `tests/stage1-check.cjs` | Chrome 156.0.8078.80 | 14/14 nhóm đạt |
| `tests/stage1-check.cjs` | Firefox 153.0 của Playwright | 14/14 nhóm đạt |
| `tests/stage1-check.cjs` | WebKit 26.5 của Playwright | 14/14 nhóm đạt |

Không có lỗi JavaScript ngoài dự kiến trong các lượt kiểm tra thành công. Bằng chứng có phiên bản, thời gian và kết quả từng nhóm tại [reports/stage1-2026-11-08.json](../../tests/reports/stage1-2026-11-08.json).

## Phạm vi đã kiểm tra

- 15 tin mẫu, bộ đếm 7/4/4 theo danh mục; ảnh được máy chủ phục vụ; đường dẫn tài liệu, cấu hình bị từ chối.
- Đăng, sửa, tải lại và đổi danh mục ở Figure, Merchandise, Cosplay; trường bắt buộc, giá sai, mô tả ngắn và điện thoại sai bị chặn.
- Thiếu ảnh; JPG/PNG/WebP được đổi JPEG; ảnh hỏng, sai loại, vượt 5 MB, vượt 40 megapixel, ảnh thứ tư bị từ chối; thay/xóa ảnh giữ đúng sau tải lại.
- Lưu trữ bị chặn, dữ liệu yêu thích hỏng, ghi yêu thích thất bại, thử đọc lại và giới hạn 20 tin. Làm đầy quota localStorage thực trên từng engine; đăng thất bại giữ nội dung và ảnh của bản nháp, thử lại được sau khi giải phóng dung lượng kiểm thử.
- Hai tab: sửa nội dung cập nhật cả ảnh phóng to, yêu thích, đã bán; xóa ở tab A đóng hộp chi tiết và ảnh ở tab B.
- Nội dung dài và chuỗi giống HTML được hiển thị dưới dạng văn bản, không tràn ngang ở 320/390/768/1280px.
- Bàn phím: mở form bằng Enter, di chuyển Tab trong hộp thoại, mở ảnh bằng Enter, zoom bằng dấu cộng, Escape đóng từng lớp và trả focus.
- Bộ luồng chính kiểm tra thêm tìm kiếm, lọc anime, giá viết tắt, khoảng giá sai, yêu thích sau tải lại, đã bán/mở bán lại, hủy/xác nhận xóa và dữ liệu tin hỏng.

## Lỗi đã sửa

1. Ảnh phóng to giữ bản tin cũ khi tab khác sửa hoặc xóa: cập nhật nội dung, giới hạn chỉ số ảnh; đóng ảnh nếu tin không còn.
2. Tab có thể rời hộp thoại, đặc biệt với thứ tự focus mặc định của WebKit: điều hướng vòng qua các điều khiển đang hiển thị và bật; trả focus khi đóng.
3. Tên người bán dài làm tràn hộp chi tiết: cho phép co cột và xuống dòng; giữ kích thước ảnh đại diện.
4. Xóa ảnh trong form mất vị trí bàn phím: chuyển focus sang nút ảnh kế tiếp hoặc ô thêm ảnh.

## Chạy lại

Chạy ứng dụng bằng `node server.mjs`. Nếu cổng khác 5173, đặt `PORT` cho máy chủ và `BASE_URL` tương ứng cho kiểm thử. Khởi động lại máy chủ sau khi sửa danh sách file được phục vụ trong `server.mjs`.

```sh
node --test tests/*.test.mjs
node tests/browser-check.cjs
node tests/stage1-check.cjs
BROWSER_ENGINE=firefox node tests/stage1-check.cjs
BROWSER_ENGINE=webkit node tests/stage1-check.cjs
```

Cần Playwright và các trình duyệt tương ứng. `PLAYWRIGHT_MODULE` cho phép trỏ tới module ngoài dự án, `PLAYWRIGHT_BROWSERS_PATH` tới runtime Firefox/WebKit. Chrome dùng `BROWSER_CHANNEL=chrome` mặc định. `REPORT_PATH` lưu báo cáo JSON, `SCREENSHOT_DIR` tùy chọn lưu ảnh kiểm tra nội dung dài. Các context đều tách biệt với dữ liệu cá nhân.

Lượt kiểm chứng này dùng máy chủ riêng ở cổng 5187 và runtime trình duyệt trong thư mục tạm. Các runtime này không được đưa vào kho mã. Ảnh chụp màn hình và file tạm phục vụ QA không phải dữ liệu của người dùng.

## Giới hạn và kiểm tra trước phát hành

- Chưa thử ứng dụng Safari, iPhone/Android thật, camera/thư viện ảnh trên điện thoại, bàn phím ảo hoặc cảm ứng thực tế. WebKit là engine kiểm thử, không được coi là bằng chứng Safari thật.
- Chưa kiểm toán trợ năng bằng trình đọc màn hình. Kiểm tra Tab/Enter/Escape chỉ là một phần.
- Quota, chính sách lưu trữ và chế độ riêng tư khác nhau theo trình duyệt/thiết bị. Giới hạn 20 tin không bảo đảm đủ dung lượng cho 20 tin có nhiều ảnh lớn.
- Nghiệm thu cục bộ không xác nhận bảo mật nhiều người dùng, khả năng vận hành trực tuyến hoặc quyền sử dụng ảnh khi phát hành.
