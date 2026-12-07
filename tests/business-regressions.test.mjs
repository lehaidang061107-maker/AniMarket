import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {fixture} from './helpers/market-fixture.mjs';
import {provisionUser} from '../backend/auth.mjs';
import {saveUpload,cleanupUploads} from '../backend/storage.mjs';
import {writeListing} from '../backend/listings.mjs';
import {CONDITIONS} from '../shared/listing-store.mjs';

test('Business regression scenarios',async t=>{
 const f=await fixture();t.after(()=>f.close());const {db,storage,request:r}=f;
 const seller=await provisionUser(db,'seller@regression.test','Seller'),buyer=await provisionUser(db,'buyer@regression.test','Buyer'),admin=await provisionUser(db,'admin@regression.test','Admin');
 await db.query("UPDATE users SET role='admin' WHERE id=$1",[admin.user.id]);
 const pixel=await sharp({create:{width:8,height:8,channels:3,background:'#123456'}}).png().toBuffer();
 const upload=()=>saveUpload(db,storage,seller.user.id,pixel,'image/png');
 async function product(){const img=await upload();return writeListing(db,seller.user,null,{name:'Regression figure',anime:'Naruto',character:'Naruto',category:'figure',price:350000,condition:CONDITIONS[0],location:'Hanoi',contact:'0901234567',description:'Figure with original box and accessories.',photos:[img.id],stock:1});}
 async function conversation(l){return (await r('/api/conversations',{method:'POST',token:buyer.token,body:{listingId:l.id}})).body.conversation.id;}
 const offer=(c,b)=>r(`/api/conversations/${c}/trades`,{method:'POST',token:seller.token,body:b});
 const action=(id,a,who=buyer)=>r('/api/trades/'+id,{method:'PATCH',token:who.token,body:{action:a,reason:'Please investigate this transaction'}});
 const proposal=()=>({clientId:randomUUID(),price:300000,quantity:1,delivery:'Meet locally',note:''});
 await t.test('Retries preserve identical offers and reject changed content',async()=>{
  const l=await product(),c=await conversation(l),b=proposal(),first=await offer(c,b);
  assert.equal(first.status,201);assert.equal((await offer(c,b)).body.trade.id,first.body.trade.id);
  for(const change of [{price:310000},{quantity:2},{delivery:'Ship to address'},{note:'Changed note'}])assert.equal((await offer(c,{...b,...change})).status,409);
  const replacement=await offer(c,{...b,clientId:randomUUID(),price:310000});assert.equal(replacement.body.trade.price,310000);
 });
 await t.test('A dispute before handover can cancel without increasing physical stock',async()=>{
  const l=await product(),c=await conversation(l),id=(await offer(c,proposal())).body.trade.id;
  assert.equal((await action(id,'accept')).status,200);await action(id,'problem');
  assert.equal((await action(id,'cancel')).status,200);assert.equal((await action(id,'cancel')).status,409);
  const result=(await r('/api/listings/'+l.id)).body.listing;assert.equal(result.stock,1);assert.equal(result.held,false);
 });
 await t.test('Post-handover cancellation needs admin review; closing a report alone never releases stock',async()=>{
  const l=await product(),c=await conversation(l),id=(await offer(c,proposal())).body.trade.id;
  await action(id,'accept');await action(id,'handed-over',seller);await action(id,'problem');
  assert.equal((await action(id,'cancel')).status,409);
  const report=(await db.query('SELECT id FROM chat_reports WHERE conversation_id=$1',[c])).rows[0].id;
  const path='/api/admin/chat-reports/'+report,body={status:'reviewed',note:'Verified that goods were returned to seller'};
  assert.equal((await r(path,{method:'PATCH',token:buyer.token,body:{...body,cancelTradeId:id}})).status,403);
  await r(path,{method:'PATCH',token:admin.token,body});assert.equal((await r('/api/listings/'+l.id)).body.listing.stock,0);
  assert.equal((await r(path,{method:'PATCH',token:admin.token,body:{...body,status:'dismissed',cancelTradeId:id}})).status,400);
  assert.equal((await r(path,{method:'PATCH',token:admin.token,body:{...body,cancelTradeId:randomUUID()}})).status,409);
  assert.equal((await r(path,{method:'PATCH',token:admin.token,body:{...body,cancelTradeId:id}})).status,204);
  assert.equal((await r('/api/listings/'+l.id)).body.listing.stock,1);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM trades WHERE id=$1 AND status='completed'",[id])).rows[0].n,0);
 });
 await t.test('Seller and recent endpoints expire reservations independently',async()=>{
  const l=await product();
  async function expire(){await db.query("UPDATE listings SET status='reserved',reserved_until=now()-interval '1 minute' WHERE id=$1",[l.id]);}
  await expire();const sellerItems=(await r('/api/sellers/'+seller.user.id+'/listings')).body.items;assert.equal(sellerItems.find(i=>i.id===l.id).status,'active');
  await expire();assert.equal((await r('/api/recent/public?ids='+l.id)).body.items[0].status,'active');
  await r('/api/recent/'+l.id,{method:'POST',token:buyer.token,body:{}});await expire();assert.equal((await r('/api/recent',{token:buyer.token})).body.items[0].status,'active');
 });
 await t.test('Cleanup reclaims old orphans, preserving recent, listing, chat and cover images',async()=>{
  const l=await product(),c=await conversation(l),orphan=await upload(),fresh=await upload(),chat=await upload();
  await r(`/api/conversations/${c}/messages`,{method:'POST',token:seller.token,body:{clientId:randomUUID(),content:'Photo',photos:[chat.id]}});
  await db.query("UPDATE uploads SET created_at=now()-interval '2 days' WHERE id<>$1",[fresh.id]);
  const cover=(await db.query('SELECT cover_upload_id FROM conversations WHERE id=$1',[c])).rows[0].cover_upload_id;
  await db.query('DELETE FROM listings WHERE id=$1',[l.id]);
  await upload(); // Automatic cleanup before quota accounting.
  assert.equal((await db.query('SELECT id FROM uploads WHERE id=$1',[orphan.id])).rows.length,0);
  for(const id of [fresh.id,chat.id,cover])assert.equal((await db.query('SELECT id FROM uploads WHERE id=$1',[id])).rows.length,1);
  await assert.rejects(storage.get(orphan.url.split('/').at(-1)));
  assert.equal(await cleanupUploads(db,storage,seller.user.id),0);
 });
});
