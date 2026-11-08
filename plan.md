# Kế hoạch phát triển AniMarket

## 1. Tổng quan

AniMarket hướng đến một website mua bán đồ sưu tầm anime, giúp người dùng tìm món còn thiếu và đăng bán những món không còn sử dụng. Ba nhóm sản phẩm chính là figure, merchandise và cosplay.

Bản cục bộ khởi đầu với One Piece và hiện có thêm Naruto Shippuden, Jujutsu Kaisen, Spy × Family; form hỗ trợ nhập tên anime.

## 2. Mục tiêu và người dùng

- **Người mua:** tìm kiếm, lọc sản phẩm, xem tình trạng và liên hệ người bán.
- **Người bán:** đăng ảnh, mô tả sản phẩm, quản lý tin và cập nhật tình trạng bán.
- **Người sưu tầm, cosplayer:** tìm sản phẩm theo nhân vật, danh mục, kích cỡ và phụ kiện phù hợp.

Mục tiêu gần nhất là hoàn thiện bản demo cục bộ. Mốc tiếp theo là MVP trực tuyến: người dùng có tài khoản, tin được lưu trên máy chủ và người khác có thể xem, tìm kiếm, liên hệ.

## 3. Hiện trạng

Các hạng mục dưới đây được đối chiếu với mã nguồn và kết quả nghiệm thu tự động ngày 08/11/2026; xem tests/acceptance-stage1.md để biết phạm vi và giới hạn.

- [x] Giao diện khám phá sản phẩm cho máy tính và điện thoại.
- [x] Danh mục mẫu gồm 15 sản phẩm nhiều anime; 7 Figure, 4 Merchandise, 4 Cosplay.
- [x] Tìm kiếm không dấu, lọc danh mục và sắp xếp giá.
- [x] Xem chi tiết và lưu yêu thích.
- [x] Form đăng tin với trường riêng theo danh mục.
- [x] Chọn, xem trước, thu nhỏ và nén ảnh trên thiết bị.
- [x] Lưu tin, ảnh và yêu thích bằng localStorage.
- [x] Xem tin của tôi và xóa tin sau khi xác nhận.
- [x] Máy chủ Node.js phục vụ file cục bộ.
- [x] Sửa tin và đánh dấu đã bán.
- [x] Lọc kết hợp khoảng giá, tình trạng, khu vực không dấu và trạng thái bán.
- [x] Backend API, migration PostgreSQL, lưu ảnh local và adapter S3; kiểm thử độc lập với frontend.
- [x] Đăng ký / đăng nhập cơ bản và kết nối giao diện với backend; chưa phát hành công khai.
- [ ] Triển khai công khai và quản lý nội dung.

## 4. Phạm vi MVP trực tuyến

### Trong phạm vi

- Đăng ký, đăng nhập, đăng xuất và hồ sơ người bán cơ bản.
- Tạo, xem, sửa, xóa tin và đánh dấu đã bán.
- Lưu ảnh trên dịch vụ lưu trữ, lưu thông tin tin đăng trong cơ sở dữ liệu.
- Tìm kiếm, lọc danh mục, sắp xếp giá và quản lý yêu thích theo tài khoản.
- Xem trang chi tiết có đường dẫn riêng để chia sẻ.
- Chat chữ / ảnh theo tin, đề nghị giữ hàng và ghi nhận giao dịch khi hai bên xác nhận.
- Tin đã xem riêng tư, lịch sử mua / bán, đánh giá theo vai trò và báo cáo trò chuyện.
- Liên hệ người bán qua thông tin họ chủ động công khai.
- Báo cáo tin vi phạm và công cụ ẩn tin cho quản trị viên.

### Để sau MVP

- Chat thời gian thực và thông báo đẩy.
- Thanh toán trực tuyến, ký quỹ, hoàn tiền / trả hàng và tích hợp vận chuyển. Giỏ hàng / tạo đơn mới đã bỏ theo quyết định thay bằng chat.
- Phân xử tranh chấp và xác minh thanh toán / giao hàng qua bên thứ ba. Đã có ghi nhận vấn đề và đánh giá sau giao dịch.
- Kiếm tiền từ đẩy tin, tin nổi bật và gói cửa hàng theo lộ trình tại mục 9; phí giao dịch chỉ triển khai khi có luồng giao dịch trong hệ thống.
- Gợi ý cá nhân hóa, ứng dụng di động và mở rộng nhiều bộ anime.

## 5. Lộ trình thực hiện

Thực hiện theo thứ tự phụ thuộc; ước lượng thời gian sau khi chốt công nghệ và nguồn lực.

### Giai đoạn 1 — Hoàn thiện bản cục bộ

**Kết luận ngày 08/11/2026:** đạt phạm vi nghiệm thu tự động của bản cục bộ. Có thể bắt đầu thiết kế giai đoạn 2; chưa xác nhận trên điện thoại thật, ứng dụng Safari hoặc trình đọc màn hình.

- [x] Luồng đăng, xem, sửa, đã bán, mở bán lại, xóa và tải lại giữ dữ liệu.
- [x] Kiểm tra riêng Figure, Merchandise, Cosplay và đổi danh mục khi sửa.
- [x] Kiểm tra ảnh JPG/PNG/WebP, tối đa 3 ảnh, ảnh hỏng, sai loại, vượt 5 MB và vượt 40 megapixel; thay/xóa ảnh.
- [x] Kiểm tra lưu trữ bị chặn, quota thực đầy, dữ liệu lỗi, thử đọc lại và giới hạn 20 tin.
- [x] Kiểm tra đồng bộ sửa, trạng thái, yêu thích, xóa giữa hai tab, kể cả khi ảnh phóng to đang mở.
- [x] Kiểm tra bàn phím, focus trong hộp thoại và nội dung dài tại 320/390/768/1280px.
- [x] 13 kiểm thử dữ liệu/bộ lọc/giá đạt; 14 nhóm nghiệm thu bổ sung đạt trên mỗi engine Chrome, Firefox và WebKit.
- [x] Cập nhật checklist, bằng chứng JSON và tài liệu Word theo phiên bản hiện tại.

**Giới hạn:** WebKit tự động không tương đương Safari hoặc iPhone thật. Các kiểm tra thực địa và trợ năng toàn diện vẫn cần hoàn tất trước phát hành, được liệt kê riêng ở mục 7.

### Giai đoạn 2 — Thiết kế dữ liệu và backend

- [x] Chốt backend Node.js HTTP, PostgreSQL qua `pg`, ảnh local khi phát triển và adapter S3 khi triển khai.
- [x] Thiết kế và tạo migration cho tài khoản, phiên API, tin đăng, ảnh, yêu thích và báo cáo.
- [x] Bổ sung nguồn gốc, còn hộp, phụ kiện, lỗi, tồn kho và thời hạn giữ chỗ; chuẩn bị dữ liệu cho giỏ hàng / đơn hàng ở giai đoạn sau.
- [x] Xây API đọc/tạo/sửa/xóa tin, tìm kiếm không dấu, lọc, phân trang, yêu thích và báo cáo; thao tác ghi yêu cầu token gắn tài khoản và kiểm tra chủ tin.
- [x] Kiểm tra dữ liệu ở máy chủ, giới hạn JSON/ảnh, giải mã và mã hóa lại ảnh, quota, tần suất yêu cầu và thống nhất định dạng lỗi.
- [x] Tách dữ liệu mẫu: không tự seed, CLI chỉ nạp vào DB phát triển trống khi bật rõ SEED_DEMO; tin có nhãn isDemo.
- [x] Kiểm thử SQL và API trên PostgreSQL nhúng PGlite, bao gồm quyền sở hữu, rollback và dữ liệu/ảnh còn sau khi mở lại DB.
- [x] Nghiệm thu driver `pg` trên PostgreSQL độc lập tạm; CLI migrate / tạo tài khoản / seed và khởi động lại server giữ dữ liệu, ảnh.
- [ ] Nghiệm thu adapter S3 với bucket thật và cấu hình môi trường triển khai trước phát hành.
- [ ] Bổ sung dọn ảnh không còn sử dụng / phiên hết hạn trước khi mở công khai.

**Hoàn thành khi:** API lưu và đọc được tin cùng ảnh qua cơ sở dữ liệu, dữ liệu còn nguyên sau khi khởi động lại; có kiểm thử cho quy tắc dữ liệu và các tình huống lỗi chính.

**Kết luận ngày 08/11/2026:** đã hoàn thành nền tảng giai đoạn 2 và nghiệm thu cục bộ: 32/32 kiểm thử đạt trên cả PostgreSQL nhúng PGlite và PostgreSQL độc lập tạm qua `pg`; luồng CLI và khởi động lại server cũng đạt. Đã cài Docker Desktop Apple Silicon và PostgreSQL riêng của dự án trên cổng máy Mac 5433. Chưa kiểm chứng S3 thật hoặc triển khai công khai. Giao diện đã kết nối API, có đăng ký / đăng nhập cơ bản bằng email và mật khẩu. Hướng dẫn: [docs/backend.md](docs/backend.md); bằng chứng: [tests/acceptance-stage2.md](tests/acceptance-stage2.md).

**Cập nhật phạm vi:** luồng giỏ hàng dự kiến trước đây đã thay bằng chat / đề nghị giữ hàng trong migration 004. Hồ sơ uy tín tách vai trò mua/bán, chỉ đánh giá giao dịch được hai bên xác nhận; tự đánh dấu “đã bán” không cộng giao dịch hoàn thành.

### Giai đoạn 3 — Tài khoản và kết nối frontend

- [x] Đăng ký, đăng nhập và đăng xuất bằng email / mật khẩu; phiên cookie HttpOnly.
- [x] Hồ sơ người bán, luồng xác minh email và khôi phục mật khẩu; hộp thư thử cục bộ / adapter SMTP.
- [ ] Nghiệm thu gửi email qua nhà cung cấp SMTP thật trước phát hành.
- [x] Phân quyền sửa / xóa tin theo tài khoản ở API và giao diện.
- [x] Tác vụ quản trị kiểm tra vai trò, lưu lịch sử ẩn / khôi phục; cấp quyền qua CLI người vận hành.
- [x] Dùng API khi backend được cấu hình; có phân trang, trạng thái đang tải, lỗi / thử lại và rỗng.
- [x] Đồng bộ yêu thích theo tài khoản.
- [x] Tạo đường dẫn riêng cho tin và người bán; mở trực tiếp không phụ thuộc trang dữ liệu hiện tại.
- [x] Luồng báo cáo tin, quản trị lọc / xử lý / ẩn / khôi phục có lý do.
- [x] Thay giỏ hàng bằng chat chữ / ảnh, có tin chưa đọc, chặn / báo cáo và tin đã xem riêng.
- [x] Đề nghị giữ hàng khi người mua đồng ý; xác nhận hai bên, lịch sử và đánh giá theo vai trò.
- [x] Kiểm tra tranh món cuối, quyền riêng tư ảnh, chống gửi trùng, hủy không tăng kho và bán ngoài không cộng uy tín.
- [x] Giữ nguyên đơn cũ với thao tác riêng; ngừng API giỏ / tạo đơn mới.
- [x] Giữ nguyên tin demo cũ trong localStorage, không tự nhập vào DB hoặc xóa; hiển thị rõ chế độ demo / dữ liệu server.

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

Các thực thể được tạo qua migration 001–004. Giao diện dùng API; chat, giao dịch xác nhận hai bên và đánh giá đã triển khai cục bộ.

| Thực thể | Thông tin chính |
| --- | --- |
| User | UUID, email duy nhất, tên hiển thị, vai trò, thời điểm xác minh, password_hash cho tài khoản web |
| API session | Bản băm token, tài khoản, thời hạn; CLI cấp token để thử API giai đoạn 2 |
| Listing | UUID, ID chủ tin, tiêu đề, anime, nhân vật, danh mục, giá, tình trạng, khu vực, liên hệ, mô tả, nguồn gốc, còn hộp, lỗi, tồn kho, trạng thái/giữ chỗ, nhãn demo, thời điểm tạo/cập nhật/ẩn |
| Listing details | Hãng, tỉ lệ, phụ kiện với figure; loại và kích thước với merchandise; loại đồ, size, số đo và món đi kèm với cosplay |
| Upload | UUID, chủ ảnh, khóa lưu trữ riêng tư, dung lượng, kích thước, thời điểm tạo |
| Listing image | Liên kết tin với ảnh đã upload, thứ tự 0–2; ảnh chỉ thuộc một tin |
| Favorite | Tài khoản và tin được lưu; không cho phép lưu trùng |
| Report | Người báo cáo, tin bị báo cáo, lý do, trạng thái, người xử lý và ghi chú |
| Moderation action | Quản trị viên, tin, thao tác ẩn / khôi phục, lý do và thời gian |
| Cart item (cũ) | Giữ dữ liệu cũ, API giỏ hàng đã ngừng |
| Order / order item | Người mua / bán, mã checkout chống lặp, giao nhận riêng tư, tổng tiền, trạng thái và tên / giá / số lượng chụp tại lúc mua |
| Account action | Token băm một lần cho xác minh email / đặt lại mật khẩu, thời hạn |

## 7. Checklist nghiệm thu bản cục bộ

- [x] Máy chủ phục vụ trang, module và ảnh; không phục vụ tài liệu hoặc cấu hình ngoài danh sách cho phép.
- [x] Khi chưa có tin tự đăng, hiển thị 15 tin mẫu: 7 Figure, 4 Merchandise, 4 Cosplay.
- [x] Tìm `toc gia` ra tin tóc giả; từ khóa không khớp hiển thị trạng thái rỗng.
- [x] Tìm kiếm, danh mục, anime, khoảng giá, tình trạng, khu vực và trạng thái bán kết hợp; yêu thích/tin của tôi hoạt động với lọc và sắp xếp.
- [x] Yêu thích và tin/ảnh còn sau tải lại trên cùng trình duyệt và địa chỉ web.
- [x] Đăng tin cập nhật danh sách và bộ đếm; kiểm tra từng danh mục và chuyển danh mục khi sửa.
- [x] Form chặn giá ngoài 1.000–100.000.000 VNĐ, mô tả dưới 20 ký tự, liên hệ sai, ảnh sai loại/hỏng/vượt giới hạn.
- [x] Chặn đăng quá 20 tin; quota thực đầy không làm mất bản nháp hoặc báo lưu thành công.
- [x] Hủy xác nhận xóa giữ nguyên tin; xác nhận xóa loại bỏ đúng tin và yêu thích liên quan.
- [x] Đã bán ẩn liên kết gọi điện; mở bán lại khôi phục liên kết; tải lại giữ trạng thái.
- [x] Hộp thoại đóng theo từng lớp; Tab và Escape giữ/khôi phục focus; không tràn ngang với nội dung dài tại 4 kích thước.
- [x] Hai tab cập nhật nội dung, yêu thích và trạng thái; xóa tin đóng cả hộp chi tiết và ảnh phóng to ở tab còn lại.

Báo cáo: [tests/acceptance-stage1.md](tests/acceptance-stage1.md). Dữ liệu kết quả: [tests/reports/stage1-2026-11-08.json](tests/reports/stage1-2026-11-08.json).

### Kiểm tra thực địa còn lại trước phát hành

- [ ] Safari trên macOS và iPhone thật; Android với ảnh chụp/chọn từ thư viện, thao tác cảm ứng và bàn phím ảo.
- [ ] Trình đọc màn hình và đánh giá trợ năng toàn diện.
- [ ] Kiểm tra hành vi trong chế độ riêng tư, chính sách lưu trữ và quota của thiết bị đích.

## 8. Lưu ý khi phát triển

- localStorage phù hợp với demo nhưng giới hạn dung lượng và không cung cấp quyền sở hữu theo tài khoản. Bản trực tuyến phải kiểm tra quyền trên máy chủ.
- Ảnh đầu vào cần tiếp tục được kiểm tra ở backend khi có chức năng upload, không chỉ dựa vào kiểm tra trên trình duyệt.
- Dữ liệu mẫu không đại diện cho hàng đang bán. Thay ảnh tham chiếu bằng ảnh có quyền sử dụng trước khi phát hành công khai.
- Chỉ mở rộng thanh toán, vận chuyển hoặc chat sau khi luồng đăng tin, tìm kiếm và liên hệ đã ổn định.

## 9. Định hướng kiếm tiền sau MVP

**Ghi nhận ngày 08/11/2026:** ưu tiên miễn phí đăng tin để xây cộng đồng và tạo giao dịch, sau đó thử nghiệm thu phí đẩy tin / tin nổi bật. Các hạng mục dưới đây là kế hoạch, chưa có trong bản hiện tại.

### Thứ tự triển khai

1. **Xây nguồn cung và người mua:** tập trung thử nghiệm ở một nhóm cụ thể, chẳng hạn figure anime đã qua sử dụng; đo lượng tin thực, người mua liên hệ và phản hồi bán được hàng. Chỉ thử thu phí khi đã có người mua truy cập thường xuyên và người bán thấy giá trị.
2. **Đẩy tin và tin nổi bật:** cho người bán mua lượt đẩy tin hoặc vị trí quảng bá có thời hạn. Đây là nguồn thu ưu tiên vì chưa cần thu tiền hàng qua hệ thống.
3. **Gói cửa hàng:** khi có shop hoạt động thường xuyên, cung cấp trang shop, hạn mức tin, lượt đẩy tin và thống kê theo gói tháng.
4. **Phí giao dịch:** chỉ thu phần trăm trên đơn hoàn thành khi hệ thống có đặt hàng, thanh toán, xác nhận hoàn thành và xử lý tranh chấp. Luồng liên hệ trực tiếp qua điện thoại hiện tại chưa đủ để theo dõi và thu hoa hồng đáng tin cậy.
5. **Quảng cáo tài trợ:** bổ sung khi có cộng đồng ổn định; đối tác có thể là shop figure, phụ kiện hoặc sự kiện cosplay.

### Mức giá giả định để thử nghiệm

Các mức dưới đây chỉ là giả thuyết ban đầu, chưa phải giá thị trường hoặc quyết định giá chính thức; cần kiểm chứng nhu cầu trước khi áp dụng.

| Sản phẩm thu phí | Mức giá tham khảo nội bộ |
| --- | --- |
| Đẩy tin | 10.000đ/lần |
| Tin nổi bật | 30.000đ/7 ngày |
| Gói cửa hàng | 99.000đ/tháng, hạn mức tin và lượt đẩy tin sẽ chốt khi thử nghiệm |

Ví dụ minh họa: 100 lượt đẩy tin và 20 gói cửa hàng/tháng tạo doanh thu 2.980.000đ/tháng, trước chi phí vận hành, quảng bá và các chi phí khác. Đây không phải dự báo doanh thu.

### Nguyên tắc uy tín và nội dung trả phí

- Không bán huy hiệu “uy tín”; tin trả phí phải ghi rõ “Được tài trợ”.
- Xác minh số điện thoại chỉ chứng minh quyền sử dụng số điện thoại, không bảo đảm giao dịch an toàn.
- Hồ sơ uy tín của người mua và người bán phải dựa trên giao dịch được hệ thống ghi nhận, đánh giá hai chiều và kết quả xử lý tranh chấp; tự đánh dấu tin “đã bán” không được tính là đơn hoàn thành.
- Chỉ các bên trong đơn hoàn thành được đánh giá, mỗi bên một lần; hiển thị cả điểm và số lượt đánh giá. Người mới hiển thị “Chưa đủ dữ liệu”.
- Báo cáo chưa được kiểm tra không tự động làm giảm uy tín; cần bằng chứng và cơ chế khiếu nại.

### Checklist trước khi thử thu phí

- [ ] Hoàn thành MVP trực tuyến và ghi nhận số liệu về tin đăng, lượt liên hệ, phản hồi bán được hàng.
- [ ] Chốt cách đẩy tin, vị trí / số lượng tin tài trợ, thời hạn hiển thị và quyền lợi từng gói.
- [ ] Xây thanh toán dịch vụ quảng bá, lưu đơn dịch vụ và xác nhận thanh toán ở máy chủ; chỉ kích hoạt quyền lợi khi thanh toán được xác nhận.
- [ ] Hiển thị giá, thời hạn, điều kiện sử dụng và chính sách hoàn tiền trước khi mua.
- [ ] Kiểm tra thanh toán thất bại, thông báo thanh toán lặp, hết hạn và hủy / ẩn tin đang quảng bá.
- [ ] Đo lượt mua, lượt xem / liên hệ từ tin quảng bá, tỷ lệ mua lại và doanh thu sau chi phí để quyết định điều chỉnh giá hoặc mở rộng.

## 10. Mốc chức năng ngày 09/11/2026

Các luồng cục bộ trong [hướng dẫn MVP](docs/huong-dan-mvp.md) đã chuyển từ giỏ hàng sang [chat và giao dịch](docs/chat-va-giao-dich.md). Có tin đã xem riêng tư, chat chữ / ảnh, chặn / báo cáo, đề nghị hết hạn sau 24 giờ, giữ hàng nguyên tử khi người mua đồng ý, xác nhận nhận hàng / nhận tiền của hai bên, đánh giá theo vai trò và lịch sử bán ngoài riêng. Đơn cũ được giữ và không tự cộng uy tín. Chưa thu tiền online hoặc gọi dịch vụ vận chuyển. Việc triển khai hosting được hoãn theo yêu cầu. SMTP thật, S3 thật, sao lưu / phục hồi và kiểm tra thiết bị thực vẫn là việc nghiệm thu trước phát hành.
