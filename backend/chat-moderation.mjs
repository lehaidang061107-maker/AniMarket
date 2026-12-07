import {randomUUID} from 'node:crypto';
import {requireAdmin} from './moderation.mjs';
import {UUID,text} from './validation.mjs';
import {ApiError,notFound,invalid} from './errors.mjs';
import {fields} from './chat.mjs';
export async function chatReports(db,user,params) {
 requireAdmin(user);const status=params.get('status') || 'open',page=Number(params.get('page') || 1);
 if(!['all','open','reviewed','dismissed'].includes(status) || !Number.isInteger(page) || page<1 || page>10000)invalid('Bộ lọc không hợp lệ.');
 const {rows:items}=await db.query("SELECT r.*,c.listing_name,u.display_name AS reporter FROM chat_reports r JOIN conversations c ON c.id=r.conversation_id JOIN users u ON u.id=r.reporter_id WHERE ($1='all' OR r.status=$1) ORDER BY r.created_at DESC,r.id LIMIT 21 OFFSET $2",[status,(page-1)*20]);return {items:items.slice(0,20),hasMore:items.length>20,page};
}
export async function reportedChat(db,user,id) {
 requireAdmin(user);if(!UUID.test(id))notFound();
 const r=(await db.query('SELECT * FROM chat_reports WHERE id=$1',[id])).rows[0];if(!r)notFound();
 const {rows:messages}=await db.query(`SELECT m.content,m.created_at,u.display_name AS author,coalesce((SELECT jsonb_agg('/uploads/'||p.storage_key) FROM message_images i JOIN uploads p ON p.id=i.upload_id WHERE i.message_id=m.id),'[]'::jsonb) AS photos FROM messages m JOIN users u ON u.id=m.sender_id WHERE conversation_id=$1 ORDER BY m.id DESC LIMIT 200`,[r.conversation_id]);
 const {rows:reviews}=await db.query('SELECT r.id,r.stars,r.content,r.hidden_at FROM trade_reviews r JOIN trades t ON t.id=r.trade_id WHERE t.conversation_id=$1',[r.conversation_id]);
 const {rows:trades}=await db.query("SELECT id,name,quantity FROM trades WHERE conversation_id=$1 AND status='problem'",[r.conversation_id]);
 return {report:r,messages:messages.reverse(),reviews,trades};
}
export async function reviewChatReport(db,user,id,b) {
 requireAdmin(user);if(!UUID.test(id))notFound();fields(b,['status','note','cancelTradeId']);if(!['reviewed','dismissed'].includes(b.status))invalid('Kết quả xử lý không hợp lệ.');
 const note=text(b.note,'Ghi chú',10,500);
 if(b.cancelTradeId && (!UUID.test(b.cancelTradeId) || b.status!=='reviewed'))invalid('Chỉ hủy giao dịch khi đã xem xét và kiểm tra hàng trở lại kho.');
 await db.transaction(async q=>{
  const {rows:[report]}=await q.query('SELECT conversation_id FROM chat_reports WHERE id=$1',[id]);if(!report)notFound();
  await q.query('SELECT id FROM conversations WHERE id=$1 FOR UPDATE',[report.conversation_id]);
  if(b.cancelTradeId) {
   const {rows:[trade]}=await q.query('SELECT * FROM trades WHERE id=$1 AND conversation_id=$2 FOR UPDATE',[b.cancelTradeId,report.conversation_id]);
   if(!trade || trade.status!=='problem')throw new ApiError(409,'INVALID_TRANSITION','Giao dịch không còn chờ xử lý tranh chấp.');
   await q.query('SELECT id FROM listings WHERE id=$1 FOR UPDATE',[trade.listing_id]);
   await q.query("UPDATE trades SET status='cancelled',updated_at=now() WHERE id=$1",[trade.id]);
   await q.query("INSERT INTO messages(conversation_id,sender_id,client_id,content,kind) VALUES ($1,$2,$3,$4,'system')",[report.conversation_id,user.id,randomUUID(),`Quản trị viên đã hủy giao dịch và giải phóng hàng sau kiểm tra: ${note}`]);
   await q.query('UPDATE conversations SET updated_at=now() WHERE id=$1',[report.conversation_id]);
  }
  await q.query('UPDATE chat_reports SET status=$2,resolution_note=$3,resolved_by=$4,resolved_at=now() WHERE id=$1',[id,b.status,note,user.id]);
 });
}
export async function hideReview(db,user,id,b) {
 requireAdmin(user);if(!UUID.test(id))notFound();fields(b,['hidden','reason']);if(typeof b.hidden!=='boolean')invalid('Thao tác không hợp lệ.');
 const r=await db.query('UPDATE trade_reviews SET hidden_at=CASE WHEN $2 THEN now() ELSE NULL END,moderation_note=$3 WHERE id=$1 RETURNING id',[id,b.hidden,text(b.reason,'Lý do',10,500)]);if(!r.rows.length)notFound();
}
