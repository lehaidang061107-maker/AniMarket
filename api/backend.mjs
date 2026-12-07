import { createApi, json } from '../backend/api.mjs';
import { createMailer } from '../backend/account-features.mjs';
import { migrate, openDatabase } from '../backend/database.mjs';
import { createStorage } from '../backend/storage.mjs';

let api;

async function init() {
  const env = process.env;
  const origin = env.APP_ORIGIN || (env.VERCEL_ENV === 'preview'
    ? `https://${env.VERCEL_URL}`
    : `https://${env.VERCEL_PROJECT_PRODUCTION_URL || 'animarket-nu.vercel.app'}`);
  const db = await openDatabase(env.DATABASE_URL || env.POSTGRES_URL);
  try {
    await migrate(db);
    const storage = await createStorage({...env,
      STORAGE_DRIVER: env.STORAGE_DRIVER === 's3' ? 's3' : 'postgres'}, db);
    const mailer = await createMailer({...env, NODE_ENV: 'production'});
    return createApi({db, storage, mailer, origin,
      clientIp: request => request.headers['x-vercel-forwarded-for'] || request.socket.remoteAddress});
  } catch (error) {
    await db.close();
    throw error;
  }
}

export default async function handler(request, response) {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/api/backend') {
    const path = url.searchParams.get('_animarket_path');
    if (path && /^\/(api|uploads)\/[a-z0-9/_.-]+$/i.test(path)) url.pathname = path;
  }
  url.searchParams.delete('_animarket_path');
  if (url.pathname === '/api/backend') {
    return json(response, 404, {error:{code:'NOT_FOUND',message:'Không tìm thấy đường dẫn.'}});
  }
  api ??= init().catch(error => {
    api = undefined;
    throw error;
  });
  let handle;
  try {
    handle = await api;
  } catch (error) {
    console.error('AniMarket initialization:', error.code || error.message);
    return json(response, 503, {error:{code:'BACKEND_UNAVAILABLE',message:'Backend chưa kết nối được PostgreSQL.'}});
  }
  if (!(await handle(request, response, url))) {
    json(response, 404, {error:{code:'NOT_FOUND',message:'Không tìm thấy đường dẫn.'}});
  }
}
