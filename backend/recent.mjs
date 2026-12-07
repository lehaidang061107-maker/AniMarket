import {LISTING_SELECT,serializeListing,expireReservations} from './listings.mjs';
import {UUID} from './validation.mjs';
import {invalid,notFound} from './errors.mjs';
export async function publicBatch(db,ids,user) {
 if(!Array.isArray(ids) || ids.length>50 || ids.some(id=>!UUID.test(id)))invalid('Danh sách tin không hợp lệ.');
 if(!ids.length)return {items:[]};
 await expireReservations(db);
 const {rows}=await db.query(`${LISTING_SELECT} WHERE l.id=ANY($1::uuid[]) AND l.hidden_at IS NULL`,[ids]);
 const byId=new Map(rows.map(r=>[r.id,serializeListing(r,user)]));return {items:ids.map(id=>byId.get(id)).filter(Boolean)};
}
export async function recordView(db,user,id) {
 if(!UUID.test(id))notFound();
 await db.transaction(async q=>{
  await q.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user.id]);
  const {rows}=await q.query('SELECT id FROM listings WHERE id=$1 AND hidden_at IS NULL',[id]);if(!rows.length)notFound();
  await q.query('INSERT INTO recent_listings(user_id,listing_id) VALUES ($1,$2) ON CONFLICT(user_id,listing_id) DO UPDATE SET viewed_at=now()',[user.id,id]);
  await q.query('DELETE FROM recent_listings WHERE user_id=$1 AND listing_id IN (SELECT listing_id FROM recent_listings WHERE user_id=$1 ORDER BY viewed_at DESC,listing_id OFFSET 50)',[user.id]);
 });
}
export async function recent(db,user) {
 const {rows}=await db.query('SELECT listing_id FROM recent_listings WHERE user_id=$1 ORDER BY viewed_at DESC,listing_id',[user.id]);return publicBatch(db,rows.map(r=>r.listing_id),user);
}
