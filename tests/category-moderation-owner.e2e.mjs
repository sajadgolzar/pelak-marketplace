import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createServer} from 'node:http';import {resolve,extname} from 'node:path';import {createRequire} from 'node:module';
const pw=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=resolve('.');
const server=createServer((req,res)=>{try{if(req.url==='/fixture'){res.setHeader('content-type','text/html');res.end('<html dir="rtl" lang="fa"><main id="root"></main></html>');return;}const p=resolve(root,'.'+new URL(req.url,'http://127.0.0.1').pathname);if(!p.startsWith(root+'/'))throw Error();res.setHeader('content-type',extname(p)==='.mjs'||extname(p)==='.js'?'text/javascript':'text/plain');res.end(readFileSync(p));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
try{const p=await browser.newPage({viewport:{width:390,height:844}});await p.goto('http://127.0.0.1:'+server.address().port+'/fixture');
 await p.evaluate(async()=>{
  const {mountOwnerCategoryList}=await import('/staging/category-listings/pelak-owner-category-list.mjs');
  const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(99),other=id(98);
  const rows=[{id:id(1),title:'آگهی نیازمند اصلاح',owner_id:owner,status:'returned',category:'services',city:'رشت',created_at:'2026-12-29T09:00:00Z',moderation_note:'تصویر کامل اضافه کن'},{id:id(2),title:'آگهی حذف‌شده',owner_id:owner,status:'rejected',category:'property',city:'رشت',created_at:'2026-12-29T09:00:01Z',moderation_note:'اطلاعات خلاف قوانین'},{id:id(3),title:'آگهی شخص دیگر',owner_id:other,status:'rejected',category:'property',city:'رشت',created_at:'2026-12-29T09:00:02Z',moderation_note:'خصوصی'}];
  const db={auth:{getUser:async()=>({data:{user:{id:owner}}})},from:()=>{let selected=rows.slice();const q={select:()=>q,eq:(k,v)=>(selected=selected.filter(x=>x[k]===v),q),in:(k,v)=>(selected=selected.filter(x=>v.includes(x[k])),q),order:()=>q,range:async(a,b)=>({data:selected.slice(a,b+1)})};return q;}};
  window.ctrl=mountOwnerCategoryList(document.querySelector('#root'),db,{onManage:()=>{}});window.owner=owner;await ctrl.load(owner,'all');
 });
 const card=p.locator('[data-owner-category-listing]');assert.equal(await card.count(),2);
 const returned=card.filter({hasText:'آگهی نیازمند اصلاح'}),removed=card.filter({hasText:'آگهی حذف‌شده'});
 assert.match(await returned.innerText(),/تصویر کامل اضافه کن/);assert.ok(await returned.getByRole('button',{name:'ویرایش و ادامه'}).isVisible());
 assert.match(await removed.innerText(),/اطلاعات خلاف قوانین/);assert.equal(await removed.locator('button').count(),0);
 assert.equal(await p.getByText('آگهی شخص دیگر').count(),0);
 await p.evaluate(()=>ctrl.load(owner,'archived',{force:true}));assert.equal(await card.count(),1);assert.match(await card.innerText(),/حذف توسط مدیریت/);
 console.log('PASS '+engine+' owner sees correction note, rejected archive and no edit or foreign data');
}finally{await browser.close();await new Promise(r=>server.close(r));}
