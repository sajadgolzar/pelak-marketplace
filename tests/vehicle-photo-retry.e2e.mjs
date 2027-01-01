import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {createServer} from 'node:http';import path from 'node:path';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd(),baseline=process.env.PELAK_ENGINE_FIX_HTML;
const id='11111111-2222-4333-8444-555555555555',uid='11111111-2222-4333-8444-555555555556',phone='+989120000011';
const car={id,user_id:uid,listing_status:'published',expires_at:'2099-01-01T00:00:00Z',created_at:'2026-12-10T00:00:00Z',published_at:'2026-12-10T00:00:00Z',title:'خودرو آزمایشی',make:'BMW',model:'320',trim:'',year:2022,price:200000000,currency:'IRR',city:'رشت',country:'ایران',vehicle_status:'ready',image_paths:[]};
const person={id:uid,aud:'authenticated',role:'authenticated',phone:phone.slice(1),phone_confirmed_at:'2026-12-01T00:00:00Z',created_at:'2026-12-01T00:00:00Z',app_metadata:{},user_metadata:{},identities:[]};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.synthetic';
const session={access_token:token,token_type:'bearer',expires_in:3600,refresh_token:'synthetic-local-only',user:person};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPI0AAAAASUVORK5CYII=','base64');
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname,f=path.resolve(root,'.'+relative);
 if(!f.startsWith(root+'/'))throw Error();
 if(u.pathname==='/qa-slow-image.png'){await new Promise(r=>setTimeout(r,5000));res.setHeader('content-type','image/png');return res.end(png);}
 const ext=path.extname(f),type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream';
 res.setHeader('content-type',type);let data=await readFile(baseline&&u.pathname==='/'?baseline:f);if(u.pathname==='/'&&u.searchParams.get('slow')==='1')data=Buffer.from(data.toString().replace('</body>','<img src="/qa-slow-image.png" width="1" height="1" alt="" style="position:fixed;bottom:0;left:0"></body>'));res.end(data);
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
try{
 for(const [width,mode] of [[320,'email'],[390,'phone']]){
  const person=mode==='email'?{id:uid,aud:'authenticated',role:'authenticated',email:'synthetic@example.invalid',email_confirmed_at:'2026-12-01T00:00:00Z',created_at:'2026-12-01T00:00:00Z',app_metadata:{},user_metadata:{},identities:[]}:session.user;const signed={...session,user:person};
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',hasTouch:true});const p=await ctx.newPage();const errors=[],posts=[],inserted=[],contacts=[],objects=new Set();let draft=null,pending=false,submitCalls=0,phase='persistent';const cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS,PATCH,DELETE','access-control-allow-headers':'*'};p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  const secret='ENOENT: no such file or directory, mkdir /var/lib/storage/stub/stub/car-images/'+uid+'/11111111-2222-4333-8444-555555555555';
  await p.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),n=u.pathname,m=req.method();
   if(n==='/api/public-feed')return r.fulfill({json:{v:1,snapshot:'2026-12-23T00:00:00Z',rows:[car],hasMore:false}});if(u.origin===origin)return r.continue();if(!u.hostname.endsWith('supabase.co'))return r.abort();
   if(m==='OPTIONS')return r.fulfill({status:204,headers:{...cors,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*'}});
   let json=[],status=200;
   if(n==='/auth/v1/otp')json={};else if(n==='/auth/v1/verify'||n==='/auth/v1/token')json=signed;else if(n==='/auth/v1/user')json=person;
   else if(n==='/rest/v1/listings'&&m==='POST'){draft={...req.postDataJSON(),image_paths:[],updated_at:'2026-12-31T00:00:00Z'};inserted.push(draft.id);json={id:draft.id};}
   else if(n==='/rest/v1/listings'&&m==='PATCH'){assert(draft);const payload=req.postDataJSON();Object.assign(draft,payload);if(Object.hasOwn(payload,'seller_phone'))contacts.push(payload);json={id:draft.id,image_paths:draft.image_paths};}
   else if(n==='/rest/v1/listings'){const rows=u.searchParams.get('user_id')?.startsWith('eq.')?(draft?[draft]:[]):[car];json=req.headers()['accept']?.includes('vnd.pgrst.object')?rows[0]??null:rows;}
   else if(n==='/rest/v1/pelak_listing_submissions')json=pending?{listing_id:draft.id}:null;
   else if(n==='/rest/v1/pelak_listing_rejections')json=null;
   else if(n.endsWith('/pelak_submit_draft_for_review')){submitCalls++;pending=true;json=true;}
   else if(n.endsWith('/pelak_property_market_ready_v1')||n.endsWith('/pelak_category_safety_ready_v1'))json=true;
   else if(n.endsWith('/pelak_my_admin_role'))json=null;
   else if(n.endsWith('/pelak_social_api_v1'))json={enabled:false};
   else if(n==='/storage/v1/object/list/car-images'){const {prefix,search}=req.postDataJSON();json=objects.has(prefix+'/'+search)?[{name:search,metadata:{size:1}}]:[];}
   else if(n.startsWith('/storage/v1/object/car-images/')&&m==='POST'){
    const path=n.slice('/storage/v1/object/car-images/'.length);posts.push(path);assert.equal(req.headers()['x-upsert'],'false');
    if(path.includes('/preupload/')||phase==='persistent'||phase==='one500'){status=500;json={statusCode:'500',error:'Internal Server Error',message:secret};if(!path.includes('/preupload/')&&phase==='one500')phase='healthy';}
    else{objects.add(path);json={Id:'synthetic',Key:'car-images/'+path};}
   }
   else if(n==='/storage/v1/object/copy'){status=404;json={statusCode:'404',message:'missing source'};}
   return r.fulfill({json,status,headers:cors});
  });
  await p.goto(origin+'/?pelakView=sell',{waitUntil:'domcontentloaded'});
  if(mode==='phone'){await p.locator('#authPanel #phoneNumber').waitFor({state:'visible'});await p.locator('#phoneNumber').fill('09120000011');await p.locator('#sendOtpBtn').click();await p.locator('#otpCode').waitFor({state:'visible'});await p.locator('#otpCode').fill('123456');await p.locator('#verifyOtpBtn').click();}
  else{await p.locator('#emailTab').click();await p.locator('#email').fill('synthetic@example.invalid');await p.locator('#password').fill('synthetic-test');await p.locator('#loginBtn').click();}
  await p.locator('#listingForm [data-pelak-step="0"]').waitFor({state:'visible'});const f=p.locator('#listingForm');await f.locator('#photos').setInputFiles({name:'car-synthetic.png',mimeType:'image/png',buffer:png});await p.locator('#pelakEarlyPhotoGrid').getByText('ارسال ناموفق',{exact:true}).waitFor();assert.equal(posts.filter(x=>x.includes('/preupload/')).length,2);
  await p.locator('#pelakStepNext').click();await f.locator('[data-pelak-step="1"]').waitFor({state:'visible'});
  const combo=n=>f.getByRole('combobox',{name:'جست‌وجو در '+n,exact:true});await combo('برند خودرو').click();await combo('برند خودرو').fill('پژو');if(await f.locator('#make').inputValue()!=='پژو')await f.getByRole('option',{name:'پژو',exact:true}).click();assert.equal(await f.locator('#make').inputValue(),'پژو');await combo('مدل خودرو').click();await combo('مدل خودرو').fill('۲۰۷');if(await f.locator('#model').inputValue()!=='۲۰۷')await f.locator('[role=option][data-option-value="۲۰۷"]').click();assert.equal(await f.locator('#model').inputValue(),'۲۰۷');await combo('سال ساخت').click();await f.locator('.pelak-sselect-list:not([hidden]) [data-option-value]:not([data-option-value=""])').first().click();await f.locator('#title').fill('پژو ۲۰۷ آزمایشی');
  await p.locator('#pelakStepNext').click();await f.locator('[data-pelak-step="2"]').waitFor({state:'visible'});await f.locator('#price').fill('1000000000');await f.locator('#cityProvince').selectOption({label:'گیلان'});await f.locator('#citySelection').selectOption({label:'رشت'});
  await p.locator('#pelakStepNext').click();await f.locator('[data-pelak-step="3"]').waitFor({state:'visible'});await p.locator('#pelakStepNext').click();await f.locator('[data-pelak-step="4"]').waitFor({state:'visible'});
  // An unresponsive account-list refresh must not block failure UI.
  await p.evaluate(()=>{window.loadMine=()=>new Promise(()=>{});});
  const send=f.locator('#pelakSubmitReview');assert(await send.isEnabled());await send.click();await p.locator('#sellerMessage').filter({hasText:'سرویس ذخیرهٔ عکس موقتاً پاسخ درست نداد'}).waitFor({state:'visible'});assert(await send.isEnabled());assert.equal(await p.evaluate(()=>!!window.pelakSavingListing),false);const error=await p.locator('#sellerMessage').textContent();assert.doesNotMatch(error,/ENOENT|\/var\/|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i);assert.equal(inserted.length,1);assert.equal(submitCalls,0);assert.equal(await p.locator('#pelakVehicleReviewPhotos img').count(),1);
  const finalPosts=()=>posts.filter(x=>!x.includes('/preupload/'));assert.equal(finalPosts().length,3);assert.equal(new Set(finalPosts()).size,1);
  // Simulate account/form cancellation in the backoff. No extra retry or submission.
  await send.click();await p.waitForFunction(()=>window.pelakSavingListing===true);await new Promise(r=>setTimeout(r,100));await p.evaluate(()=>window.pelakVehicleSaveAbort?.());await p.waitForFunction(()=>window.pelakSavingListing===false);assert(await send.isEnabled());assert.equal(submitCalls,0);const afterAbort=finalPosts().length;await new Promise(r=>setTimeout(r,500));assert.equal(finalPosts().length,afterAbort);
  phase='one500';await send.click();await p.locator('#pelakVehicleConfirmation').waitFor({state:'visible'});assert.equal(submitCalls,1);assert.equal(inserted.length,1);assert.equal(draft.image_paths.length,1);assert.equal(new Set(finalPosts()).size,1);assert.equal(draft.image_paths[0],finalPosts()[0]);assert.equal(contacts.length,1);assert.equal(contacts[0].seller_phone,mode==='email'?null:phone);assert.equal(contacts[0].seller_contact_consent,mode==='phone');assert.deepEqual(errors,[]);console.log('PASS',mode,width,'actual UI: persistent 500, sanitized terminal error, refresh nonblocking, cancellation, same draft/photo retry, one submit');await ctx.close();
 }
}finally{await browser.close();server.close();}
