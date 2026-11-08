# Ghi chú chạy AniMarket

## Kết nối PostgreSQL trong Beekeeper Studio

| Mục | Giá trị |
| --- | --- |
| Loại kết nối | Postgres |
| Host | `127.0.0.1` |
| Port | `5433` |
| User | `animarket` |
| Password | `animarket_local_only` |
| Database | `animarket` |

Mật khẩu trên chỉ dành cho database phát triển trên máy, theo `compose.yaml`.

## Mỗi lần mở dự án

1. Mở Docker Desktop, chờ Engine running.
2. Mở Terminal trong VS Code, tại thư mục AniMarket:

   ```sh
   docker compose up -d db
   npm start
   ```

3. Mở web tại http://127.0.0.1:5173 — cổng 5500 của Live Server không chạy backend.

Giữ Terminal chạy web mở. Không cần mở Beekeeper để web hoạt động; Beekeeper chỉ dùng để xem dữ liệu.

Kiểm tra API: http://127.0.0.1:5173/api/health — kết quả đúng là `{"status":"ok"}`.

## Khi kết thúc

- Bấm Ctrl+C trong Terminal đang chạy web.
- Nếu muốn dừng PostgreSQL, chạy `docker compose stop db`. Dữ liệu vẫn được giữ.

Hướng dẫn thêm: [API, Docker và SQL](docs/thao-tac-backend.md).
