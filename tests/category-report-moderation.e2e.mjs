import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
const pw=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium';
const root=resolve('.');const server=createServer((req,res)=>{try{
 const path=resolve(root,'.'+new URL(req.url,'http://127.0.0.1').pathname);
 if(req.url==='/fixture'){res.setHeader('content-type','text/html');res.end('<html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width,initial-scale=1"><body><main id="root"></main></body></html>');return;}
 if(!path.startsWith(root+'/'))throw Error();res.setHeader('content-type',extname(path)==='.mjs'||extname(path)==='.js'?'text/javascript':'text/plain');res.end(readFileSync(path));
 }catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dlg=>dlg.accept());
 await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');
 await page.evaluate(async()=>{
  const {mountCategoryReports}=await import('/staging/category-listings/pelak-category-reports.mjs');
  const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
  window.rows=[{id:id(1),listing_id:id(11),category:'services',title:'کفگیر آزمایشی',reason:'آگهی عکس ندارد',created_at:'2026-12-29T09:00:00Z'},{id:id(2),listing_id:id(12),category:'property',title:'ملک آزمایشی',reason:'اطلاعات نیازمند بررسی است',created_at:'2026-12-29T09:01:00Z'}];
  window.ads=Object.fromEntries(rows.map((x,i)=>[x.listing_id,{id:x.listing_id,category:x.category,title:x.title,city:'رشت',status:'approved',details:'{"توضیحات":"توضیحات نمونه مستقل"}',photo_paths:i?[x.listing_id+'/'+id(33)+'.jpg']:[],amount_toman:150000}]));
  window.calls=[];window.role=true;window.bad=false;
  window.db={from:table=>{if(table!=='pelak_category_listing_drafts')throw Error('wrong table');let key;const q={select:()=>q,eq:(k,v)=>(key=v,q),maybeSingle:async()=>({data:ads[key]})};return q;},
   storage:{from:bucket=>({createSignedUrl:async(path,ttl)=>{if(bucket!=='pelak-category-photos'||ttl!==120)throw Error('wrong bucket');return {data:{signedUrl:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="32" height="32"%3E%3Crect width="32" height="32" fill="green"/%3E%3C/svg%3E'}}}})},
   rpc:async(name,args)=>{calls.push({name,args});if(name==='pelak_category_report_queue')return {data:rows.slice()};if(name==='pelak_category_report_action_v1'){const row=rows.find(x=>x.id===args.p_report_id);if(bad)return {data:{success:true,report_id:id(99),listing_id:row.listing_id,listing_status:'rejected'}};const state=args.p_decision==='return'?'returned':'rejected';ads[row.listing_id].status=state;rows=rows.filter(x=>x.id!==row.id);return {data:{success:true,report_id:row.id,listing_id:row.listing_id,listing_status:state}};}throw Error(name);}
  };
  window.dispose=mountCategoryReports(document.getElementById('root'),db,{canReview:()=>window.role});
 });
 const cards=page.locator('article[data-report-id]');await cards.first().waitFor();assert.equal(await cards.count(),2);
 const first=cards.filter({hasText:'کفگیر آزمایشی'});await first.getByRole('button',{name:'مشاهده و رسیدگی آگهی'}).click();
 const dlg=page.locator('dialog');await dlg.getByText('این آگهی عکس ندارد.').waitFor();
 assert.match(await dlg.innerText(),/توضیحات نمونه مستقل/);assert.match(await dlg.innerText(),/آگهی عکس ندارد/);
 await dlg.getByRole('button',{name:'برگشت برای اصلاح'}).click();await dlg.getByText('دلیل باید بین ۵ تا ۵۰۰ نویسه باشد.').waitFor();
 assert.equal(await page.evaluate(()=>calls.filter(x=>x.name==='pelak_category_report_action_v1').length),0);
 await dlg.locator('textarea').fill('لطفاً تصویر کامل آگهی بارگذاری شود');await dlg.getByRole('button',{name:'برگشت برای اصلاح'}).click();
 await page.getByText('آگهی برای اصلاح برگشت داده شد.').waitFor();assert.equal(await cards.count(),1);
 assert.equal(await page.evaluate(()=>ads['10000000-0000-4000-8000-000000000011'].status),'returned');
 await cards.first().getByRole('button',{name:'مشاهده و رسیدگی آگهی'}).click();await dlg.getByAltText('عکس آگهی').waitFor();await dlg.locator('textarea').fill('این یک آگهی آزمایشی نامعتبر است');
 await page.evaluate(()=>window.bad=true);
 await dlg.getByRole('button',{name:'حذف آگهی از سایت'}).click();await dlg.getByText(/نتیجه تأیید نشد/).waitFor();assert.equal(await cards.count(),1);
 await page.evaluate(()=>window.bad=false);
 await dlg.getByRole('button',{name:'حذف آگهی از سایت'}).click();await page.getByText('آگهی از سایت حذف و بایگانی شد.').waitFor();assert.equal(await cards.count(),0);
 assert.equal(await page.evaluate(()=>ads['10000000-0000-4000-8000-000000000012'].status),'rejected');
 assert.equal(errors.length,0,errors.join('\n'));console.log('PASS '+engine+' real category report view, missing image, photos, explicit moderation reason, return, reject, malformed acknowledgement');
}finally{await browser.close();await new Promise(r=>server.close(r));}
