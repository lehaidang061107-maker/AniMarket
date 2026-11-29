# Backend AniMarket — giai đoạn 2

Backend dùng Node.js HTTP, PostgreSQL qua `pg`, ảnh được kiểm tra và mã hóa lại bằng `sharp`. Lưu ảnh trên ổ đĩa khi phát triển; chuyển sang bucket S3 hoặc tương thích S3 khi triển khai. Không cần đổi giao diện demo để thử API.

## 1. Cài đặt và chạy

Cần Node.js 22 trở lên và PostgreSQL. Máy phát triển chưa có PostgreSQL thì có thể cài Docker Desktop rồi dùng cấu hình Docker Compose trong dự án.

```sh
npm ci
cp .env.example .env
# Nếu dùng PostgreSQL qua Docker:
docker compose -f database/compose.yaml up -d db
# Chờ database healthy rồi chạy:
npm run db:migrate
npm start
```

Nếu đã có PostgreSQL, tạo database riêng và sửa `DATABASE_URL` trong `.env`; không cần Docker. Mật khẩu trong Compose chỉ dành cho máy phát triển, cổng DB chỉ mở trên loopback. Dùng thông tin truy cập riêng và kết nối TLS do nhà cung cấp hướng dẫn khi triển khai; không tắt xác minh chứng chỉ.

- Giao diện: `http://127.0.0.1:5173`.
- Kiểm tra backend: `GET http://127.0.0.1:5173/api/health`.
- Migration là lệnh riêng, không tự chạy khi khởi động server; chạy lại không xóa dữ liệu.
- Khi chưa đặt `DATABASE_URL`, giao diện demo vẫn chạy; API trả 503.
- Giao diện đã kết nối API khi có backend; hỗ trợ đăng ký / đăng nhập bằng cookie. Không tự chuyển hoặc xóa tin localStorage. PostgreSQL trong Compose mở trên cổng máy Mac 5433 (bên trong container vẫn là 5432).

## 2. Tài khoản thử API

Có thể đăng ký / đăng nhập trên giao diện bằng email và mật khẩu. Cách tạo tài khoản và khóa thử API bằng CLI vẫn được giữ cho kiểm thử kỹ thuật:

```sh
npm run db:user -- owner@example.test 'Người bán thử'
```

CLI trả `user.id`, `token`, `expiresAt`. Khóa có hiệu lực 7 ngày và chỉ lưu bản băm SHA-256 trong DB. Email / điện thoại chưa được coi là xác minh. Lệnh chạy lại cùng email giữ ID tài khoản, cập nhật tên và cấp thêm khóa; khóa cũ vẫn dùng được tới khi hết hạn hoặc bị thu hồi. Thu hồi tất cả khóa một tài khoản bằng truy vấn quản trị có tham số: `DELETE FROM api_sessions WHERE user_id=$1`.

Gửi `Authorization: Bearer <token>` cho yêu cầu cần đăng nhập. Giữ token trong công cụ thử API hoặc biến môi trường riêng; không nhúng vào frontend, không commit. Không có chế độ nhận danh tính tùy ý từ `X-User-Id` hay nội dung tin.

## 3. API

| Phương thức | Đường dẫn | Quyền / tác dụng |
| --- | --- | --- |
| GET | `/api/health` | Kiểm tra DB / migration |
| POST | `/api/auth/register` | Tạo tài khoản với `{name,email,password}` và cookie phiên |
| POST | `/api/auth/login` | Đăng nhập với `{email,password}` |
| POST | `/api/auth/logout` | Thu hồi phiên và xóa cookie; dùng được cả khi phiên hết hạn |
| GET | `/api/catalog` | Danh sách anime và số tin theo danh mục |
| GET | `/api/me/favorites` | ID tin yêu thích của tài khoản hiện tại |
| GET | `/api/me` | Tài khoản hiện tại; cần token |
| GET | `/api/listings` | Danh sách, bộ lọc và phân trang |
| GET | `/api/listings/:id` | Chi tiết tin công khai |
| POST | `/api/uploads` | Tải ảnh; cần token |
| GET / HEAD | `/uploads/:id.jpg` | Ảnh của tin công khai; ảnh chưa gắn tin / tin ẩn chỉ chủ ảnh có token xem được |
| POST | `/api/listings` | Tạo tin; cần token |
| PATCH | `/api/listings/:id` | Sửa một phần; chỉ chủ tin, tin không bị ẩn |
| DELETE | `/api/listings/:id` | Xóa; chỉ chủ tin, tin không bị ẩn |
| PUT / DELETE | `/api/listings/:id/favorite` | Thêm / bỏ yêu thích của tài khoản hiện tại |
| POST | `/api/listings/:id/reports` | Báo cáo tin của người khác, một báo cáo / tài khoản / tin |

Các đường dẫn API khác trả JSON lỗi. Phản hồi danh sách có `{items, page, limit, total}`; chi tiết / tạo / sửa có `{listing}`. Tin dùng UUID, không dùng ID số từ danh mục demo cũ. Thời gian dùng ISO 8601 / UTC. Giá và bộ lọc giá dùng số nguyên VNĐ; cú pháp `350k` do frontend chuyển trước khi gửi.

### Bộ lọc danh sách

`q`, `anime`, `category`, `condition`, `location`, `status`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`, `mine`, `saved`.

- `q`, `location` hỗ trợ tiếng Việt không dấu và tìm chuỗi con; `%`, `_` được coi là ký tự thường.
- `anime` khớp chính xác; `category`: `figure`, `merch`, `cosplay`.
- `status`: `active`, `reserved`, `sold`.
- `sort`: `newest` (mặc định), `price-asc`, `price-desc`.
- `page` mặc định 1, tối đa 10.000; `limit` mặc định 20, tối đa 50.
- `mine=true` hoặc `saved=true` cần token. Các điều kiện được kết hợp đồng thời.
- Bộ lọc sai, không hỗ trợ hoặc bị lặp trả 400.

### Tải ảnh trước khi tạo tin

Gửi **byte ảnh trực tiếp**, không dùng multipart hoặc data URL:

```sh
curl -X POST http://127.0.0.1:5173/api/uploads \
  -H "Authorization: Bearer $ANIMARKET_TOKEN" \
  -H 'Content-Type: image/jpeg' \
  --data-binary @frontend/assets/luffy-gear5.jpg
```

Kết quả `{image:{id,url,bytes,width,height}}`. Dùng `image.id` trong `photos` khi đăng tin.

Chỉ nhận JPEG, PNG, WebP khớp nội dung, tối đa 5 MB / yêu cầu và 40 megapixel; từ chối ảnh động. Server xoay ảnh theo EXIF, thu nhỏ tối đa 1600×1600, bỏ metadata và mã hóa lại JPEG. Mỗi tin có 1–3 ảnh không trùng; ảnh phải thuộc chủ tin và chưa gắn với tin khác. Mỗi tài khoản tối đa 300 ảnh / 100 MB, tính cả ảnh chưa gắn tin.

### Tạo / sửa tin

Ví dụ JSON cho `POST /api/listings` với `Content-Type: application/json` và token:

```json
{
  "name": "Figure Luffy Gear 5",
  "anime": "One Piece",
  "character": "Luffy",
  "category": "figure",
  "price": 350000,
  "condition": "Còn mới",
  "location": "Hà Nội",
  "contact": "0901234567",
  "description": "Đã mở hộp trưng bày, đủ phụ kiện và không có lỗi.",
  "details": {"brand": "Banpresto", "scale": "20 cm", "included": "Hộp và đế"},
  "photos": ["UUID_ẢNH_TỪ_API_UPLOAD"],
  "authenticity": "unknown",
  "hasBox": true,
  "defects": "",
  "stock": 1,
  "status": "active"
}
```

- Không gửi `seller`, `sellerId`, `id`, `isDemo`, quyền hoặc thời gian tạo. Máy chủ xác định chủ tin từ phiên.
- `authenticity`: `authentic`, `unofficial`, `unknown`; đây là khai báo của người bán, không phải chứng nhận của nền tảng.
- `details` của figure: `brand`, `scale`, `included`; merchandise: `type`, `dimensions`; cosplay: `type`, `size`, `measurements`, `included`. Giá trị cosplay theo danh sách hiện có trong `shared/listing-store.mjs`.
- `stock`: 0–10.000. `sold` yêu cầu tồn kho 0; `active` / `reserved` yêu cầu tồn kho dương. Khi đổi trạng thái qua PATCH phải gửi tồn kho phù hợp.
- `reserved` yêu cầu `reservedUntil` trong 7 ngày tới. Khi rời trạng thái giữ chỗ phải gửi `reservedUntil:null`. Khi hết hạn, backend tự mở bán lại trước khi trả danh sách / chi tiết. Đây là giữ chỗ thủ công bởi người bán, chưa phải cơ chế khóa tồn kho của checkout.
- Tin đã bán không trả số điện thoại công khai; chủ tin vẫn nhận được số của chính mình để sửa tin.
- `PATCH` nhận trường cần sửa; thay danh sách `photos` hoặc đối tượng `details` sẽ thay toàn bộ trường đó. Gửi đối tượng `details` phù hợp khi đổi danh mục.
- Báo cáo nhận `{"reason":"Lý do ít nhất 10 ký tự"}`. Báo cáo không tự hạ uy tín hoặc tự ẩn tin; giao diện quản trị thuộc giai đoạn 3.

### Lỗi và giới hạn

Lỗi có dạng `{error:{code,message,requestId}}`, kèm header `X-Request-Id`. Mã HTTP: 400 dữ liệu sai, 401 thiếu / hết hạn token, 403 sai quyền / origin, 404 không có dữ liệu, 409 xung đột, 413 quá dung lượng, 415 sai loại dữ liệu, 429 vượt tần suất, 500 lỗi nội bộ, 503 chưa cấu hình backend.

Mặc định tối đa 120 yêu cầu API và ngân sách riêng 600 yêu cầu ảnh mỗi phút / IP và 30 yêu cầu ghi mỗi phút / tài khoản. Giới hạn nằm trong bộ nhớ một tiến trình; cần bộ giới hạn dùng chung khi chạy nhiều instance. Không tin `X-Forwarded-For` từ client. JSON tối đa 32 KB. Không bật CORS cho website ngoài; `APP_ORIGIN` kiểm tra Origin khi trình duyệt có gửi.

## 4. Lưu ảnh và dữ liệu mẫu

- `STORAGE_DRIVER=local`: ảnh nằm ở `.data/uploads`, không được phục vụ trực tiếp từ thư mục. Khi triển khai cần ổ đĩa bền vững và sao lưu, hoặc dùng S3.
- `STORAGE_DRIVER=s3`: cấu hình `S3_BUCKET`, `S3_REGION`, tùy chọn endpoint; thông tin AWS dùng chuỗi cung cấp credentials chuẩn của SDK. Bucket giữ riêng tư; server lấy ảnh qua API kiểm tra quyền. Chưa kiểm chứng bằng bucket thật trong phiên triển khai này.
- Không tự nạp dữ liệu mẫu khi migrate / start. Chỉ nạp vào DB phát triển trống bằng `SEED_DEMO=true npm run db:seed`. Lệnh từ chối khi `NODE_ENV=production` hoặc đã có tin. Tin mẫu có `isDemo=true`, mô tả ghi không giao dịch thật; số điện thoại mẫu không có giá trị liên hệ. Seed không phải tác vụ production và chưa hỗ trợ khôi phục tự động nếu bị gián đoạn giữa chừng.
- Xóa tin xóa liên kết ảnh, yêu thích và báo cáo của tin. File ảnh được giữ riêng tư để tránh xóa nhầm / cho phép gắn lại; ảnh cũ vẫn tính quota. Cần bổ sung dọn ảnh không còn sử dụng, hết hạn và phiên hết hạn trước triển khai công khai. Sao lưu DB và kho ảnh cùng nhau.

## 5. Kiểm thử và giới hạn nghiệm thu

```sh
npm test
```

`tests/backend.test.mjs` chạy migration và SQL bằng PostgreSQL nhúng PGlite trên thư mục tạm, gọi HTTP thật và xử lý ảnh thật; kiểm tra cả đóng / mở lại DB. Không cần Docker cho bộ kiểm thử này. Có thể chạy cùng bộ kiểm thử qua driver `pg` tới PostgreSQL độc lập bằng `TEST_DATABASE_URL=... npm test`. Bộ kiểm thử tạo schema riêng ngẫu nhiên và dọn schema đó khi xong; dùng DB thử nghiệm riêng, không dùng production.

Bằng chứng ngày 08/11/2026: 32/32 kiểm thử đạt trên cả PGlite và PostgreSQL độc lập tạm (18.6, qua `pg`), gồm 13 kiểm thử cũ, 17 nhóm API trong luồng tích hợp và 2 kiểm thử bao ngoài. CLI migrate / tạo tài khoản / seed và khởi động lại tiến trình server giữ 15 tin mẫu cùng ảnh cũng đạt. Xem [báo cáo nghiệm thu](../tests/acceptance-stage2.md). Chưa kiểm chứng bucket S3 thật hoặc triển khai công khai. Môi trường hạn chế mở cổng loopback cần cho phép chạy test HTTP cục bộ.

Trước phát hành: chạy migration và smoke test trên PostgreSQL / kho ảnh mục tiêu; kiểm tra sao lưu, phục hồi, quota và quyền bucket; hoàn thiện xác minh email, khôi phục tài khoản và quản trị trước khi phát hành công khai.

Tài liệu kỹ thuật tham khảo: [node-postgres: truy vấn có tham số](https://node-postgres.com/features/queries), [giao dịch](https://node-postgres.com/features/transactions), [ràng buộc PostgreSQL](https://www.postgresql.org/docs/current/ddl-constraints.html).

## 6. Thao tác trên giao diện

1. Mở Docker Desktop, chạy `docker compose -f database/compose.yaml up -d db`, `npm run db:migrate`, rồi `npm start`. Migration 002 thêm cột mật khẩu; chạy lại không xóa dữ liệu.
2. Mở `http://127.0.0.1:5173`, bấm **Đăng nhập**, chọn **Chưa có tài khoản? Đăng ký**. Dùng tên hiển thị, email và mật khẩu từ 12 đến 128 ký tự.
3. Bấm **Đăng bán**. Chọn 1–3 ảnh, nhập thông tin và đăng tin. Ảnh được tải lên backend; tên người bán lấy từ tài khoản.
4. Mở **Tin của tôi**, bấm vào tin để sửa, đánh dấu đã bán, mở bán lại hoặc xóa sau xác nhận. Chủ tin vẫn thấy số điện thoại của chính mình khi sửa tin đã bán.
5. Bấm trái tim để lưu yêu thích theo tài khoản. Tin có thể xem trên trình duyệt khác kết nối được cùng server. Server hiện chỉ mở trên máy này, chưa phải website công khai.
6. Bấm tên tài khoản để đăng xuất. Phiên tồn tại 7 ngày, lưu bằng cookie HttpOnly, SameSite=Lax; bật Secure khi APP_ORIGIN là HTTPS. Không lưu token trong localStorage.

Mật khẩu băm bằng scrypt với salt ngẫu nhiên; không trả băm hoặc token phiên web trong JSON. Yêu cầu ghi bằng cookie phải có header `X-AniMarket-Request: 1`; giới hạn đăng ký / đăng nhập 10 lần mỗi phút / IP. API Bearer dùng cho công cụ thử vẫn hoạt động. Email chưa được xác minh, chưa có quên mật khẩu. Tài khoản CLI cũ không có mật khẩu: đăng ký web bằng email khác; đăng ký trùng email không thay đổi tài khoản cũ.

Giao diện lọc và phân trang qua server, 20 tin mỗi trang. Khi lỗi mạng, báo lỗi và cho thử lại. Chỉ dùng demo cục bộ khi server xác nhận chưa cấu hình backend. Dữ liệu localStorage cũ được giữ nguyên, không tự nhập vào PostgreSQL.

Kiểm thử mới: `npm test` có 34 kiểm thử đạt. Chạy `node tests/backend-browser-check.mjs` để kiểm tra đăng ký / đăng nhập / đăng xuất, ảnh, vòng đời tin, yêu thích, đọc từ trình duyệt khác, phân trang, lỗi mạng, phiên hết hạn và bố cục 320–1280px trên database tạm. Cần Playwright, hỗ trợ `PLAYWRIGHT_MODULE` và `BROWSER_CHANNEL`.

Tham khảo: [Node.js scrypt](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback), [cookie HttpOnly / SameSite](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).

## 7. Mở rộng MVP ngày 09/11/2026

Migration 003 bổ sung hồ sơ, token xác minh / khôi phục, nhật ký kiểm duyệt và dữ liệu đơn cũ. Migration 004 bổ sung chat, giữ hàng, giao dịch xác nhận hai bên, đánh giá và tin đã xem; giỏ hàng / tạo đơn mới đã ngừng. API / hướng dẫn từng vai trò tại [hướng dẫn MVP](huong-dan-mvp.md). Khởi động lại server sau migration. Giao nhận và tiền hàng do hai bên thỏa thuận, không tích hợp thanh toán hoặc vận chuyển. Xem [luồng chat và giao dịch](chat-va-giao-dich.md). Hộp thư thử chỉ dành cho phát triển; SMTP thật cần cấu hình và nghiệm thu riêng.
