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
 for(const width of [390]){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',hasTouch:width<600});const p=await ctx.newPage();const errors=[],auth=[],writes=[],inserted=[],cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS,PATCH,DELETE','access-control-allow-headers':'authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, range, range-unit, accept-profile, content-profile'};p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);
  await p.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),n=u.pathname,m=req.method();
   if(n==='/api/public-feed')return r.fulfill({json:{v:1,snapshot:'2026-12-23T00:00:00Z',rows:[car],hasMore:false}});
   if(u.origin===origin)return r.continue();
   if(!u.hostname.endsWith('supabase.co'))return r.abort();
   if(m==='OPTIONS')return r.fulfill({status:204,headers:cors});
   let json=[];
   if(n==='/auth/v1/otp'){auth.push('otp');assert.equal(req.postDataJSON().phone,phone);json={};}
   else if(n==='/auth/v1/verify'){auth.push('verify');assert.equal(req.postDataJSON().token,'123456');json=session;}
   else if(n==='/auth/v1/user')json=person;
   else if(n==='/rest/v1/listings'&&m==='POST'){const row=req.postDataJSON();inserted.push(row);json={id:row.id};}
   else if(n==='/rest/v1/listings'||n.endsWith('/pelak_search_public_v1')){json=u.searchParams.get('user_id')?.startsWith('eq.')?[]:[car];if(req.headers()['accept']?.includes('vnd.pgrst.object')&&json.length===1)json=json[0];}
   else if(n.endsWith('/pelak_property_market_ready_v1')||n.endsWith('/pelak_category_safety_ready_v1'))json=true;
   else if(n.endsWith('/pelak_my_admin_role'))json=null;
   else if(n.endsWith('/pelak_social_api_v1'))json={enabled:false};
   if(n.startsWith('/storage/v1/')&&m==='POST')writes.push(n);
   if(n==='/rest/v1/listings'&&!['GET','HEAD','OPTIONS'].includes(m))writes.push(n);
   return r.fulfill({json,headers:cors});
  });
  await p.goto(origin+'/?pelakView=sell',{waitUntil:'domcontentloaded'});
  await p.locator('#authPanel #phoneNumber').waitFor({state:'visible'});await p.locator('#phoneNumber').fill('09120000011');await p.locator('#sendOtpBtn').click();await p.locator('#otpCode').waitFor({state:'visible'});await p.locator('#otpCode').fill('123456');await p.locator('#verifyOtpBtn').click();
  await p.locator('#listingForm [data-pelak-step="0"]').waitFor({state:'visible'});await p.locator('#pelakStepNext').click();await p.locator('#listingForm [data-pelak-step="1"]').waitFor({state:'visible'});
  const f=p.locator('#listingForm'),combo=n=>f.getByRole('combobox',{name:'جست‌وجو در '+n,exact:true});await combo('برند خودرو').click();await combo('برند خودرو').fill('پژو');await f.getByRole('option',{name:'پژو',exact:true}).click();await combo('مدل خودرو').click();await combo('مدل خودرو').fill('۲۰۷');await f.locator('[role=option][data-option-value="۲۰۷"]').click();await combo('سال ساخت').click();await f.locator('.pelak-sselect-list:not([hidden]) [data-option-value]:not([data-option-value=""])').first().click();await f.locator('#title').fill('پژو ۲۰۷ آزمایشی');
  await f.locator('details.pelak-step-optional summary').click();await f.locator('#engineSize').fill('1600');await f.locator('#enginePower').fill('113');await p.locator('#pelakStepNext').click();await f.locator('[data-pelak-step="2"]').waitFor({state:'visible'});await f.locator('#price').fill('1000000000');await f.locator('#cityProvince').selectOption({label:'گیلان'});await f.locator('#citySelection').selectOption({label:'رشت'});
  await p.locator('#pelakStepNext').click();await f.locator('[data-pelak-step="3"]').waitFor({state:'visible'});await p.locator('#pelakStepNext').click();await f.locator('[data-pelak-step="4"]').waitFor({state:'visible'});
  await p.evaluate(()=>{window.pelakEngineFieldsReady=false;});assert.equal(await p.evaluate(()=>window.pelakEngineFieldsReady),false);await f.locator('#saveBtn').click();
  await p.locator('#pelakVehicleConfirmation').waitFor({state:'visible'});assert.equal(inserted.length,1);assert.equal(inserted[0].engine_cc,1600);assert.equal(inserted[0].engine_power_hp,113);assert.equal(inserted[0].listing_status,'draft');assert.equal(inserted[0].user_id,uid);assert.equal(inserted[0].seller_phone,undefined);assert.deepEqual(errors,[]);console.log('PASS',engine,width,'actual seller UI saves engine specs without public-feed readiness, private mock draft only');await ctx.close();
 }
}finally{await browser.close();server.close();}
