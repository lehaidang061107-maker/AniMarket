# AniMarket

AniMarket là website mua bán đồ sưu tầm dành cho cộng đồng yêu anime, gồm figure, merchandise và trang phục cosplay. Phiên bản hiện tại hỗ trợ nhiều bộ anime như One Piece, Naruto Shippuden, Jujutsu Kaisen và Spy × Family, cho phép khám phá sản phẩm và trải nghiệm đăng bán ngay trên trình duyệt.

Khi cấu hình PostgreSQL, giao diện dùng API để đăng ký / đăng nhập, tải ảnh, đăng / sửa / xóa tin, đổi trạng thái và lưu yêu thích theo tài khoản. Khi chưa cấu hình database, website chạy chế độ demo cục bộ bằng `localStorage`. Xem [hướng dẫn thao tác](docs/backend.md#6-thao-tác-trên-giao-diện).

## Tính năng

- Khám phá 15 tin mẫu từ nhiều bộ anime thuộc ba danh mục: Figure, Merchandise và Cosplay.
- Tìm kiếm theo tên món đồ, nhân vật hoặc danh mục, hỗ trợ tiếng Việt không dấu.
- Lọc theo danh mục, yêu thích hoặc tin của tôi; sắp xếp theo tin mới và giá bán.
- Kết hợp khoảng giá, tình trạng, khu vực không dấu và trạng thái còn bán / đã bán; xóa toàn bộ bộ lọc bằng một nút.
- Bấm ảnh sản phẩm để mở chi tiết; bấm ảnh trong chi tiết để xem lớn. Bấm ảnh để zoom, kéo để xem từng vùng, hoặc dùng nút phóng to đến 400%. Đóng bằng Escape, nút × hoặc bấm vùng nền trống.
- Xem chi tiết sản phẩm, tình trạng, khu vực và thông tin người bán.
- Lọc theo bộ anime; đăng và sửa tin với tên anime tùy chọn.
- Đăng bán với thông tin riêng cho từng danh mục và 1–3 ảnh sản phẩm.
- Thu nhỏ và nén ảnh ngay trên thiết bị trước khi lưu.
- Sửa nội dung và ảnh tin; đánh dấu đã bán hoặc mở bán lại.
- Xóa tin của mình sau khi xác nhận; bấm số điện thoại trong chi tiết tin để liên hệ nếu có.
- Giao diện thích ứng với máy tính và điện thoại; ba thẻ danh mục có màu và biểu tượng riêng.
- Chọn Sáng / Tối / Theo máy qua biểu tượng cạnh nút yêu thích. Mặc định theo máy, tự cập nhật khi hệ điều hành đổi chế độ và nhớ lựa chọn trên trình duyệt.

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Giao diện | HTML5, CSS3 |
| Xử lý phía trình duyệt | JavaScript thuần, ES Modules |
| Lưu trữ cục bộ | Browser localStorage |
| Máy chủ phục vụ file và API | Node.js với `node:http`, `node:fs/promises` |
| Cơ sở dữ liệu backend | PostgreSQL, thư viện `pg` |
| Ảnh backend | `sharp`, ổ đĩa cục bộ hoặc adapter S3 |

Dự án không có bước build. Backend giai đoạn 2 cần cài thư viện bằng `npm ci`; giao diện tự dùng API khi backend đã cấu hình.

## Chạy dự án

Cần cài Node.js 22 trở lên và sử dụng trình duyệt hiện đại hỗ trợ JavaScript Modules, `localStorage` và phần tử `<dialog>`.

1. Tải hoặc clone mã nguồn, mở thư mục `AniMarket` trong terminal.
2. Cài thư viện và khởi động máy chủ:

   ```sh
   npm ci
   npm start
   ```

3. Truy cập [http://127.0.0.1:5173](http://127.0.0.1:5173).

Nhấn `Ctrl+C` trong terminal để dừng máy chủ. Sau khi sửa mã nguồn, lưu file và tải lại trang. Nếu cổng 5173 đang được sử dụng, dừng máy chủ cũ trước khi chạy lại.

Nếu dùng VS Code, mở thư mục dự án và chọn **Terminal → Run Task → AniMarket: Chạy web**.

## Cấu trúc dự án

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

## Giới hạn hiện tại

- Ở chế độ demo, tin và ảnh chỉ có trên trình duyệt và địa chỉ web đã dùng để đăng. Khi cấu hình PostgreSQL, tin lưu trên server; dữ liệu demo cũ không tự chuyển vào database.
- Chế độ demo lưu tối đa 20 tin mỗi trình duyệt. Mỗi tin nhận 1–3 ảnh JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh đầu vào; khả năng lưu thực tế còn phụ thuộc dung lượng `localStorage`.
- Giá bán phải là số nguyên từ 1.000 đến 100.000.000 VNĐ. Hỗ trợ nhập giá dạng `350k`, `3tr`, `3,5tr` hoặc số tiền đầy đủ; có thể chọn hoặc nhập tên anime.
- Đã có hồ sơ, xác minh email / quên mật khẩu (hộp thư thử hoặc SMTP), quản trị báo cáo, chat chữ / ảnh, tin đã xem, đề nghị giữ hàng và xác nhận giao dịch hai bên. Chưa có thu tiền trực tuyến hoặc tích hợp vận chuyển.
- Sản phẩm, giá và thông tin người bán trong danh mục mẫu phục vụ minh họa, không phải tin giao dịch thật.

## Hướng phát triển

Backend giai đoạn 2 đã có migration PostgreSQL, API tin đăng, upload ảnh, yêu thích và báo cáo với khóa truy cập thử nghiệm. Xem [hướng dẫn backend](docs/backend.md) để cấu hình và thử API. Giao diện đã kết nối API và có đăng ký / đăng nhập cơ bản; đã có hồ sơ, xác minh email / đặt lại mật khẩu, báo cáo / quản trị và chat / lịch sử giao dịch; xem [hướng dẫn chức năng mới](docs/huong-dan-mvp.md). Đã kiểm thử trên PostgreSQL độc lập tạm; kho ảnh S3 thật và môi trường triển khai còn cần nghiệm thu. Xem các giai đoạn và tiêu chí hoàn thành tại [plan.md](plan.md).

## Nguồn ảnh

Nguồn ảnh được ghi tại [frontend/assets/sources.json](frontend/assets/sources.json). Ảnh hiện dùng để tham chiếu cho bản demo cục bộ; khi triển khai công khai hoặc thương mại cần dùng ảnh của người bán hoặc ảnh đã được cấp quyền phù hợp.

## Tài liệu Word

Thư mục [docx](docx/) lưu bộ tài liệu tiếng Việt, cập nhật ngày 08/11/2026:

- [Tổng quan dự án](docx/01_Tong_quan_du_an.docx): mục tiêu, hiện trạng và cách đọc bộ tài liệu.
- [Hướng dẫn sử dụng](docx/02_Huong_dan_su_dung.docx): khám phá, lọc, đăng và quản lý tin, xử lý lỗi.
- [Tài liệu kỹ thuật](docx/03_Tai_lieu_ky_thuat.docx): cấu trúc mã, lưu trữ, quy tắc dữ liệu và cách chạy.
- [Kiểm thử và nghiệm thu](docx/04_Kiem_thu_va_nghiem_thu.docx): kết quả đã ghi nhận, cách chạy lại và checklist bổ sung.
- [Lộ trình phát triển](docx/05_Lo_trinh_phat_trien.docx): công việc đề xuất, thứ tự ưu tiên và tiêu chí hoàn thành.

Đối chiếu mã nguồn khi triển khai; cập nhật tài liệu tương ứng khi tính năng hoặc quy tắc thay đổi.

## Kiểm tra dữ liệu

Chạy `node --test tests/*.test.mjs` để kiểm tra vòng đời tin, giới hạn dữ liệu, tương thích dữ liệu cũ, lỗi lưu trữ và bộ lọc.

Kiểm tra trình duyệt: khởi động `npm start`, sau đó chạy `node tests/browser-check.cjs` trong môi trường có thư viện Playwright và Chrome. Nếu Playwright được cài ở ngoài dự án, đặt `PLAYWRIGHT_MODULE` thành đường dẫn tuyệt đối tới module đó. Có thể đặt `BROWSER_CHANNEL` để dùng kênh trình duyệt khác và `SCREENSHOT_PATH` để lưu ảnh kiểm tra. Bộ kiểm thử dùng hồ sơ trình duyệt riêng.

Bộ kiểm thử trình duyệt bao gồm tìm kiếm, lọc kết hợp, khoảng giá sai, yêu thích, chọn ảnh, đăng/sửa/đã bán/mở bán lại/xóa, tải lại trang, dữ liệu lỗi và thử đọc lại, đóng hộp thoại bằng Escape và kiểm tra tràn ngang ở chiều rộng 320/390/768/1280px.

Nghiệm thu bổ sung: chạy `node tests/stage1-check.cjs`. Chọn `BROWSER_ENGINE=firefox` hoặc `BROWSER_ENGINE=webkit` nếu đã có runtime tương ứng của Playwright; mặc định dùng Chrome. Các biến `BASE_URL`, `PLAYWRIGHT_MODULE`, `PLAYWRIGHT_BROWSERS_PATH`, `REPORT_PATH` và `SCREENSHOT_DIR` hỗ trợ máy chủ riêng, module/runtime ngoài dự án và lưu kết quả.

Kết quả ngày 08/11/2026: **13 kiểm thử dữ liệu đạt; 14 nhóm nghiệm thu bổ sung đạt trên mỗi engine Chrome, Firefox và WebKit**. Luồng chính trên Chrome cũng đạt. Xem [báo cáo nghiệm thu](tests/acceptance-stage1.md) và [bằng chứng JSON](tests/reports/stage1-2026-11-08.json). Chưa kiểm tra Safari hoặc điện thoại thật và chưa đánh giá trợ năng toàn diện.

Khi chỉnh sửa `backend/server.mjs`, cần khởi động lại máy chủ để các module mới được phục vụ.

## Dùng bộ lọc chi tiết

- Có thể để trống một hoặc cả hai đầu khoảng giá; hai đầu được tính bao gồm. Giá lọc nhận số tiền từ 0 đến 100.000.000 VNĐ, hỗ trợ `350k`, `3tr`, `3,5tr`.
- Khu vực tìm theo một phần nội dung và hỗ trợ không dấu, ví dụ `ha noi` hoặc `da nang`.
- Trạng thái mặc định là tất cả tin. Chọn **Còn bán** để ẩn tin đã bán; **Đã bán** để xem các tin đã kết thúc.
- Các điều kiện kết hợp đồng thời với từ khóa, danh mục, yêu thích và tin của tôi. **Xóa bộ lọc** đưa tất cả điều kiện và sắp xếp về mặc định.

Kiểm tra chế độ giao diện và thẻ danh mục: `node tests/theme-check.cjs` (dùng cùng `PLAYWRIGHT_MODULE`, `BROWSER_CHANNEL`; đặt `BASE_URL` nếu chạy server ở cổng khác).

## Backend giai đoạn 2

- Cấu hình mẫu: `.env.example`; PostgreSQL phát triển: `database/compose.yaml`.
- Hướng dẫn cài đặt, tạo tài khoản thử, API và giới hạn: [docs/backend.md](docs/backend.md).
- Kiểm thử cả frontend logic và backend: `npm test` (cần `npm ci` trước).
- 32 kiểm thử đạt trên cả PostgreSQL nhúng PGlite và PostgreSQL độc lập qua driver `pg`; CLI và khởi động lại server cũng đạt. Xem [nghiệm thu giai đoạn 2](tests/acceptance-stage2.md). Bucket S3 thật chưa được kiểm chứng.
- Bộ tài liệu Word hiện mô tả bản demo giai đoạn 1; dùng hướng dẫn backend này cho phần giai đoạn 2.

## Kết nối giao diện với PostgreSQL

Dùng `docker compose -f database/compose.yaml up -d db`, `npm run db:migrate`, rồi `npm start`. PostgreSQL Docker của dự án dùng cổng máy Mac **5433** để tránh trùng dịch vụ trên 5432. Nếu server đang chạy, dừng bằng Ctrl+C rồi chạy lại sau khi cập nhật mã.

Mở trang chủ, chọn **Đăng nhập → Chưa có tài khoản? Đăng ký**. Nhập tên, email và mật khẩu từ 12 đến 128 ký tự. Sau đó bấm **Đăng bán**, thêm ảnh và nhập thông tin; xem / sửa / đổi trạng thái / xóa tại **Tin của tôi**. Yêu thích được lưu theo tài khoản. Tài khoản CLI cũ chưa có mật khẩu; tạo tài khoản web bằng email khác, không chiếm hoặc đổi tài khoản cũ.

Kiểm thử luồng giao diện với DB tạm riêng: `node tests/backend-browser-check.mjs` (cần Playwright; hỗ trợ `PLAYWRIGHT_MODULE`, `BROWSER_CHANNEL`, `SCREENSHOT_PATH`).

## Rà soát và sửa lỗi

Đợt rà soát ngày 08/11/2026 sửa quyền đọc số điện thoại của chủ tin đã bán, cập nhật danh sách sau khi đổi trạng thái, phục hồi tài khoản / yêu thích khi lỗi mạng, gom xử lý request và tách giới hạn tải ảnh khỏi API. Có 34 kiểm thử tự động và kiểm tra luồng Chrome với DB tạm riêng. Chi tiết tại [báo cáo rà soát](docs/ra-soat-code.md).

## Chức năng MVP và đặt hàng

Cập nhật 09/11/2026: hồ sơ người bán, link riêng cho tin / người bán, báo cáo và quản trị, chat chữ / ảnh, tin đã xem, đề nghị giữ hàng, xác nhận hai bên và đánh giá theo vai trò. Giỏ hàng và tạo đơn mới được bỏ; đơn cũ được giữ riêng. Xem [chat và giao dịch](docs/chat-va-giao-dich.md). Xác minh email / đặt lại mật khẩu có hộp thư thử cục bộ và adapter SMTP. Chạy `npm run db:migrate` rồi khởi động lại server. Xem [hướng dẫn MVP](docs/huong-dan-mvp.md) để thử bằng hai tài khoản, cấp quyền quản trị và mở thư thử.

Đơn hàng chưa thu tiền trực tuyến; tổng tiền chưa gồm vận chuyển. Tin mẫu không được mua. Kiểm thử API / dữ liệu: `npm test`. Kiểm tra luồng ba vai trò trên Chrome: `node tests/marketplace-browser-check.mjs` với Playwright được cài hoặc trỏ qua `PLAYWRIGHT_MODULE`.
