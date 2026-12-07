import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import sharp from 'sharp';
import {migrate,openDatabase} from '../backend/database.mjs';
import {putCart,checkout} from '../backend/commerce.mjs';
import {provisionUser} from '../backend/auth.mjs';
import {createStorage} from '../backend/storage.mjs';
import {createServer} from '../backend/server.mjs';

// PostgreSQL thực thi qua WASM, không phải mock truy vấn SQL.
test('Backend PostgreSQL: API, quyền sở hữu, ảnh và lưu trữ bền vững',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'animarket-backend-'));
  let admin;
  const schema=`test_${randomUUID().replaceAll('-','')}`;
  let openEngine=async()=>new PGlite(join(directory,'postgres'));
  if(process.env.TEST_DATABASE_URL) {
    admin=await openDatabase(process.env.TEST_DATABASE_URL);
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url=new URL(process.env.TEST_DATABASE_URL);
    url.searchParams.set('options',`-c search_path=${schema}`);
    openEngine=async()=>{
      const native=await openDatabase(url.toString());
      const wrap=client=>({query:(sql,params)=>client.query(sql,params),exec:async sql=>{
        const result=await client.query(sql);return Array.isArray(result) ? result : [result];
      }});
      return {...wrap(native),transaction:fn=>native.transaction(client=>fn(wrap(client))),close:()=>native.close()};
    };
  }
  let engine=await openEngine();
  const query = (client,sql,params) => params === undefined ? client.exec(sql).then(results=>results.at(-1)) : client.query(sql,params);
  const db={query:(sql,params)=>query(engine,sql,params),transaction:fn=>engine.transaction(client=>fn({query:(sql,params)=>query(client,sql,params)}))};
  let server;
  t.after(async()=>{if(server) await new Promise(resolve=>server.close(resolve));await engine.close();if(admin) {await admin.query(`DROP SCHEMA ${schema} CASCADE`);await admin.close();}await rm(directory,{recursive:true,force:true});});
  await migrate(db);await migrate(db);
  const storage=await createStorage({STORAGE_DRIVER:'local',UPLOAD_DIR:join(directory,'uploads')});
  const owner=await provisionUser(db,'owner@example.test','Chủ tin');
  const buyer=await provisionUser(db,'buyer@example.test','Người mua');
  const logs=[], mailbox=[];
  server=createServer({db,storage,origin:'http://localhost',rateLimit:500,logger:log=>logs.push(log),mailer:{send:async message=>{mailbox.push(message);}}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  async function request(path,{token,body,method='GET',headers={}}={}) {
    const response=await fetch(base+path,{method,headers:{'X-AniMarket-Request':'1',...(token ? {Authorization:`Bearer ${token}`} : {}),...(body !== undefined ? {'Content-Type':'application/json'} : {}),...headers},body:body === undefined ? undefined : JSON.stringify(body)});
    const result=response.status===204 ? null : await response.json();
    return {status:response.status,body:result};
  }
  const pixel=await sharp({create:{width:12,height:12,channels:3,background:'#ff0000'}}).png().toBuffer();
  async function upload(token=owner.token,data=pixel,type='image/png') {
    const response=await fetch(base+'/api/uploads',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':type},body:data});
    return {status:response.status,body:await response.json()};
  }
  let image,listing;
  const draft=()=>({name:'Figure Luffy Gear 5',anime:'One Piece',character:'Luffy',category:'figure',price:350000,condition:'Còn mới',location:'Hà Nội',contact:'0901234567',description:'Figure đã mở hộp, đầy đủ phụ kiện và không có lỗi.',details:{brand:'Banpresto',included:'Hộp và đế'},photos:[image.id],hasBox:true,authenticity:'unknown'});
  await t.test('Migration lặp lại không mất dữ liệu, DB trống không tự nạp demo',async()=>{
    assert.equal((await request('/api/health')).status,200);
    assert.equal((await request('/api/listings')).body.total,0);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM schema_migrations')).rows[0].n,5);
  });
  await t.test('PostgreSQL lưu ảnh và hoàn tác xóa cùng transaction',async()=>{
    const persistent = await createStorage({STORAGE_DRIVER:'postgres'},db);
    const key = `${randomUUID()}.jpg`;
    await persistent.put(key,pixel);
    await assert.rejects(db.transaction(async client=>{
      await persistent.remove(key,client);
      throw new Error('rollback');
    }),/rollback/);
    assert.deepEqual(await persistent.get(key),pixel);
    await persistent.remove(key);
    await assert.rejects(persistent.get(key),{status:404});
  });
  await t.test('Đăng ký / đăng nhập cookie, mật khẩu băm, chống CSRF và thu hồi phiên',async()=>{
    const credentials={email:'web@example.test',password:'mat-khau-thu-nghiem-123'};
    const register=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json','X-AniMarket-Request':'1'},body:JSON.stringify({...credentials,name:'Người dùng web'})});
    assert.equal(register.status,201);
    const cookie=register.headers.get('set-cookie').split(';')[0];
    assert.match(register.headers.get('set-cookie'),/HttpOnly/);
    assert.match(register.headers.get('set-cookie'),/SameSite=Lax/);
    const data=await register.json();assert.equal(data.user.display_name,'Người dùng web');
    assert.equal(data.token,undefined);assert.equal(data.user.password_hash,undefined);
    const stored=(await db.query('SELECT password_hash FROM users WHERE id=$1',[data.user.id])).rows[0].password_hash;
    assert.ok(stored && !stored.includes(credentials.password));
    assert.equal((await request('/api/me',{headers:{Cookie:cookie}})).body.user.id,data.user.id);
    assert.equal((await request('/api/auth/register',{method:'POST',body:{...credentials,name:'Trùng tài khoản'}})).status,409);
    assert.equal((await request('/api/auth/login',{method:'POST',body:{...credentials,password:'sai-mat-khau-123456'}})).status,401);
    assert.equal((await request('/api/auth/login',{method:'POST',body:{email:'missing@example.test',password:credentials.password}})).status,401);
    assert.equal((await request('/api/auth/register',{method:'POST',body:{email:'weak@example.test',name:'Yếu',password:'123'}})).status,400);
    // Không thể chiếm tài khoản tạo bằng CLI bằng cách đăng ký cùng email.
    assert.equal((await request('/api/auth/register',{method:'POST',body:{...credentials,email:'owner@example.test',name:'Giả mạo'}})).status,409);
    const csrf=await fetch(base+'/api/auth/logout',{method:'POST',headers:{Cookie:cookie}});
    assert.equal(csrf.status,403);
    assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.test'}})).status,403);
    assert.equal((await request('/api/me',{headers:{Cookie:cookie}})).status,200);
    const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-AniMarket-Request':'1'},body:JSON.stringify(credentials)});
    assert.equal(login.status,200);const secondCookie=login.headers.get('set-cookie').split(';')[0];
    assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Cookie:cookie}})).status,204);
    assert.equal((await request('/api/me',{headers:{Cookie:cookie}})).status,401);
    assert.equal((await request('/api/me',{headers:{Cookie:secondCookie}})).status,200);
    await db.query("UPDATE api_sessions SET expires_at=now()-interval '1 day' WHERE user_id=$1",[data.user.id]);
    assert.equal((await request('/api/me',{headers:{Cookie:secondCookie}})).status,401);
    assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Cookie:secondCookie}})).status,204);
    assert.deepEqual((await request('/api/catalog')).body,{categories:[],anime:[]});
  });
  await t.test('Không đăng nhập, token giả và token hết hạn bị chặn',async()=>{
    assert.equal((await request('/api/listings',{method:'POST',body:{}})).status,401);
    assert.equal((await request('/api/me',{token:'a'.repeat(43)})).status,401);
    const expired=await provisionUser(db,'expired@example.test','Hết hạn');
    await db.query("UPDATE api_sessions SET expires_at=now()-interval '1 day' WHERE user_id=$1",[expired.user.id]);
    assert.equal((await request('/api/me',{token:expired.token})).status,401);
    assert.equal((await request('/api/me',{token:owner.token})).body.user.id,owner.user.id);
  });
  await t.test('Upload mã hóa lại JPEG; ảnh chưa đăng không công khai',async()=>{
    const result=await upload();assert.equal(result.status,201);image=result.body.image;
    assert.equal((await fetch(base+image.url)).status,404);
    const response=await fetch(base+image.url,{headers:{Authorization:`Bearer ${owner.token}`}});
    assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/jpeg');
    assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format,'jpeg');
    assert.equal((await upload(owner.token,Buffer.from('bad image'))).status,400);
    assert.equal((await upload(owner.token,pixel,'image/jpeg')).status,400);
    assert.equal((await upload(owner.token,pixel,'image/svg+xml')).status,415);
  });
  await t.test('Tạo tin gắn chủ tin từ phiên; từ chối giá sai và giả mạo chủ tin',async()=>{
    assert.equal((await request('/api/listings',{method:'POST',token:owner.token,body:{...draft(),price:-1}})).status,400);
    assert.equal((await request('/api/listings',{method:'POST',token:owner.token,body:{...draft(),sellerId:buyer.user.id}})).status,400);
    const result=await request('/api/listings',{method:'POST',token:owner.token,body:draft()});
    assert.equal(result.status,201,JSON.stringify(result.body));listing=result.body.listing;
    assert.equal(listing.sellerId,owner.user.id);assert.equal(listing.hasBox,true);assert.equal(listing.stock,1);
    assert.equal(listing.isDemo,false);assert.equal(listing.seller,'Chủ tin');
    assert.equal((await fetch(base+image.url)).status,200);
    const exposed=JSON.stringify(result.body);
    assert.ok(!exposed.includes('owner@example.test'));assert.ok(!exposed.includes(owner.token));assert.ok(!exposed.includes('token_hash'));
  });
  await t.test('Từ chối sửa/xóa tin và dùng ảnh của tài khoản khác',async()=>{
    assert.equal((await request(`/api/listings/${listing.id}`,{method:'PATCH',token:buyer.token,body:{price:1000}})).status,403);
    assert.equal((await request(`/api/listings/${listing.id}`,{method:'DELETE',token:buyer.token})).status,403);
    assert.equal((await request('/api/listings',{method:'POST',token:buyer.token,body:draft()})).status,400);
    assert.equal((await request('/api/listings',{method:'POST',token:owner.token,body:draft()})).status,409);
    assert.equal((await request(`/api/listings/${listing.id}`)).body.listing.price,350000);
  });
  await t.test('Tìm không dấu, lọc kết hợp, phân trang và chống chèn SQL',async()=>{
    const result=await request('/api/listings?q=luffy&location=ha%20noi&category=figure&minPrice=300000&maxPrice=400000&limit=1&sort=price-asc');
    assert.equal(result.status,200);assert.equal(result.body.total,1);assert.equal(result.body.items.length,1);
    assert.equal((await request('/api/listings?page=2&limit=1')).body.items.length,0);
    assert.equal((await request('/api/listings?minPrice=400000&maxPrice=1000')).status,400);
    assert.equal((await request('/api/listings?limit=5000')).status,400);
    assert.equal((await request('/api/listings?q=%25')).body.total,0);
    assert.equal((await request('/api/listings?q=%27%20OR%201%3D1--')).body.total,0);
    assert.equal((await request('/api/listings?mine=true')).status,401);
    assert.equal((await request('/api/listings?mine=true',{token:buyer.token})).body.total,0);
    assert.equal((await request('/api/listings?mine=true',{token:owner.token})).body.total,1);
    assert.equal((await request('/api/listings?q=a&q=b')).status,400);
  });
  await t.test('Sửa một phần, giữ chỗ có hạn và tự mở lại khi hết hạn',async()=>{
    const result=await request(`/api/listings/${listing.id}`,{method:'PATCH',token:owner.token,body:{price:360000,status:'reserved',reservedUntil:new Date(Date.now()+3600000).toISOString()}});
    assert.equal(result.status,200);assert.equal(result.body.listing.status,'reserved');
    await db.query("UPDATE listings SET reserved_until=now()-interval '1 minute' WHERE id=$1",[listing.id]);
    assert.equal((await request(`/api/listings/${listing.id}`)).body.listing.status,'active');
    assert.equal((await request(`/api/listings/${listing.id}`,{method:'PATCH',token:owner.token,body:{status:'sold'}})).status,400);
    const sold=await request(`/api/listings/${listing.id}`,{method:'PATCH',token:owner.token,body:{status:'sold',stock:0}});
    assert.equal(sold.status,200);assert.equal(sold.body.listing.contact,'0901234567');
    assert.equal((await request(`/api/listings/${listing.id}`)).body.listing.contact,null);
    assert.equal((await request(`/api/listings/${listing.id}`,{token:buyer.token})).body.listing.contact,null);
    assert.equal((await request(`/api/listings/${listing.id}`,{token:owner.token})).body.listing.contact,'0901234567');
    assert.equal((await request('/api/listings?mine=true',{token:owner.token})).body.items[0].contact,'0901234567');
    assert.equal((await request('/api/listings')).body.items[0].contact,null);
    assert.equal((await request(`/api/listings/${listing.id}`,{method:'PATCH',token:owner.token,body:{status:'active',stock:1}})).status,200);
  });
  await t.test('Yêu thích không trùng, lưu đúng tài khoản',async()=>{
    for(let i=0;i<2;i++) assert.equal((await request(`/api/listings/${listing.id}/favorite`,{method:'PUT',token:buyer.token})).status,204);
    assert.equal((await request('/api/listings?saved=true',{token:buyer.token})).body.total,1);
    assert.equal((await request('/api/listings?saved=true',{token:owner.token})).body.total,0);
  });
  await t.test('Báo cáo lưu đúng người, không tự báo cáo / báo cáo trùng',async()=>{
    const path=`/api/listings/${listing.id}/reports`,body={reason:'Ảnh cần kiểm tra lại nguồn gốc'};
    assert.equal((await request(path,{method:'POST',token:owner.token,body})).status,400);
    assert.equal((await request(path,{method:'POST',token:buyer.token,body})).status,201);
    assert.equal((await request(path,{method:'POST',token:buyer.token,body})).status,409);
    assert.equal((await db.query('SELECT reporter_id FROM reports')).rows[0].reporter_id,buyer.user.id);
  });
  await t.test('Rollback khi ảnh không hợp lệ; không thay đổi tin cũ',async()=>{
    const result=await request(`/api/listings/${listing.id}`,{method:'PATCH',token:owner.token,body:{name:'Tên đã sửa nhưng phải rollback',photos:[randomUUID()]}});
    assert.equal(result.status,400);
    assert.equal((await request(`/api/listings/${listing.id}`)).body.listing.name,draft().name);
  });
  await t.test('Lỗi SQL giữa transaction hoàn tác toàn bộ thay đổi',async()=>{
    await assert.rejects(db.transaction(async client=>{
      await client.query('UPDATE listings SET name=$1 WHERE id=$2',['Thay đổi phải được hoàn tác',listing.id]);
      await client.query('INSERT INTO favorites(user_id,listing_id) VALUES($1,$2)',[owner.user.id,randomUUID()]);
    }),error=>error.code==='23503');
    assert.equal((await request(`/api/listings/${listing.id}`)).body.listing.name,draft().name);
  });
  await t.test('Hai yêu cầu đồng thời không thể dùng cùng ảnh cho hai tin',async()=>{
    const fresh=(await upload()).body.image;
    const results=await Promise.all([1,2].map(()=>request('/api/listings',{method:'POST',token:owner.token,body:{...draft(),photos:[fresh.id]}})));
    assert.deepEqual(results.map(result=>result.status).sort(),[201,409]);
    const created=results.find(result=>result.status===201).body.listing;
    assert.equal((await request(`/api/listings/${created.id}`,{method:'DELETE',token:owner.token})).status,204);
  });
  await t.test('Vượt quota ảnh không để lại file mới hoặc metadata mới',async()=>{
    const limited=await provisionUser(db,'quota@example.test','Hết quota');
    await db.query(`INSERT INTO uploads(id,owner_id,storage_key,bytes,width,height)
      SELECT md5('quota-'||n)::uuid,$1,'quota-'||n||'.jpg',1,1,1 FROM generate_series(1,300) n`,[limited.user.id]);
    const filesBefore=await readdir(join(directory,'uploads'));
    assert.equal((await upload(limited.token)).status,409);
    assert.deepEqual(await readdir(join(directory,'uploads')),filesBefore);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM uploads WHERE owner_id=$1',[limited.user.id])).rows[0].n,300);
  });
  await t.test('Dữ liệu và ảnh còn sau khi đóng / mở lại PostgreSQL',async()=>{
    await engine.close();engine=await openEngine();
    assert.equal((await request(`/api/listings/${listing.id}`)).body.listing.price,360000);
    assert.equal((await request('/api/listings?saved=true',{token:buyer.token})).body.total,1);
    assert.equal((await fetch(base+image.url)).status,200);
  });
  await t.test('Tải ảnh không tiêu tốn ngân sách API nhưng vẫn có giới hạn riêng',async()=>{
    const limitedServer=createServer({db,storage,rateLimit:2});
    await new Promise(resolve=>limitedServer.listen(0,'127.0.0.1',resolve));
    const limitedBase=`http://127.0.0.1:${limitedServer.address().port}`;
    try {
      for(let i=0;i<10;i++) assert.equal((await fetch(limitedBase+image.url)).status,200);
      assert.equal((await fetch(limitedBase+image.url)).status,429);
      assert.equal((await fetch(limitedBase+'/api/health')).status,200);
      assert.equal((await fetch(limitedBase+'/api/health')).status,200);
      assert.equal((await fetch(limitedBase+'/api/health')).status,429);
    } finally {await new Promise(resolve=>limitedServer.close(resolve));}
  });
  await t.test('Giới hạn body, chặn origin khác và không phục vụ file nội bộ',async()=>{
    assert.equal((await request('/api/listings',{method:'POST',token:owner.token,body:{description:'x'.repeat(33000)}})).status,413);
    assert.equal((await request('/api/listings',{method:'POST',token:owner.token,headers:{Origin:'http://evil.test'},body:draft()})).status,403);
    for(const path of ['/.env','/backend/cli.mjs','/backend/migrations/001_initial.sql','/package.json','/.data/uploads/test.jpg']) assert.equal((await fetch(base+path)).status,404);
    assert.equal((await fetch(base+'/')).status,200);
  });
  await t.test('Ẩn tin vi phạm không công khai tin hoặc ảnh',async()=>{
    await db.query('UPDATE listings SET hidden_at=now() WHERE id=$1',[listing.id]);
    assert.equal((await request(`/api/listings/${listing.id}`)).status,404);
    assert.equal((await fetch(base+image.url)).status,404);
    assert.equal((await request('/api/listings')).body.total,0);
    await db.query('UPDATE listings SET hidden_at=NULL WHERE id=$1',[listing.id]);
  });
  await t.test('Xóa tin dọn quan hệ yêu thích, báo cáo; ảnh trở lại riêng tư',async()=>{
    assert.equal((await request(`/api/listings/${listing.id}`,{method:'DELETE',token:owner.token})).status,204);
    assert.equal((await request(`/api/listings/${listing.id}`)).status,404);
    assert.equal((await db.query('SELECT * FROM favorites')).rows.length,0);
    assert.equal((await db.query('SELECT * FROM reports')).rows.length,0);
    assert.equal((await fetch(base+image.url)).status,404);
  });
  await t.test('Hồ sơ, báo cáo, quản trị và quyền xem tin bị ẩn',async()=>{
    const result=await request('/api/me/profile',{method:'PATCH',token:owner.token,body:{name:'Chủ shop mới',bio:'Sưu tầm figure nhiều năm',location:'Đà Nẵng'}});
    assert.equal(result.status,200);assert.equal(result.body.profile.display_name,'Chủ shop mới');
    assert.equal((await request('/api/me/profile',{method:'PATCH',token:owner.token,body:{name:'Tên giả',role:'admin'}})).status,400);
    const publicProfile=(await request(`/api/sellers/${owner.user.id}`)).body.profile;
    assert.equal(publicProfile.bio,'Sưu tầm figure nhiều năm');assert.equal(publicProfile.email,undefined);
    const created=await request('/api/listings',{method:'POST',token:owner.token,body:{...draft(),stock:2}});assert.equal(created.status,201);listing=created.body.listing;
    assert.equal((await request(`/api/sellers/${owner.user.id}/listings`)).body.total,1);
    assert.equal((await fetch(base+`/tin/${listing.id}`)).status,200);
    const r=await request(`/api/listings/${listing.id}/reports`,{method:'POST',token:buyer.token,body:{reason:'Tin có thông tin chưa đúng, cần kiểm tra lại.'}});assert.equal(r.status,201);
    assert.equal((await request('/api/admin/reports',{token:buyer.token})).status,403);
    assert.equal((await request(`/api/admin/reports/${r.body.report.id}`,{method:'PATCH',token:buyer.token,body:{status:'reviewed',action:'hide',note:'Đã xác nhận tin vi phạm.'}})).status,403);
    const admin=await provisionUser(db,'admin@example.test','Quản trị');await db.query("UPDATE users SET role='admin' WHERE id=$1",[admin.user.id]);
    assert.equal((await request('/api/admin/reports',{token:admin.token})).body.items.length,1);
    assert.equal((await request(`/api/admin/reports/${r.body.report.id}`,{method:'PATCH',token:admin.token,body:{status:'reviewed',action:'hide',note:'Đã xác nhận tin vi phạm.'}})).status,204);
    assert.equal((await request(`/api/listings/${listing.id}`)).status,404);
    assert.equal((await request(`/api/listings/${listing.id}`,{token:owner.token})).body.listing.hidden,true);
    assert.equal((await request('/api/listings?mine=true',{token:owner.token})).body.items[0].hidden,true);
    assert.equal((await request(`/api/listings/${listing.id}`,{method:'PATCH',token:owner.token,body:{price:1000}})).status,403);
    assert.equal((await request(`/api/admin/listings/${listing.id}`,{method:'PATCH',token:admin.token,body:{action:'restore',reason:'Đã kiểm tra và bổ sung thông tin hợp lệ.'}})).status,204);
    assert.equal((await request(`/api/listings/${listing.id}`)).status,200);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM moderation_actions')).rows[0].n,2);
  });
  await t.test('Giỏ hàng đã gỡ, lịch sử đơn cũ không mất hoặc tự thành giao dịch xác nhận',async()=>{
    assert.equal((await request('/api/cart',{token:buyer.token})).status,410);
    assert.equal((await request(`/api/cart/${listing.id}`,{method:'PUT',token:buyer.token,body:{quantity:1}})).status,410);
    assert.equal((await request('/api/orders',{method:'POST',token:buyer.token,body:{}})).status,410);
    // Tạo fixture như dữ liệu trước nâng cấp; API mới không cho tạo đơn kiểu cũ.
    await putCart(db,buyer.user,listing.id,{quantity:1});
    const old=await checkout(db,buyer.user,{checkoutId:randomUUID(),recipient:'Người nhận cũ',phone:'0901234567',address:'123 Đường kiểm thử, Hà Nội',prices:{[listing.id]:listing.price}});
    const order=old.orders[0];
    assert.equal((await request('/api/orders',{token:buyer.token})).body.items[0].id,order.id);
    assert.equal((await request(`/api/orders/${order.id}`,{method:'PATCH',token:owner.token,body:{status:'confirmed'}})).status,200);
    assert.equal((await request(`/api/orders/${order.id}`,{method:'PATCH',token:owner.token,body:{status:'shipped'}})).status,200);
    assert.equal((await request(`/api/orders/${order.id}`,{method:'PATCH',token:buyer.token,body:{status:'completed'}})).status,200);
    assert.equal((await request('/api/trades',{token:buyer.token})).body.items.length,0);
    assert.equal((await request(`/api/listings/${listing.id}`,{method:'DELETE',token:owner.token})).status,204);
    const kept=(await request('/api/orders',{token:buyer.token})).body.items[0];
    assert.equal(kept.items[0].name,listing.name);assert.equal(kept.items[0].id,null);
  });
  await t.test('Xác minh và đặt lại mật khẩu: không lộ token, hết hạn, một lần và thu hồi phiên',async()=>{
    const web=await provisionUser(db,'web@example.test','Tài khoản email');
    const verify=await request('/api/auth/verification-request',{method:'POST',token:web.token,body:{}});assert.equal(verify.status,202);assert.equal(verify.body.token,undefined);
    const oldToken=new URL(mailbox.at(-1).url).hash.split('=')[1];
    await request('/api/auth/verification-request',{method:'POST',token:web.token,body:{}});
    assert.equal((await request('/api/auth/verify',{method:'POST',body:{token:oldToken}})).status,400);
    const verifyToken=new URL(mailbox.at(-1).url).hash.split('=')[1];
    assert.equal((await request('/api/auth/verify',{method:'POST',body:{token:verifyToken}})).status,200);
    assert.ok((await request('/api/me/profile',{token:web.token})).body.profile.email_verified_at);
    assert.equal((await request('/api/auth/verify',{method:'POST',body:{token:verifyToken}})).status,400);
    const count=mailbox.length;
    assert.equal((await request('/api/auth/reset-request',{method:'POST',body:{email:'missing@example.test'}})).status,202);assert.equal(mailbox.length,count);
    assert.equal((await request('/api/auth/reset-request',{method:'POST',body:{email:'web@example.test'}})).status,202);
    let resetToken=new URL(mailbox.at(-1).url).hash.split('=')[1];
    await db.query("UPDATE account_actions SET expires_at=now()-interval '1 minute' WHERE purpose='reset'");
    assert.equal((await request('/api/auth/reset',{method:'POST',body:{token:resetToken,password:'mat-khau-moi-12345'}})).status,400);
    await request('/api/auth/reset-request',{method:'POST',body:{email:'web@example.test'}});resetToken=new URL(mailbox.at(-1).url).hash.split('=')[1];
    assert.equal((await request('/api/auth/reset',{method:'POST',body:{token:resetToken,password:'mat-khau-moi-12345'}})).status,200);
    assert.equal((await request('/api/me',{token:web.token})).status,401);
    assert.equal((await request('/api/auth/reset',{method:'POST',body:{token:resetToken,password:'mat-khau-khac-12345'}})).status,400);
    assert.equal((await request('/api/auth/login',{method:'POST',body:{email:'web@example.test',password:'mat-khau-moi-12345'}})).status,200);
  });
  assert.deepEqual(logs,[]);
});

test('API chưa cấu hình trả 503; giới hạn yêu cầu trả 429',async t=>{
  const server=createServer({rateLimit:2});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(url+'/api/health')).status,503);
  assert.equal((await fetch(url+'/api/listings')).status,503);
  const response=await fetch(url+'/api/listings');
  assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'60');
  assert.equal((await fetch(url+'/')).status,200);
});
