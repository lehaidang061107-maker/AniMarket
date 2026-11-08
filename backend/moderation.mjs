import {randomUUID} from 'node:crypto';
import {ApiError,forbidden,invalid,notFound} from './errors.mjs';
import {UUID,object,text} from './validation.mjs';
export function requireAdmin(user) {if(user?.role!=='admin') forbidden();return user;}
export async function getReports(db,user,params) {
 requireAdmin(user);
 const page=Number(params.get('page') || 1),status=params.get('status') || 'open';
 if(!Number.isInteger(page) || page<1 || page>10000 || !['open','reviewed','dismissed','all'].includes(status)) invalid('Bộ lọc báo cáo không hợp lệ.');
 const {rows:items}=await db.query(`SELECT r.*,l.name AS listing_name,l.hidden_at,l.seller_id,u.display_name AS reporter FROM reports r JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=r.reporter_id WHERE ($1='all' OR r.status=$1) ORDER BY r.created_at DESC,r.id LIMIT 20 OFFSET $2`,[status,(page-1)*20]);
 const {rows:[{total}]}=await db.query("SELECT count(*)::int AS total FROM reports WHERE $1='all' OR status=$1",[status]);return {items,page,total};
}
export async function reviewReport(db,user,id,input) {
 requireAdmin(user);if(!UUID.test(id)) notFound();const b=object(input);
 if(Object.keys(b).some(k=>!['status','note','action'].includes(k)) || !['reviewed','dismissed'].includes(b.status) || !['none','hide','restore'].includes(b.action || 'none')) invalid('Cách xử lý báo cáo không hợp lệ.');
 const note=text(b.note,'Ghi chú xử lý',10,500);
 if(b.status==='dismissed' && b.action && b.action!=='none') invalid('Bỏ qua báo cáo không được thay đổi tin.');
 await db.transaction(async c=>{
  const {rows:[r]}=await c.query('SELECT * FROM reports WHERE id=$1 FOR UPDATE',[id]);if(!r) notFound();
  if(r.status!=='open') throw new ApiError(409,'REPORT_RESOLVED','Báo cáo này đã được xử lý.');
  if(b.action==='hide' || b.action==='restore') {
   await c.query(`UPDATE listings SET hidden_at=${b.action==='hide' ? 'now()' : 'NULL'},updated_at=now() WHERE id=$1`,[r.listing_id]);
   await c.query('INSERT INTO moderation_actions(id,admin_id,listing_id,action,reason) VALUES ($1,$2,$3,$4,$5)',[randomUUID(),user.id,r.listing_id,b.action,note]);
  }
  await c.query('UPDATE reports SET status=$2,resolved_at=now(),resolved_by=$3,resolution_note=$4 WHERE id=$1',[id,b.status,user.id,note]);
 });
}
export async function moderateListing(db,user,id,input) {
 requireAdmin(user);if(!UUID.test(id)) notFound();const b=object(input);
 if(Object.keys(b).some(k=>!['action','reason'].includes(k)) || !['hide','restore'].includes(b.action)) invalid('Thao tác quản trị không hợp lệ.');
 const reason=text(b.reason,'Lý do',10,500);
 await db.transaction(async c=>{
  const result=await c.query(`UPDATE listings SET hidden_at=${b.action==='hide' ? 'now()' : 'NULL'},updated_at=now() WHERE id=$1 RETURNING id`,[id]);if(!result.rows.length) notFound();
  await c.query('INSERT INTO moderation_actions(id,admin_id,listing_id,action,reason) VALUES ($1,$2,$3,$4,$5)',[randomUUID(),user.id,id,b.action,reason]);
 });
}
