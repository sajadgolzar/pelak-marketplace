import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../pelak-account-access.js',import.meta.url),'utf8');
test('real web recorder distinguishes site, Android PWA and iOS PWA without blocking auth', async () => {
  for (const [media, ios, channel] of [[false,false,'website'],[true,false,'pwa'],[false,true,'pwa']]) {
    const window = { addEventListener(){}, navigator:{standalone:ios}, matchMedia:()=>({matches:media}) };
    runInNewContext(source,{window});
    const seen=[];
    assert.equal(window.pelakRecordAccountSignIn({rpc:(name,args)=>{seen.push([name,args.p_channel]); return Promise.reject(Error())}}),undefined);
    assert.deepEqual(seen,[['pelak_record_account_sign_in',channel]]);
    assert.doesNotThrow(()=>window.pelakRecordAccountSignIn({rpc:()=>{throw Error()}}));
  }
  await new Promise(setImmediate);
});
test('owner management entry fetches only on section open, clears on close and demotion', async () => {
  const events={};
  const calls=[];
  const row={email:'mail@example.invalid',channels:['pwa'],first_sign_in_at:'2026-12-10T00:01:00Z',signed_in_at:'2026-12-12T00:01:00Z'};
  class Node {
    constructor(){this.children=[];this.dataset={};this.style={};this.value='';this.listeners={};}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;}
    addEventListener(name,fn){this.listeners[name]=fn;}
    setAttribute(){}
  }
  const document={createElement:()=>new Node(),createTextNode:text=>({textContent:text})};
  const window={addEventListener:(name,fn)=>(events[name]??=[]).push(fn)};
  const emit=(name,detail)=>(events[name]??[]).forEach(fn=>fn({detail}));
  runInNewContext(source,{window,document,clearTimeout,setTimeout,db:{rpc:async (...args)=>{calls.push(args);return {data:[row,{phone:'+989111110001',channels:[]},{account_id:'never-display-internal-id',channels:[]}]};}}});
  const container=new Node();
  window.pelakMountAccountActivity(container);
  emit('pelak:admin-role',{role:'admin'});
  emit('pelak:admin-section',{section:'accounts'});
  assert.equal(calls.length,0);
  emit('pelak:admin-role',{role:'super_admin'});
  await new Promise(setImmediate);
  const list=container.children[4];
  assert.equal(calls[0][0],'pelak_owner_search_accounts');
  assert.equal(list.children[0].children[0].textContent,row.email);
  assert.equal(list.children[1].children[0].textContent,'+989111110001');
  assert.equal(list.children[2].children[0].textContent,'ایمیل یا شمارهٔ تأییدشده ندارد');
  const search = container.children[1];
  search.value = '۰۹۱۱';
  search.listeners.keydown({key:'Enter',preventDefault(){}});
  await new Promise(setImmediate);
  assert.equal(calls.at(-1)[1].p_search,'۰۹۱۱');
  assert.equal(calls.at(-1)[1].p_offset,0);
  emit('pelak:admin-section',{section:null});
  assert.equal(list.children.length,0);
  emit('pelak:admin-section',{section:'accounts'});
  emit('pelak:admin-role',{role:'moderator'});
  await new Promise(setImmediate);
  assert.equal(list.children.length,0);
});
