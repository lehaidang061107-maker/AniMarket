import {randomUUID,randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import sharp from 'sharp';
import {openDatabase} from '../database.mjs';
import {createStorage,saveUpload} from '../storage.mjs';
import {registerAccount} from '../auth.mjs';
import {writeListing} from '../listings.mjs';
import {openConversation,sendMessage} from '../chat.mjs';
import {propose} from '../trades.mjs';

// Explicitly invoked local sandbox; never attach messages to existing user accounts.
if(process.env.NODE_ENV==='production' || !['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname) || (process.env.STORAGE_DRIVER || 'local')!=='local')throw new Error('Chỉ tạo dữ liệu kiểm thử trên PostgreSQL và kho ảnh cục bộ.');
const manifest=new URL('../../.data/chat-sandbox.json',import.meta.url);
try {const saved=JSON.parse(await readFile(manifest,'utf8'));console.log(JSON.stringify(saved,null,2));process.exit(0);}catch(error){if(error.code!=='ENOENT')throw error;}
const db=await openDatabase();let storage;
try {
 storage=await createStorage();
 const tag=Date.now().toString(36),password='AniTest-'+randomBytes(9).toString('base64url');
 const people=[];
 for(const [i,name] of ['Bạn · Kiểm thử','Shop Figure · Kiểm thử','Góc sưu tầm · Kiểm thử','Người mua · Kiểm thử'].entries()) {
  const email=`chat${i}-${tag}@animarket.invalid`;
  const {user}=await registerAccount(db,{email,password,name});people.push({...user,email});
 }
 const [viewer,shop,collector,buyer]=people;
 const image=await sharp({create:{width:600,height:450,channels:3,background:'#edc1a0'}}).png().toBuffer();
 const upload=async user=>saveUpload(db,storage,user.id,image,'image/png');
 const makeListing=async (seller,name,price)=>{
  const photo=await upload(seller);
  return writeListing(db,seller,null,{name:'[KIỂM THỬ] '+name,anime:'One Piece',character:'Luffy',category:'figure',price,condition:'Còn mới',location:'TP. Hồ Chí Minh',contact:'0900000000',publicPhone:false,description:'Dữ liệu ảo để kiểm thử giao diện trò chuyện. Không phải hàng bán thật, không thanh toán hoặc giao nhận.',details:{},photos:[photo.id],stock:2});
 };
 const send=(c,u,content,photos=[])=>sendMessage(db,u,c.id,{clientId:randomUUID(),content,photos});
 const first=await makeListing(shop,'Figure Luffy đủ hộp',650000),c1=await openConversation(db,viewer,{listingId:first.id});
 await send(c1,viewer,'Chào bạn, figure còn đủ hộp và phụ kiện không?');
 await send(c1,shop,'Chào bạn! Món này còn đủ hộp, đế và phụ kiện nhé. Đây là cuộc trò chuyện ảo để bạn thử giao diện.');
 await send(c1,viewer,'Bạn gửi mình ảnh kiểm thử và giá chốt nhé.');
 const photo=await upload(shop);await send(c1,shop,'Đây là ảnh màu minh họa dùng để kiểm thử, không phải ảnh sản phẩm thật.',[photo.id]);
 await propose(db,shop,c1.id,{clientId:randomUUID(),price:620000,quantity:1,delivery:'Gặp trực tiếp — tình huống kiểm thử',note:'Đề nghị ảo, không giao dịch thật.'});
 const second=await makeListing(collector,'Bộ figure sưu tầm có tên dài để kiểm tra hiển thị trên điện thoại',450000),c2=await openConversation(db,viewer,{listingId:second.id});
 await send(c2,viewer,'Mình muốn xem tình trạng chi tiết.\nHộp có móp hay thiếu phụ kiện gì không bạn?');
 await send(c2,collector,'Hộp có một vết nhỏ ở góc.\nMình có thể gửi thêm ảnh nếu bạn cần. Bạn thử cuộn, chuyển cuộc trò chuyện và nhập tin nhắn tại đây nhé.');
 const third=await makeListing(viewer,'Figure dùng thử vai trò người bán',300000),c3=await openConversation(db,buyer,{listingId:third.id});
 await send(c3,buyer,'Chào shop, mình muốn hỏi món này còn hàng không? Đây là tin nhắn thử vai trò người bán.');
 const result={createdAt:new Date().toISOString(),notice:'Dữ liệu ảo — chỉ kiểm thử; không giao dịch thật.',password,accounts:people.map(({email,display_name})=>({email,name:display_name})),conversationIds:[c1.id,c2.id,c3.id]};
 await mkdir(new URL('../../.data/',import.meta.url),{recursive:true});await writeFile(manifest,JSON.stringify(result,null,2),{mode:0o600,flag:'wx'});
 console.log(JSON.stringify(result,null,2));
} finally {await db.close();storage?.close?.();}
