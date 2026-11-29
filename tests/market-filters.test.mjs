import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../shared/catalog.mjs';
import { filterProducts, priceRangeError } from '../shared/market-filters.mjs';

test('Vietnamese search and region match without accents', () => {
  assert.deepEqual(filterProducts(catalog, {query:'toc gia'}).map(p => p.id), [9]);
  assert.equal(filterProducts(catalog, {location:'  ha noi '}).length, 4);
  assert.equal(filterProducts(catalog, {location:'da nang'}).length, 4);
});
test('price bounds are inclusive and compose with category, condition and location', () => {
  assert.deepEqual(filterProducts(catalog, {category:'figure', minPrice:'590000', maxPrice:'950000', condition:'Còn mới', location:'ha noi', sort:'price-asc'}).map(p => p.id), [8, 1]);
  assert.deepEqual(filterProducts(catalog, {minPrice:'180000', maxPrice:'180000'}).map(p => p.id), [9]);
  assert.equal(filterProducts(catalog, {maxPrice:'0'}).length, 0);
});
test('legacy records count as active and sold listings remain filterable in favorites and mine', () => {
  const products = [...catalog, {...catalog.find(p => p.id === 12), id:1000, owned:true, status:'sold'}];
  const saved = new Set([12, 1000]);
  assert.deepEqual(filterProducts(products, {savedOnly:true, mineOnly:true, status:'sold', query:'luffy', minPrice:'650000'}, saved).map(p => p.id), [1000]);
  assert.equal(filterProducts(products, {status:'active'}).length, catalog.length);
  assert.equal(filterProducts(products, {mineOnly:true, status:'active'}, saved).length, 0);
  assert.equal(products[0].id, 15);
});
test('invalid price ranges are reported and do not show misleading results', () => {
  for (const [min, max] of [['20','10'], ['-1',''], ['1.5',''], ['','100000001'], ['bad','']]) {
    assert.ok(priceRangeError(min,max));
    assert.deepEqual(filterProducts(catalog, {minPrice:min, maxPrice:max}), []);
  }
  assert.equal(priceRangeError('',''), '');
  assert.equal(priceRangeError('0','100000000'), '');
});
test('all filters cleared restore catalog, and descending price sorting works', () => {
  assert.equal(filterProducts(catalog, {}).length, catalog.length);
  const sorted = filterProducts(catalog, {sort:'price-desc'});
  assert.equal(sorted[0].price, 950000);
  assert.equal(sorted.at(-1).price, 160000);
  assert.equal(filterProducts(catalog, {query:'khong co mon nay'}).length, 0);
});

test('anime selection combines with search and shorthand price bounds', () => {
  assert.deepEqual(filterProducts(catalog, {anime:'Jujutsu Kaisen', minPrice:'850k', maxPrice:'1tr'}).map(p => p.id), [14]);
  assert.deepEqual(filterProducts(catalog, {query:'spy × family'}).map(p => p.id), [13]);
  assert.equal(priceRangeError('3tr','2,5tr'), 'Giá từ không được lớn hơn giá đến.');
});
