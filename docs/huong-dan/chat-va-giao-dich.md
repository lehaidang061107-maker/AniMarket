# Chat và giao dịch AniMarket

Cần backend PostgreSQL đang chạy; xem [cài đặt](cai-dat.md). Demo không có giao dịch nhiều người dùng.

## Thử với hai tài khoản

1. Người bán đăng tin thật. Có thể tắt **Hiển thị số điện thoại công khai** trong form tin.
2. Mở cửa sổ ẩn danh, đăng nhập tài khoản người mua. Mở tin → **Nhắn người bán**. Mỗi người mua có một cuộc trò chuyện riêng cho từng tin.
3. Hai bên gửi chữ hoặc tối đa 3 ảnh JPG / PNG / WebP, mỗi ảnh tối đa 5 MB. Nút **Tin nhắn** có số tin chưa đọc và bộ lọc Tôi mua / Tôi bán / Chưa đọc.
4. Người bán bấm **Tạo đề nghị**, nhập giá mỗi món, số lượng, cách giao nhận và ghi chú. Đề nghị có hạn 24 giờ; chưa giữ hàng. Đề nghị mới thay đề nghị cũ chưa được chấp nhận.
5. Người mua **Đồng ý** mới giữ số lượng. Nếu hai người cùng mua món cuối, chỉ một người nhận được hàng. Giá / số lượng đã chốt không thay đổi khi sửa tin.
6. Người bán xác nhận **Đã giao hàng**. Người mua xác nhận **Đã nhận hàng**. Người bán xác nhận đã giao hàng và nhận đủ tiền. Chỉ khi cả hai xác nhận, giao dịch mới hoàn thành và trừ tồn kho thực.
7. Menu tài khoản → **Lịch sử giao dịch** để xem lại. Sau hoàn thành, mỗi bên được đánh giá đối tác một lần. Đánh giá công khai khi cả hai đã gửi hoặc sau 3 ngày kể từ lúc gửi; điểm khi mua / khi bán hiển thị riêng trên hồ sơ.

Chat tự làm mới khoảng 8 giây khi đang mở, số chưa đọc khoảng 20 giây khi đóng; tạm dừng khi tab bị ẩn. Chưa có thông báo đẩy khi đóng website. Ảnh chat chỉ người gửi, người nhận và quản trị xử lý báo cáo liên quan được đọc.

## Hủy và báo vấn đề

- Trước khi giao, hai bên có thể hủy và bỏ giữ hàng. Hủy lặp không làm tăng kho.
- Sau khi giao / xác nhận nhận hàng hoặc nhận tiền, không hủy trực tiếp. Dùng **Báo vấn đề** để lưu phản ánh; hệ thống giữ hàng và không tự hoàn kho / hoàn tiền. Hai bên vẫn có thể xác nhận hoàn thành sau khi giải quyết.
- Đề nghị chưa chấp nhận tự hết hạn; giao dịch đã chấp nhận không tự hết hạn. Hai bên chủ động xử lý, tránh giữ hàng bỏ dở.
- **Chặn** ngăn tin nhắn / đề nghị mới giữa hai tài khoản, vẫn cho xử lý giao dịch đang có. **Báo cáo** cho phép quản trị xem cuộc trò chuyện bị báo cáo, không tự trừ điểm hoặc ẩn tin.
- Quản trị mở menu **Báo cáo trò chuyện**, xem nội dung, lưu kết quả và ẩn / khôi phục đánh giá vi phạm kèm lý do. Quản trị không có API đọc tùy ý mọi cuộc chat.

## Đã bán ngoài nền tảng và dữ liệu cũ

Bấm **Đánh dấu đã bán** → chọn người mua trong chat hoặc **Bán ngoài nền tảng**. Bán ngoài ghi số lượng / giá vào lịch sử riêng của người bán và trừ phần kho chưa giữ cho giao dịch khác. Không tự gán người mua, không cộng giao dịch hai bên xác nhận, không mở đánh giá.

Giỏ hàng đã bỏ. API giỏ hàng và tạo đơn mới trả `410 CART_RETIRED`. **Đơn cũ** vẫn giữ nguyên lịch sử / thao tác theo luồng cũ, không tự chuyển thành giao dịch mới và không cộng điểm. Tin tự đánh dấu đã bán trước đây được ghi rõ là tự ghi nhận.

AniMarket chưa thu tiền, giữ tiền hoặc tích hợp giao hàng. “Hai bên xác nhận” là lời xác nhận của hai tài khoản, không phải bằng chứng thanh toán được ngân hàng / đơn vị vận chuyển xác thực. Không thể buộc mọi người giao dịch trong nền tảng; chat và lịch sử tạo sự thuận tiện và cơ sở đánh giá.

## Tin đã xem

Nút **Đã xem** lưu tối đa 50 tin, theo tài khoản khi đăng nhập hoặc trên trình duyệt khi chưa đăng nhập. Không công khai cho người bán; có nút xóa. Tin đã xóa / bị ẩn không xuất hiện.

## API chính

Các API riêng tư cần phiên đăng nhập; thao tác ghi cần header `X-AniMarket-Request: 1`.

| Phương thức | Đường dẫn | Nội dung |
| --- | --- | --- |
| GET / POST | `/api/conversations` | Danh sách / mở chat theo `listingId` |
| GET | `/api/conversations/:id` | Tin mới nhất; `before` tải tin cũ |
| POST | `/api/conversations/:id/messages` | `clientId`, `content`, `photos` (upload IDs) |
| POST | `/api/conversations/:id/read` | `messageId` cuối đã tải, không đánh dấu nhầm tin mới |
| POST | `/api/conversations/:id/reports` | `reason` |
| GET / POST | `/api/conversations/:id/trades` | Đọc / tạo đề nghị với `clientId`, `price`, `quantity`, `delivery`, `note` |
| PATCH | `/api/trades/:id` | `action`: accept, decline, cancel, handed-over, received, paid, problem; problem cần `reason` |
| GET | `/api/trades` | Lịch sử riêng, bán ngoài và tin cũ tự ghi nhận |
| POST | `/api/trades/:id/reviews` | `stars`, `content` |
| GET | `/api/sellers/:id/reviews` | Đánh giá công khai và thống kê theo vai trò |
| PUT / DELETE | `/api/blocks/:userId` | Chặn / bỏ chặn |
| POST | `/api/listings/:id/external-sale` | `clientId`, `quantity`, `price`; gửi lại cùng mã không trừ kho lần nữa |
| GET / DELETE | `/api/recent` | Xem / xóa lịch sử riêng |
| POST | `/api/recent/:listingId` | Ghi nhận lượt xem riêng |
| GET | `/api/recent/public?ids=...` | Lấy tin công khai cho lịch sử khách, tối đa 50 IDs |
| GET / PATCH | `/api/admin/chat-reports/:id` | Quản trị đọc / xử lý chat đã báo cáo |
| PATCH | `/api/admin/reviews/:id` | Quản trị ẩn / khôi phục có lý do |

## Kiểm tra

`npm test` dùng database kiểm thử. `node tests/social-browser-check.mjs` chạy luồng hai tài khoản và quản trị bằng Chrome; cần Playwright, có thể chỉ đường dẫn module qua `PLAYWRIGHT_MODULE`. Kiểm tra native PostgreSQL hỗ trợ `TEST_DATABASE_URL`, tạo schema tạm rồi xóa schema đó khi kết thúc. Không tạo dữ liệu thử trong các bảng thật đang dùng.

## Xử lý tranh chấp và ảnh bỏ dở

Giao dịch báo vấn đề vẫn giữ hàng. Nếu chưa có xác nhận giao hàng, nhận hàng hoặc nhận tiền, hai bên có thể hủy như giao dịch đã thống nhất. Sau khi giao hàng, chỉ quản trị viên được hủy qua báo cáo: chọn giao dịch cần hủy, xác nhận đã kiểm tra hàng chưa giao hoặc đã trả về kho, chọn “Đã xem xét” và ghi rõ bằng chứng. Thao tác này giải phóng lượng hàng đang giữ, không cộng thêm tồn kho và không tạo giao dịch hoàn thành. Chỉ đóng hoặc bỏ qua báo cáo thì trạng thái giao dịch không đổi.

Trước mỗi lần tải ảnh mới, hệ thống dọn ảnh của tài khoản đã tồn tại hơn 24 giờ và không còn dùng trong tin đăng, tin nhắn hoặc ảnh đại diện cuộc trò chuyện. Các ảnh đó được xóa khỏi bộ lưu trữ và không còn chiếm hạn mức. Ảnh vừa tải trong form đang soạn được giữ trong thời gian chờ này.

## Dữ liệu chat ảo để thử giao diện

Chạy `node --env-file-if-exists=.env backend/scripts/create-chat-sandbox.mjs` khi PostgreSQL cục bộ đang bật. Lệnh tạo bốn tài khoản riêng có tên “Kiểm thử”, ba tin `[KIỂM THỬ]` và ba cuộc trò chuyện gồm chữ, ảnh minh họa, đề nghị giá và vai trò mua / bán. Không dùng để giao dịch thật; không nhắn vào tài khoản sẵn có.

Email và mật khẩu được lưu tại `.data/chat-sandbox.json` (không đưa vào Git). Chạy lại lệnh sẽ hiển thị bộ đã tạo. Đăng nhập tài khoản đầu tiên để xem ba cuộc trò chuyện; dùng cửa sổ ẩn danh đăng nhập tài khoản thứ hai để thử nhắn hai chiều. Các tài khoản không có quyền quản trị. Đề nghị mẫu hết hạn sau 24 giờ; có thể tạo lại đề nghị từ tài khoản người bán.

Giao diện hộp thư có tên viết tắt, ngày cập nhật, dấu chưa đọc và cuộc trò chuyện đang chọn. Khung chat tách phần thông tin món hàng, nội dung cuộn và vùng soạn tin; trên màn hình nhỏ dùng nút “Danh sách” để quay về hộp thư.

Bố cục chat cập nhật: thẻ giao dịch mặc định thu gọn dưới nội dung; bấm “Giao dịch · Xem chi tiết” để mở các nút xác nhận. Ô soạn tin nằm sát đáy, nút ＋ mở phần đính kèm ảnh, nút mũi tên gửi tin. Enter gửi tin, Shift+Enter xuống dòng. Khung tin nhắn cuộn riêng, các thông báo hệ thống hiển thị nhỏ ở giữa.
