import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {fixture} from './helpers/market-fixture.mjs';
import {provisionUser} from '../backend/auth.mjs';
import {saveUpload} from '../backend/storage.mjs';
import {writeListing} from '../backend/listings.mjs';
test('Chat, giữ hàng, xác nhận hai bên, đánh giá và lịch sử riêng tư',async t=>{
 const f=await fixture();t.after(()=>f.close());const {db,request:r,storage}=f;
 const seller=await provisionUser(db,'seller@social.test','Người bán'),buyer=await provisionUser(db,'buyer@social.test','Người mua'),other=await provisionUser(db,'other@social.test','Khách khác'),admin=await provisionUser(db,'admin@social.test','Quản trị');
 await db.query("UPDATE users SET role='admin' WHERE id=$1",[admin.user.id]);
 const pixel=await sharp({create:{width:8,height:8,channels:3,background:'#123456'}}).png().toBuffer();
 async function product(stock=1,publicPhone=true) {const img=await saveUpload(db,storage,seller.user.id,pixel,'image/png');return writeListing(db,seller.user,null,{name:'Figure Naruto kiểm thử',anime:'Naruto',character:'Naruto',category:'figure',price:350000,condition:'Còn mới',location:'Hà Nội',contact:'0901234567',description:'Figure có đủ hộp và phụ kiện, không lỗi, còn mới.',details:{},photos:[img.id],stock,publicPhone});}
 async function open(l,who=buyer){return r('/api/conversations',{method:'POST',token:who.token,body:{listingId:l.id}});}
 async function offer(c,quantity=1){return r(`/api/conversations/${c}/trades`,{method:'POST',token:seller.token,body:{clientId:randomUUID(),quantity,price:320000,delivery:'Gặp trực tiếp tại Hà Nội',note:'Đủ hộp'}});}
 async function act(id,action,who=buyer,reason){return r('/api/trades/'+id,{method:'PATCH',token:who.token,body:{action,...(reason ? {reason} : {})}});}
 let l=await product(),c,c2,trade;
 await t.test('Một cuộc trò chuyện cho mỗi tin/người mua; chỉ hai bên đọc và không giả mạo người gửi',async()=>{
  assert.equal((await open(l,seller)).status,400);c=(await open(l)).body.conversation.id;
  assert.equal((await open(l)).body.conversation.id,c);c2=(await open(l,other)).body.conversation.id;
  assert.equal((await r('/api/conversations/'+c,{token:other.token})).status,403);
  assert.equal((await r('/api/conversations/'+c)).status,401);
  assert.equal((await r(`/api/conversations/${c}/messages`,{method:'POST',token:buyer.token,body:{clientId:randomUUID(),content:'Xin chào',sender_id:seller.user.id}})).status,400);
  const body={clientId:randomUUID(),content:'Món này còn không bạn?'};
  const a=await r(`/api/conversations/${c}/messages`,{method:'POST',token:buyer.token,body});const b=await r(`/api/conversations/${c}/messages`,{method:'POST',token:buyer.token,body});assert.equal(a.status,201);assert.equal(a.body.message.id,b.body.message.id);
  assert.equal((await r('/api/conversations?filter=selling',{token:seller.token})).body.unread,1);
  assert.equal((await r(`/api/conversations/${c}/read`,{method:'POST',token:other.token,body:{messageId:a.body.message.id}})).status,403);
  const newer=await r(`/api/conversations/${c}/messages`,{method:'POST',token:buyer.token,body:{clientId:randomUUID(),content:'Tin mới đến sau khi đã tải trang.'}});
  await r(`/api/conversations/${c}/read`,{method:'POST',token:seller.token,body:{messageId:a.body.message.id}});assert.equal((await r('/api/conversations',{token:seller.token})).body.unread,1);
  await r(`/api/conversations/${c}/read`,{method:'POST',token:seller.token,body:{messageId:newer.body.message.id}});assert.equal((await r('/api/conversations',{token:seller.token})).body.unread,0);
 });
 await t.test('Phân trang tin nhắn và lọc Tôi mua / Tôi bán / chưa đọc',async()=>{
  for(let i=0;i<55;i++)await db.query('INSERT INTO messages(conversation_id,sender_id,client_id,content) VALUES ($1,$2,$3,$4)',[c,seller.user.id,randomUUID(),`Tin ${i}`]);
  const page=(await r('/api/conversations/'+c,{token:buyer.token})).body;assert.equal(page.messages.length,50);assert.equal(page.hasMore,true);
  const old=(await r('/api/conversations/'+c+'?before='+page.messages[0].id,{token:buyer.token})).body;assert.equal(old.messages.length,7);assert.equal(old.hasMore,false);
  assert.equal((await r('/api/conversations/'+c+'?before=bad',{token:buyer.token})).status,400);
  assert.equal((await r('/api/conversations?filter=buying',{token:buyer.token})).body.items.length,1);
  assert.equal((await r('/api/conversations?filter=selling',{token:buyer.token})).body.items.length,0);
  assert.equal((await r('/api/conversations?filter=unread',{token:buyer.token})).body.items.length,1);
 });
 await t.test('Ảnh chat riêng tư, không lấy ảnh tài khoản khác hoặc ảnh đã gắn tin',async()=>{
  const img=await saveUpload(db,storage,buyer.user.id,pixel,'image/png');
  assert.equal((await r(`/api/conversations/${c}/messages`,{method:'POST',token:seller.token,body:{clientId:randomUUID(),photos:[img.id]}})).status,400);
  assert.equal((await r(`/api/conversations/${c}/messages`,{method:'POST',token:buyer.token,body:{clientId:randomUUID(),photos:[img.id]}})).status,201);
  assert.equal((await r('/api/listings/'+l.id,{method:'PATCH',token:buyer.token,body:{photos:[img.id]}})).status,403);
  await assert.rejects(()=>writeListing(db,buyer.user,null,{name:'Figure ảnh riêng tư',anime:'Naruto',character:'Naruto',category:'figure',price:350000,condition:'Còn mới',location:'Hà Nội',contact:'0901234567',description:'Không cho ảnh đã gửi riêng tư xuất hiện công khai.',details:{},photos:[img.id]}),err=>err.code==='PHOTO_IN_USE');
  assert.equal((await fetch(f.base+img.url)).status,404);
  for(const who of [seller,buyer])assert.equal((await fetch(f.base+img.url,{headers:{Authorization:`Bearer ${who.token}`}})).status,200);
  for(const who of [other,admin])assert.equal((await fetch(f.base+img.url,{headers:{Authorization:`Bearer ${who.token}`}})).status,404);
  const body={clientId:randomUUID(),photos:[l.images[0].id]};assert.equal((await r(`/api/conversations/${c}/messages`,{method:'POST',token:seller.token,body})).status,400);
  assert.equal((await r('/api/admin/chat-reports/'+randomUUID(),{token:other.token})).status,403);
 });
 await t.test('Chặn hai chiều và báo cáo cho quản trị xem đúng cuộc trò chuyện',async()=>{
  await r('/api/blocks/'+buyer.user.id,{method:'PUT',token:seller.token});
  assert.equal((await r(`/api/conversations/${c}/messages`,{method:'POST',token:buyer.token,body:{clientId:randomUUID(),content:'Bị chặn'}})).status,403);
  assert.equal((await offer(c)).status,403);
  await r('/api/blocks/'+seller.user.id,{method:'DELETE',token:buyer.token});assert.equal((await r('/api/conversations/'+c,{token:buyer.token})).body.conversation.blocked,true);
  await r('/api/blocks/'+buyer.user.id,{method:'DELETE',token:seller.token});
  assert.equal((await r(`/api/conversations/${c}/reports`,{method:'POST',token:buyer.token,body:{reason:'Cuộc trò chuyện có nội dung cần kiểm tra.'}})).status,201);
  const reports=(await r('/api/admin/chat-reports',{token:admin.token})).body.items;assert.equal(reports.length,1);
  const detail=(await r('/api/admin/chat-reports/'+reports[0].id,{token:admin.token})).body;assert.ok(detail.messages.length>50);
  const url=detail.messages.find(m=>m.photos.length).photos[0];assert.equal((await fetch(f.base+url,{headers:{Authorization:`Bearer ${admin.token}`}})).status,200);
  assert.equal((await r('/api/admin/chat-reports/'+reports[0].id,{method:'PATCH',token:admin.token,body:{status:'reviewed',note:'Đã đọc và ghi nhận để xem xét nội dung.'}})).status,204);
 });
 await t.test('Đề nghị hết hạn/đổi giá không giữ hàng; chỉ người mua đúng cuộc chat được đồng ý',async()=>{
  const first=(await offer(c)).body.trade;const second=(await offer(c)).body.trade;
  assert.equal((await act(first.id,'accept')).status,409);
  assert.equal((await act(second.id,'accept',other)).status,403);
  await db.query("UPDATE trades SET expires_at=now()-interval '1 minute' WHERE id=$1",[second.id]);
  assert.equal((await act(second.id,'accept')).status,409);
  await r(`/api/conversations/${c}/trades`,{token:buyer.token});
  assert.equal((await r('/api/listings/'+l.id)).body.listing.stock,1);
  assert.equal((await act(second.id,'received')).status,409);
 });
 await t.test('Hai người tranh món cuối: giữ kho nguyên tử; hủy không cộng kho hai lần',async()=>{
  const a=(await offer(c)).body.trade,b=(await offer(c2)).body.trade;
  const results=await Promise.all([act(a.id,'accept'),act(b.id,'accept',other)]);assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  const winner=results[0].status===200 ? {t:a,u:buyer} : {t:b,u:other};const loser=results[0].status===200 ? {t:b,u:other} : {t:a,u:buyer};
  const item=(await r('/api/listings/'+l.id)).body.listing;assert.equal(item.stock,0);assert.equal(item.status,'reserved');
  assert.equal((await r('/api/listings?status=active')).body.total,0);
  assert.equal((await r('/api/listings/'+l.id,{method:'PATCH',token:seller.token,body:{stock:0,status:'sold'}})).status,409);
  assert.equal((await r('/api/listings/'+l.id,{method:'DELETE',token:seller.token})).status,409);
  assert.equal((await act(winner.t.id,'cancel',winner.u)).status,200);assert.equal((await act(winner.t.id,'cancel',winner.u)).status,409);
  assert.equal((await r('/api/listings/'+l.id)).body.listing.stock,1);
  assert.equal((await act(loser.t.id,'accept',loser.u)).status,200);
  // Lưu lại danh tính người mua thắng cho các xác nhận tiếp theo.
  trade={...loser.t,buyer:loser.u};
 });
 await t.test('Báo vấn đề giữ hàng, không hủy sau giao; hai bên xác nhận mới hoàn thành',async()=>{
  assert.equal((await act(trade.id,'handed-over',seller)).status,200);
  assert.equal((await act(trade.id,'cancel',trade.buyer)).status,409);
  assert.equal((await act(trade.id,'problem',trade.buyer,'Cần bổ sung phụ kiện trước khi xác nhận.')).status,200);
  assert.equal((await r('/api/listings/'+l.id)).body.listing.stock,0);
  assert.equal((await act(trade.id,'received',trade.buyer)).body.trade.status,'problem');
  assert.equal((await r(`/api/sellers/${seller.user.id}/reviews`)).body.counts.sold,0);
  assert.equal((await act(trade.id,'paid',seller)).body.trade.status,'completed');
  assert.equal((await act(trade.id,'paid',seller)).status,409);
  assert.equal((await r('/api/listings/'+l.id)).body.listing.status,'sold');
  assert.equal((await db.query('SELECT stock FROM listings WHERE id=$1',[l.id])).rows[0].stock,0);
  assert.equal((await r(`/api/sellers/${seller.user.id}/reviews`)).body.counts.sold,1);
 });
 await t.test('Đánh giá hai chiều, không giả mạo, công khai mù và quản trị ẩn vi phạm',async()=>{
  const review=(who,stars=5)=>r('/api/trades/'+trade.id+'/reviews',{method:'POST',token:who.token,body:{stars,content:'Trao đổi rõ ràng, sản phẩm đúng như mô tả.'}});
  assert.equal((await review(trade.buyer)).status,201);assert.equal((await review(trade.buyer)).status,409);
  assert.equal((await r(`/api/sellers/${seller.user.id}/reviews`)).body.items.length,0);
  assert.equal((await review(seller,4)).status,201);
  const publicSeller=(await r(`/api/sellers/${seller.user.id}/reviews`)).body;assert.equal(publicSeller.items.length,1);assert.equal(publicSeller.summary[0].role,'seller');
  const publicBuyer=(await r(`/api/sellers/${trade.buyer.user.id}/reviews`)).body;assert.equal(publicBuyer.summary[0].role,'buyer');
  assert.equal(publicSeller.items[0].trade_id,undefined);
  assert.equal((await r('/api/admin/reviews/'+publicSeller.items[0].id,{method:'PATCH',token:admin.token,body:{hidden:true,reason:'Nội dung đánh giá đang cần xác minh thêm.'}})).status,204);
  assert.equal((await r(`/api/sellers/${seller.user.id}/reviews`)).body.items.length,0);
 });
 await t.test('Bán ngoài nền tảng không tạo lịch sử mua hoặc cộng giao dịch xác nhận',async()=>{
  const x=await product(2,false);
  assert.equal((await r('/api/listings/'+x.id)).body.listing.contact,null);
  assert.equal((await r('/api/listings/'+x.id,{token:seller.token})).body.listing.contact,'0901234567');
  assert.equal((await r(`/api/listings/${x.id}/external-sale`,{method:'POST',token:buyer.token,body:{clientId:randomUUID(),quantity:1,price:300000}})).status,403);
  const sale={clientId:randomUUID(),quantity:1,price:300000};
  for(let i=0;i<2;i++)assert.equal((await r(`/api/listings/${x.id}/external-sale`,{method:'POST',token:seller.token,body:sale})).status,204);
  assert.equal((await r('/api/listings/'+x.id)).body.listing.stock,1);
  assert.equal((await r(`/api/listings/${x.id}/external-sale`,{method:'POST',token:seller.token,body:{...sale,quantity:2}})).status,409);
  assert.equal((await r('/api/trades',{token:seller.token})).body.external.length,1);
  assert.equal((await r('/api/trades',{token:buyer.token})).body.external.length,0);
  assert.equal((await r(`/api/sellers/${seller.user.id}/reviews`)).body.counts.sold,1);
 });
 await t.test('Giữ hàng đồng thời với bán ngoài không vượt kho; giá đã chốt không đổi theo tin',async()=>{
  const x=await product(1),chat=(await open(x)).body.conversation.id,proposal=(await offer(chat)).body.trade;
  const results=await Promise.all([act(proposal.id,'accept'),r(`/api/listings/${x.id}/external-sale`,{method:'POST',token:seller.token,body:{clientId:randomUUID(),quantity:1,price:300000}})]);
  assert.deepEqual(results.map(x=>x.status).sort(),results[0].status===200 ? [200,409] : [204,409]);
  if(results[0].status===200){
   assert.equal((await r('/api/listings/'+x.id,{method:'PATCH',token:seller.token,body:{price:500000,name:'Tên mới sau khi chốt'}})).status,200);
   const saved=(await r(`/api/conversations/${chat}/trades`,{token:buyer.token})).body.items[0];assert.equal(saved.price,320000);assert.equal(saved.name,x.name);
   assert.equal((await act(proposal.id,'cancel')).status,200);
  }
 });
 await t.test('Đánh giá một phía công khai sau 3 ngày; xóa tin không mất chat hoặc giao dịch',async()=>{
  const x=await product(),chat=(await open(x)).body.conversation.id,proposal=(await offer(chat)).body.trade;
  await act(proposal.id,'accept');await act(proposal.id,'received');await act(proposal.id,'paid',seller);
  assert.equal((await r('/api/trades/'+proposal.id+'/reviews',{method:'POST',token:buyer.token,body:{stars:3,content:'Giao dịch thử kiểm tra thời hạn công khai đánh giá.'}})).status,201);
  let reviews=(await r(`/api/sellers/${seller.user.id}/reviews`)).body.items;assert.equal(reviews.some(v=>v.content.includes('thời hạn')),false);
  await db.query("UPDATE trade_reviews SET created_at=now()-interval '3 days 1 minute' WHERE trade_id=$1",[proposal.id]);
  reviews=(await r(`/api/sellers/${seller.user.id}/reviews`)).body.items;assert.equal(reviews.some(v=>v.content.includes('thời hạn')),true);
  assert.equal((await r('/api/listings/'+x.id,{method:'DELETE',token:seller.token})).status,204);
  const thread=(await r('/api/conversations/'+chat,{token:buyer.token})).body;assert.equal(thread.conversation.listing_id,null);assert.equal(thread.conversation.listing_name,x.name);assert.ok(thread.messages.length);
  const saved=(await r('/api/trades',{token:buyer.token})).body.items.find(v=>v.id===proposal.id);assert.equal(saved.status,'completed');assert.equal(saved.name,x.name);assert.equal(saved.price,320000);
  assert.equal((await r(`/api/conversations/${chat}/messages`,{method:'POST',token:buyer.token,body:{clientId:randomUUID(),content:'Vẫn xem và trao đổi sau khi tin được xóa.'}})).status,201);
 });
 await t.test('Tin đã xem riêng theo tài khoản, giới hạn 50, bỏ qua tin ẩn và xóa lịch sử',async()=>{
  const base=await product();let ids=[];
  for(let i=0;i<51;i++){const id=randomUUID();await db.query("INSERT INTO listings SELECT (jsonb_populate_record(NULL::listings,to_jsonb(l)||jsonb_build_object('id',$2::text))).* FROM listings l WHERE id=$1",[base.id,id]);ids.push(id);assert.equal((await r('/api/recent/'+id,{method:'POST',token:buyer.token})).status,204);}
  const own=(await r('/api/recent',{token:buyer.token})).body.items;assert.equal(own.length,50);assert.equal(own.some(x=>x.id===ids[0]),false);
  assert.equal((await r('/api/recent',{token:other.token})).body.items.length,0);
  await db.query('UPDATE listings SET hidden_at=now() WHERE id=$1',[own[0].id]);
  assert.equal((await r('/api/recent',{token:buyer.token})).body.items.length,49);
  assert.equal((await r('/api/recent/public?ids='+own[0].id)).body.items.length,0);
  assert.equal((await r('/api/recent/public?ids=bad')).status,400);
  await r('/api/recent',{method:'DELETE',token:buyer.token});assert.equal((await r('/api/recent',{token:buyer.token})).body.items.length,0);
 });
 assert.deepEqual(f.logs,[]);
});
