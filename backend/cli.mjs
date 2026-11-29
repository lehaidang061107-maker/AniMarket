import {readFile} from 'node:fs/promises';
import {openDatabase,migrate} from './database.mjs';
import {provisionUser} from './auth.mjs';
import {createStorage,saveUpload} from './storage.mjs';
import {writeListing} from './listings.mjs';

const db=await openDatabase();
let storage;
try {
  const command=process.argv[2];
  if(command==='migrate') {await migrate(db); console.log('Đã áp dụng migration PostgreSQL.');}
  else if(command==='admin') {
    const email=String(process.argv[3] || '').trim().toLowerCase();
    const {rows}=await db.query("UPDATE users SET role='admin' WHERE email=$1 RETURNING id,display_name",[email]);
    if(!rows.length) throw new Error('Không tìm thấy tài khoản. Đăng ký tài khoản trên web trước.');
    console.log('Đã cấp quyền quản trị:',rows[0].display_name);
  }
  else if(command==='user') {
    const result=await provisionUser(db,process.argv[3],process.argv[4]);
    console.log(JSON.stringify(result,null,2));
    console.log('Lưu token ở nơi riêng; token hết hạn sau 7 ngày. Không đưa vào mã frontend hoặc git.');
  } else if(command==='seed') {
    if(process.env.NODE_ENV==='production' || process.env.SEED_DEMO!=='true') throw new Error('Chỉ seed ở môi trường phát triển với SEED_DEMO=true.');
    const {rows:[count]}=await db.query('SELECT count(*)::int AS total FROM listings');
    if(count.total) throw new Error('Chỉ seed khi chưa có tin; không trộn dữ liệu mẫu với dữ liệu người dùng.');
    storage=await createStorage();
    const {catalog}=await import('../shared/catalog.mjs');
    const {user}=await provisionUser(db,'demo@animarket.invalid','Người bán demo');
    for(const listing of catalog) {
      const photos=[];
      for(const path of listing.photos) {
        const image=await saveUpload(db,storage,user.id,await readFile(new URL(`../frontend/${path}`,import.meta.url)),'image/jpeg');
        photos.push(image.id);
      }
      await writeListing(db,user,null,{
        name:listing.name,anime:listing.anime,character:listing.character,category:listing.category,price:listing.price,condition:listing.condition,
        location:listing.location,contact:'0000000000',description:`[TIN MẪU — KHÔNG GIAO DỊCH THẬT] ${listing.description}`,details:listing.details,photos,
      },{demo:true});
    }
    console.log(`Đã tạo ${catalog.length} tin mẫu có nhãn isDemo=true. Không dùng để giao dịch thật.`);
  } else throw new Error('Dùng migrate, user <email> <tên>, admin <email>, hoặc seed.');
} finally {await db.close();storage?.close?.();}
