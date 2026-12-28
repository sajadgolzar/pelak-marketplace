/* Stage 2 support deferral QA, deterministic synthetic network.
   Never interacts with production or actual users. */
const {chromium,firefox,webkit,devices}=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const zlib=require('node:zlib');
const root=process.cwd(),baseline=process.env.PELAK_BASELINE_HTML;
const loader=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script id="pelak-v547-support-chat">[\s\S]*?<\/script>/)[0];
const startup=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script id="pelak-fast-home-bootstrap">[\s\S]*?<\/script>/)[0];
const fixture=`<!DOCTYPE html><style>.hidden{display:none!important}</style>
<section id="pelakSupport" class="hidden"><h2>Support</h2><div class="pelak-support-info"></div></section>
<section id="adminPanel" class="hidden"><div class="panel"><div id="adminOwnerTools"></div></div></section>
<script>
let user={id:'fixture-user'}, role='viewer',authCallback,records=[],messages=[],calls=[];
function query(table){let row,filters={};const q={
 insert(v){row=v;calls.push(['insert',table,v]);if(table==='pelak_support_threads'){records.push({...v,id:'fixture-thread',tracking_number:12345678, status:'open', last_message_at:new Date().toISOString(),hidden_for_user:false,archived_for_staff:false});}else messages.push(v);return q;},
 select(){return q;},eq(k,v){filters[k]=v;return q;},order(){return q;},limit(){return q;},single(){return Promise.resolve({data:records.at(-1),error:null});},
 then(resolve){calls.push(['query',table,filters]);let data=(table==='pelak_support_threads'?records:messages).filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v));return Promise.resolve({data,error:null}).then(resolve);}
};return q;}
let db={auth:{onAuthStateChange(fn){authCallback=fn;},getSession(){return Promise.resolve({data:{session:user?{user}:null},error:null});}},from:query,rpc(name){calls.push(['rpc',name]);return Promise.resolve({data:name==='pelak_my_admin_role'?role:[],error:null});}};
window.fixture={calls,records,messages,role(v){role=v;window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role:v}}));},logout(){user=null;authCallback?.();},login(v){user={id:'fixture-user'};role=v;authCallback?.();},show(id){document.getElementById(id).classList.remove('hidden');}};
</script>${startup}${loader}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const variants=['candidate'];
const data=Array.from({length:10},(_,i)=>({id:'c1111111-2222-4333-8444-55555555555'+i,listing_status:'published',expires_at:null,created_at:'2026-12-10T00:00:00Z',image_paths:[],title:'آگهی نمونه '+i,make:'BMW',model:'320',year:2022,price:200000000,currency:'IRR',city:'رشت',country:'ایران'}));
const roleRpc='pelak_my_admin_role';
const profiles=[['chromium-mobile',chromium,devices['Pixel 7']],['chromium-desktop',chromium,{viewport:{width:1365,height:900}}],['firefox-mobile',firefox,{viewport:{width:390,height:844},hasTouch:true}],['webkit-mobile-pwa',webkit,devices['iPhone 13'],true]];
async function run(){
 const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1'); if(u.pathname==='/support-fixture'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(fixture);return;} const name=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)); const disk=path.join(root,name);
  if(!disk.startsWith(root+'/')||!fs.existsSync(disk)||!fs.statSync(disk).isFile()){res.writeHead(404);res.end();return}
  const ext=path.extname(name), type={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream';
  const old=process.env.PELAK_BASELINE_DIR&&path.join(process.env.PELAK_BASELINE_DIR,name);const file=fs.readFileSync(variant==='base'?(name==='index.html'?baseline:old&&fs.existsSync(old)?old:disk):disk);
  const bytes=/^text\/|javascript|json/.test(type)?zlib.gzipSync(file):file;
  // Same deterministic weak-link delay for each resource; gzip matches public deployment.
  await wait(name==='index.html'?180:120);
  res.writeHead(200,{'content-type':type,'cache-control':'no-store',...((bytes!==file)?{'content-encoding':'gzip'}:{})});
  for(let i=0;i<bytes.length;i+=32000){res.write(bytes.subarray(i,i+32000));if(bytes.length>32000)await wait(60);}
  res.end();
 });
 let variant='base'; await new Promise(r=>server.listen(0,'127.0.0.1',r));const host='http://127.0.0.1:'+server.address().port;
 const results=[];let supportRequests=0;let failSupport=false;
 try{
 for(const [label,engine,options,standalone] of profiles.slice(0,1)){
  if(process.env.PELAK_ENGINE&&engine.name()!==process.env.PELAK_ENGINE)continue;
  const browser=await engine.launch({headless:true,...(engine.name()==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
  try{for(variant of variants){
   const context=await browser.newContext({...options,serviceWorkers:'block'}),page=await context.newPage(), requests=[], errors=[];
   page.on('pageerror',e=>errors.push(String(e.message)));
   await page.addInitScript(standalone=>{
    if(standalone)Object.defineProperty(navigator,'standalone',{value:true});
    window.qa={lcp:0,cls:0,feed:0};window.addEventListener('pelak:public-loaded',()=>window.qa.feed=performance.now());
    try{new PerformanceObserver(l=>l.getEntries().forEach(e=>qa.lcp=e.startTime)).observe({type:'largest-contentful-paint',buffered:true})}catch{}
    try{new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)qa.cls+=e.value})).observe({type:'layout-shift',buffered:true})}catch{}
   },!!standalone);
   const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
   await page.route('**/*',async r=>{
    const u=new URL(r.request().url()),p=u.pathname;
    try{
     if(p==='/api/public-feed'){requests.push('edge');await wait(850);return r.fulfill({json:{v:1,snapshot:'2026-12-23T00:00:00Z',rows:data.slice(0,9),hasMore:true}});}
     if(u.origin===host&&p==='/pelak-support-chat.js'){supportRequests++;if(failSupport){failSupport=false;return r.fulfill({status:503,body:'Unavailable'});}}
     if(u.origin===host)return r.continue();
     if(!u.hostname.endsWith('supabase.co'))return r.abort();
     if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
     requests.push(p.split('/').pop());await wait(250);
     let json=[];
     if(p==='/rest/v1/listings')json=data;
     else if(p.endsWith('/'+roleRpc))json=null;
     else if(p.endsWith('/pelak_property_market_ready_v1')||p.endsWith('/pelak_category_safety_ready_v1'))json=true;
     return r.fulfill({json,headers:cors});
    }catch(e){if(!/closed|disposed/i.test(String(e)))throw e;}
   });
   await page.goto(host+'/?pelakCategory=auto',{waitUntil:'domcontentloaded',timeout:45000});
   await page.waitForFunction(()=>window.qa?.feed>0&&document.querySelector('#carsGrid .car-card'),null,{timeout:25000});
   await page.waitForTimeout(3000);
   const stats=await page.evaluate(()=>({dcl:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,...qa,cards:document.querySelectorAll('#carsGrid .car-card').length,header:!!document.querySelector('header.nav'),tabs:document.querySelectorAll('#pelakRealCategoryTabs button').length,overflow:document.documentElement.scrollWidth>innerWidth}));
   assert.ok(stats.cards>=9,'feed cards rendered');assert.ok(stats.header);assert.ok(variant==='candidate'?stats.tabs===6:stats.tabs>=6,'category controls ready');assert.equal(stats.overflow,false,'no horizontal overflow');if(variant==='candidate')assert.deepEqual(errors,[],'no uncaught page errors');
   assert.equal(supportRequests,0,'homepage supports lazy startup');
   assert.equal(await page.locator('#pelakSupportApp').count(),0);
   failSupport=true;
   await page.evaluate(()=>window.pelakNavigate('support'));
   await page.locator('#pelakSupportLoadStatus button').click({timeout:15000});
   await page.locator('#s47Guest').waitFor({state:'visible'});
   assert.equal(supportRequests,2);
   await page.evaluate(()=>window.pelakNavigate('listings'));
   await page.evaluate(()=>window.pelakNavigate('support'));
   await page.locator('#s47Guest').waitFor({state:'visible'});
   assert.equal(supportRequests,2);
   await page.locator('#s47Guest button').click();
   await page.locator('#pelakSupport').waitFor({state:'hidden'});
   await page.goto(host+'/?pelakView=support',{waitUntil:'domcontentloaded'});
   await page.locator('#s47Guest').waitFor({state:'visible'});
   assert.equal(supportRequests,3);
   await page.goto(host+'/?pelakCategory=auto',{waitUntil:'domcontentloaded'});
   assert.equal(supportRequests,3);
   await page.evaluate(()=>document.getElementById('adminPanel').classList.remove('hidden'));
   await page.locator('#s47AdminBox').waitFor({state:'attached'});
   assert.equal(supportRequests,4);
   assert.deepEqual(errors,[]);
   // Standalone fixture uses the exact production loader/module and only in-memory
   // account, role, thread and message API stubs. No user or production writes.
   await page.goto(host+'/support-fixture',{waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#pelakSupportApp').count(),0);
   await page.evaluate(()=>fixture.show('pelakSupport'));
   await page.locator('#s47Workspace').waitFor({state:'visible'});
   await page.waitForFunction(()=>fixture.calls.some(c=>c[0]==='rpc'&&c[1]==='pelak_my_admin_role'));
   await page.locator('#s47Subject').fill('Fixture subject');
   await page.locator('#s47Body').fill('Fixture message');
   await page.locator('#s47NewForm button[type=submit]').click();
   await page.waitForFunction(()=>fixture.messages.length===1&&fixture.records.length===1);
   await page.waitForFunction(()=>document.getElementById('s47SendNote').textContent.includes('12345678'));
   assert.equal(await page.locator('#s47AdminBox').getAttribute('hidden'),'');
   await page.evaluate(()=>fixture.logout());
   await page.locator('#s47Guest').waitFor({state:'visible'});
   assert.equal(await page.locator('#s47MyList .s47-item').count(),0);
   // Role is provided before the lazy loader runs; module rechecks current
   // session + role server RPC, instead of relying on the missed event.
   await page.goto(host+'/support-fixture',{waitUntil:'domcontentloaded'});
   await page.evaluate(()=>{fixture.role('super_admin');fixture.show('adminPanel');});
   await page.locator('#s47AdminBox').waitFor({state:'visible'});
   assert.ok(await page.evaluate(()=>fixture.calls.some(c=>c[0]==='rpc'&&c[1]==='pelak_my_admin_role')));
   await page.evaluate(()=>fixture.logout());
   await page.locator('#s47AdminBox').waitFor({state:'hidden'});
   assert.equal(await page.locator('#s47AdminList .s47-item').count(),0);
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({label,homeLazy:true,retry:true,reopen:true,deepLink:true,adminBox:true,ordinaryUserSubmit:true,preexistingOwnerRole:true,logoutClearsUI:true,supportRequests,errors}));
   supportRequests=0;
   await context.close();
  }}finally{await browser.close()}
 }
 }finally{server.close()}
 return results;
}
run().catch(e=>{console.error(e);process.exit(1)});
