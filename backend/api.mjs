import {randomUUID} from 'node:crypto';
import {socialRoute} from './social-routes.mjs';
import {featureRoute,publicAccountRoute} from './feature-routes.mjs';
import {ApiError,invalid,notFound} from './errors.mjs';
import {authenticate,requireUser,registerAccount,loginAccount,sessionCookie,sessionToken,tokenHash} from './auth.mjs';
import {UUID,object,text,parseFilters} from './validation.mjs';
import {getListing,listListings,writeListing,deleteListing,expireReservations} from './listings.mjs';
import {saveUpload} from './storage.mjs';

export function json(response,status,body,extra={}) {
  response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});
  response.end(body === undefined ? undefined : JSON.stringify(body));
}
async function readBody(request,limit) {
  if (Number(request.headers['content-length']) > limit) throw new ApiError(413,'PAYLOAD_TOO_LARGE','Dữ liệu gửi lên vượt dung lượng cho phép.');
  const chunks=[]; let bytes=0;
  for await (const chunk of request) {
    bytes+=chunk.length;
    if(bytes>limit) throw new ApiError(413,'PAYLOAD_TOO_LARGE','Dữ liệu gửi lên vượt dung lượng cho phép.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function readJson(request) {
  if((request.headers['content-type'] || '').split(';')[0].trim() !== 'application/json') throw new ApiError(415,'UNSUPPORTED_MEDIA_TYPE','Cần gửi Content-Type: application/json.');
  const bytes=await readBody(request,32768);
  let body; try {body=JSON.parse(bytes.toString('utf8'));} catch {invalid('JSON không hợp lệ.');}
  return object(body);
}
export function createApi({db,storage,origin,logger=console.error,rateLimit=120,mailer=null,clientIp=request=>request.socket.remoteAddress}) {
  const rates=new Map();
  function rate(key,limit) {
    const now=Date.now();
    if(rates.size>10000) for(const [key,value] of rates) if(value.until<=now) rates.delete(key);
    let entry=rates.get(key);
    if(!entry || entry.until<=now) {entry={until:now+60000,count:0}; if(rates.size>=20000) throw new ApiError(429,'RATE_LIMIT','Hệ thống đang bận, vui lòng thử lại sau.'); rates.set(key,entry);}
    if(++entry.count>limit) throw new ApiError(429,'RATE_LIMIT','Quá nhiều yêu cầu, vui lòng thử lại sau một phút.');
  }
  return async function handle(request,response,url) {
    if(!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/uploads/')) return false;
    const requestId=randomUUID(); response.setHeader('X-Request-Id',requestId);
    try {
      // Một trang có thể tải 20–60 ảnh; tách khỏi ngân sách gọi API.
      const isImage=url.pathname.startsWith('/uploads/');
      const ip=clientIp(request);
      rate(`${isImage ? 'image' : 'ip'}:${ip}`,isImage ? rateLimit*5 : rateLimit);
      if(!db || !storage) throw new ApiError(503,'BACKEND_NOT_CONFIGURED','Backend chưa được cấu hình. Xem docs/huong-dan/cai-dat.md.');
      const path=url.pathname, method=request.method;
      if(!['GET','HEAD','POST','PATCH','DELETE','PUT'].includes(method)) {
        response.setHeader('Allow','GET, HEAD, POST, PATCH, DELETE, PUT');
        throw new ApiError(405,'METHOD_NOT_ALLOWED','Phương thức không được hỗ trợ.');
      }
      if(origin && request.headers.origin && request.headers.origin !== origin) throw new ApiError(403,'ORIGIN_NOT_ALLOWED','Nguồn yêu cầu không được phép.');
      const mutation=['POST','PATCH','DELETE','PUT'].includes(method);
      // Yêu cầu ghi từ giao diện phải mang dấu hiệu same-origin, kể cả khi thiếu Origin.
      if(mutation && !request.headers.authorization && request.headers['x-animarket-request']!=='1') throw new ApiError(403,'ORIGIN_NOT_ALLOWED','Yêu cầu không hợp lệ. Vui lòng tải lại trang.');
      const secure=origin?.startsWith('https://') || false;
      if(['/api/auth/register','/api/auth/login'].includes(path) && method==='POST') {
        rate(`auth:${ip}`,10);
        let result;
        try {result=await (path.endsWith('/register') ? registerAccount : loginAccount)(db,await readJson(request));}
        catch(error) {
          if(error.code==='23505') throw new ApiError(409,'ACCOUNT_EXISTS','Email đã có tài khoản. Vui lòng đăng nhập hoặc dùng email khác.');
          throw error;
        }
        json(response,path.endsWith('/register') ? 201 : 200,{user:result.user},{'Set-Cookie':sessionCookie(result.token,secure)});return true;
      }
      if(path==='/api/auth/logout' && method==='POST') {
        const token=sessionToken(request);
        if(token) await db.query('DELETE FROM api_sessions WHERE token_hash=$1',[tokenHash(token)]);
        json(response,204,undefined,{'Set-Cookie':sessionCookie('',secure)});return true;
      }
      if(['/api/auth/reset-request','/api/auth/reset','/api/auth/verify'].includes(path) && method==='POST') {
        rate(`account:${ip}`,10);
        if(await publicAccountRoute({db,request,path,readJson,json,response,origin,mailer})) return true;
      }
      const user=await authenticate(db,request);
      if(mutation) {requireUser(user);const social=/^\/api\/(conversations\/[^/]+\/(messages|read)|recent\/)/.test(path);rate(`${social ? 'social' : 'write'}:${user.id}`,social ? 120 : 30);}
      if(path==='/api/health' && method==='GET') {
        const {rows}=await db.query('SELECT version FROM schema_migrations WHERE version=4');
        if(!rows.length) throw new ApiError(503,'MIGRATION_REQUIRED','Cần áp dụng migration trước.');
        json(response,200,{status:'ok'});return true;
      }
      if(await socialRoute({db,user,request,url,readJson,json,response})) return true;
      if(await featureRoute({db,user,request,url,readJson,json,response,origin,mailer})) return true;
      if(path==='/api/me' && method==='GET') {json(response,200,{user:requireUser(user)});return true;}
      if(path==='/api/me/favorites' && method==='GET') {
        requireUser(user);
        const {rows}=await db.query('SELECT listing_id FROM favorites WHERE user_id=$1',[user.id]);
        json(response,200,{ids:rows.map(row=>row.listing_id)});return true;
      }
      if(path==='/api/catalog' && method==='GET') {
        const {rows:categories}=await db.query('SELECT category,count(*)::int AS count FROM listings WHERE hidden_at IS NULL GROUP BY category');
        const {rows:anime}=await db.query('SELECT DISTINCT anime FROM listings WHERE hidden_at IS NULL ORDER BY anime');
        json(response,200,{categories,anime:anime.map(row=>row.anime)});return true;
      }
      if(path==='/api/uploads' && method==='POST') {
        const buffer=await readBody(request,5*1024*1024);
        const image=await saveUpload(db,storage,user.id,buffer,(request.headers['content-type'] || '').split(';')[0].trim());
        json(response,201,{image});return true;
      }
      const image=/^\/uploads\/([0-9a-f-]{36})\.jpg$/.exec(path);
      if(image && UUID.test(image[1]) && ['GET','HEAD'].includes(method)) {
        const {rows:[upload]}=await db.query(`SELECT p.storage_key FROM uploads p WHERE p.id=$1 AND
          (p.owner_id=$2 OR EXISTS(SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id WHERE i.upload_id=p.id AND l.hidden_at IS NULL)
          OR EXISTS(SELECT 1 FROM conversations c WHERE c.cover_upload_id=p.id AND (c.buyer_id=$2 OR c.seller_id=$2 OR ($3 AND EXISTS(SELECT 1 FROM chat_reports r WHERE r.conversation_id=c.id))))
          OR EXISTS(SELECT 1 FROM message_images i JOIN messages m ON m.id=i.message_id JOIN conversations c ON c.id=m.conversation_id WHERE i.upload_id=p.id AND (c.buyer_id=$2 OR c.seller_id=$2 OR ($3 AND EXISTS(SELECT 1 FROM chat_reports r WHERE r.conversation_id=c.id)))))`,[image[1],user?.id ?? null,user?.role==='admin']);
        if(!upload) notFound();
        const buffer=await storage.get(upload.storage_key);
        response.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':buffer.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        response.end(method==='HEAD' ? undefined : buffer);return true;
      }
      if(path==='/api/listings' && method==='GET') {
        const filters=parseFilters(url.searchParams);
        if(filters.mine || filters.saved) requireUser(user);
        await expireReservations(db);
        json(response,200,await listListings(db,{...filters,includeHidden:filters.mine},user));return true;
      }
      if(path==='/api/listings' && method==='POST') {
        json(response,201,{listing:await writeListing(db,user,null,await readJson(request))});return true;
      }
      const match=/^\/api\/listings\/([^/]+)(?:\/(favorite|reports))?$/.exec(path);
      if(!match || !UUID.test(match[1])) notFound();
      const [,id,action]=match;
      if(!action && method==='GET') {
        await expireReservations(db);
        json(response,200,{listing:await getListing(db,id,user)});return true;
      }
      if(!action && method==='PATCH') {
        json(response,200,{listing:await writeListing(db,user,id,await readJson(request))});return true;
      }
      if(!action && method==='DELETE') {
        await deleteListing(db,user,id);json(response,204);return true;
      }
      if(action==='favorite' && ['PUT','DELETE'].includes(method)) {
        await getListing(db,id);
        if(method==='PUT') await db.query('INSERT INTO favorites(user_id,listing_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[user.id,id]);
        else await db.query('DELETE FROM favorites WHERE user_id=$1 AND listing_id=$2',[user.id,id]);
        json(response,204);return true;
      }
      if(action==='reports' && method==='POST') {
        const listing=await getListing(db,id);
        if(listing.sellerId===user.id) invalid('Không thể báo cáo tin của chính mình.');
        const body=await readJson(request);
        if(Object.keys(body).some(key=>key!=='reason')) invalid('Báo cáo có trường không được phép.');
        const reason=text(body.reason,'Lý do báo cáo',10,1000), reportId=randomUUID();
        await db.query('INSERT INTO reports(id,reporter_id,listing_id,reason) VALUES($1,$2,$3,$4)',[reportId,user.id,id,reason]);
        json(response,201,{report:{id:reportId,status:'open'}});return true;
      }
      throw new ApiError(405,'METHOD_NOT_ALLOWED','Phương thức không được hỗ trợ cho đường dẫn này.');
    } catch(error) {
      let status=error.status || 500, code=error.code || 'INTERNAL_ERROR', message=error.message;
      if(error.code==='23505') {status=409;code='CONFLICT';message='Dữ liệu đã tồn tại hoặc ảnh đã được sử dụng.';}
      else if(error.code==='23503') {status=409;code='CONFLICT';message='Dữ liệu liên quan đã thay đổi, vui lòng tải lại.';}
      else if(!(error instanceof ApiError)) {
        if(status===500) {code='INTERNAL_ERROR';message='Máy chủ gặp lỗi, vui lòng thử lại sau.';}
        logger({requestId,code:error.code || error.name});
      }
      if(!request.complete) {response.setHeader('Connection','close');request.resume();}
      if(!response.headersSent) json(response,status,{error:{code,message,requestId}},status===429 ? {'Retry-After':'60'} : {});
      else response.end();
      return true;
    }
  };
}
