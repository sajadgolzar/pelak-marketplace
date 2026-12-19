import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('the service worker sends showroom reviews to management, independently of listing drafts', async () => {
 const listeners={}; const notifications=[]; const navigation=[];
 const self={ addEventListener:(event,fn)=>{listeners[event]=fn},
   registration:{scope:'https://pelakauto.ir/', showNotification:async (...args)=>notifications.push(args)} };
 vm.runInNewContext(readFileSync('pelak-sw.js','utf8'),{self,URL,clients:{matchAll:async()=>[],openWindow:async url=>navigation.push(url)}});
 let work;
 listeners.push({data:{json:()=>({id:'100',kind:'new_showroom_review'})},waitUntil:p=>{work=p}});
 await work;
 assert.match(notifications[0][0],/نمایشگاه/);
 assert.equal(notifications[0][1].data.target,'admin');
 listeners.notificationclick({notification:{close(){},data:notifications[0][1].data}, waitUntil:p=>{work=p}});
 await work;
 assert.equal(navigation[0],'https://pelakauto.ir/?pelakView=admin');
 listeners.push({data:{json:()=>({id:'101',kind:'new_draft'})},waitUntil:p=>{work=p}});
 await work;
 assert.match(notifications[1][0],/آگهی جدید/);
 listeners.push({data:{json:()=>({id:'102',kind:'listing_revision_request'})},waitUntil:p=>{work=p}});
 await work;
 assert.match(notifications[2][0],/درخواست ویرایش/);
 assert.match(notifications[2][1].body,/در انتظار بررسی/);
 assert.equal(notifications[2][1].data.target,'admin');
 listeners.notificationclick({notification:{close(){},data:notifications[2][1].data},waitUntil:p=>{work=p}});
 await work;
 assert.equal(navigation[1],'https://pelakauto.ir/?pelakView=admin');
});
