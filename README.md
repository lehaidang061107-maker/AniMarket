# Bài 01 — Chạy trang khám phá AniMarket

Đây là bản web học tập chạy cục bộ. Không cần cài thêm thư viện hoặc tài khoản. Các sản phẩm, tên anime, người bán và hình vẽ đều là minh họa. Chưa có đăng nhập, đăng bán, nhắn tin hoặc giao dịch thật.

## Mở và làm việc trong VS Code

1. Mở file AniMarket.code-workspace bằng VS Code. Nếu được hỏi có tin tưởng mã trong thư mục không, bạn có thể xem các file trước rồi chọn tin tưởng để chạy dự án do mình và bạn đang xây.
2. Cột Explorer bên trái hiển thị toàn bộ file của dự án.
3. Chọn menu Terminal → New Terminal. Terminal mới mở tại thư mục AniMarket.
4. Gõ `node server.mjs`, nhấn Enter rồi mở http://127.0.0.1:5173 trong trình duyệt.
5. Bạn cũng có thể chọn Terminal → Run Task → AniMarket: Chạy web thay cho bước 3–4. Chỉ chạy một máy chủ tại một thời điểm.
6. Mở index.html để sửa nội dung, style.css để sửa giao diện, app.js để sửa dữ liệu và chức năng. Lưu Ctrl+S, quay lại trình duyệt và tải lại bằng Ctrl+R.

## 1. Chạy web

1. Mở PowerShell hoặc Terminal.
2. Nhập dòng sau rồi nhấn Enter:

```powershell
cd "D:\AniMarket"
```

3. Nhập lệnh:

```powershell
node server.mjs
```

4. Giữ cửa sổ Terminal mở. Vào trình duyệt, mở http://127.0.0.1:5173.
5. Để dừng, quay về Terminal và nhấn Ctrl+C.

Nếu cổng 5173 đang được dùng, kiểm tra trang web trước; có thể server đã chạy ở một Terminal khác.

## 2. Hiểu các file

| File | Nhiệm vụ |
| --- | --- |
| index.html | Khung trang, thanh tìm kiếm, nút danh mục, vùng danh sách |
| style.css | Màu, kiểu chữ, bố cục, giao diện điện thoại |
| app.js | Dữ liệu mẫu, lọc, sắp xếp, yêu thích, xem chi tiết |
| server.mjs | Phục vụ các file trên địa chỉ localhost |

## 3. Kiểm tra bằng thao tác thật

- Ban đầu có 12 tin đăng; mỗi danh mục có 4 tin.
- Bấm Cosplay: chỉ còn 4 tin cosplay.
- Nhập "toc gia": tìm được tóc giả dù không gõ dấu.
- Chọn giá thấp đến cao: giá tăng dần.
- Bấm trái tim trên một món; bật Chỉ xem yêu thích.
- Tải lại trang: món đã lưu vẫn còn nếu trình duyệt cho phép localStorage.
- Bấm tên hoặc ảnh: mở chi tiết; nhấn Escape hoặc nút × để đóng.
- Nhập chuỗi không có kết quả: hiện trạng thái rỗng và nút Xóa bộ lọc.
- Thu nhỏ trình duyệt: danh sách chuyển từ 4 sang 3 rồi 2 cột.

## 4. Bài sửa code đầu tiên

1. Mở thư mục dự án trong trình soạn thảo, ví dụ VS Code.
2. Mở index.html, tìm câu "Món đồ cũ." trong thẻ h1.
3. Đổi thành "Góc anime của bạn." rồi lưu bằng Ctrl+S.
4. Quay lại trình duyệt, nhấn Ctrl+R. Tiêu đề mới sẽ xuất hiện.
5. Mở app.js, tìm sản phẩm có id:12, đổi price:650000 thành price:550000.
6. Lưu, tải lại trang và kiểm tra giá. Giá dùng số nguyên VND, không thêm dấu chấm hoặc chữ đ vào dữ liệu.

## 5. Tiếp theo

Học cấu trúc HTML → bố cục CSS → dữ liệu và sự kiện JavaScript → form đăng bán → máy chủ, cơ sở dữ liệu và tài khoản. Mỗi bước sẽ làm một phần nhỏ rồi kiểm tra trực tiếp trên trình duyệt.
