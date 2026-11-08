import {randomUUID} from 'node:crypto';
import {ApiError,invalid,notFound,forbidden} from './errors.mjs';
import {UUID,text,object} from './validation.mjs';

export async function cart(db,user) {
 const {rows:items}=await db.query(`SELECT c.listing_id AS id,c.quantity,l.name,l.price,l.stock,l.status,l.is_demo AS "isDemo",l.hidden_at IS NOT NULL AS hidden,l.seller_id AS "sellerId",u.display_name AS seller,
 (SELECT '/uploads/'||p.storage_key FROM listing_images i JOIN uploads p ON p.id=i.upload_id WHERE i.listing_id=l.id ORDER BY i.position LIMIT 1) AS photo
 FROM cart_items c JOIN listings l ON l.id=c.listing_id JOIN users u ON u.id=l.seller_id WHERE c.user_id=$1 ORDER BY l.seller_id,l.id`,[user.id]);
 return {items,total:items.reduce((n,i)=>n+i.price*i.quantity,0)};
}
export async function putCart(db,user,id,input) {
 if(!UUID.test(id)) notFound();
 if(Object.keys(object(input)).some(k=>k!=='quantity') || !Number.isInteger(input.quantity) || input.quantity<1 || input.quantity>20) invalid('Số lượng cần từ 1 đến 20.');
 await db.transaction(async c=>{
  await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user.id]);
  const {rows:[l]}=await c.query('SELECT * FROM listings WHERE id=$1 FOR UPDATE',[id]);
  if(!l || l.hidden_at) notFound();
  if(l.seller_id===user.id) invalid('Bạn không thể mua tin của chính mình.');
  if(l.is_demo) invalid('Tin mẫu chỉ để minh họa, không thể đặt hàng.');
  if(l.status!=='active' || l.stock<input.quantity) throw new ApiError(409,'OUT_OF_STOCK','Món đồ không còn đủ số lượng để mua.');
  await c.query('INSERT INTO cart_items(user_id,listing_id,quantity) VALUES ($1,$2,$3) ON CONFLICT(user_id,listing_id) DO UPDATE SET quantity=EXCLUDED.quantity',[user.id,id,input.quantity]);
 });
 return cart(db,user);
}
async function orderDetails(c,id,user) {
 const {rows:[o]}=await c.query(`SELECT o.*,b.display_name AS buyer,s.display_name AS seller FROM orders o JOIN users b ON b.id=o.buyer_id JOIN users s ON s.id=o.seller_id WHERE o.id=$1`,[id]);
 if(!o) notFound();
 if(o.buyer_id!==user.id && o.seller_id!==user.id) forbidden();
 o.total=Number(o.total);
 o.items=(await c.query('SELECT listing_id AS id,name,unit_price AS price,quantity FROM order_items WHERE order_id=$1 ORDER BY name',[id])).rows;
 return o;
}
export async function orders(db,user) {
 const {rows}=await db.query('SELECT id FROM orders WHERE buyer_id=$1 OR seller_id=$1 ORDER BY created_at DESC LIMIT 100',[user.id]);
 const items=[];for(const r of rows) items.push(await orderDetails(db,r.id,user));
 return {items};
}
export async function checkout(db,user,input) {
 const b=object(input);
 if(Object.keys(b).some(k=>!['checkoutId','recipient','phone','address','note','prices'].includes(k))) invalid('Thông tin đặt hàng có trường không hợp lệ.');
 if(!UUID.test(b.checkoutId || '')) invalid('Mã đặt hàng không hợp lệ.');
 const recipient=text(b.recipient,'Tên người nhận',2,80), phone=text(b.phone,'Điện thoại',9,20),address=text(b.address,'Địa chỉ',10,300),note=text(b.note ?? '','Ghi chú',0,500);
 if(!/^\+?[0-9 ()-]{9,20}$/.test(phone) || phone.replace(/\D/g,'').length<9) invalid('Điện thoại không hợp lệ.');
 const prices=object(b.prices);
 return db.transaction(async c=>{
  // Tuần tự hóa checkout của cùng người mua, kể cả hai lần bấm đồng thời.
  await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user.id]);
  const old=(await c.query('SELECT id FROM orders WHERE buyer_id=$1 AND checkout_id=$2',[user.id,b.checkoutId])).rows;
  if(old.length) {const result=[];for(const o of old)result.push(await orderDetails(c,o.id,user));return {orders:result};}
  const {rows:lines}=await c.query(`SELECT l.*,c.quantity FROM cart_items c JOIN listings l ON l.id=c.listing_id WHERE c.user_id=$1 ORDER BY l.id FOR UPDATE OF l,c`,[user.id]);
  if(!lines.length) invalid('Giỏ hàng đang trống.');
  if(lines.length>50) invalid('Mỗi lần đặt tối đa 50 món.');
  const grouped=new Map();
  for(const l of lines) {
   if(l.hidden_at || l.is_demo || l.seller_id===user.id || l.status!=='active' || l.stock<l.quantity) throw new ApiError(409,'OUT_OF_STOCK',`${l.name} đã thay đổi hoặc không còn đủ số lượng. Vui lòng kiểm tra lại giỏ hàng.`);
   if(prices[l.id]!==l.price) throw new ApiError(409,'PRICE_CHANGED',`Giá của ${l.name} đã thay đổi. Vui lòng tải lại giỏ hàng trước khi đặt.`);
   if(!grouped.has(l.seller_id)) grouped.set(l.seller_id,[]);grouped.get(l.seller_id).push(l);
  }
  const result=[];
  for(const [seller,items] of grouped) {
   const id=randomUUID(), total=items.reduce((n,l)=>n+l.price*l.quantity,0);
   await c.query('INSERT INTO orders(id,checkout_id,buyer_id,seller_id,recipient,phone,address,note,total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,b.checkoutId,user.id,seller,recipient,phone,address,note,total]);
   for(const l of items) {
    await c.query('INSERT INTO order_items(id,order_id,listing_id,name,unit_price,quantity) VALUES ($1,$2,$3,$4,$5,$6)',[randomUUID(),id,l.id,l.name,l.price,l.quantity]);
    await c.query("UPDATE listings SET stock=stock-$2,status=CASE WHEN stock=$2 THEN 'sold' ELSE 'active' END,updated_at=now() WHERE id=$1",[l.id,l.quantity]);
   }
   result.push(await orderDetails(c,id,user));
  }
  await c.query('DELETE FROM cart_items WHERE user_id=$1',[user.id]);
  return {orders:result};
 });
}
export async function updateOrder(db,user,id,input) {
 if(!UUID.test(id)) notFound();
 if(Object.keys(object(input)).some(k=>k!=='status')) invalid('Chỉ được cập nhật trạng thái đơn.');
 return db.transaction(async c=>{
  const {rows:[o]}=await c.query('SELECT * FROM orders WHERE id=$1 FOR UPDATE',[id]);
  if(!o) notFound();
  const buyer=o.buyer_id===user.id,seller=o.seller_id===user.id;
  if(!buyer && !seller) forbidden();
  const next=input.status;
  const allowed=(seller && o.status==='pending' && next==='confirmed') || (seller && o.status==='confirmed' && next==='shipped') || (buyer && o.status==='shipped' && next==='completed') || (['pending','confirmed'].includes(o.status) && next==='cancelled');
  if(!allowed) throw new ApiError(409,'INVALID_TRANSITION','Không thể đổi trạng thái đơn theo cách này.');
  if(next==='cancelled') {
   const {rows:items}=await c.query('SELECT listing_id,quantity FROM order_items WHERE order_id=$1 AND listing_id IS NOT NULL ORDER BY listing_id',[id]);
   for(const i of items) await c.query("UPDATE listings SET stock=stock+$2,status=CASE WHEN status='sold' THEN 'active' ELSE status END,updated_at=now() WHERE id=$1",[i.listing_id,i.quantity]);
  }
  await c.query('UPDATE orders SET status=$2,updated_at=now() WHERE id=$1',[id,next]);
  return {order:await orderDetails(c,id,user)};
 });
}
