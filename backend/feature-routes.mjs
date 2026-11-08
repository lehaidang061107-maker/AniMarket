import {orders,updateOrder} from './commerce.mjs';
import {getProfile,updateProfile,sellerProfile,sendAccountAction,consumeAction} from './account-features.mjs';
import {getReports,reviewReport,moderateListing} from './moderation.mjs';
import {listListings} from './listings.mjs';
import {parseFilters,UUID} from './validation.mjs';
import {requireUser} from './auth.mjs';
import {notFound,ApiError} from './errors.mjs';
export async function featureRoute({db,user,request,url,readJson,json,response,origin,mailer}) {
 const path=url.pathname,method=request.method;
 if(path==='/api/me/profile' && ['GET','PATCH'].includes(method)) {
  requireUser(user);json(response,200,await (method==='GET' ? getProfile(db,user) : updateProfile(db,user,await readJson(request))));return true;
 }
 const seller=/^\/api\/sellers\/([^/]+)(\/listings)?$/.exec(path);
 if(seller && method==='GET') {
  await sellerProfile(db,seller[1]);
  if(seller[2]) json(response,200,await listListings(db,{...parseFilters(url.searchParams),mine:false,saved:false,sellerId:seller[1]},user));
  else json(response,200,await sellerProfile(db,seller[1]));return true;
 }
 if(path==='/api/auth/verification-request' && method==='POST') {
  requireUser(user);await sendAccountAction(db,{user,input:await readJson(request),purpose:'verify',origin,mailer});json(response,202,{message:mailer?.mode==='outbox' ? 'Email thử đã lưu trong hộp thư phát triển, chưa gửi ra ngoài.' : 'Đã gửi hướng dẫn xác minh email.'});return true;
 }
 if(path==='/api/cart' || path.startsWith('/api/cart/') || (path==='/api/orders' && method==='POST')) throw new ApiError(410,'CART_RETIRED','Giỏ hàng đã được thay bằng chat và đề nghị giao dịch.');
 if(path==='/api/orders' && method==='GET') {requireUser(user);json(response,200,await orders(db,user));return true;}
 const order=/^\/api\/orders\/([^/]+)$/.exec(path);
 if(order && method==='PATCH') {requireUser(user);json(response,200,await updateOrder(db,user,order[1],await readJson(request)));return true;}
 if(path==='/api/admin/reports' && method==='GET') {json(response,200,await getReports(db,user,url.searchParams));return true;}
 const report=/^\/api\/admin\/reports\/([^/]+)$/.exec(path);
 if(report && method==='PATCH') {await reviewReport(db,user,report[1],await readJson(request));json(response,204);return true;}
 const listing=/^\/api\/admin\/listings\/([^/]+)$/.exec(path);
 if(listing && method==='PATCH') {await moderateListing(db,user,listing[1],await readJson(request));json(response,204);return true;}
 return false;
}
export async function publicAccountRoute({db,request,path,readJson,json,response,origin,mailer}) {
 if(!['/api/auth/reset-request','/api/auth/reset','/api/auth/verify'].includes(path) || request.method!=='POST') return false;
 const input=await readJson(request);
 if(path==='/api/auth/reset-request') {
  await sendAccountAction(db,{input,purpose:'reset',origin,mailer});json(response,202,{message:mailer?.mode==='outbox' ? 'Nếu email có tài khoản, hướng dẫn đã lưu trong hộp thư phát triển, chưa gửi ra ngoài.' : 'Nếu email có tài khoản, hướng dẫn đặt lại mật khẩu sẽ được gửi.'});
 } else {await consumeAction(db,path.endsWith('/verify') ? 'verify' : 'reset',input);json(response,200,{message:path.endsWith('/verify') ? 'Email đã được xác minh.' : 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.'});}
 return true;
}
