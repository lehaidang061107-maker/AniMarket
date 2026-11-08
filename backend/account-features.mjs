import {randomBytes,randomUUID,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {tokenHash,requireUser} from './auth.mjs';
import {ApiError,invalid,notFound} from './errors.mjs';
import {text,object,UUID} from './validation.mjs';
const derive=promisify(scrypt), options={N:32768,r:8,p:3,maxmem:64*1024*1024};
function only(input,keys) {if(Object.keys(object(input)).some(k=>!keys.includes(k))) invalid('Thông tin có trường không được phép.');return input;}
export async function getProfile(db,user) {
 requireUser(user);
 const {rows:[profile]}=await db.query('SELECT id,email,display_name,role,bio,location,email_verified_at,created_at FROM users WHERE id=$1',[user.id]);
 return {profile};
}
export async function updateProfile(db,user,input) {
 const b=only(input,['name','bio','location']);
 await db.query('UPDATE users SET display_name=$2,bio=$3,location=$4 WHERE id=$1',[user.id,text(b.name,'Tên',2,50),text(b.bio ?? '','Giới thiệu',0,500),text(b.location ?? '','Khu vực',0,80)]);
 return getProfile(db,user);
}
export async function sellerProfile(db,id) {
 if(!UUID.test(id)) notFound();
 const {rows:[profile]}=await db.query(`SELECT u.id,u.display_name,u.bio,u.location,u.created_at,u.email_verified_at IS NOT NULL AS "emailVerified",(SELECT count(*)::int FROM listings l WHERE l.seller_id=u.id AND l.hidden_at IS NULL) AS "listingCount" FROM users u WHERE u.id=$1`,[id]);
 if(!profile) notFound();return {profile};
}
// Hộp thư phát triển nằm ngoài danh sách file được web phục vụ.
// Có thể inject mailer cho SMTP khi triển khai; tuyệt đối không trả token qua API.
export async function createMailer(env=process.env) {
 if(env.MAIL_DRIVER==='smtp') {
  if(!env.SMTP_HOST || !env.MAIL_FROM || !env.SMTP_USER || !env.SMTP_PASS) throw new Error('Cần cấu hình SMTP_HOST, SMTP_USER, SMTP_PASS và MAIL_FROM.');
  const port=Number(env.SMTP_PORT || 587);
  if(![465,587].includes(port)) throw new Error('SMTP_PORT phải là 465 hoặc 587 với TLS.');
  const {default:nodemailer}=await import('nodemailer');
  const transport=nodemailer.createTransport({host:env.SMTP_HOST,port,secure:port===465,requireTLS:true,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true});
  return {mode:'smtp',send:message=>transport.sendMail({from:env.MAIL_FROM,to:{address:message.to},subject:message.subject,text:`${message.subject}\n\nMở liên kết sau để tiếp tục:\n${message.url}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`}),close:()=>transport.close()};
 }
 if(env.NODE_ENV==='production') return null;
 const directory=resolve(env.MAIL_OUTBOX_DIR || '.data/mail');
 return {mode:'outbox',async send(message) {
  await mkdir(directory,{recursive:true});
  await writeFile(resolve(directory,`${Date.now()}-${randomUUID()}.json`),JSON.stringify(message,null,2),{mode:0o600,flag:'wx'});
 }};
}
export async function sendAccountAction(db,{user,input,purpose,origin,mailer}) {
 if(!mailer) throw new ApiError(503,'MAIL_NOT_CONFIGURED','Chưa cấu hình dịch vụ gửi email.');
 let target;
 if(purpose==='verify') {
  requireUser(user);only(input,[]);
  target=(await db.query('SELECT id,email,email_verified_at FROM users WHERE id=$1',[user.id])).rows[0];
  if(target.email_verified_at) return;
 } else {
  const b=only(input,['email']),email=text(b.email,'Email',3,254).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Email không hợp lệ.');
  target=(await db.query('SELECT id,email FROM users WHERE email=$1 AND password_hash IS NOT NULL',[email])).rows[0];
 }
 if(!target) return; // Cùng phản hồi cho email không tồn tại.
 const token=randomBytes(32).toString('base64url');
 const hash=tokenHash(token);
 await db.transaction(async c=>{
  await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[target.id]);
  await c.query('DELETE FROM account_actions WHERE user_id=$1 AND purpose=$2',[target.id,purpose]);
  await c.query('INSERT INTO account_actions(token_hash,user_id,purpose,expires_at) VALUES ($1,$2,$3,$4)',[hash,target.id,purpose,new Date(Date.now()+(purpose==='reset' ? 30 : 60)*60000).toISOString()]);
 });
 try {await mailer.send({to:target.email,subject:purpose==='reset' ? 'Đặt lại mật khẩu AniMarket' : 'Xác minh email AniMarket',url:`${origin || 'http://127.0.0.1:5173'}/#${purpose}=${token}`});}
 catch(error) {await db.query('DELETE FROM account_actions WHERE token_hash=$1',[hash]);throw new ApiError(503,'MAIL_UNAVAILABLE','Chưa gửi được email. Vui lòng thử lại sau.');}
}
export async function consumeAction(db,purpose,input) {
 const b=only(input,purpose==='reset' ? ['token','password'] : ['token']);
 if(!/^[A-Za-z0-9_-]{43}$/.test(b.token || '')) invalid('Liên kết không hợp lệ.');
 let passwordHash;
 if(purpose==='reset') {
  if(typeof b.password!=='string' || b.password.length<12 || b.password.length>128) invalid('Mật khẩu cần từ 12 đến 128 ký tự.');
  const salt=randomBytes(16).toString('hex');passwordHash=`${salt}:${Buffer.from(await derive(b.password,salt,64,options)).toString('hex')}`;
 }
 await db.transaction(async c=>{
  const {rows:[candidate]}=await c.query('SELECT user_id FROM account_actions WHERE token_hash=$1 AND purpose=$2 AND expires_at>now()',[tokenHash(b.token),purpose]);
  if(!candidate) throw new ApiError(400,'INVALID_LINK','Liên kết đã hết hạn hoặc đã được sử dụng.');
  await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[candidate.user_id]);
  const {rows:[action]}=await c.query('SELECT * FROM account_actions WHERE token_hash=$1 AND purpose=$2 AND expires_at>now() FOR UPDATE',[tokenHash(b.token),purpose]);
  if(!action) throw new ApiError(400,'INVALID_LINK','Liên kết đã hết hạn hoặc đã được sử dụng.');
  if(purpose==='reset') {
   await c.query('UPDATE users SET password_hash=$2 WHERE id=$1',[action.user_id,passwordHash]);
   await c.query('DELETE FROM api_sessions WHERE user_id=$1',[action.user_id]);
   await c.query('DELETE FROM account_actions WHERE user_id=$1',[action.user_id]);
  } else {
   await c.query('UPDATE users SET email_verified_at=now() WHERE id=$1',[action.user_id]);
   await c.query('DELETE FROM account_actions WHERE token_hash=$1',[tokenHash(b.token)]);
  }
 });
}
