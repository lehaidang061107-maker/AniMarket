import {randomUUID} from 'node:crypto';
import {ApiError,invalid,notFound,forbidden} from './errors.mjs';
import {UUID,text} from './validation.mjs';
import {conversation,writable,fields} from './chat.mjs';
async function event(q,id,user,content){await q.query("INSERT INTO messages(conversation_id,sender_id,client_id,content,kind) VALUES ($1,$2,$3,$4,'system')",[id,user.id,randomUUID(),content]);}
export async function expireOffers(db) {await db.query("UPDATE trades SET status='expired',updated_at=now() WHERE status='proposed' AND (expires_at<=now() OR NOT EXISTS(SELECT 1 FROM listings l WHERE l.id=trades.listing_id AND l.hidden_at IS NULL))");}
export async function heldQuantity(db,id) {return (await db.query("SELECT coalesce(sum(quantity),0)::int AS n FROM trades WHERE listing_id=$1 AND status IN ('accepted','problem')",[id])).rows[0].n;}
async function listing(db,id) {
 const {rows:[l]}=await db.query('SELECT * FROM listings WHERE id=$1 FOR UPDATE',[id]);
 if(!l || l.hidden_at)notFound();return l;
}
export async function propose(db,user,id,b) {
 fields(b,['clientId','price','quantity','delivery','note']);if(!UUID.test(b.clientId || ''))invalid('Mã đề nghị không hợp lệ.');
 if(!Number.isInteger(b.price) || b.price<1000 || b.price>100000000 || !Number.isInteger(b.quantity) || b.quantity<1 || b.quantity>20)invalid('Giá hoặc số lượng không hợp lệ.');
 const delivery=text(b.delivery,'Giao nhận',2,300),note=text(b.note ?? '','Ghi chú',0,500);
 return db.transaction(async q=>{
  const c=await conversation(q,user,id,true);if(c.seller_id!==user.id)forbidden();writable(c);
  const old=(await q.query('SELECT * FROM trades WHERE seller_id=$1 AND client_id=$2',[user.id,b.clientId])).rows[0];if(old) {if(old.conversation_id!==id)invalid('Mã đề nghị đã được dùng.');if(old.price!==b.price || old.quantity!==b.quantity || old.delivery!==delivery || old.note!==note)throw new ApiError(409,'OFFER_REUSED','Mã đề nghị đã dùng cho nội dung khác. Hãy tải lại giao dịch.');return old;}
  const l=await listing(q,c.listing_id);
  if(l.is_demo)invalid('Tin mẫu không thể ghi nhận giao dịch.');
  if(l.status!=='active' || l.stock-await heldQuantity(q,l.id)<b.quantity)throw new ApiError(409,'OUT_OF_STOCK','Món đồ không còn đủ số lượng để đề nghị.');
  await q.query("UPDATE trades SET status='expired' WHERE conversation_id=$1 AND status='proposed' AND expires_at<=now()",[id]);
  const active=(await q.query("SELECT status FROM trades WHERE conversation_id=$1 AND status IN ('accepted','problem')",[id])).rows[0];
  if(active)throw new ApiError(409,'TRADE_ACTIVE','Hãy xử lý giao dịch đang có trước khi tạo đề nghị khác.');
  await q.query("UPDATE trades SET status='cancelled',updated_at=now() WHERE conversation_id=$1 AND status='proposed'",[id]);
  const {rows:[trade]}=await q.query('INSERT INTO trades(id,conversation_id,listing_id,buyer_id,seller_id,client_id,name,price,quantity,delivery,note,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *',[randomUUID(),id,l.id,c.buyer_id,c.seller_id,b.clientId,l.name,b.price,b.quantity,delivery,note,new Date(Date.now()+86400000).toISOString()]);
  await event(q,id,user,`Đề nghị giao dịch: ${trade.name} × ${trade.quantity}, ${trade.price} VNĐ / món. Mở thẻ đề nghị để phản hồi.`);
  await q.query('UPDATE conversations SET updated_at=now() WHERE id=$1',[id]);return trade;
 });
}
export async function actOnTrade(db,user,id,b) {
 fields(b,['action','reason']);if(!UUID.test(id))notFound();
 return db.transaction(async q=>{
  const candidate=(await q.query('SELECT conversation_id FROM trades WHERE id=$1',[id])).rows[0];if(!candidate)notFound();
  const c=await conversation(q,user,candidate.conversation_id,true);
  const t=(await q.query('SELECT * FROM trades WHERE id=$1 FOR UPDATE',[id])).rows[0];
  const buyer=t.buyer_id===user.id,seller=t.seller_id===user.id;const a=b.action;
  if(a==='accept' || a==='decline') {
   if(!buyer)forbidden();if(t.status!=='proposed' || new Date(t.expires_at)<=new Date())throw new ApiError(409,'OFFER_EXPIRED','Đề nghị đã hết hạn hoặc không còn hiệu lực.');
   if(a==='accept') {
    writable(c);const l=await listing(q,t.listing_id);
    if(l.is_demo || l.status!=='active' || l.stock-await heldQuantity(q,l.id)<t.quantity)throw new ApiError(409,'OUT_OF_STOCK','Món đồ không còn đủ số lượng, chưa thể đồng ý.');
   }
   await q.query('UPDATE trades SET status=$2,updated_at=now() WHERE id=$1',[id,a==='accept' ? 'accepted' : 'declined']);
  } else if(a==='cancel') {
   if(!['proposed','accepted','problem'].includes(t.status) || t.handover_at || t.buyer_confirmed || t.seller_confirmed)throw new ApiError(409,'CANNOT_CANCEL','Sau khi giao hàng, hãy báo vấn đề thay vì hủy và tự hoàn kho.');
   if(t.listing_id)await q.query('SELECT id FROM listings WHERE id=$1 FOR UPDATE',[t.listing_id]);
   await q.query("UPDATE trades SET status='cancelled',updated_at=now() WHERE id=$1",[id]);
  } else if(['handed-over','received','paid','problem'].includes(a)) {
   if(!['accepted','problem'].includes(t.status))throw new ApiError(409,'INVALID_TRANSITION','Giao dịch không ở trạng thái có thể xử lý.');
   if((a==='handed-over' || a==='paid') && !seller)forbidden();if(a==='received' && !buyer)forbidden();
   if((a==='paid' && t.seller_confirmed) || (a==='received' && t.buyer_confirmed) || (a==='handed-over' && t.handover_at))return t;
   if(a==='problem') {
    const reason=text(b.reason,'Vấn đề',10,1000);
    await q.query("UPDATE trades SET status='problem',problem=$2,updated_at=now() WHERE id=$1",[id,reason]);
    await q.query("INSERT INTO chat_reports(id,conversation_id,reporter_id,reason) VALUES ($1,$2,$3,$4) ON CONFLICT(conversation_id,reporter_id) DO UPDATE SET status='open',reason=EXCLUDED.reason,resolution_note='',resolved_at=NULL",[randomUUID(),t.conversation_id,user.id,reason]);
   } else {
    const got=t.buyer_confirmed || a==='received',paid=t.seller_confirmed || a==='paid';
    if(got && paid) {
     if(t.listing_id) {
      const l=(await q.query('SELECT * FROM listings WHERE id=$1 FOR UPDATE',[t.listing_id])).rows[0];
      if(!l || l.stock<t.quantity)throw new ApiError(409,'STOCK_CONFLICT','Tồn kho đã thay đổi, cần người bán / quản trị kiểm tra.');
      await q.query("UPDATE listings SET stock=stock-$2,status=CASE WHEN stock=$2 THEN 'sold' ELSE status END,reserved_until=CASE WHEN stock=$2 THEN NULL ELSE reserved_until END,updated_at=now() WHERE id=$1",[t.listing_id,t.quantity]);
     }
    }
    await q.query("UPDATE trades SET buyer_confirmed=$2,seller_confirmed=$3,handover_at=coalesce(handover_at,now()),status=$4,updated_at=now() WHERE id=$1",[id,got,paid,got && paid ? 'completed' : t.status]);
   }
  } else invalid('Thao tác giao dịch không hợp lệ.');
  const descriptions={accept:'Người mua đã đồng ý đề nghị. Hàng được giữ cho giao dịch.',decline:'Người mua đã từ chối đề nghị.',cancel:'Giao dịch / đề nghị đã hủy. Không còn giữ hàng.',received:'Người mua xác nhận đã nhận hàng.',paid:'Người bán xác nhận đã giao hàng và nhận đủ tiền.','handed-over':'Người bán xác nhận đã giao hàng.',problem:'Một bên đã báo vấn đề, cần xem xét và chưa tự hoàn kho / hoàn tiền.'};
  await event(q,c.id,user,descriptions[a]);
  await q.query('UPDATE conversations SET updated_at=now() WHERE id=$1',[c.id]);
  return (await q.query('SELECT * FROM trades WHERE id=$1',[id])).rows[0];
 });
}
export async function conversationTrades(db,user,id) {
 await conversation(db,user,id);await expireOffers(db);
 return {items:(await db.query(`SELECT t.*,EXISTS(SELECT 1 FROM trade_reviews r WHERE r.trade_id=t.id AND r.reviewer_id=$2) AS reviewed FROM trades t WHERE conversation_id=$1 ORDER BY created_at DESC,id LIMIT 50`,[id,user.id])).rows};
}
export async function history(db,user) {
 await expireOffers(db);
 const {rows:items}=await db.query(`SELECT t.*,b.display_name AS buyer,s.display_name AS seller,EXISTS(SELECT 1 FROM trade_reviews r WHERE r.trade_id=t.id AND r.reviewer_id=$1) AS reviewed FROM trades t JOIN users b ON b.id=t.buyer_id JOIN users s ON s.id=t.seller_id WHERE t.buyer_id=$1 OR t.seller_id=$1 ORDER BY created_at DESC,id LIMIT 100`,[user.id]);
 const {rows:external}=await db.query('SELECT * FROM external_sales WHERE seller_id=$1 ORDER BY created_at DESC LIMIT 100',[user.id]);const {rows:selfReported}=await db.query("SELECT l.id,l.name FROM listings l WHERE l.seller_id=$1 AND l.status='sold' AND NOT EXISTS(SELECT 1 FROM trades t WHERE t.listing_id=l.id AND t.status='completed') AND NOT EXISTS(SELECT 1 FROM external_sales x WHERE x.listing_id=l.id) AND NOT EXISTS(SELECT 1 FROM order_items i WHERE i.listing_id=l.id) ORDER BY l.updated_at DESC LIMIT 100",[user.id]);return {items,external,selfReported};
}
export async function externalSale(db,user,id,b) {
 fields(b,['clientId','quantity','price']);if(!UUID.test(id))notFound();if(!UUID.test(b.clientId || ''))invalid('Mã ghi nhận không hợp lệ.');
 if(!Number.isInteger(b.quantity) || b.quantity<1 || b.quantity>10000 || !Number.isInteger(b.price) || b.price<1000 || b.price>100000000)invalid('Giá hoặc số lượng không hợp lệ.');
 return db.transaction(async q=>{
  await q.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user.id]);
  const old=(await q.query('SELECT * FROM external_sales WHERE seller_id=$1 AND client_id=$2',[user.id,b.clientId])).rows[0];
  if(old){if(old.listing_id!==id || old.price!==b.price || old.quantity!==b.quantity)throw new ApiError(409,'SALE_REUSED','Mã ghi nhận đã dùng cho nội dung khác. Hãy xem lại lịch sử.');return;}
  const l=await listing(q,id);if(l.seller_id!==user.id)forbidden();
  if(l.status!=='active' || l.stock-await heldQuantity(q,id)<b.quantity)throw new ApiError(409,'STOCK_HELD','Không còn đủ số lượng chưa giữ cho giao dịch khác.');
  await q.query('INSERT INTO external_sales(id,listing_id,seller_id,name,price,quantity,client_id) VALUES ($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),id,user.id,l.name,b.price,b.quantity,b.clientId]);
  await q.query("UPDATE listings SET stock=stock-$2,status=CASE WHEN stock=$2 THEN 'sold' ELSE status END,reserved_until=CASE WHEN stock=$2 THEN NULL ELSE reserved_until END,updated_at=now() WHERE id=$1",[id,b.quantity]);
 });
}
const visible=`r.hidden_at IS NULL AND (r.created_at<=now()-interval '3 days' OR EXISTS(SELECT 1 FROM trade_reviews x WHERE x.trade_id=r.trade_id AND x.reviewer_id<>r.reviewer_id))`;
export async function reviewTrade(db,user,id,b) {
 fields(b,['stars','content']);if(!UUID.test(id))notFound();if(!Number.isInteger(b.stars) || b.stars<1 || b.stars>5)invalid('Chọn từ 1 đến 5 sao.');
 const content=text(b.content,'Nhận xét',10,1000);
 const t=(await db.query('SELECT * FROM trades WHERE id=$1',[id])).rows[0];if(!t)notFound();if(t.buyer_id!==user.id && t.seller_id!==user.id)forbidden();
 if(t.status!=='completed')throw new ApiError(409,'NOT_COMPLETED','Chỉ đánh giá giao dịch được cả hai bên xác nhận.');
 const buying=t.buyer_id===user.id;
 await db.query('INSERT INTO trade_reviews(id,trade_id,reviewer_id,reviewee_id,role,stars,content) VALUES ($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),id,user.id,buying ? t.seller_id : t.buyer_id,buying ? 'seller' : 'buyer',b.stars,content]);
}
export async function publicReviews(db,id) {
 if(!UUID.test(id))notFound();
 const {rows:items}=await db.query(`SELECT r.id,r.stars,r.content,r.role,r.created_at,u.display_name AS author FROM trade_reviews r JOIN users u ON u.id=r.reviewer_id WHERE r.reviewee_id=$1 AND ${visible} ORDER BY r.created_at DESC LIMIT 20`,[id]);
 const {rows:summary}=await db.query(`SELECT r.role,round(avg(r.stars),1) AS average,count(*)::int AS count,count(DISTINCT r.reviewer_id)::int AS partners FROM trade_reviews r WHERE r.reviewee_id=$1 AND ${visible} GROUP BY r.role`,[id]);
 const {rows:[counts]}=await db.query("SELECT count(*) FILTER(WHERE seller_id=$1)::int AS sold,count(*) FILTER(WHERE buyer_id=$1)::int AS bought FROM trades WHERE status='completed' AND (seller_id=$1 OR buyer_id=$1)",[id]);
 return {items,summary,counts};
}
