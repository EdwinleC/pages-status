import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { encryptDashboard } from './protect.mjs';
const password = 'synthetic-long-test-password-only';
const user = 'fixture';
async function unlock(envelope, name, pass) {
 const material = await webcrypto.subtle.importKey('raw',new TextEncoder().encode(JSON.stringify([name,pass])),'PBKDF2',false,['deriveKey']);
 const key = await webcrypto.subtle.deriveKey({name:'PBKDF2',salt:Buffer.from(envelope.salt,'base64'),iterations:envelope.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
 return JSON.parse(new TextDecoder().decode(await webcrypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(envelope.iv,'base64')},key,Buffer.from(envelope.ciphertext,'base64'))));
}
test('correct credentials decrypt; incorrect username and password fail',async()=>{
 const e=encryptDashboard('<h1>private fixture</h1>','{"sites":[]}',user,password);
 assert.deepEqual(await unlock(e,user,password),{html:'<h1>private fixture</h1>',snapshot:'{"sites":[]}'});
 await assert.rejects(unlock(e,'wrong',password)); await assert.rejects(unlock(e,user,'wrong'));
 assert.ok(!JSON.stringify(e).includes('private fixture')); assert.ok(!JSON.stringify(e).includes(password));
});
test('fresh encryption and authenticated tamper rejection',async()=>{
 const a=encryptDashboard('h','s',user,password),b=encryptDashboard('h','s',user,password);
 assert.notEqual(a.salt,b.salt);assert.notEqual(a.iv,b.iv);
 const tampered=Buffer.from(a.ciphertext,'base64');tampered[0]^=1;
 await assert.rejects(unlock({...a,ciphertext:tampered.toString('base64')},user,password));
});
test('missing and short credentials fail closed',()=>{
 for(const pair of [['',password],[user,'short'],[undefined,undefined]])assert.throws(()=>encryptDashboard('h','s',...pair));
});
