import { randomUUID, randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ApiError, invalid } from './errors.mjs';
import { text } from './validation.mjs';
export const tokenHash = token => createHash('sha256').update(token).digest('hex');
const derive = promisify(scrypt);
const scryptOptions = {N:32768,r:8,p:3,maxmem:64*1024*1024};
const cookieName = 'animarket_session';
export function sessionToken(request) {
  if (request.headers.authorization) {
    if (!/^Bearer [A-Za-z0-9_-]{43}$/.test(request.headers.authorization)) throw new ApiError(401,'UNAUTHORIZED','Khóa truy cập không hợp lệ.');
    return request.headers.authorization.slice(7);
  }
  const token = (request.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  return /^[A-Za-z0-9_-]{43}$/.test(token || '') ? token : null;
}
export function sessionCookie(token, secure=false) {
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? 7*86400 : 0}${secure ? '; Secure' : ''}`;
}
function credentials(input,register=false) {
  if (Object.keys(input).some(k=>!['email','password',...(register ? ['name'] : [])].includes(k))) invalid('Thông tin tài khoản có trường không được hỗ trợ.');
  const email = text(input.email,'Email',3,254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Email không hợp lệ.');
  if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 128) invalid('Mật khẩu cần từ 12 đến 128 ký tự.');
  return {email,password:input.password,...(register ? {name:text(input.name,'Tên',2,50)} : {})};
}
async function createSession(client,user) {
  const token=randomBytes(32).toString('base64url');
  await client.query('INSERT INTO api_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,$3)',[tokenHash(token),user.id,new Date(Date.now()+7*86400000).toISOString()]);
  return {user,token};
}
export async function registerAccount(db,input) {
  const {email,password,name}=credentials(input,true);
  const salt=randomBytes(16).toString('hex');
  const hash=Buffer.from(await derive(password,salt,64,scryptOptions)).toString('hex');
  return db.transaction(async client=>{
    const {rows:[user]}=await client.query('INSERT INTO users(id,email,display_name,password_hash) VALUES ($1,$2,$3,$4) RETURNING id,display_name,role',[randomUUID(),email,name,`${salt}:${hash}`]);
    return createSession(client,user);
  });
}
export async function loginAccount(db,input) {
  const {email,password}=credentials(input);
  const {rows:[record]}=await db.query('SELECT id,display_name,role,password_hash FROM users WHERE email=$1',[email]);
  // Cả email chưa tồn tại và tài khoản CLI đều chạy cùng phép băm.
  const [salt,expected]=record?.password_hash?.split(':') || ['0'.repeat(32),'0'.repeat(128)];
  const actual=Buffer.from(await derive(password,salt,64,scryptOptions));
  if (!timingSafeEqual(actual,Buffer.from(expected,'hex')) || !record?.password_hash) throw new ApiError(401,'INVALID_CREDENTIALS','Email hoặc mật khẩu không đúng.');
  const {password_hash,...user}=record;
  return createSession(db,user);
}
export async function provisionUser(db,email,name) {
  email = text(email,'Email',3,254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Email không hợp lệ.');
  name = text(name,'Tên',2,50);
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now()+7*86400000).toISOString();
  const user = await db.transaction(async client => {
    const {rows:[user]} = await client.query('INSERT INTO users(id,email,display_name) VALUES ($1,$2,$3) ON CONFLICT(email) DO UPDATE SET display_name=EXCLUDED.display_name RETURNING id, display_name',[randomUUID(),email,name]);
    await client.query('INSERT INTO api_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,$3)',[tokenHash(token),user.id,expiresAt]);
    return user;
  });
  return {user,token,expiresAt};
}
export async function authenticate(db,request) {
  const token = sessionToken(request);
  if (!token) return null;
  const {rows:[user]} = await db.query('SELECT u.id,u.display_name,u.role FROM api_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at > now()',[tokenHash(token)]);
  if (!user) throw new ApiError(401,'UNAUTHORIZED','Khóa truy cập không hợp lệ hoặc đã hết hạn.');
  return user;
}
export function requireUser(user) {
  if (!user) throw new ApiError(401,'UNAUTHORIZED','Vui lòng đăng nhập để tiếp tục.');
  return user;
}
