# Rà soát giai đoạn 3 — 09/11/2026

## Kết quả

- `npm test`: **51/51 đạt**, không bỏ qua bài nào.
- Hai bộ backend / social trên PostgreSQL Docker: **37/37 đạt**. Đây là chạy lại các tình huống backend trong bộ trên bằng PostgreSQL native, không cộng thành số bài độc lập mới.
- Chrome `backend-browser-check.mjs`: đạt đăng ký / đăng nhập / đăng xuất, cookie, quyền phiên, vòng đời tin / ảnh / yêu thích, phân trang, tìm kiếm, lỗi mạng, phiên hết hạn và bố cục 320–1280px.
- Chrome `social-browser-check.mjs`: đạt tin đã xem, chat chữ / ảnh, giữ hàng, xác nhận hai bên, đánh giá hai chiều, chặn / báo cáo, quản trị và bán ngoài nền tảng, bố cục 320–1280px.
- Chrome `browser-check.cjs`: đạt luồng demo, tìm kiếm / bộ lọc, validation, lưu local, tạo / sửa / bán / mở lại / xóa, hộp thoại và bàn phím.
- Chrome `theme-check.cjs`: đạt sáng / tối / theo máy, lưu lựa chọn và menu ở 320 / 390 / 768 / 1280px sau sửa lỗi bên dưới.
- Kiểm tra bổ sung Firefox / WebKit: đạt tải tin, chi tiết, tin đã xem, bấm nền / Esc và bố cục 390px. Đây là kiểm tra ngắn trên engine máy tính, không phải nghiệm thu đầy đủ Safari / điện thoại thật.
- Menu giao diện trên bản backend được kiểm tra riêng ở 320 / 360 / 390 / 560 / 768 / 1280px.
- `git diff --check`: đạt.

## Lỗi tìm được và đã sửa

Menu sáng / tối tràn bên trái màn hình 320px khi các nút đầu trang xuống hàng. Nguyên nhân là menu dùng độ lệch cố định so với nút chọn giao diện. Đã neo menu vào mép phải của header trên màn hình nhỏ; chạy lại bài sáng / tối và kiểm tra bản backend đều đạt.

## Tình huống kiểm tra bổ sung

Thêm hai nhóm kiểm thử trong `social.test.mjs`:

1. Người mua chấp nhận đề nghị đồng thời người bán ghi nhận bán ngoài: chỉ một thao tác chiếm được món cuối, không vượt kho. Kiểm tra giá / tên đã chốt giữ nguyên khi sửa tin trong nhánh nhận mua thành công.
2. Đánh giá một phía chỉ công khai sau 3 ngày; xóa tin sau hoàn thành vẫn giữ tên / giá giao dịch, cuộc trò chuyện và khả năng gửi tin tiếp.

## Dữ liệu và giới hạn

Tài khoản, ảnh, email thử và database của các bộ kiểm thử được tạo tạm và dọn sau khi chạy. Kiểm thử PostgreSQL native dùng schema tạm, không sửa dữ liệu thật. Kiểm tra menu trên server đang dùng chỉ đọc giao diện bằng phiên trình duyệt riêng. Không gửi email thật hoặc thu tiền.

Không phát hiện lỗi chặn sử dụng trong các luồng đã chạy sau khi sửa menu. Vẫn cần nghiệm thu thiết bị iPhone / Android thật, bàn phím ảo / ảnh thư viện, trợ năng toàn diện, SMTP / lưu ảnh S3 thật và các công việc triển khai / sao lưu của giai đoạn 4. Các kết quả trên không thay thế rà soát bảo mật chuyên sâu hoặc thử tải production.
