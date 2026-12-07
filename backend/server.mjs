import http from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createApi } from "./api.mjs";

// Chỉ phục vụ các file của website (frontend/ và shared/). Không mở tài liệu hoặc file cấu hình khác.
const html = "text/html; charset=utf-8", css = "text/css; charset=utf-8", js = "text/javascript; charset=utf-8";
const files = new Map([
  ["/", ["frontend/index.html", html]],
  ["/index.html", ["frontend/index.html", html]],
  ["/style.css", ["frontend/style.css", css]],
  ...["app.js", "social-ui.mjs", "commerce-ui.mjs", "marketplace-ui.mjs", "api-client.mjs"].map(name => [`/${name}`, [`frontend/${name}`, js]]),
  ...["price.mjs", "catalog.mjs", "listing-store.mjs", "market-filters.mjs"].map(name => [`/shared/${name}`, [`shared/${name}`, js]]),
]);
const projectRoot = new URL("../", import.meta.url);
export function createServer(options = {}) {
  const api = createApi(options);
  return http.createServer(async (request, response) => {
    let url;
    try { url = new URL(request.url, "http://localhost"); }
    catch { response.writeHead(400); response.end(); return; }
    if (await api(request, response, url)) return;
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405, { Allow:"GET, HEAD" }); response.end(); return;
    }
    const path = url.pathname;
    const asset = /^\/assets\/[a-z0-9-]+\.(jpg|png|webp)$/.exec(path);
    const file = (/^\/tin\/[0-9a-f-]{36}$/.test(path) || /^\/nguoi-ban\/[0-9a-f-]{36}$/.test(path) ? files.get('/') : null) || files.get(path) || (asset ? [`frontend${path}`, `image/${asset[1] === "jpg" ? "jpeg" : asset[1]}`] : null);
    if (!file) { response.writeHead(404); response.end("Not found"); return; }
    try {
      const content = await readFile(new URL(file[0], projectRoot));
      response.writeHead(200, { "Content-Type":file[1], "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff" });
      response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      response.end("Cannot read file");
    }
  });
}

async function main() {
  const port = Number(process.env.PORT || 5173);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PORT phải là số nguyên từ 1024 đến 65535.");
  let db, storage, mailer;
  if (process.env.DATABASE_URL) {
    const { openDatabase } = await import("./database.mjs");
    const { createStorage } = await import("./storage.mjs");
    db = await openDatabase();
    try {
      const { rows } = await db.query("SELECT version FROM schema_migrations WHERE version=4");
      if (!rows.length) throw new Error("Cần chạy npm run db:migrate trước.");
      storage = await createStorage(process.env, db);
    } catch (error) { await db.close(); throw error; }
  }
  if(db) { const {createMailer}=await import('./account-features.mjs');mailer=await createMailer(); }
  const server = createServer({db,storage,mailer,origin:process.env.APP_ORIGIN});
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;
  server.on("error", async error => {
    console.error(error.code === "EADDRINUSE" ? `Cổng ${port} đang được sử dụng. Dừng server cũ bằng Ctrl+C rồi chạy lại.` : error.message);
    await db?.close(); storage?.close?.(); mailer?.close?.(); process.exitCode = 1;
  });
  server.listen(port, process.env.HOST || "127.0.0.1", () => console.log(`AniMarket: http://127.0.0.1:${port}\nBackend: ${db ? "PostgreSQL" : "chưa cấu hình (giao diện demo vẫn hoạt động)"}\nDừng server bằng Ctrl+C.`));
  const stop = () => server.close(async () => {await db?.close(); storage?.close?.(); mailer?.close?.();});
  process.once("SIGTERM", stop); process.once("SIGINT", stop);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => {
  console.error("Không khởi động được backend:", error.code || error.message);
  process.exitCode = 1;
});
