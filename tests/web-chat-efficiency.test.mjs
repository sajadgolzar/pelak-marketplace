import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('index.html','utf8');
const support=readFileSync('pelak-support-chat.js','utf8');
const simple=readFileSync('pelak-simple.js','utf8');
const sw=readFileSync('pelak-sw.js','utf8');
test('the public and lightweight pages do not mount, load or send private listing chat', () => {
 for(const source of [html,simple]) assert.doesNotMatch(source,/pelakMessagesSection|pelakOpenChat|pelakLoadInbox|pelak_listing_messages|pelak_send_listing_message|pelak-v532-chat/);
 assert.match(html,/legacyView==='messages'\?'listings':legacyView/);
 assert.match(html,/if\(choices\.childElementCount\)\{contact\.append/);
 assert.match(html,/tel:/);
 assert.match(html,/sms:/);
 assert.match(html,/pelak-listing-social\.js/);
 assert.match(html,/pelak-v547-support-chat/);
 assert.match(html,/pelakLoadScreenScript\('\/pelak-support-chat\.js\?v=1'\)/);
 assert.doesNotMatch(html,/pelak_support_messages/);
 assert.match(support,/pelak_support_messages/);
 assert.doesNotThrow(()=>new vm.Script(support));
});
test('service worker drops retired chat pushes, keeps support notifications and redirects old clicks', async () => {
 const listeners={}; const notifications=[];const opened=[];
 vm.runInNewContext(sw,{URL,Set,self:{addEventListener:(type,fn)=>listeners[type]=fn,registration:{scope:'https://pelakauto.ir/', showNotification:(...args)=>{notifications.push(args);return Promise.resolve()}}},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}});
 let awaited;
 listeners.push({data:{json:()=>({kind:'listing_message'})},waitUntil:p=>{awaited=p}});
 assert.equal(awaited,undefined);assert.equal(notifications.length,0);
 listeners.push({data:{json:()=>({kind:'support_message'})},waitUntil:p=>{awaited=p}});
 await awaited;assert.equal(notifications[0][1].data.target,'support');
 listeners.notificationclick({notification:{close(){},data:{target:'messages'}},waitUntil:p=>{awaited=p}});
 await awaited;assert.deepEqual(opened,['https://pelakauto.ir/?pelakView=listings']);
});
test('all classic inline scripts still parse', () => {
 for(const [,attrs,script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\bsrc\s*=|type\s*=\s*["'](?:module|application\/ld\+json)["']/i.test(attrs))continue;
  assert.doesNotThrow(()=>new vm.Script(script),attrs);
 }
});
