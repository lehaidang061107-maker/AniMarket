// Nghiệm thu bổ sung. Mỗi tình huống dùng context riêng, không dùng dữ liệu cá nhân.
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5173';
const engine = process.env.BROWSER_ENGINE || 'chromium';
const key = 'animarket:listings:v1', fav = 'animarket:favorites:v1';
const asset = path.join(__dirname, '../frontend/assets/luffy-gear5.jpg');
const results = [];
let browser;
async function waitCount(page, selector, count) {
  await page.waitForFunction(({selector,count})=>document.querySelectorAll(selector).length===count,{selector,count});
}
async function read(page) {return page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);}
async function fill(page, category='figure') {
  await page.locator('#listing-category').selectOption(category);
  for (const [name,value] of Object.entries({name:`Tin nghiệm thu ${category}`,anime:'One Piece',character:'Luffy',price:'350k',location:'Hà Nội',seller:'Kiểm thử',contact:'0901234567',description:'Sản phẩm nghiệm thu còn đầy đủ hộp và phụ kiện.'})) await page.locator(`#listing-form [name="${name}"]`).fill(value);
  await page.locator('[name="condition"]').selectOption('Còn mới');
  if (category==='cosplay') {
    await page.locator('[name="cosplay-type"]').selectOption('Bộ trang phục');
    await page.locator('[name="size"]').selectOption('M');
    await page.locator('[name="measurements"]').fill('Ngực 88 cm');
    await page.locator('[name="cosplay-included"]').fill('Áo và quần');
  } else if (category==='merch') {
    await page.locator('[name="merch-type"]').fill('Móc khóa');
    await page.locator('[name="dimensions"]').fill('Bộ 3 chiếc');
  } else {
    await page.locator('[name="brand"]').fill('Banpresto');
    await page.locator('[name="scale"]').fill('22 cm');
  }
}
async function photo(page, files=asset, n=1) {
  await page.locator('#listing-photos').setInputFiles(files);
  await page.waitForFunction(n=>document.querySelector('#photo-status').textContent===`${n}/3 ảnh đã chọn`,n);
}
async function draft(page, category='figure') {
  await page.locator('#open-listing').click(); await fill(page,category); await photo(page);
}
async function create(page, category='figure') {
  await draft(page,category); await page.locator('#submit-listing').click();
  await page.waitForFunction(()=>!document.querySelector('#listing-dialog').open);
  return (await read(page))[0];
}
async function openMine(page) {await page.locator('#mine-only').check();await page.locator('.title-button').first().click();}
async function check(name, fn, options={}) {
  const context=await browser.newContext({viewport:{width:1280,height:900},...options});
  const errors=[];context.on('page', p=>p.on('pageerror',e=>errors.push(e.message)));
  try {
    const page=await context.newPage();await page.goto(baseURL);await page.waitForSelector('.product-card');
    await fn(page,context);assert.deepEqual(errors,[],'Unexpected page errors');
    results.push({name,status:'pass'});console.log(`PASS ${name}`);
  } catch(e) {
    results.push({name,status:'fail',error:e.stack});console.error(`FAIL ${name}: ${e.message}`);
  } finally {await context.close();}
}
(async()=>{
  const launch={headless:true}; if(engine==='chromium')launch.channel=process.env.BROWSER_CHANNEL||'chrome';
  browser=await pw[engine].launch(launch);
  console.log(`Browser ${engine} ${browser.version()}`);
  try {
    await check('catalog assets and server allowlist', async page=>{
      await waitCount(page,'.product-card',15);
      for(const [cat,n] of [['figure',7],['merch',4],['cosplay',4]]) assert.equal(await page.locator(`[data-category="${cat}"] span`).innerText(),String(n));
      const urls=await page.locator('img').evaluateAll(imgs=>[...new Set(imgs.map(i=>i.src).filter(src=>src.startsWith('http')))]);
      for(const url of urls){const r=await page.request.get(url);assert.equal(r.status(),200,url);assert.match(r.headers()['content-type'],/^image\//);}
      for(const url of ['/README.md','/docx/01_Tong_quan_du_an.docx','/.git/config'])assert.equal((await page.request.get(baseURL+url)).status(),404);
      assert.equal((await page.request.post(baseURL+'/')).status(),405);
    });
    for(const category of ['figure','merch','cosplay']) await check(`${category} create edit reload and category switch`,async page=>{
      const record=await create(page,category);assert.equal(record.category,category);assert.equal(record.price,350000);
      assert.ok(Object.values(record.details).some(Boolean));
      await page.reload();await page.waitForSelector('.product-card');await openMine(page);
      await page.locator('[data-edit]').click();
      assert.equal(await page.locator('#listing-category').inputValue(),category);
      assert.equal(await page.locator(`#fields-${category}`).isVisible(),true);
      await page.locator('#listing-name').fill('Tên sửa nghiệm thu');await page.locator('#listing-price').fill('3,5tr');
      await page.locator('#submit-listing').click();assert.equal((await read(page))[0].price,3500000);
      await page.locator('.title-button').click();await page.locator('[data-edit]').click();
      const next=category==='cosplay'?'figure':'cosplay';await fill(page,next);
      await page.locator('#submit-listing').click();const updated=(await read(page))[0];assert.equal(updated.category,next);
      assert.equal('brand' in updated.details,next==='figure');assert.equal('size' in updated.details,next==='cosplay');
    });
    await check('required fields and invalid price description contact cosplay fields',async page=>{
      await draft(page);
      for(const [name,value] of [['anime',''],['name','x'],['description','ngắn'],['price','101tr'],['price','0'],['price','1.5']]) {
        const field=page.locator(`#listing-form [name="${name}"]`), before=await field.inputValue();
        // Type to exercise native minlength validation instead of assigning a JS value.
        await field.fill('');await field.pressSequentially(value);await page.locator('#submit-listing').click();
        assert.equal((await read(page)).length,0,`${name}: ${value}`);assert.equal(await page.locator('#listing-dialog').isVisible(),true);
        await field.fill(before);
      }
      await page.locator('[name="contact"]').fill('---------');await page.locator('#submit-listing').click();
      assert.match(await page.locator('#form-error').innerText(),/điện thoại/);assert.equal((await read(page)).length,0);
      await page.locator('[name="contact"]').fill('0901234567');
      await page.locator('#listing-category').selectOption('cosplay');await page.locator('#submit-listing').click();
      assert.equal((await read(page)).length,0);
      await page.locator('[name="cosplay-type"]').selectOption('Tóc giả');await page.locator('[name="size"]').selectOption('Freesize');
      await page.locator('#submit-listing').click();assert.equal((await read(page)).length,1);
    });
    await check('photo types corruption size dimensions count and replacement',async page=>{
      await page.locator('#open-listing').click();await fill(page);
      await page.locator('#submit-listing').click();
      assert.match(await page.locator('#form-error').innerText(), /1 đến 3 ảnh/);
      const tiny=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=20;return ['image/png','image/webp','image/jpeg'].map(type=>c.toDataURL(type).split(',')[1]);});
      const valid=tiny.map((b,i)=>({name:`photo${i}.${['png','webp','jpg'][i]}`,mimeType:['image/png','image/webp','image/jpeg'][i],buffer:Buffer.from(b,'base64')}));
      for(const [file,message] of [
        [{name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('bad')},/Chỉ nhận/],
        [{name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')},/Không đọc/],
        [{name:'large.jpg',mimeType:'image/jpeg',buffer:Buffer.alloc(5*1024*1024+1)},/5 MB/]
      ]){await page.locator('#listing-photos').setInputFiles(file);await page.waitForFunction(()=>!document.querySelector('#form-error').hidden);assert.match(await page.locator('#form-error').innerText(),message);await waitCount(page,'.photo-preview',0);}
      const huge=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=6401;c.height=6250;return c.toDataURL('image/png').split(',')[1];});
      await page.locator('#listing-photos').setInputFiles({name:'huge.png',mimeType:'image/png',buffer:Buffer.from(huge,'base64')});
      await page.waitForFunction(()=>!document.querySelector('#form-error').hidden);assert.match(await page.locator('#form-error').innerText(),/40 megapixel/);
      await photo(page,valid,3);
      await page.locator('#listing-photos').setInputFiles(valid[0]);assert.match(await page.locator('#form-error').innerText(),/tối đa 3 ảnh/);await waitCount(page,'.photo-preview',3);
      await page.locator('#submit-listing').click();const before=(await read(page))[0];assert.equal(before.photos.length,3);assert.ok(before.photos.every(p=>p.startsWith('data:image/jpeg;base64,')));
      await page.locator('.title-button').click();await page.locator('[data-edit]').click();
      await page.locator('[data-remove-photo="0"]').click();await photo(page,asset,3);await page.locator('#submit-listing').click();
      const after=(await read(page))[0];assert.equal(after.photos.length,3);assert.notEqual(after.photos[2],before.photos[2]);
      await page.reload();await page.waitForSelector('.product-card');assert.deepEqual((await read(page))[0].photos,after.photos);
    });
    await check('actual localStorage quota failure keeps draft and saved data',async page=>{
      await draft(page);await page.evaluate(()=>{let i=0;try{while(i<100)localStorage.setItem('qa:quota:'+i++,'x'.repeat(256*1024));}catch(e){if(e.name!=='QuotaExceededError')throw e;}});
      // Exhaust the remainder so even a small serialized listing cannot be written.
      await page.evaluate(()=>{let i=0;try{while(i<1000)localStorage.setItem('qa:small:'+i++,'x'.repeat(1024));}catch(e){if(e.name!=='QuotaExceededError')throw e;}});
      await page.locator('#submit-listing').click();assert.match(await page.locator('#form-error').innerText(),/Chưa lưu/);
      assert.equal((await read(page)).length,0);assert.equal(await page.locator('#listing-name').inputValue(),'Tin nghiệm thu figure');await waitCount(page,'.photo-preview',1);
      await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('qa:')).forEach(k=>localStorage.removeItem(k)));
      await page.locator('#submit-listing').click();assert.equal((await read(page)).length,1);
    });
    await check('blocked storage read and write are explained without page crash',async(page,context)=>{
      await context.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError');}}));
      await page.reload();await page.waitForSelector('.product-card');assert.equal(await page.locator('#storage-warning').isVisible(),true);
      await page.locator('.favorite-button').first().click();assert.equal(await page.locator('#storage-warning').isVisible(),true);
      await page.locator('#open-listing').click();await fill(page);await photo(page);await page.locator('#submit-listing').click();
      assert.equal(await page.locator('#form-error').isVisible(),true);
    });
    await check('corrupt favorites preserve raw value and recover on retry',async page=>{
      await page.evaluate(k=>localStorage.setItem(k,'broken'),fav);await page.reload();await page.waitForSelector('.product-card');
      assert.equal(await page.locator('#storage-warning').isVisible(),true);await page.locator('.favorite-button').first().click();
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),fav),'broken');
      await page.evaluate(k=>localStorage.setItem(k,'[]'),fav);await page.locator('#retry-storage').click();
      assert.equal(await page.locator('#storage-warning').isVisible(),false);
    });
    await check('favorites write failure remains in session and shows warning',async(page,context)=>{
      await context.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='animarket:favorites:v1')throw new DOMException('denied','QuotaExceededError');return original.call(this,k,v);};});
      await page.reload();await page.waitForSelector('.product-card');await page.locator('.favorite-button').first().click();
      assert.equal(await page.locator('#storage-warning').isVisible(),true);await page.locator('#saved-only').check();await waitCount(page,'.product-card',1);
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),fav),null);
    });
    await check('maximum 20 listings is enforced in form',async page=>{
      const first=await create(page);first.photos=[await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=20;return c.toDataURL('image/jpeg');})];await page.evaluate(({key,first})=>localStorage.setItem(key,JSON.stringify(Array.from({length:20},(_,i)=>({...first,id:1000+i})))),{key,first});
      await page.reload();await page.waitForSelector('.product-card');await draft(page);await page.locator('#submit-listing').click();
      assert.match(await page.locator('#form-error').innerText(),/20 tin/);assert.equal((await read(page)).length,20);
    });
    await check('two tabs sync edit sell favorite delete including open zoom',async(page,context)=>{
      const record=await create(page);const other=await context.newPage();await other.goto(baseURL);await other.waitForSelector('.product-card');
      await openMine(other);await other.locator('#detail-photo').click();
      await page.locator('.title-button').click();await page.locator('[data-edit]').click();await page.locator('#listing-name').fill('Tên mới từ tab A');await page.locator('#submit-listing').click();
      await other.waitForFunction(()=>document.querySelector('#dialog-title').textContent==='Tên mới từ tab A');
      assert.equal(await other.locator('#zoom-caption').innerText(),'Tên mới từ tab A');
      await page.locator('.favorite-button').click();await other.waitForFunction(()=>document.querySelector('[data-save-detail]').getAttribute('aria-pressed')==='true');
      await page.locator('.title-button').click();await page.locator('[data-status]').click();
      await other.waitForFunction(()=>document.querySelector('.detail-condition').textContent==='Đã bán');
      page.once('dialog',d=>d.accept());await page.locator('[data-delete]').click();
      await other.waitForFunction(()=>!document.querySelector('#product-dialog').open&&!document.querySelector('#image-dialog').open);
      assert.equal((await read(other)).length,0);assert.equal(await other.locator('.product-card').count(),0);
    });
    await check('long text stays escaped and fits narrow layouts',async page=>{
      await draft(page);await page.locator('#listing-name').fill('<img src=x onerror=alert(1)> '+'Z'.repeat(60));
      await page.locator('#listing-form [name="description"]').fill('M'.repeat(1500));await page.locator('[name="seller"]').fill('S'.repeat(50));
      await page.locator('#submit-listing').click();assert.equal(await page.locator('.product-title img').count(),0);
      for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.locator('.title-button').click();assert.ok(await page.locator('#product-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth), `long detail overflow at ${width}`);if(process.env.SCREENSHOT_DIR){await fs.mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,`${engine}-long-${width}.png`)});}await page.keyboard.press('Escape');}
    });
    await check('keyboard opens form traps focus closes nested image and returns focus',async page=>{
      await page.locator('#open-listing').focus();await page.keyboard.press('Enter');assert.ok(await page.locator('#listing-dialog').isVisible());
      for(let i=0;i<30;i++){await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>document.querySelector('#listing-dialog').contains(document.activeElement)));}
      await page.keyboard.press('Escape');assert.ok(await page.locator('#open-listing').evaluate(e=>e===document.activeElement));
      const opener=page.locator('.title-button').first();await opener.focus();await page.keyboard.press('Enter');
      await page.locator('#detail-photo').focus();await page.keyboard.press('Enter');await page.keyboard.press('+');assert.equal(await page.locator('#zoom-level').innerText(),'150%');
      await page.keyboard.press('Escape');assert.ok(await page.locator('#detail-photo').evaluate(e=>e===document.activeElement));
      await page.keyboard.press('Escape');assert.ok(await opener.evaluate(e=>e===document.activeElement));
    });
    console.log(JSON.stringify({engine,version:browser.version(),results},null,2));
    if(process.env.REPORT_PATH)await fs.writeFile(process.env.REPORT_PATH,JSON.stringify({date:new Date().toISOString(),engine,version:browser.version(),results},null,2));
    if(results.some(r=>r.status==='fail'))process.exitCode=1;
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
