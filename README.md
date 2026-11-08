# AniMarket

AniMarket là website mua bán đồ sưu tầm dành cho cộng đồng yêu anime, gồm figure, merchandise và trang phục cosplay. Phiên bản hiện tại tập trung vào One Piece, cho phép khám phá sản phẩm và trải nghiệm đăng bán ngay trên trình duyệt.

Dự án đang ở giai đoạn prototype chạy cục bộ. Tin đăng và mục yêu thích được lưu bằng `localStorage`, chưa có tài khoản hoặc cơ sở dữ liệu dùng chung.

## Tính năng

- Khám phá 12 tin mẫu One Piece thuộc ba danh mục: Figure, Merchandise và Cosplay.
- Tìm kiếm theo tên món đồ, nhân vật hoặc danh mục, hỗ trợ tiếng Việt không dấu.
- Lọc theo danh mục, yêu thích hoặc tin của tôi; sắp xếp theo tin mới và giá bán.
- Xem chi tiết sản phẩm, ảnh, tình trạng, khu vực và thông tin người bán.
- Đăng bán với thông tin riêng cho từng danh mục và 1–3 ảnh sản phẩm.
- Thu nhỏ và nén ảnh ngay trên thiết bị trước khi lưu.
- Xóa tin của mình sau khi xác nhận; bấm số điện thoại trong chi tiết tin để liên hệ nếu có.
- Giao diện thích ứng với máy tính và điện thoại.

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Giao diện | HTML5, CSS3 |
| Xử lý phía trình duyệt | JavaScript thuần, ES Modules |
| Lưu trữ cục bộ | Browser localStorage |
| Máy chủ phục vụ file | Node.js với các module tích hợp `node:http`, `node:fs/promises` |

Dự án không cần cài thư viện bên ngoài và không có bước build.

## Chạy dự án

Cần cài Node.js và sử dụng trình duyệt hiện đại hỗ trợ JavaScript Modules, `localStorage` và phần tử `<dialog>`.

1. Tải hoặc clone mã nguồn, mở thư mục `AniMarket` trong terminal.
2. Khởi động máy chủ:

   ```sh
   node server.mjs
   ```

3. Truy cập [http://127.0.0.1:5173](http://127.0.0.1:5173).

Nhấn `Ctrl+C` trong terminal để dừng máy chủ. Sau khi sửa mã nguồn, lưu file và tải lại trang. Nếu cổng 5173 đang được sử dụng, dừng máy chủ cũ trước khi chạy lại.

Nếu dùng VS Code, có thể mở `AniMarket.code-workspace` và chọn **Terminal → Run Task → AniMarket: Chạy web**.

## Cấu trúc dự án

```text
AniMarket/
├── assets/                  # Ảnh sản phẩm và sources.json ghi nguồn ảnh
├── .vscode/tasks.json       # Tác vụ chạy web trong VS Code
├── AniMarket.code-workspace
├── index.html               # Cấu trúc trang và form đăng bán
├── style.css                # Giao diện và bố cục responsive
├── app.js                   # Tìm kiếm, lọc, yêu thích, chi tiết và đăng tin
├── catalog.mjs              # Dữ liệu sản phẩm mẫu
├── listing-store.mjs        # Kiểm tra dữ liệu và lưu/xóa tin cục bộ
├── server.mjs               # Máy chủ phục vụ file trên localhost
├── README.md                # Giới thiệu và hướng dẫn chạy
├── plan.md                  # Phạm vi và lộ trình phát triển
└── BAI-02.md                # Bài thực hành đăng tin và xử lý ảnh
```

## Giới hạn hiện tại

- Tin và ảnh chỉ có trên trình duyệt và địa chỉ web đã dùng để đăng; chưa chia sẻ được cho người khác. Đổi giữa `localhost` và `127.0.0.1`, đổi cổng hoặc xóa dữ liệu trình duyệt sẽ làm thay đổi dữ liệu nhìn thấy.
- Mỗi trình duyệt lưu tối đa 20 tin. Mỗi tin nhận 1–3 ảnh JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh đầu vào; khả năng lưu thực tế còn phụ thuộc dung lượng `localStorage`.
- Giá bán phải là số nguyên từ 1.000 đến 100.000.000 VNĐ. Form hiện chỉ hỗ trợ anime One Piece.
- Chưa có đăng nhập, sửa tin, nhắn tin, đặt hàng, thanh toán hoặc vận chuyển.
- Sản phẩm, giá và thông tin người bán trong danh mục mẫu phục vụ minh họa, không phải tin giao dịch thật.

## Hướng phát triển

Hoàn thiện quản lý tin đăng, bổ sung tài khoản, API và cơ sở dữ liệu để người dùng chia sẻ tin trên cùng hệ thống. Xem các giai đoạn và tiêu chí hoàn thành tại [plan.md](plan.md).

## Nguồn ảnh

Nguồn ảnh được ghi tại [assets/sources.json](assets/sources.json). Ảnh hiện dùng để tham chiếu cho bản demo cục bộ; khi triển khai công khai hoặc thương mại cần dùng ảnh của người bán hoặc ảnh đã được cấp quyền phù hợp.
