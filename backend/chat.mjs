import {randomUUID} from 'node:crypto';
import {ApiError,invalid,notFound,forbidden} from './errors.mjs';
import {object,text,UUID} from './validation.mjs';
export function fields(b,keys) {object(b);if(Object.keys(b).some(k=>!keys.includes(k)))invalid('Dữ liệu có trường không được phép.');return b;}
export async function conversation(db,user,id,lock=false) {
 if(!UUID.test(id))notFound();
 const {rows:[c]}=await db.query(`SELECT c.*,b.display_name AS buyer,s.display_name AS seller,
 EXISTS(SELECT 1 FROM user_blocks x WHERE x.user_id=$2 AND x.blocked_id=CASE WHEN c.buyer_id=$2 THEN c.seller_id ELSE c.buyer_id END) AS "blockedByMe",
 EXISTS(SELECT 1 FROM user_blocks x WHERE (x.user_id=c.buyer_id AND x.blocked_id=c.seller_id) OR (x.user_id=c.seller_id AND x.blocked_id=c.buyer_id)) AS blocked
 FROM conversations c JOIN users b ON b.id=c.buyer_id JOIN users s ON s.id=c.seller_id WHERE c.id=$1 ${lock ? 'FOR UPDATE OF c' : ''}`,[id,user.id]);
 if(!c)notFound();if(c.buyer_id!==user.id && c.seller_id!==user.id)forbidden();return c;
}
export function writable(c) {if(c.blocked)throw new ApiError(403,'CHAT_BLOCKED','Cuộc trò chuyện đang bị chặn. Không thể gửi tin hoặc đề nghị mới.');}
export async function openConversation(db,user,b) {
 fields(b,['listingId']);if(!UUID.test(b.listingId || ''))invalid('Tin không hợp lệ.');
 return db.transaction(async q=>{
  const {rows:[l]}=await q.query('SELECT * FROM listings WHERE id=$1 FOR UPDATE',[b.listingId]);
  if(!l || l.hidden_at)notFound();if(l.seller_id===user.id)invalid('Bạn không thể nhắn cho chính mình.');if(l.is_demo)invalid('Tin mẫu chỉ để minh họa, không có người bán thật để trò chuyện.');
  const cover=(await q.query('SELECT upload_id FROM listing_images WHERE listing_id=$1 ORDER BY position LIMIT 1',[l.id])).rows[0];
  const inserted=await q.query('INSERT INTO conversations(id,listing_id,buyer_id,seller_id,listing_name,cover_upload_id) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(listing_id,buyer_id) DO NOTHING RETURNING id',[randomUUID(),l.id,user.id,l.seller_id,l.name,cover?.upload_id || null]);
  const c=inserted.rows[0] || (await q.query('SELECT id FROM conversations WHERE listing_id=$1 AND buyer_id=$2',[l.id,user.id])).rows[0];
  return conversation(q,user,c.id);
 });
}
export async function inbox(db,user,params) {
 const filter=params.get('filter') || 'all',page=Number(params.get('page') || 1),listing=params.get('listing');
 if(listing && !UUID.test(listing))invalid('Tin không hợp lệ.');
 if(!['all','buying','selling','unread'].includes(filter) || !Number.isInteger(page) || page<1 || page>10000)invalid('Bộ lọc tin nhắn không hợp lệ.');
 const {rows:items}=await db.query(`SELECT * FROM (SELECT c.*,b.display_name AS buyer,s.display_name AS seller,
 (SELECT count(*)::int FROM messages m WHERE m.conversation_id=c.id AND m.sender_id<>$1 AND m.id>CASE WHEN c.buyer_id=$1 THEN c.buyer_read_id ELSE c.seller_read_id END) AS unread,
 (SELECT coalesce(nullif(content,''),'[Ảnh]') FROM messages m WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS preview
 FROM conversations c JOIN users b ON b.id=c.buyer_id JOIN users s ON s.id=c.seller_id WHERE c.buyer_id=$1 OR c.seller_id=$1) x
 WHERE ($4::uuid IS NULL OR listing_id=$4) AND ($2='all' OR ($2='buying' AND buyer_id=$1) OR ($2='selling' AND seller_id=$1) OR ($2='unread' AND unread>0)) ORDER BY updated_at DESC,id LIMIT 21 OFFSET $3`,[user.id,filter,(page-1)*20,listing || null]);
 const {rows:[{unread}]}=await db.query(`SELECT count(*)::int AS unread FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE (c.buyer_id=$1 OR c.seller_id=$1) AND m.sender_id<>$1 AND m.id>CASE WHEN c.buyer_id=$1 THEN c.buyer_read_id ELSE c.seller_read_id END`,[user.id]);
 return {items:items.slice(0,20),hasMore:items.length>20,page,unread};
}
export async function thread(db,user,id,params) {
 const c=await conversation(db,user,id);const before=params.get('before');
 if(before && (!/^\d{1,19}$/.test(before) || BigInt(before)>9223372036854775807n))invalid('Mốc tin nhắn không hợp lệ.');
 const {rows}=await db.query(`SELECT m.id,m.sender_id,m.content,m.kind,m.created_at,coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.upload_id,'url','/uploads/'||u.storage_key)) FROM message_images i JOIN uploads u ON u.id=i.upload_id WHERE i.message_id=m.id),'[]'::jsonb) AS images FROM messages m WHERE m.conversation_id=$1 AND ($2::bigint IS NULL OR m.id<$2) ORDER BY m.id DESC LIMIT 51`,[id,before || null]);
 return {conversation:c,messages:rows.slice(0,50).reverse(),hasMore:rows.length>50};
}
export async function sendMessage(db,user,id,b) {
 fields(b,['clientId','content','photos']);if(!UUID.test(b.clientId || ''))invalid('Mã tin nhắn không hợp lệ.');
 const content=text(b.content ?? '','Tin nhắn',0,2000),photos=b.photos ?? [];
 if(!Array.isArray(photos) || photos.length>3 || photos.some(x=>!UUID.test(x)) || new Set(photos).size!==photos.length || (!content && !photos.length))invalid('Tin nhắn cần nội dung hoặc từ 1 đến 3 ảnh.');
 return db.transaction(async q=>{
  const c=await conversation(q,user,id,true);writable(c);
  const old=(await q.query('SELECT id FROM messages WHERE conversation_id=$1 AND sender_id=$2 AND client_id=$3',[id,user.id,b.clientId])).rows[0];if(old)return old;
  if(photos.length) {
   const {rows:images}=await q.query('SELECT id,owner_id FROM uploads WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[photos]);
   if(images.length!==photos.length || images.some(i=>i.owner_id!==user.id))invalid('Ảnh không thuộc tài khoản của bạn.');
   const linked=await q.query('SELECT upload_id FROM listing_images WHERE upload_id=ANY($1::uuid[]) UNION SELECT upload_id FROM message_images WHERE upload_id=ANY($1::uuid[])',[photos]);
   if(linked.rows.length)invalid('Ảnh đã được sử dụng, vui lòng tải ảnh mới cho tin nhắn.');
  }
  const {rows:[message]}=await q.query('INSERT INTO messages(conversation_id,sender_id,client_id,content) VALUES ($1,$2,$3,$4) RETURNING id',[id,user.id,b.clientId,content]);
  for(const photo of photos)await q.query('INSERT INTO message_images(message_id,upload_id) VALUES ($1,$2)',[message.id,photo]);
  await q.query('UPDATE conversations SET updated_at=now() WHERE id=$1',[id]);return message;
 });
}
export async function markRead(db,user,id,b) {
 const c=await conversation(db,user,id);fields(b,['messageId']);
 const messageId=String(b.messageId || '');if(!/^\d{1,19}$/.test(messageId) || BigInt(messageId)>9223372036854775807n)invalid('Mốc đọc không hợp lệ.');
 const found=await db.query('SELECT id FROM messages WHERE conversation_id=$1 AND id=$2',[id,messageId]);if(!found.rows.length)notFound();
 await db.query(`UPDATE conversations SET ${c.buyer_id===user.id ? 'buyer_read_id' : 'seller_read_id'}=greatest(${c.buyer_id===user.id ? 'buyer_read_id' : 'seller_read_id'},$2::bigint) WHERE id=$1`,[id,messageId]);
}
export async function blockUser(db,user,id,remove=false) {
 if(!UUID.test(id))notFound();if(id===user.id)invalid('Không thể chặn chính mình.');
 if(remove)await db.query('DELETE FROM user_blocks WHERE user_id=$1 AND blocked_id=$2',[user.id,id]);
 else await db.query('INSERT INTO user_blocks(user_id,blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',[user.id,id]);
}
export async function reportChat(db,user,id,b) {
 await conversation(db,user,id);fields(b,['reason']);
 await db.query('INSERT INTO chat_reports(id,conversation_id,reporter_id,reason) VALUES ($1,$2,$3,$4)',[randomUUID(),id,user.id,text(b.reason,'Lý do',10,1000)]);
}
