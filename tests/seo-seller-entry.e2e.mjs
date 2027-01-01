import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {createServer} from 'node:http';import path from 'node:path';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd(),baseline=process.env.PELAK_SELLER_BASELINE;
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
 for(const [width,entryMode] of [[320,'home'],[390,'home'],[1365,'home'],[390,'direct'],[390,'category'],...(!baseline?[[390,'homephoto']]:[])]){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',hasTouch:width<600});const p=await ctx.newPage();const errors=[],auth=[],writes=[],cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS,PATCH,DELETE','access-control-allow-headers':'*'};p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);
  await p.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),n=u.pathname,m=req.method();
   if(n==='/api/public-feed')return r.fulfill({json:{v:1,snapshot:'2026-12-23T00:00:00Z',rows:[car],hasMore:false}});
   if(u.origin===origin)return r.continue();
   if(!u.hostname.endsWith('supabase.co'))return r.abort();
   if(m==='OPTIONS')return r.fulfill({status:204,headers:cors});
   let json=[];
   if(n==='/auth/v1/otp'){auth.push('otp');assert.equal(req.postDataJSON().phone,phone);json={};}
   else if(n==='/auth/v1/verify'){auth.push('verify');assert.equal(req.postDataJSON().token,'123456');json=session;}
   else if(n==='/auth/v1/user')json=person;
   else if(n==='/rest/v1/listings'||n.endsWith('/pelak_search_public_v1')){json=u.searchParams.get('user_id')?.startsWith('eq.')?[]:[car];if(req.headers()['accept']?.includes('vnd.pgrst.object')&&json.length===1)json=json[0];}
   else if(n.endsWith('/pelak_property_market_ready_v1')||n.endsWith('/pelak_category_safety_ready_v1'))json=true;
   else if(n.endsWith('/pelak_my_admin_role'))json=null;
   else if(n.endsWith('/pelak_social_api_v1'))json={enabled:false};
   if(n.startsWith('/storage/v1/')&&m==='POST')writes.push(n);
   if(n==='/rest/v1/listings'&&!['GET','HEAD','OPTIONS'].includes(m))writes.push(n);
   return r.fulfill({json,headers:cors});
  });
  let t=Date.now();
  if(entryMode==='direct')await p.goto(origin+'/?pelakView=sell&slow=1',{waitUntil:'domcontentloaded'});
  else{await p.goto(origin+'/',{waitUntil:'domcontentloaded'});await p.locator('#pelakHomeFreeListing').waitFor({state:'visible'});await p.locator('#pelakRealCategoryTabs').waitFor({state:'visible'});await p.locator('#pelakHomeFreeListing').click();
   if(baseline){const choose=p.locator('dialog.pelak-real-category-dialog[open] .pelak-category-registration-options');await choose.waitFor({state:'visible'});await choose.getByRole('button',{name:entryMode==='category'?'ثبت آگهی ملک':'فروش خودرو',exact:true}).click();if(entryMode==='category')await p.locator('dialog[open] .pelak-owner-shell__signin').click();}
   else{const intake=p.locator('dialog.pelak-intake-dialog[open]');await intake.getByLabel('انتخاب عکس آگهی').waitFor({state:'visible'});if(entryMode==='homephoto'){const data=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d').fillRect(0,0,64,64);return c.toDataURL('image/png').split(',')[1]});await intake.getByLabel('انتخاب عکس آگهی').setInputFiles({name:'vehicle-intake.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});await intake.locator('figure').waitFor();assert.deepEqual(writes,[]);await intake.getByRole('button',{name:'ادامه',exact:true}).click();}else await intake.getByRole('button',{name:'ادامه بدون عکس',exact:true}).click();await intake.getByLabel('عنوان آگهی',{exact:true}).fill(entryMode==='category'?'آپارتمان آزمایشی رشت':'فروش پژو ۲۰۷ آزمایشی');await intake.getByRole('button',{name:'ادامه',exact:true}).click();const dropdown=intake.getByRole('combobox',{name:'جست‌وجوی دسته یا رستهٔ شغلی'});assert.equal(await dropdown.getAttribute('aria-expanded'),'false');await dropdown.click();const choice=intake.locator('[data-choice="'+(entryMode==='category'?'property:apartment':'auto')+'"]');assert.match(await choice.innerText(),/پیشنهاد/);assert.equal(await choice.getAttribute('aria-pressed'),'false');await choice.click();assert.equal(await dropdown.getAttribute('aria-expanded'),'false');await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();}
   t=Date.now();
  }
  await p.locator('#authPanel #phoneNumber').waitFor({state:'visible'});const entry=Date.now()-t,ready=await p.evaluate(()=>document.readyState);console.log(JSON.stringify({engine,width,entryMode,entryMs:entry,ready,baseline:!!baseline}));
  if(!baseline&&entryMode==='direct')assert.notEqual(ready,'complete','seller entry should display before slow image completes');if(entryMode==='direct'||baseline&&entryMode!=='category')assert.equal(await p.locator('#sell').evaluate(e=>e.classList.contains('pelak-mode-sell')),true);
  await p.locator('#phoneNumber').fill('09120000011');await p.locator('#sendOtpBtn').click();await p.locator('#otpCode').waitFor({state:'visible'});await p.locator('#otpCode').fill('123456');await p.locator('#verifyOtpBtn').click();
  if(entryMode==='category'){
   const restored=p.locator('dialog.pelak-real-category-dialog--register[open] .pelak-owner-shell');await restored.waitFor({state:'visible'});await restored.locator('.pelak-ad-editor').waitFor({state:'visible'});if(!baseline){await restored.locator('input[required]:visible').first().waitFor();assert.equal(await restored.locator('input[required]:visible').first().inputValue(),'آپارتمان آزمایشی رشت');}assert.equal(await p.locator('#authPanel').isVisible(),false);assert.equal(await p.evaluate(()=>sessionStorage.getItem('pelak_after_login_view')),null);assert.deepEqual(auth,['otp','verify']);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log('PASS',engine,width,'category property registration resumed after SMS mock');await ctx.close();continue;
  }
  if(!baseline&&['home','homephoto'].includes(entryMode)){await p.locator('#listingForm [data-pelak-step="1"]').waitFor({state:'visible'});assert.equal(await p.locator('#title').inputValue(),'فروش پژو ۲۰۷ آزمایشی');if(entryMode==='homephoto')assert.equal(await p.evaluate(()=>pelakGalleryFiles().length),1,'photo survives SMS login and transfers to vehicle form');await p.locator('#pelakStepBack').click();}
  await p.locator('#listingForm [data-pelak-step="0"]').waitFor({state:'visible'});await p.locator('#pelakStepNext').waitFor({state:'visible'});assert.equal(await p.locator('#authPanel').isVisible(),false);assert.equal(await p.evaluate(()=>sessionStorage.getItem('pelak_after_login_view')),null);
  assert.deepEqual(auth,['otp','verify']);if(!baseline){assert.match(await p.locator('#pelakPhotoRequirement').textContent(),/حداقل یک عکس سالم/);assert.match(await p.locator('#pelakStepIntro').textContent(),/پیش‌نویس/);assert.match(await p.locator('#pelakStepNext').textContent(),/مشخصات خودرو/);}
  await p.locator('#pelakStepNext').click();await p.locator('#listingForm [data-pelak-step="1"]').waitFor({state:'visible'});
  if(!baseline&&entryMode==='home'&&width===390){const f=p.locator('#listingForm'),control=n=>f.getByRole('combobox',{name:'جست‌وجو در '+n,exact:true}),brand=control('برند خودرو'),model=control('مدل خودرو'),trim=control('تیپ خودرو'),year=control('سال ساخت');await brand.waitFor();assert.equal(await brand.getAttribute('aria-expanded'),'false');await brand.click();await brand.fill('Peugeot');await f.getByRole('option',{name:'پژو',exact:true}).click();assert.equal(await p.locator('#make').inputValue(),'پژو');await model.click();await model.fill('207');await f.locator('[role=option][data-option-value="۲۰۷"]').click();assert.equal(await p.locator('#model').inputValue(),'۲۰۷');await trim.click();await f.locator('.pelak-sselect-list:not([hidden]) [data-option-value]').filter({hasText:'دنده‌ای'}).first().click();assert.equal(await p.locator('#trim').inputValue(),'دنده‌ای');await year.click();const y=await f.locator('.pelak-sselect-list:not([hidden]) [data-option-value]:not([data-option-value=""])').first().getAttribute('data-option-value');await f.locator('.pelak-sselect-list:not([hidden]) [data-option-value]:not([data-option-value=""])').first().click();assert.equal(await p.locator('#year').inputValue(),y);await brand.click();await brand.fill('Toyota');await f.getByRole('option',{name:'تویوتا',exact:true}).click();assert.equal(await p.locator('#make').inputValue(),'تویوتا');assert.equal(await p.locator('#model').inputValue(),'');assert.equal(await model.inputValue(),'');assert.equal(await trim.inputValue(),'');assert.equal(await brand.getAttribute('aria-expanded'),'false');console.log('PASS',engine,width,'vehicle brand alias, model, trim, year, correct dependent reset');}
  await p.locator('#pelakStepBack').click();await p.locator('#listingForm [data-pelak-step="0"]').waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);if(entryMode==='homephoto'){assert(writes.every(x=>x.startsWith('/storage/v1/object/car-images/'+uid+'/preupload/')),'only owner preupload permitted before submission');}else assert.deepEqual(writes,[],'no storage or listing writes without selected photo or submit');
  // Public card title is a genuine canonical link, ordinary clicks keep the modal.
  await p.goto(origin+'/?pelakCategory=auto',{waitUntil:'domcontentloaded'});const card=p.locator('#carsGrid .car-card').first();await card.waitFor({state:'visible'});
  if(!baseline){const title=card.locator('h3 a.pelak-public-title-link');assert.equal(await title.getAttribute('href'),'https://pelakauto.ir/ads/'+id+'/');await title.click();await p.locator('.pelak-detail-backdrop:not([hidden])').waitFor({state:'visible'});assert.equal(new URL(p.url()).origin,origin);await p.locator('.pelak-detail-close').click();}
  assert.deepEqual(errors,[]);console.log('PASS',engine,width,'phone mock, first step, back, public card, no writes');await ctx.close();
 }
}finally{await browser.close();server.close();}

