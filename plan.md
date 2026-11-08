# Kế hoạch phát triển AniMarket

## 1. Tổng quan

AniMarket hướng đến một website mua bán đồ sưu tầm anime, giúp người dùng tìm món còn thiếu và đăng bán những món không còn sử dụng. Ba nhóm sản phẩm chính là figure, merchandise và cosplay.

Phiên bản đầu tập trung vào One Piece để giới hạn phạm vi và hoàn thiện luồng sử dụng trước khi mở rộng sang các bộ anime khác.

## 2. Mục tiêu và người dùng

- **Người mua:** tìm kiếm, lọc sản phẩm, xem tình trạng và liên hệ người bán.
- **Người bán:** đăng ảnh, mô tả sản phẩm, quản lý tin và cập nhật tình trạng bán.
- **Người sưu tầm, cosplayer:** tìm sản phẩm theo nhân vật, danh mục, kích cỡ và phụ kiện phù hợp.

Mục tiêu gần nhất là hoàn thiện bản demo cục bộ. Mốc tiếp theo là MVP trực tuyến: người dùng có tài khoản, tin được lưu trên máy chủ và người khác có thể xem, tìm kiếm, liên hệ.

## 3. Hiện trạng

Các hạng mục dưới đây được đối chiếu với mã nguồn hiện có; chưa thay thế cho kiểm thử trên trình duyệt.

- [x] Giao diện khám phá sản phẩm cho máy tính và điện thoại.
- [x] Danh mục mẫu gồm 12 sản phẩm One Piece.
- [x] Tìm kiếm không dấu, lọc danh mục và sắp xếp giá.
- [x] Xem chi tiết và lưu yêu thích.
- [x] Form đăng tin với trường riêng theo danh mục.
- [x] Chọn, xem trước, thu nhỏ và nén ảnh trên thiết bị.
- [x] Lưu tin, ảnh và yêu thích bằng localStorage.
- [x] Xem tin của tôi và xóa tin sau khi xác nhận.
- [x] Máy chủ Node.js phục vụ file cục bộ.
- [ ] Sửa tin và đánh dấu đã bán.
- [ ] Tài khoản, API, cơ sở dữ liệu và lưu trữ ảnh trên máy chủ.
- [ ] Triển khai công khai và quản lý nội dung.

## 4. Phạm vi MVP trực tuyến

### Trong phạm vi

- Đăng ký, đăng nhập, đăng xuất và hồ sơ người bán cơ bản.
- Tạo, xem, sửa, xóa tin và đánh dấu đã bán.
- Lưu ảnh trên dịch vụ lưu trữ, lưu thông tin tin đăng trong cơ sở dữ liệu.
- Tìm kiếm, lọc danh mục, sắp xếp giá và quản lý yêu thích theo tài khoản.
- Xem trang chi tiết có đường dẫn riêng để chia sẻ.
- Liên hệ người bán qua thông tin họ chủ động công khai.
- Báo cáo tin vi phạm và công cụ ẩn tin cho quản trị viên.

### Để sau MVP

- Chat thời gian thực và thông báo đẩy.
- Giỏ hàng, đặt hàng, thanh toán, ký quỹ và tích hợp vận chuyển.
- Đánh giá sau giao dịch và xử lý tranh chấp.
- Gợi ý cá nhân hóa, ứng dụng di động và mở rộng nhiều bộ anime.

## 5. Lộ trình thực hiện

Thực hiện theo thứ tự phụ thuộc; ước lượng thời gian sau khi chốt công nghệ và nguồn lực.

### Giai đoạn 1 — Hoàn thiện bản cục bộ

- [ ] Rà soát HTML, form, hiển thị ảnh và thao tác bằng bàn phím.
- [ ] Bổ sung sửa tin và trạng thái đang bán / đã bán.
- [ ] Kiểm tra tìm kiếm, lọc, yêu thích và quản lý tin trên điện thoại.
- [ ] Rà soát thông báo khi dữ liệu lỗi, ảnh không hợp lệ hoặc bộ nhớ đầy.
- [ ] Cập nhật tài liệu khi hành vi ứng dụng thay đổi.

**Hoàn thành khi:** thực hiện được luồng đăng → xem → sửa → đánh dấu đã bán → xóa; tải lại trang vẫn giữ đúng dữ liệu và lỗi lưu trữ được báo rõ.

### Giai đoạn 2 — Thiết kế dữ liệu và backend

- [ ] Chốt framework backend, cơ sở dữ liệu quan hệ và nơi lưu ảnh; ưu tiên phương án dễ vận hành cho quy mô MVP.
- [ ] Thiết kế các thực thể tài khoản, tin đăng, ảnh, yêu thích và báo cáo.
- [ ] Xây API đọc/tạo/sửa/xóa tin, tìm kiếm, lọc và phân trang.
- [ ] Kiểm tra dữ liệu ở máy chủ, giới hạn tải ảnh và thống nhất định dạng lỗi.
- [ ] Tách dữ liệu mẫu khỏi dữ liệu người dùng; chuẩn bị dữ liệu khởi tạo cho môi trường phát triển.

**Hoàn thành khi:** API lưu và đọc được tin cùng ảnh qua cơ sở dữ liệu, dữ liệu còn nguyên sau khi khởi động lại; có kiểm thử cho quy tắc dữ liệu và các tình huống lỗi chính.

### Giai đoạn 3 — Tài khoản và kết nối frontend

- [ ] Xây đăng ký, đăng nhập, đăng xuất và hồ sơ người bán.
- [ ] Phân quyền: chỉ chủ tin được sửa/xóa tin của mình; tác vụ quản trị yêu cầu quyền quản trị viên.
- [ ] Thay nguồn tin localStorage bằng API; bổ sung trạng thái đang tải, lỗi và rỗng.
- [ ] Đồng bộ yêu thích theo tài khoản; tạo đường dẫn riêng cho từng tin.
- [ ] Xây luồng báo cáo tin và trang quản trị tối thiểu để xem báo cáo, ẩn tin.
- [ ] Quyết định cách xử lý tin demo cũ trong localStorage, thông báo rõ trước khi chuyển hoặc bỏ dữ liệu.

**Hoàn thành khi:** tài khoản A đăng tin, tài khoản B xem được trên trình duyệt khác; B không sửa/xóa được tin của A, kể cả khi gọi API trực tiếp; yêu thích và báo cáo được lưu đúng tài khoản.

### Giai đoạn 4 — Kiểm thử và triển khai MVP

- [ ] Kiểm thử luồng người mua, người bán và quản trị viên từ đầu đến cuối.
- [ ] Kiểm tra quyền truy cập, nội dung nhập, tải ảnh và giới hạn yêu cầu API.
- [ ] Kiểm tra responsive, bàn phím, nhãn form và tốc độ tải ảnh.
- [ ] Chuẩn bị cấu hình môi trường, tên miền, HTTPS và ảnh được phép sử dụng.
- [ ] Thiết lập log lỗi, sao lưu cơ sở dữ liệu và thử phục hồi.
- [ ] Triển khai môi trường thử nghiệm, nghiệm thu rồi phát hành MVP.

**Hoàn thành khi:** các luồng MVP hoạt động trên môi trường triển khai, không còn lỗi chặn sử dụng; có hướng dẫn cấu hình, sao lưu, phục hồi và quay lại phiên bản trước.

## 6. Mô hình dữ liệu dự kiến

Đây là thiết kế đề xuất cho bản trực tuyến, chưa được triển khai trong mã nguồn hiện tại.

| Thực thể | Thông tin chính |
| --- | --- |
| User | ID, tên hiển thị, thông tin đăng nhập, liên hệ công khai, vai trò |
| Listing | ID, chủ tin, tiêu đề, anime, nhân vật, danh mục, giá, tình trạng, khu vực, mô tả, trạng thái bán, thời điểm tạo/cập nhật |
| Listing details | Hãng, tỉ lệ, phụ kiện với figure; loại và kích thước với merchandise; loại đồ, size, số đo và món đi kèm với cosplay |
| Listing image | ID, tin đăng, đường dẫn ảnh, thứ tự hiển thị |
| Favorite | Tài khoản và tin được lưu; không cho phép lưu trùng |
| Report | Người báo cáo, tin bị báo cáo, lý do và trạng thái xử lý |

## 7. Checklist nghiệm thu bản cục bộ

- [ ] Chạy được bằng `node server.mjs`, trang và ảnh tải đầy đủ.
- [ ] Khi chưa có tin tự đăng, có 12 tin mẫu, mỗi danh mục 4 tin.
- [ ] Tìm `toc gia` ra tin tóc giả; từ khóa không khớp hiển thị trạng thái rỗng.
- [ ] Lọc và sắp xếp hoạt động khi kết hợp với yêu thích hoặc tin của tôi.
- [ ] Yêu thích được giữ sau khi tải lại trang nếu trình duyệt cho phép lưu.
- [ ] Đăng tin hợp lệ làm cập nhật danh sách và bộ đếm danh mục.
- [ ] Form chặn giá ngoài khoảng 1.000–100.000.000 VNĐ, mô tả dưới 20 ký tự và ảnh sai loại hoặc vượt giới hạn.
- [ ] Từ chối đăng quá 20 tin; báo lỗi khi không thể lưu dữ liệu.
- [ ] Tin và ảnh còn sau khi tải lại trên cùng trình duyệt và địa chỉ web.
- [ ] Hủy xác nhận xóa giữ nguyên tin; xác nhận xóa loại bỏ đúng tin.
- [ ] Hộp chi tiết và form có thể đóng; thao tác chính dùng được bằng bàn phím và trên màn hình nhỏ.

Sau khi bổ sung sửa tin và đánh dấu đã bán, mở rộng checklist để kiểm tra hai luồng này và khả năng lưu trạng thái sau khi tải lại.

## 8. Lưu ý khi phát triển

- localStorage phù hợp với demo nhưng giới hạn dung lượng và không cung cấp quyền sở hữu theo tài khoản. Bản trực tuyến phải kiểm tra quyền trên máy chủ.
- Ảnh đầu vào cần tiếp tục được kiểm tra ở backend khi có chức năng upload, không chỉ dựa vào kiểm tra trên trình duyệt.
- Dữ liệu mẫu không đại diện cho hàng đang bán. Thay ảnh tham chiếu bằng ảnh có quyền sử dụng trước khi phát hành công khai.
- Chỉ mở rộng thanh toán, vận chuyển hoặc chat sau khi luồng đăng tin, tìm kiếm và liên hệ đã ổn định.
