import test from 'node:test';
import assert from 'node:assert/strict';
import { ListingRepository, LISTINGS_KEY } from '../shared/listing-store.mjs';
const draft = { name:'Figure Luffy', character:'Luffy', category:'figure', price:100000, condition:'Còn mới', location:'Hà Nội', seller:'Người bán', contact:'0901234567', description:'Figure còn đẹp và đầy đủ hộp phụ kiện.', photos:['data:image/jpeg;base64,YQ=='], details:{} };
function setup() {
  const data = new Map();
  const storage = { getItem:key => data.get(key) ?? null, setItem:(key,value) => data.set(key,value) };
  return { storage, repository:new ListingRepository(storage) };
}
test('create, edit, sell, reopen and delete survive reload', () => {
  const { storage, repository:r } = setup();
  const [first] = r.add(draft);
  r.update(first.id, {...draft, price:200000, photos:['data:image/jpeg;base64,Yg==']});
  r.setStatus(first.id,'sold');
  const reload = new ListingRepository(storage);
  assert.equal(reload.read()[0].price,200000);
  assert.equal(reload.read()[0].status,'sold');
  assert.equal(reload.read()[0].photos[0],'data:image/jpeg;base64,Yg==');
  reload.update(first.id,draft);
  assert.equal(reload.read()[0].status,'sold');
  reload.setStatus(first.id,'active');
  assert.equal(reload.read()[0].status,'active');
  assert.deepEqual(reload.remove(first.id),[]);
});
test('old records default to active; invalid edits preserve saved data', () => {
  const { storage, repository:r } = setup();
  storage.setItem(LISTINGS_KEY,JSON.stringify([{...draft,id:1000}]));
  assert.equal(r.read()[0].status,'active');
  const before = storage.getItem(LISTINGS_KEY);
  assert.throws(() => r.update(1000,{...draft,price:0}));
  assert.throws(() => r.setStatus(1000,'invalid'));
  assert.throws(() => r.update(9999,draft));
  assert.equal(storage.getItem(LISTINGS_KEY),before);
});
test('storage failures and corrupt records report errors', () => {
  const { storage, repository:r } = setup();
  r.add(draft);
  storage.setItem = () => { throw new Error('quota'); };
  assert.throws(() => r.setStatus(r.read()[0].id,'sold'),/Chưa lưu/);
  assert.equal(r.read()[0].status,'active');
  assert.throws(() => new ListingRepository({getItem:()=>'broken'}).read(),/Không đọc/);
});
test('invalid drafts, photo limits and maximum listing count preserve existing data', () => {
  const { storage, repository:r } = setup();
  r.add(draft);
  const before = storage.getItem(LISTINGS_KEY);
  for (const patch of [{price:100000001}, {price:1000.5}, {description:'ngắn'}, {photos:[]}, {photos:Array(4).fill(draft.photos[0])}, {photos:['data:image/png;base64,YQ==']}, {contact:'---------'}, {category:'cosplay',details:{}}]) {
    assert.throws(() => r.add({...draft,...patch}));
    assert.equal(storage.getItem(LISTINGS_KEY),before);
  }
  while (r.read().length < 20) r.add(draft);
  assert.throws(() => r.add(draft), /20 tin/);
  assert.equal(r.read().length,20);
});
test('blocked reads, duplicate IDs and malformed records fail without changing raw storage', () => {
  assert.throws(() => new ListingRepository({getItem:()=>{throw new Error('blocked');}}).read(), /quyền lưu trữ/);
  const {storage,repository:r} = setup();
  for (const raw of ['null','{}','[null]',JSON.stringify([{...draft,id:1000},{...draft,id:1000}])]) {
    storage.setItem(LISTINGS_KEY,raw);
    assert.throws(() => r.read(), /Không đọc/);
    assert.equal(storage.getItem(LISTINGS_KEY),raw);
  }
});
