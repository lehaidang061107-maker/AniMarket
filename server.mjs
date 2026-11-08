import http from "node:http";
import { readFile } from "node:fs/promises";

// Chỉ phục vụ các file của website. Không mở các tài liệu hoặc file cấu hình khác.
const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/price.mjs", ["price.mjs", "text/javascript; charset=utf-8"]],
  ["/catalog.mjs", ["catalog.mjs", "text/javascript; charset=utf-8"]],
  ["/listing-store.mjs", ["listing-store.mjs", "text/javascript; charset=utf-8"]],
  ["/market-filters.mjs", ["market-filters.mjs", "text/javascript; charset=utf-8"]],
]);
const port = Number(process.env.PORT || 5173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PORT phải là số nguyên từ 1024 đến 65535.");
const server = http.createServer(async (request, response) => {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.writeHead(405, { Allow:"GET, HEAD" }); response.end(); return;
  }
  let path;
  try { path = new URL(request.url, "http://localhost").pathname; }
  catch { response.writeHead(400); response.end(); return; }
  const asset = /^\/assets\/[a-z0-9-]+\.(jpg|png|webp)$/.exec(path);
  const file = files.get(path) || (asset ? [path.slice(1), `image/${asset[1] === "jpg" ? "jpeg" : asset[1]}`] : null);
  if (!file) { response.writeHead(404); response.end("Not found"); return; }
  try {
    const content = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, { "Content-Type":file[1], "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff" });
    response.end(request.method === "HEAD" ? undefined : content);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500);
    response.end("Cannot read file");
  }
});
server.on("error", error => {
  console.error(error.code === "EADDRINUSE" ? `Cổng ${port} đang được sử dụng. Dừng server cũ bằng Ctrl+C rồi chạy lại.` : error.message);
  process.exitCode = 1;
});
server.listen(port, "127.0.0.1", () => console.log(`AniMarket: http://127.0.0.1:${port}\nDừng server bằng Ctrl+C.`));
