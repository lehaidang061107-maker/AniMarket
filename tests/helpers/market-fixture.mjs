import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {migrate,openDatabase} from '../../backend/database.mjs';
import {createStorage} from '../../backend/storage.mjs';
import {createServer} from '../../backend/server.mjs';
export async function fixture() {
 const dir=await mkdtemp(join(tmpdir(),'animarket-social-'));let engine,admin;
 const schema=`social_${randomUUID().replaceAll('-','')}`;
 if(process.env.TEST_DATABASE_URL){admin=await openDatabase(process.env.TEST_DATABASE_URL);await admin.query(`CREATE SCHEMA ${schema}`);const url=new URL(process.env.TEST_DATABASE_URL);url.searchParams.set('options',`-c search_path=${schema}`);engine=await openDatabase(url.toString());}
 else engine=new PGlite(join(dir,'db'));
 const db=process.env.TEST_DATABASE_URL ? engine : {query:(sql,p)=>p===undefined ? engine.exec(sql).then(r=>r.at(-1)) : engine.query(sql,p),transaction:fn=>engine.transaction(c=>fn({query:(sql,p)=>p===undefined ? c.exec(sql).then(r=>r.at(-1)) : c.query(sql,p)}))};
 await migrate(db);const storage=await createStorage({STORAGE_DRIVER:'local',UPLOAD_DIR:join(dir,'uploads')});
 const logs=[],mailbox=[];const server=createServer({db,storage,rateLimit:5000,logger:x=>logs.push(x),mailer:{send:async m=>mailbox.push(m)}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 async function request(path,{token,method='GET',body,headers={}}={}) {
  const response=await fetch(base+path,{method,headers:{'X-AniMarket-Request':'1',...(token ? {Authorization:`Bearer ${token}`} : {}),...(body!==undefined ? {'Content-Type':'application/json'} : {}),...headers},body:body===undefined ? undefined : JSON.stringify(body)});
  return {status:response.status,body:response.status===204 ? null : await response.json()};
 }
 return {db,storage,base,server,logs,mailbox,request,async close(){await new Promise(r=>server.close(r));await engine.close();if(admin){await admin.query(`DROP SCHEMA ${schema} CASCADE`);await admin.close();}await rm(dir,{recursive:true,force:true});}};
}
