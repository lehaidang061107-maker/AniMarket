import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { ApiError, invalid } from './errors.mjs';

// Chỉ lưu JPEG đã giải mã / mã hóa lại, loại metadata và tên file từ người dùng.
export async function prepareImage(buffer, contentType) {
  if (!['image/jpeg','image/png','image/webp'].includes(contentType)) throw new ApiError(415,'UNSUPPORTED_MEDIA_TYPE','Chỉ nhận ảnh JPG, PNG hoặc WebP.');
  try {
    const image = sharp(buffer, { limitInputPixels:40000000, animated:false, failOn:'warning' });
    const metadata = await image.metadata();
    const expected = {'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'}[contentType];
    if (metadata.format !== expected || (metadata.pages ?? 1) > 1) invalid('Loại ảnh không khớp hoặc ảnh động không được hỗ trợ.');
    const { data, info } = await image.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:85}).toBuffer({resolveWithObject:true});
    return {buffer:data,bytes:data.length,width:info.width,height:info.height};
  } catch (error) {
    if (error instanceof ApiError) throw error;
    invalid('Ảnh hỏng, không đọc được hoặc vượt 40 megapixel.');
  }
}
export async function createStorage(env = process.env, db) {
  if (env.STORAGE_DRIVER === 'postgres') {
    if (!db) throw new Error('Cần kết nối PostgreSQL để lưu ảnh.');
    return {
      put: (key, data) => db.query('INSERT INTO upload_contents(storage_key,body) VALUES ($1,$2)',[key,data]),
      async get(key) {
        const {rows:[image]} = await db.query('SELECT body FROM upload_contents WHERE storage_key=$1',[key]);
        if (!image) throw new ApiError(404,'NOT_FOUND','Không tìm thấy ảnh.');
        return Buffer.isBuffer(image.body) ? image.body : Buffer.from(image.body);
      },
      remove: (key, client = db) => client.query('DELETE FROM upload_contents WHERE storage_key=$1',[key]),
    };
  }
  if ((env.STORAGE_DRIVER ?? 'local') === 'local') {
    const directory = resolve(env.UPLOAD_DIR || '.data/uploads');
    await mkdir(directory,{recursive:true});
    const path = key => {
      if (!/^[0-9a-f-]{36}\.jpg$/.test(key)) throw new Error('Invalid storage key');
      return resolve(directory,key);
    };
    return {put:(key,data) => writeFile(path(key),data,{flag:'wx'}),get:key => readFile(path(key)),remove:key => unlink(path(key)).catch(error => {if(error.code !== 'ENOENT') throw error;})};
  }
  if (env.STORAGE_DRIVER !== 's3' || !env.S3_BUCKET || !env.S3_REGION) throw new Error('Cấu hình STORAGE_DRIVER / S3_BUCKET / S3_REGION không hợp lệ.');
  const {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectCommand} = await import('@aws-sdk/client-s3');
  const client = new S3Client({region:env.S3_REGION,endpoint:env.S3_ENDPOINT || undefined,forcePathStyle:env.S3_FORCE_PATH_STYLE === 'true'});
  const input = key => ({Bucket:env.S3_BUCKET,Key:`animarket/${key}`});
  return {
    put:(key,Body) => client.send(new PutObjectCommand({...input(key),Body,ContentType:'image/jpeg'})),
    get:async key => Buffer.from(await (await client.send(new GetObjectCommand(input(key)))).Body.transformToByteArray()),
    remove:key => client.send(new DeleteObjectCommand(input(key))),
    close:() => client.destroy(),
  };
}
// A grace period protects images uploaded by a form that has not been submitted yet.
export async function cleanupUploads(db,storage,userId) {
  return db.transaction(async client=>{
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[userId]);
    const {rows:candidates}=await client.query(`SELECT id,storage_key FROM uploads WHERE owner_id=$1 AND created_at<now()-interval '24 hours'
      AND NOT EXISTS(SELECT 1 FROM listing_images WHERE upload_id=uploads.id)
      AND NOT EXISTS(SELECT 1 FROM message_images WHERE upload_id=uploads.id)
      AND NOT EXISTS(SELECT 1 FROM conversations WHERE cover_upload_id=uploads.id)
      ORDER BY id FOR UPDATE`,[userId]);
    let removed=0;
    for(const image of candidates) {
      // Recheck after locking: a listing or message may just have attached the image.
      const {rows}=await client.query(`SELECT id FROM uploads WHERE id=$1
        AND NOT EXISTS(SELECT 1 FROM listing_images WHERE upload_id=$1)
        AND NOT EXISTS(SELECT 1 FROM message_images WHERE upload_id=$1)
        AND NOT EXISTS(SELECT 1 FROM conversations WHERE cover_upload_id=$1)`,[image.id]);
      if(!rows.length)continue;
      await storage.remove(image.storage_key,client);
      await client.query('DELETE FROM uploads WHERE id=$1',[image.id]);removed++;
    }
    return removed;
  });
}
export async function saveUpload(db,storage,userId,buffer,contentType) {
  const image = await prepareImage(buffer,contentType);
  await cleanupUploads(db,storage,userId);
  const id = randomUUID(), key = `${id}.jpg`;
  await storage.put(key,image.buffer);
  try {
    await db.transaction(async client => {
      // Khóa theo tài khoản để hai upload đồng thời không vượt hạn mức.
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[userId]);
      const {rows:[usage]} = await client.query('SELECT count(*)::int AS count, coalesce(sum(bytes),0)::bigint AS bytes FROM uploads WHERE owner_id=$1',[userId]);
      if (usage.count >= 300 || Number(usage.bytes)+image.bytes > 100*1024*1024) throw new ApiError(409,'UPLOAD_QUOTA','Đã đạt hạn mức 300 ảnh hoặc 100 MB cho tài khoản.');
      await client.query('INSERT INTO uploads(id,owner_id,storage_key,bytes,width,height) VALUES ($1,$2,$3,$4,$5,$6)',[id,userId,key,image.bytes,image.width,image.height]);
    });
  } catch(error) { await storage.remove(key).catch(() => {}); throw error; }
  return {id,url:`/uploads/${key}`,bytes:image.bytes,width:image.width,height:image.height};
}
