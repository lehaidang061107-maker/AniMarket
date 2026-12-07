# Lộ trình phát triển

## Mục tiêu

Kết nối người mua và người bán figure, merchandise, cosplay; ưu tiên tìm món, đăng tin và ghi nhận giao dịch rõ ràng. Website hiện chạy cục bộ, chưa phát hành công khai.

## Đã có trong mã nguồn

| Nhóm | Phạm vi |
| --- | --- |
| Demo | Danh mục mẫu, lọc không dấu, yêu thích, đăng/sửa/xóa tin và ảnh bằng localStorage |
| Backend | PostgreSQL, migration, tài khoản, phiên cookie, tin đăng, upload ảnh và phân quyền |
| Hồ sơ và quản trị | Hồ sơ công khai, báo cáo tin, ẩn/khôi phục có nhật ký, xác minh email và quên mật khẩu |
| Chat và giao dịch | Chat chữ/ảnh, đề nghị giữ hàng, xác nhận hai bên, đánh giá theo vai trò, chặn/báo cáo và tin đã xem |
| Dữ liệu cũ | Giữ đơn cũ để xử lý; giỏ hàng và tạo đơn mới đã ngừng |

Các báo cáo kiểm thử trước đây nằm trong [mục báo cáo](../README.md#kế-hoạch-và-báo-cáo). Kết quả cũ không thay thế nghiệm thu phiên bản sắp phát hành.

## Ưu tiên trước phát hành

1. Nghiệm thu các luồng người mua, người bán và quản trị trên môi trường triển khai thật.
2. Chọn hosting, PostgreSQL, HTTPS và kho ảnh bền vững; kiểm chứng S3/SMTP nếu sử dụng.
3. Thiết lập sao lưu database cùng ảnh, thử phục hồi và chuẩn bị quay lại phiên bản trước.
4. Bổ sung dọn ảnh không dùng, phiên hết hạn, log lỗi và giới hạn yêu cầu dùng chung khi chạy nhiều tiến trình.
5. Kiểm tra điện thoại thật, Safari, bàn phím, trình đọc màn hình và quota trình duyệt.
6. Chuẩn bị nội dung, ảnh có quyền sử dụng và quy trình xử lý vi phạm/tranh chấp.

Hoàn thành khi các luồng chính đạt trên môi trường đích, không còn lỗi chặn sử dụng và có quy trình vận hành/khôi phục đã thử.

## Sau MVP

- Chat thời gian thực và thông báo đẩy.
- Thanh toán, ký quỹ, hoàn tiền và vận chuyển chỉ triển khai khi có nghiệp vụ và kiểm soát phù hợp. Xác nhận giao dịch hiện tại không xác minh tiền qua ngân hàng.
- Gợi ý cá nhân hóa, trang shop và ứng dụng di động khi có nhu cầu thực tế.

## Định hướng kiếm tiền

Ưu tiên miễn phí đăng tin để xây nguồn cung, đo lượt liên hệ và phản hồi bán được hàng. Sau đó thử đẩy tin/tin nổi bật, tiếp đến gói cửa hàng. Phí giao dịch chỉ phù hợp khi hệ thống theo dõi được thanh toán và xử lý tranh chấp.

Giả thuyết nội bộ trước đây: đẩy tin 10.000đ/lần, nổi bật 30.000đ/7 ngày, gói shop 99.000đ/tháng. Đây chưa phải giá bán hoặc dự báo doanh thu; cần xác thực nhu cầu và chi phí trước khi áp dụng.

Tin trả phí phải có nhãn tài trợ. Không bán huy hiệu uy tín; điểm dựa trên giao dịch và đánh giá được ghi nhận. Trước thu phí cần chốt quyền lợi, thời hạn, điều kiện hoàn tiền, xác nhận thanh toán phía server và xử lý yêu cầu lặp/thất bại.
