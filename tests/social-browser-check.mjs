import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {fixture} from './helpers/market-fixture.mjs';
import {registerAccount} from '../backend/auth.mjs';
import {saveUpload} from '../backend/storage.mjs';
import {writeListing} from '../backend/listings.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const f=await fixture();let browser;
try {
 const {db,storage,base}=f;
 const seller=await registerAccount(db,{email:'seller@browser.test',password:'password-seller-123',name:'Shop figure'}),buyer=await registerAccount(db,{email:'buyer@browser.test',password:'password-buyer-123',name:'Người mua'}),admin=await registerAccount(db,{email:'admin@browser.test',password:'password-admin-123',name:'Quản trị'});
 await db.query("UPDATE users SET role='admin' WHERE id=$1",[admin.user.id]);
 const pixel=await sharp({create:{width:24,height:24,channels:3,background:'#aa4455'}}).png().toBuffer();
 async function createProduct(publicPhone=false){const image=await saveUpload(db,storage,seller.user.id,pixel,'image/png');return writeListing(db,seller.user,null,{name:'Figure Luffy chat kiểm thử',anime:'One Piece',character:'Luffy',category:'figure',price:350000,condition:'Còn mới',location:'Hà Nội',contact:'0901234567',description:'Figure đủ hộp, chưa hỏng, đầy đủ phụ kiện trưng bày.',details:{},photos:[image.id],publicPhone});}
 const product=await createProduct();
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true});const errors=[];
 async function page(){const c=await browser.newContext({viewport:{width:1280,height:900}}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base);await p.locator('#account-button').waitFor({state:'visible'});return p;}
 async function login(p,email,password){await p.locator('#account-button').click();await p.locator('#account-form [name=email]').fill(email);await p.locator('#account-password').fill(password);await p.locator('#account-submit').click();await p.locator('#account-dialog').waitFor({state:'hidden'});}
 async function confirmAction(p,a){p.once('dialog',d=>d.accept());await p.locator(`[data-action="${a}"]`).first().click();}
 const bp=await page();assert.equal(await bp.locator('#open-cart').count(),0);
 // Lịch sử khách chưa đăng nhập chỉ lưu trong trình duyệt này.
 await bp.goto(base+'/tin/'+product.id);await bp.locator('#product-dialog').waitFor({state:'visible'});assert.equal(await bp.locator('[data-phone]').count(),0);await bp.locator('#close-dialog').click();await bp.locator('#open-recent').click();await bp.locator('[data-recent]').waitFor();bp.once('dialog',d=>d.accept());await bp.locator('#clear-recent').click();await bp.locator('[data-recent]').waitFor({state:'hidden'});await bp.locator('#recent-dialog [data-close]').click();
 await login(bp,'buyer@browser.test','password-buyer-123');await bp.goto(base+'/tin/'+product.id);await bp.locator('[data-chat]').waitFor();await bp.locator('[data-chat]').click();await bp.locator('#message-form').waitFor();
 await bp.locator('#message-form [name=content]').fill('Món này còn không? <img src=x onerror=alert(1)>');await bp.locator('#send-message').click();await bp.locator('.chat-message').waitFor();assert.equal(await bp.locator('.chat-message img').count(),0);
 await bp.locator('.chat-attachments summary').click();await bp.locator('#message-photos').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:pixel});await bp.locator('#message-form [name=content]').fill('Mình gửi ảnh tham khảo.');await bp.locator('#send-message').click();await bp.locator('.chat-message img').waitFor();
 const sp=await page();await login(sp,'seller@browser.test','password-seller-123');await sp.locator('#open-inbox').click();await sp.locator('[data-conversation]').waitFor();await sp.locator('[data-conversation]').first().click();await sp.locator('.chat-message img').waitFor();
 await sp.locator('#message-form [name=content]').fill('Còn bạn nhé, đầy đủ hộp và phụ kiện.');await sp.locator('#send-message').click();await bp.locator('#chat-messages').getByText('Còn bạn nhé, đầy đủ hộp và phụ kiện.',{exact:true}).waitFor();
 await sp.locator('#make-offer').click();await sp.locator('#offer-form [name=price]').fill('320000');await sp.locator('#offer-form [name=quantity]').fill('1');await sp.locator('#offer-form [name=delivery]').fill('Gặp trực tiếp tại Hà Nội');await sp.locator('#offer-form [name=note]').fill('Đủ hộp, kiểm tra phụ kiện khi nhận.');await sp.locator('#offer-form button[type=submit]').click();await sp.locator('#social-action-dialog').waitFor({state:'hidden'});
 await bp.locator('.chat-trade-panel').waitFor();await bp.locator('.chat-trade-panel > summary').click();await sp.locator('.chat-trade-panel > summary').click();await bp.locator('[data-action=accept]').waitFor();await confirmAction(bp,'accept');await bp.locator('[data-action=received]').waitFor();assert.equal((await f.request('/api/listings/'+product.id)).body.listing.stock,0);
 await sp.locator('[data-action=handed-over]').waitFor();await confirmAction(sp,'handed-over');await sp.locator('[data-action=handed-over]').waitFor({state:'hidden'});
 await confirmAction(bp,'received');await bp.locator('[data-action=received]').waitFor({state:'hidden'});assert.equal((await f.request('/api/sellers/'+seller.user.id+'/reviews')).body.counts.sold,0);
 await sp.locator('[data-action=paid]').waitFor();await confirmAction(sp,'paid');await bp.locator('[data-action=review]').waitFor();assert.equal((await f.request('/api/sellers/'+seller.user.id+'/reviews')).body.counts.sold,1);
 await bp.locator('[data-action=review]').click();await bp.locator('#trade-review-form [name=stars]').selectOption('4');await bp.locator('#trade-review-form [name=content]').fill('Người bán mô tả chính xác, hẹn giao đúng giờ.');await bp.locator('#trade-review-form button[type=submit]').click();await bp.locator('#social-action-dialog').waitFor({state:'hidden'});assert.equal((await f.request('/api/sellers/'+seller.user.id+'/reviews')).body.items.length,0);
 await sp.locator('[data-action=review]').waitFor();await sp.locator('[data-action=review]').click();await sp.locator('#trade-review-form [name=content]').fill('Người mua đến đúng hẹn và thanh toán đầy đủ.');await sp.locator('#trade-review-form button[type=submit]').click();await sp.locator('#social-action-dialog').waitFor({state:'hidden'});
 // Chặn và báo cáo ngay trong chat, quản trị chỉ xem cuộc chat bị báo cáo.
 bp.once('dialog',d=>d.accept());await bp.locator('#chat-block').click();await bp.waitForFunction(()=>document.querySelector('#send-message').disabled);bp.once('dialog',d=>d.accept());await bp.locator('#chat-block').click();await bp.waitForFunction(()=>!document.querySelector('#send-message').disabled);
 await bp.locator('#chat-report').click();await bp.locator('#chat-report-form [name=reason]').fill('Mình cần quản trị viên xem xét nội dung trao đổi này.');await bp.locator('#chat-report-form button[type=submit]').click();await bp.locator('#social-action-dialog').waitFor({state:'hidden'});
 const ap=await page();await login(ap,'admin@browser.test','password-admin-123');await ap.locator('#account-button').click();await ap.locator('#open-chat-admin').click();await ap.locator('[data-chat-report]').waitFor();await ap.locator('[data-chat-report]').click();await ap.locator('#review-chat-report-form').waitFor();assert.match(await ap.locator('.moderation-messages').textContent(),/Món này còn không/);
 await ap.locator('#review-chat-report-form [name=note]').fill('Đã xem xét nội dung trao đổi, ghi nhận báo cáo.');await ap.locator('#review-chat-report-form button[type=submit]').click();await ap.locator('#review-chat-report-form').waitFor({state:'hidden'});
 // Lịch sử, điểm tách vai trò và link hồ sơ công khai.
 await bp.locator('#chat-dialog [data-close]').click();await bp.locator('[data-seller]').click();await bp.locator('#seller-dialog .review-summary').waitFor();assert.match(await bp.locator('#seller-dialog .review-summary').textContent(),/Khi bán: 4/);await bp.locator('#seller-dialog [data-close]').click();await bp.locator('#close-dialog').click();await bp.locator('#account-button').click();await bp.locator('#open-trades').click();await bp.locator('#trade-history-dialog .deal-card').waitFor();assert.match(await bp.locator('#trade-history-dialog').textContent(),/Hai bên xác nhận hoàn thành/);await bp.locator('#trade-history-dialog [data-close]').click();
 await bp.locator('#open-recent').click();await bp.locator('[data-recent]').waitFor();await bp.locator('#recent-dialog [data-close]').click();
 // Bán ngoài nền tảng không tạo giao dịch được xác nhận.
 const outside=await createProduct(true);await sp.locator('#chat-dialog [data-close]').click();await sp.goto(base+'/tin/'+outside.id);await sp.locator('[data-status]').waitFor();await sp.locator('[data-status]').click();await sp.locator('#sold-outside').click();await sp.locator('#outside-sale-form button[type=submit]').click();await sp.locator('#social-action-dialog').waitFor({state:'hidden'});assert.equal((await f.request('/api/sellers/'+seller.user.id+'/reviews')).body.counts.sold,1);
 // Responsive và điều khiển bàn phím.
 await bp.locator('#open-inbox').click();await bp.locator('[data-conversation]').first().click();await bp.locator('#message-form').waitFor();
 for(const width of [320,390,768,1280]){await bp.setViewportSize({width,height:900});assert.ok(await bp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Tràn trang ${width}`);assert.ok(await bp.locator('#chat-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth),`Tràn chat ${width}`);}
 if(process.env.SCREENSHOT_DIR){await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await bp.screenshot({path:join(process.env.SCREENSHOT_DIR,'chat-desktop.png')});await bp.setViewportSize({width:390,height:844});await bp.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await bp.screenshot({path:join(process.env.SCREENSHOT_DIR,'chat-mobile.png')});}
 await bp.keyboard.press('Escape');assert.equal(await bp.locator('#chat-dialog').isVisible(),false);
 assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[]);console.log('Đạt: tin đã xem, chat chữ/ảnh, đề nghị/giữ hàng/xác nhận hai bên, đánh giá, báo cáo quản trị, bán ngoài và bố cục 320–1280px.');
}finally{await browser?.close();await f.close();}
