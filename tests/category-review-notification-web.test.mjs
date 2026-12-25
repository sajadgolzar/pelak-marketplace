import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('known new_draft review payload shows notification and brings admin to management', async()=>{
 const listeners={}, notices=[], opens=[];
 const self={addEventListener:(name,fn)=>{listeners[name]=fn},registration:{scope:'https://pelakauto.ir/', showNotification:async (...args)=>notices.push(args)}};
 vm.runInNewContext(readFileSync('pelak-sw.js','utf8'),{self,URL,clients:{matchAll:async()=>[],openWindow:async url=>opens.push(url)}});
 let work;
 listeners.push({data:{json:()=>({id:'964',kind:'new_draft'})},waitUntil:p=>{work=p}});
 await work;
 assert.match(notices[0][0],/آگهی جدید/);
 assert.match(notices[0][1].body,/در انتظار بررسی/);
 assert.equal(notices[0][1].tag,'964');
 assert.equal(notices[0][1].data.target,'admin');
 listeners.notificationclick({notification:{close(){},data:notices[0][1].data},waitUntil:p=>{work=p}});
 await work;
 assert.equal(opens[0],'https://pelakauto.ir/?pelakView=admin');
});
