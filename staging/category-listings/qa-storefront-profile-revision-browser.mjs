import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import {createServer} from 'node:http';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd();
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/fixture'){res.setHeader('content-type',mime['.html']);return res.end('<html dir="rtl" lang="fa"><body><main id="root"></main></body></html>');}const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({headless:true});
try{for(const width of [390,1280]){
 const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'}),p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await p.goto(origin+'/fixture');
 await p.evaluate(async()=>{
  const uid='11111111-2222-4333-8444-555555555555',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',old=id+'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg',calls=[];
  let row={id,owner_id:uid,category:'business',trade_key:'craftshop',name:'فروشگاه آزمایشی',city:'رشت',neighborhood:'گلسار',description:'توضیحات قبلی',status:'approved',share_verified_phone:true,avatar_path:old,retired_avatar_path:null};
  const pub={id,avatar_path:old,name:row.name},files=new Set([old]);
  const c=document.createElement('canvas');c.width=640;c.height=380;c.getContext('2d').fillRect(0,0,640,380);const picture=c.toDataURL('image/jpeg');
  const ok=data=>({data,error:null}),err=message=>({data:null,error:{message}});
  window.PelakLocation={bindRegistrationSelect(province,city){for(const [select,value] of [[province,'گیلان'],[city,'رشت']]){const o=document.createElement('option');o.value=o.textContent=value;select.append(o);}return {valid:()=>!!province.value&&!!city.value,setCity(v){city.value=v||'رشت';province.value='گیلان';}}}};
  window.fixture={get:()=>({row:{...row},pub:{...pub},calls:[...calls],files:[...files]}),old,picture};
  const db={auth:{getUser:async()=>ok({user:{id:uid,phone:'989120000000',phone_confirmed_at:'confirmed'}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(table){let payload=null;const q={select:()=>q,eq:()=>q,in:()=>q,is:()=>q,update(v){payload=v;return q;},maybeSingle:async()=>{if(table==='pelak_public_category_storefronts')return ok({...pub});if(payload){assertOwner();Object.assign(row,payload);calls.push(['update',Object.keys(payload)]);}return ok({...row});}};return q;},rpc:async(name,args)=>{calls.push([name,args]);if(name.endsWith('_ready_v1'))return ok(true);if(name==='pelak_storefront_begin_revision_v1'){if(args.p_id!==id||row.status!=='approved')return err('not owner');row.status='returned';return ok(null);}if(name==='pelak_storefront_submit_with_avatar_v1'){if(row.status!=='returned'||!files.has(row.avatar_path))return err('not ready');row.status='pending';return ok(null);}return err('unexpected RPC '+name);},storage:{from:()=>({upload:async(name,blob)=>{assertOwner();if(!blob.size)return err('empty');files.add(name);calls.push(['upload',name]);return ok({path:name});},remove:async(paths)=>{for(const f of paths){if(f===old||f===row.avatar_path)throw Error('attempt to remove published or active photo');files.delete(f);}return ok(paths);},createSignedUrl:async()=>ok({signedUrl:picture})})}};
  function assertOwner(){if(row.status!=='returned')throw Error('write outside revision');}
  const mod=await import('/staging/category-listings/pelak-storefronts.mjs');mod.mountStorefrontOwner(document.getElementById('root'),db,{category:'business'});
 });
 await p.getByRole('button',{name:'ویرایش کسب‌وکار و عکس',exact:true}).click();
 await p.getByText('نسخهٔ تأییدشده همچنان نمایش داده می‌شود. تغییرات را برای بررسی مدیریت ارسال کن.').waitFor();
 const name=p.getByRole('textbox',{name:/نام فروشگاه یا کسب‌وکار/});await name.fill('فروشگاه جدید آزمایشی');
 const data=await p.evaluate(()=>fixture.picture.split(',')[1]);await p.getByLabel('عکس پروفایل فروشگاه').setInputFiles({name:'logo.jpg',mimeType:'image/jpeg',buffer:Buffer.from(data,'base64')});await p.locator('.pelak-avatar-crop canvas').waitFor({state:'visible'});
 await p.getByRole('button',{name:'ارسال برای بررسی',exact:true}).click();
 await p.getByText('درخواست ویرایش در انتظار تأیید مدیریت است؛ نسخهٔ قبلی همچنان نمایش داده می‌شود.').waitFor();
 const final=await p.evaluate(()=>fixture.get());assert.equal(final.row.status,'pending');assert.equal(final.row.name,'فروشگاه جدید آزمایشی');assert.equal(final.pub.name,'فروشگاه آزمایشی');assert.notEqual(final.row.avatar_path,final.pub.avatar_path);assert.ok(final.files.includes(final.pub.avatar_path));assert.equal(final.calls.filter(x=>x[0]==='pelak_storefront_submit_with_avatar_v1').length,1);assert.equal(final.calls.some(x=>x[0]==='pelak_storefront_publish'),false);assert.deepEqual(errors,[]);
 await fs.mkdir('/tmp/storefront-revision-preview',{recursive:true});await p.screenshot({path:'/tmp/storefront-revision-preview/'+engine+'-'+width+'.png'});await ctx.close();console.log(engine,width,'owner edit, actual crop, upload, old public photo, pending only PASS');
}}finally{await browser.close();server.close();}
