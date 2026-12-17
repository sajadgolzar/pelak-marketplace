
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,devices}=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const changed=fs.readFileSync('index.html','utf8');
const baseline=process.env.PELAK_BASELINE_HTML;
const input=baseline?fs.readFileSync(baseline,'utf8'):changed;
const id='11111111-2222-4333-8444-555555555555';
const row={id,listing_status:'published',title:'PELAK synthetic',make:'BMW',model:'320',image_paths:['fixture/one.jpg','fixture/two.jpg','fixture/three.jpg'],expires_at:null,created_at:'2026-12-10T00:00:00Z'};
const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="navy"/></svg>';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(browser,updated,{shared=false,feedFails=false,save=false,expired=false,failOnce=false}={}){
 const ctx=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'block'});const page=await ctx.newPage();
 const at=()=>Date.now()-s;const events=[];let failure=false;const s=Date.now();
 if(save)await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true,effectiveType:'4g'}}));
 page.on('dialog',d=>d.dismiss());
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname,m=r.request().method();
  try{
   if(p==='/')return r.fulfill({body:updated?changed:input,contentType:'text/html;charset=utf-8'});
   if(m==='OPTIONS')return r.fulfill({status:204,headers:cors});
   if(p==='/api/public-feed'){events.push(['edge-feed',at()]);await wait(1650);return r.fulfill(feedFails?{status:503,body:'offline'}:{json:{v:1,snapshot:'2026-12-12T12:00:00Z',rows:shared?[]:[row],hasMore:false}});}
   if(p==='/rest/v1/listings'){
    const exact=u.searchParams.get('id');events.push([exact?'details-get':'direct-feed',at(),u.searchParams.get('or')]);
    await wait(exact?180:1800);
    if(exact)return r.fulfill({json:expired?{...row,expires_at:'2000-01-01T00:00:00Z'}:row,headers:cors});
    return r.fulfill(feedFails?{status:503,json:{message:'fixture feed unavailable'},headers:cors}:{json:shared?[]:[row],headers:cors});
   }
   if(m==='POST'&&p.includes('/object/sign/car-images/')){
     const name=p.split('/').pop();const transform=Boolean(r.request().postDataJSON()?.transform);
     events.push([transform?'thumb-sign':'original-sign',at(),name]);await wait(150);
     if(!transform&&failOnce&&!failure){failure=true;return r.fulfill({status:500,json:{message:'fixture signing unavailable'},headers:cors});}
     return r.fulfill({json:{signedURL:'/object/sign/car-images/fixture/'+name+(transform?'?qa=preview':'')},headers:cors});
   }
   if(m==='GET'&&(p.includes('/object/sign/')||p.includes('/render/image/sign/'))){events.push(['image-get',at(),p.split('/').pop()]);await wait(110);return r.fulfill({body:svg,contentType:'image/svg+xml',headers:{...cors,'cache-control':'max-age=120'}});}
   if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[],headers:cors});
   const local=p.slice(1);
   if(local&&!local.includes('..'))for(const root of ['.'])if(fs.existsSync(root+'/'+local)&&fs.statSync(root+'/'+local).isFile()){
    const ext=local.split('.').pop();return r.fulfill({body:fs.readFileSync(root+'/'+local),contentType:({js:'application/javascript',mjs:'application/javascript',css:'text/css'})[ext]||'application/octet-stream'});
   }
   return r.fulfill({status:404,body:''});
  }catch(e){if(!String(e).includes('closed')&&!String(e).includes('disposed'))throw e;}
 });
 await page.goto('http://127.0.0.1:8766/'+(shared?'?listing='+id:''),{waitUntil:'domcontentloaded'});
 const title='#pelakDetailTitle', first='.pelak-detail-photo > img',opens=()=>events.filter(x=>x[0]==='original-sign');
 if(shared){
   if(expired){await page.getByText('این آگهی دیگر در دسترس نیست.').waitFor({timeout:5000});assert.equal(await page.locator('.pelak-detail-backdrop').isVisible(),false);assert.equal(opens().length,0);}
   else{await page.waitForFunction(()=>document.querySelector('#pelakDetailTitle')?.textContent==='PELAK synthetic',null,{timeout:6000});}
   const shown=at();const exact=events.find(e=>e[0]==='details-get');assert.ok(exact);
   if(updated){assert.match(exact[2],/expires_at/);assert.ok(exact[1]<1400,JSON.stringify(events));}
   else assert.ok(exact[1]>=1600,JSON.stringify(events));
   await ctx.close();return {updated,shared,feedFails,expired,shown,exact:exact[1]};
 }
 const card=page.locator('#carsGrid .pelak-card-open').first();await card.waitFor({timeout:10000});
 await card.evaluate(b=>b.click());
 if(failOnce){await page.locator('.pelak-public-photo-retry').waitFor();await page.locator('.pelak-public-photo-retry').evaluate(b=>b.click());}
 await page.waitForFunction(sel=>{const e=document.querySelector(sel);return e?.complete&&e.naturalWidth&&e.src.includes('one.jpg');},first);
 await wait(300);const initial=opens().length;
 if(save)assert.equal(initial,1,'no speculative signing on Save-Data');
 await page.locator('.pelak-detail-close').evaluate(b=>b.click());const reopened=at();await card.evaluate(b=>b.click());
 await page.waitForFunction(sel=>{const e=document.querySelector(sel);return e?.complete&&e.naturalWidth&&e.src.includes('one.jpg');},first);const painted=at()-reopened;
 await wait(280);const repeated=opens().length-initial;
 assert.equal(repeated,updated?0:(save?1:2),JSON.stringify(events));
 await ctx.close();return {updated,shared,save,failOnce,painted,repeated};
}
(async()=>{const browser=await chromium.launch({...(process.env.PELAK_CHROMIUM_BINARY?{executablePath:process.env.PELAK_CHROMIUM_BINARY}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const u of baseline?[false,true]:[true])console.log(JSON.stringify(await run(browser,u,{shared:true})));
 console.log(JSON.stringify(await run(browser,true,{shared:true,feedFails:true})));
 console.log(JSON.stringify(await run(browser,true,{shared:true,expired:true})));
 for(const u of baseline?[false,true]:[true])console.log(JSON.stringify(await run(browser,u)));
 console.log(JSON.stringify(await run(browser,true,{save:true})));
 console.log(JSON.stringify(await run(browser,true,{failOnce:true})));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
