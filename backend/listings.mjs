import {randomUUID} from 'node:crypto';
import {normalizeText} from '../shared/market-filters.mjs';
import {validateListing,listingSearch} from './validation.mjs';
import {ApiError,notFound,forbidden} from './errors.mjs';

export const LISTING_SELECT = `SELECT l.*, u.display_name AS seller_name,
 coalesce((SELECT sum(t.quantity) FROM trades t WHERE t.listing_id=l.id AND t.status IN ('accepted','problem')),0)::int AS held_quantity,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.upload_id,'url','/uploads/'||p.storage_key) ORDER BY i.position)
 FROM listing_images i JOIN uploads p ON p.id=i.upload_id WHERE i.listing_id=l.id),'[]'::jsonb) AS images
 FROM listings l JOIN users u ON u.id=l.seller_id`;
export function serializeListing(row,user) {
  return {id:row.id,sellerId:row.seller_id,seller:row.seller_name,name:row.name,anime:row.anime,character:row.character,category:row.category,price:row.price,
    condition:row.condition,location:row.location,contact:(row.status==='sold' || row.public_phone===false) && row.seller_id!==user?.id ? null : row.contact,publicPhone:row.public_phone,description:row.description,details:row.details,
    authenticity:row.authenticity,hasBox:row.has_box,defects:row.defects,stock:Math.max(0,row.stock-(row.held_quantity || 0)),inventoryStock:row.seller_id===user?.id ? row.stock : undefined,held:Boolean(row.held_quantity),actualStatus:row.seller_id===user?.id ? row.status : undefined,status:row.status==='active' && row.stock<=(row.held_quantity || 0) ? 'reserved' : row.status,reservedUntil:row.reserved_until,
    hidden:Boolean(row.hidden_at),isDemo:row.is_demo,images:row.images,photos:row.images.map(image => image.url),createdAt:row.created_at,updatedAt:row.updated_at};
}
export async function expireReservations(db) {
  await db.query("UPDATE listings SET status='active',reserved_until=NULL,updated_at=now() WHERE status='reserved' AND reserved_until <= now()");
}
export async function getListing(db,id,user) {
  const {rows:[row]} = await db.query(`${LISTING_SELECT} WHERE l.id=$1`,[id]);
  if (!row || (row.hidden_at && row.seller_id!==user?.id)) notFound();
  return serializeListing(row,user);
}
export async function listListings(db,f,user) {
  await expireReservations(db);
  const values = [], where = f.mine && f.includeHidden ? [] : ['l.hidden_at IS NULL'];
  const bind = value => {values.push(value); return `$${values.length}`;};
  const literal = value => value.replace(/[\\%_]/g, '\\$&');
  where.push(`l.price >= ${bind(f.minPrice)}`,`l.price <= ${bind(f.maxPrice)}`);
  for (const key of ['anime','category','condition']) if(f[key]) where.push(`l.${key} = ${bind(f[key])}`);
  if(f.status) where.push(`(CASE WHEN l.status='active' AND l.stock<=coalesce((SELECT sum(t.quantity) FROM trades t WHERE t.listing_id=l.id AND t.status IN ('accepted','problem')),0) THEN 'reserved' ELSE l.status END)=${bind(f.status)}`);
  if(f.q) where.push(`l.search_text LIKE ${bind(`%${literal(normalizeText(f.q))}%`)} ESCAPE '\\'`);
  if(f.location) where.push(`l.location_search LIKE ${bind(`%${literal(normalizeText(f.location))}%`)} ESCAPE '\\'`);
  if(f.sellerId) where.push(`l.seller_id=${bind(f.sellerId)}`);
  if(f.mine) where.push(`l.seller_id=${bind(user.id)}`);
  if(f.saved) where.push(`EXISTS (SELECT 1 FROM favorites f WHERE f.listing_id=l.id AND f.user_id=${bind(user.id)})`);
  const condition = where.join(' AND ');
  const order = {'newest':'l.created_at DESC,l.id','price-asc':'l.price ASC,l.id','price-desc':'l.price DESC,l.id'}[f.sort];
  // Một snapshot chung cho tổng số và trang dữ liệu.
  return db.transaction(async client => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    const {rows:[count]} = await client.query(`SELECT count(*)::int AS total FROM listings l WHERE ${condition}`,values);
    const pagination = [...values,f.limit,(f.page-1)*f.limit];
    const {rows} = await client.query(`${LISTING_SELECT} WHERE ${condition} ORDER BY ${order} LIMIT $${values.length+1} OFFSET $${values.length+2}`,pagination);
    return {items:rows.map(row=>serializeListing(row,user)),page:f.page,limit:f.limit,total:count.total};
  });
}
export async function writeListing(db,user,id,input,{demo=false}={}) {
  const listingId = id || randomUUID();
  await db.transaction(async client => {
    let existing;
    if(id) {
      const {rows:[row]} = await client.query(`${LISTING_SELECT} WHERE l.id=$1 FOR UPDATE OF l`,[id]);
      if(!row) notFound();
      if(row.seller_id !== user.id || row.hidden_at) forbidden();
      // Đọc lại lượng đang giữ bằng statement mới sau khi đã lấy khóa tin.
      // Nếu vừa chờ một lượt chấp nhận giao dịch, snapshot trước khóa có thể cũ.
      row.held_quantity=(await client.query("SELECT coalesce(sum(quantity),0)::int AS n FROM trades WHERE listing_id=$1 AND status IN ('accepted','problem')",[id])).rows[0].n;
      existing = row;
    }
    const merged = existing ? {
      ...Object.fromEntries(['name','anime','character','category','price','condition','location','description','details','authenticity','defects','stock','status'].map(key => [key,existing[key]])),
      contact:existing.contact,publicPhone:existing.public_phone,hasBox:existing.has_box,reservedUntil:existing.reserved_until ? new Date(existing.reserved_until).toISOString() : null,
      photos:existing.images.map(image=>image.id), ...input,
    } : input;
    const l = validateListing(merged);
    if(existing?.held_quantity && (l.stock<existing.held_quantity || l.status==='sold')) throw new ApiError(409,'STOCK_HELD','Món đồ đang được giữ cho giao dịch đã thống nhất. Hãy xử lý giao dịch trước khi giảm kho hoặc đánh dấu đã bán.');
    if(id) {
      const {rows:[reserved]}=await client.query("SELECT coalesce(sum(i.quantity),0)::int AS quantity FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.listing_id=$1 AND o.status IN ('pending','confirmed')",[id]);
      if(l.stock+reserved.quantity>10000) throw new ApiError(409,'STOCK_LIMIT','Tồn kho cộng với hàng đang giữ cho đơn chưa giao không được vượt 10.000.');
    }
    // Khóa ảnh để không thể gắn cùng ảnh vào hai tin trong các yêu cầu đồng thời.
    const {rows:uploads} = await client.query('SELECT id,owner_id FROM uploads WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[l.photos]);
    if(uploads.length !== l.photos.length || uploads.some(upload=>upload.owner_id !== user.id)) throw new ApiError(400,'INVALID_PHOTOS','Ảnh không tồn tại hoặc không thuộc tài khoản của bạn.');
    const {rows:attached} = await client.query('SELECT upload_id FROM listing_images WHERE upload_id=ANY($1::uuid[]) AND listing_id<>$2 UNION SELECT upload_id FROM message_images WHERE upload_id=ANY($1::uuid[])',[l.photos,listingId]);
    if(attached.length) throw new ApiError(409,'PHOTO_IN_USE','Ảnh đã được dùng trong tin hoặc trò chuyện khác. Hãy tải ảnh mới.');
    const fields = {seller_id:user.id,name:l.name,anime:l.anime,character:l.character,category:l.category,price:l.price,condition:l.condition,location:l.location,
      contact:l.contact,public_phone:l.publicPhone,description:l.description,details:JSON.stringify(l.details),authenticity:l.authenticity,has_box:l.hasBox,defects:l.defects,stock:l.stock,
      status:l.status,reserved_until:l.reservedUntil,search_text:listingSearch(l),location_search:normalizeText(l.location)};
    const keys = Object.keys(fields), values=Object.values(fields);
    if(id) await client.query(`UPDATE listings SET ${keys.map((key,i)=>`${key}=$${i+1}`).join(',')},updated_at=now() WHERE id=$${values.length+1}`,[...values,id]);
    else await client.query(`INSERT INTO listings(id,${keys.join(',')},is_demo) VALUES ($1,${values.map((_,i)=>`$${i+2}`).join(',')},$${values.length+2})`,[listingId,...values,demo]);
    await client.query('DELETE FROM listing_images WHERE listing_id=$1',[listingId]);
    for(const [position,photo] of l.photos.entries()) await client.query('INSERT INTO listing_images(listing_id,upload_id,position) VALUES ($1,$2,$3)',[listingId,photo,position]);
  });
  return getListing(db,listingId,user);
}
export async function deleteListing(db,user,id) {
  await db.transaction(async client=>{
    const {rows:[row]}=await client.query('SELECT seller_id,hidden_at FROM listings WHERE id=$1 FOR UPDATE',[id]);
    if(!row) notFound();
    if(row.seller_id !== user.id || row.hidden_at) forbidden();
    const {rows:[held]}=await client.query("SELECT count(*)::int AS n FROM trades WHERE listing_id=$1 AND status IN ('accepted','problem')",[id]);
    if(held.n) throw new ApiError(409,'STOCK_HELD','Tin đang có giao dịch chưa kết thúc, chưa thể xóa.');
    await client.query('DELETE FROM listings WHERE id=$1',[id]);
  });
}
