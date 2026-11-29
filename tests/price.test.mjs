import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrice, shortPrice } from '../shared/price.mjs';
import { validateListing } from '../shared/listing-store.mjs';

test('Vietnamese price entry accepts shorthand and grouped dong amounts', () => {
  for (const [input, expected] of [['3tr',3000000],['3,5tr',3500000],['3.5 TR',3500000],['350k',350000],['1,5 triệu',1500000],['3.000.000',3000000],['3,000,000đ',3000000],['350000',350000]]) assert.equal(parsePrice(input),expected,input);
  for (const input of ['', 'abc', '3tr5', '-3tr', '1e6', '3..000', '1.5', null, true]) assert.ok(Number.isNaN(parsePrice(input)),String(input));
  for (const amount of [1000,1001,350000,350050,1000001,3500000,100000000]) assert.equal(parsePrice(shortPrice(amount)),amount);
});
test('listing validation retains chosen anime, normalizes price and supports legacy anime', () => {
  const draft = {name:'Figure Naruto', character:'Naruto', anime:'Naruto Shippuden', category:'figure', price:'3tr', condition:'Còn mới', location:'Hà Nội', seller:'Người bán', contact:'0901234567', description:'Figure còn mới với đầy đủ hộp và phụ kiện.', photos:['data:image/jpeg;base64,YQ=='], details:{}};
  assert.equal(validateListing(draft).price, 3000000);
  assert.equal(validateListing(draft).anime, 'Naruto Shippuden');
  const {anime,...legacy} = draft;
  assert.equal(validateListing(legacy).anime, 'One Piece');
  assert.throws(()=>validateListing({...draft,anime:''}));
  assert.throws(()=>validateListing({...draft,price:'101tr'}));
});
