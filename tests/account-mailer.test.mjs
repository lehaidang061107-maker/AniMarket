import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createMailer} from '../backend/account-features.mjs';
test('Hộp thư thử riêng tư, production không dùng outbox, SMTP yêu cầu cấu hình TLS',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'animarket-mail-'));
 try {
  const mailer=await createMailer({MAIL_OUTBOX_DIR:dir});
  await mailer.send({to:'test@example.test',subject:'Xác minh',url:'http://localhost/#verify=test-token'});
  const files=await readdir(dir);assert.equal(files.length,1);
  const file=join(dir,files[0]);assert.equal(JSON.parse(await readFile(file,'utf8')).to,'test@example.test');
  // Windows mode bits do not describe NTFS ACL permissions.
  if(process.platform!=='win32')assert.equal((await stat(file)).mode&0o077,0);
  assert.equal(await createMailer({NODE_ENV:'production',MAIL_DRIVER:'outbox'}),null);
  await assert.rejects(createMailer({MAIL_DRIVER:'smtp'}),/Cần cấu hình/);
  await assert.rejects(createMailer({MAIL_DRIVER:'smtp',SMTP_HOST:'smtp.example.test',MAIL_FROM:'test@example.test',SMTP_USER:'test',SMTP_PASS:'test',SMTP_PORT:'25'}),/465 hoặc 587/);
  const smtp=await createMailer({MAIL_DRIVER:'smtp',SMTP_HOST:'smtp.example.test',MAIL_FROM:'test@example.test',SMTP_USER:'test',SMTP_PASS:'test',SMTP_PORT:'587'});
  assert.equal(smtp.mode,'smtp');smtp.close(); // Không gửi email ra ngoài trong kiểm thử.
 } finally {await rm(dir,{recursive:true,force:true});}
});
