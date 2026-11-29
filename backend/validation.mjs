import { CONDITIONS, COSPLAY_TYPES, SIZES } from '../shared/listing-store.mjs';
import { normalizeText } from '../shared/market-filters.mjs';
import { invalid } from './errors.mjs';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function object(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Cần gửi một đối tượng JSON.');
  return value;
}
export function text(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) invalid(`${label} cần từ ${min} đến ${max} ký tự.`);
  return value.trim();
}
function choice(value, options, label) {
  if (!options.includes(value)) invalid(`${label} không hợp lệ.`);
  return value;
}
function integer(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) invalid(`${label} phải là số nguyên từ ${min} đến ${max}.`);
  return value;
}
export function validateListing(value) {
  const input = object(value);
  const allowed = ['name','anime','character','category','price','condition','location','contact','description','details','photos','authenticity','hasBox','publicPhone','defects','stock','status','reservedUntil'];
  if (Object.keys(input).some(key => !allowed.includes(key))) invalid('Tin đăng có trường không được phép, gồm cả ID và thông tin chủ tin.');
  const category = choice(input.category, ['figure','merch','cosplay'], 'Danh mục');
  const d = object(input.details ?? {});
  const detailFields = category === 'figure' ? { brand:60, scale:40, included:200 } : category === 'cosplay' ? { measurements:200, included:200 } : { type:60, dimensions:80 };
  const details = Object.fromEntries(Object.entries(detailFields).map(([key,max]) => [key,text(d[key] ?? '', key,0,max)]));
  if (category === 'cosplay') {
    details.type = choice(d.type, COSPLAY_TYPES, 'Loại cosplay');
    details.size = choice(d.size, SIZES, 'Kích cỡ');
  }
  const contact = text(input.contact, 'Điện thoại',9,20);
  if (!/^\+?[0-9 ()-]{9,20}$/.test(contact) || contact.replace(/\D/g,'').length < 9) invalid('Điện thoại không hợp lệ.');
  if (!Array.isArray(input.photos) || input.photos.length < 1 || input.photos.length > 3 || input.photos.some(id => typeof id !== 'string' || !UUID.test(id)) || new Set(input.photos).size !== input.photos.length) invalid('Cần từ 1 đến 3 ID ảnh đã tải lên, không trùng nhau.');
  const status = choice(input.status ?? 'active',['active','reserved','sold'],'Trạng thái');
  const stock = integer(input.stock ?? (status === 'sold' ? 0 : 1),0,10000,'Tồn kho');
  if ((status === 'sold') !== (stock === 0)) invalid('Tin đã bán phải có tồn kho 0; tin còn bán / giữ chỗ phải có tồn kho lớn hơn 0.');
  let reservedUntil = null;
  if (status === 'reserved') {
    const time = typeof input.reservedUntil === 'string' ? Date.parse(input.reservedUntil) : NaN;
    if (!Number.isFinite(time) || time <= Date.now() || time > Date.now() + 7*86400000) invalid('Thời hạn giữ chỗ phải trong 7 ngày tới.');
    reservedUntil = new Date(time).toISOString();
  } else if (input.reservedUntil != null) invalid('Chỉ tin giữ chỗ được có thời hạn giữ chỗ.');
  if(input.publicPhone!==undefined && typeof input.publicPhone!=='boolean')invalid('Thông tin công khai điện thoại phải là true hoặc false.');
  if (input.hasBox !== undefined && typeof input.hasBox !== 'boolean') invalid('Thông tin còn hộp phải là true hoặc false.');
  return {
    name:text(input.name,'Tiêu đề',5,90), anime:text(input.anime,'Anime',2,80), character:text(input.character,'Nhân vật',2,60),
    category, price:integer(input.price,1000,100000000,'Giá'), condition:choice(input.condition,CONDITIONS,'Tình trạng'),
    location:text(input.location,'Khu vực',2,80), contact, description:text(input.description,'Mô tả',20,1500), details,
    photos:input.photos, authenticity:choice(input.authenticity ?? 'unknown',['authentic','unofficial','unknown'],'Nguồn gốc'),
    hasBox:input.hasBox ?? false,publicPhone:input.publicPhone ?? true, defects:text(input.defects ?? '', 'Lỗi sản phẩm',0,500), stock,status,reservedUntil,
  };
}
export function listingSearch(listing) {
  const category = {figure:'Figure',merch:'Merchandise',cosplay:'Cosplay'}[listing.category];
  return normalizeText(`${listing.name} ${listing.character} ${listing.anime} ${category}`);
}
export function parseFilters(params) {
  const allowed = ['q','anime','category','condition','location','status','sort','minPrice','maxPrice','page','limit','mine','saved'];
  for (const key of params.keys()) if (!allowed.includes(key) || params.getAll(key).length !== 1) invalid('Bộ lọc không hợp lệ hoặc bị lặp.');
  const number = (key, fallback, min, max) => {
    const raw = params.get(key);
    if (raw === null) return fallback;
    if (!/^\d+$/.test(raw)) invalid(`${key} không hợp lệ.`);
    return integer(Number(raw),min,max,key);
  };
  const minPrice = number('minPrice',0,0,100000000), maxPrice = number('maxPrice',100000000,0,100000000);
  if (minPrice > maxPrice) invalid('Giá từ không được lớn hơn giá đến.');
  for (const key of ['mine','saved']) if (params.has(key) && !['true','false'].includes(params.get(key))) invalid(`${key} không hợp lệ.`);
  return {
    q:text(params.get('q') ?? '', 'Từ khóa',0,200), anime:text(params.get('anime') ?? '', 'Anime',0,80),
    category:choice(params.get('category') ?? '', ['', 'figure','merch','cosplay'],'Danh mục'),
    condition:choice(params.get('condition') ?? '', ['',...CONDITIONS],'Tình trạng'),
    location:text(params.get('location') ?? '', 'Khu vực',0,80), status:choice(params.get('status') ?? '', ['', 'active','reserved','sold'],'Trạng thái'),
    sort:choice(params.get('sort') ?? 'newest',['newest','price-asc','price-desc'],'Sắp xếp'),
    minPrice,maxPrice,page:number('page',1,1,10000),limit:number('limit',20,1,50),mine:params.get('mine') === 'true',saved:params.get('saved') === 'true',
  };
}
