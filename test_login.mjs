import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {encryptDashboard} from './protect.mjs';
const js = readFileSync('login.js','utf8');
function simulate(pass, reduced=false) {
  const username='fixture', correct='synthetic-long-test-password-only';
  const envelope=encryptDashboard('<a href="status.json">Snapshot</a>','{"sites":[]}',username,correct);
  const nodes=new Map(), changes=[];
  function makeNode(id) {
    const listeners={}, classes=new Set();
    return {value:'',type:'password',disabled:false,listeners,
      classList:{add(...a){a.forEach(x=>{classes.add(x);changes.push(id+':'+x)})},remove(...a){a.forEach(x=>classes.delete(x))}},
      addEventListener(k,v){listeners[k]=v},
      setAttribute(k,v){if(k==='d')changes.push(v)},
      append(){},replaceChildren(){},focus(){},textContent:''};
  }
  for(const id of ['#login','#username','#password','#toggle','#submit','#message','#password-wrap','#sling-line','#sling-dots'])nodes.set(id,makeNode(id));
  nodes.get('#username').value=username;
  nodes.get('#password').value=pass;
  let html='', time=0;
  const document={querySelector:id=>nodes.get(id),body:makeNode('body'),createElementNS:()=>makeNode('circle'),open(){},write(x){html=x},close(){}};
  const context={document,TextEncoder,TextDecoder,Uint8Array,atob,crypto:webcrypto,Blob,URL,fetch:async()=>({ok:true,json:async()=>envelope}),matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>queueMicrotask(()=>fn(time+=20)),setTimeout:fn=>queueMicrotask(fn)};
  runInNewContext(js,context);
  return {run:()=>nodes.get('#login').listeners.submit({preventDefault(){}}),nodes,changes,html:()=>html};
}
test('valid credentials animate acceptance, clear input and render decrypted dashboard',async()=>{
 const s=simulate('synthetic-long-test-password-only');
 await s.run();
 assert.ok(s.changes.includes('#password-wrap:accept'));
 assert.ok(s.changes.includes('body:unlocked'));
 assert.ok(s.html().includes('download="status.json"'));
 assert.ok(s.html().includes('blob:'));
 assert.equal(s.nodes.get('#password').value,'');
 assert.equal(s.nodes.get('#username').value,'');
});
test('invalid credentials recoil and never render dashboard',async()=>{
 const s=simulate('wrong');
 await s.run();
 assert.ok(s.changes.includes('#password-wrap:reject'));
 assert.ok(s.changes.filter(x=>x.startsWith('M3 47 Q160 ')).length>10);
 assert.equal(s.nodes.get('#message').textContent,'Incorrect username or password.');
 assert.equal(s.nodes.get('#submit').disabled,false);
 assert.equal(s.html(),'');
});
test('reduced motion still rejects and unlocks with no particle animation',async()=>{
 const s=simulate('wrong',true);await s.run();
 assert.ok(!s.changes.includes('#password-wrap:animating'));assert.equal(s.html(),'');
 const good=simulate('synthetic-long-test-password-only',true);await good.run();
 assert.ok(!good.changes.includes('#password-wrap:animating'));assert.ok(good.html().includes('Snapshot'));
});
