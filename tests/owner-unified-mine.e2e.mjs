import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright');
const engine=process.env.PELAK_ENGINE||'chromium',browserType={chromium,firefox,webkit}[engine];
const html=await readFile('index.html','utf8');
const mine=html.split('\n').find(line=>line.startsWith('<section id="pelakMineSection"'));
assert(mine&&mine.includes('id="pelakOtherMine"'));
const carCancel=html.slice(html.indexOf('const pelakOwnerWithdrawPending=new Set();'),html.indexOf('async function pelakRenewMyListing'));
assert.match(html,/pelakUsesUnifiedMine=true/);
assert.match(html,/pelakFetchOwnerCategoryMine\(owner,filter,catLook,limit\)/);
const region=html.slice(html.indexOf('const PELAK_MINE_CATEGORIES='),html.indexOf('let pelakVehicleFormOwner='));
assert(region.includes('function loadMine()'));
const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><html dir="rtl" lang="fa"><style>.hidden,[hidden]{display:none!important}.row{display:flex;flex-wrap:wrap;gap:6px}button{min-height:44px;font:inherit}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px}.cards article{padding:8px;border:1px solid #ccc;overflow-wrap:anywhere}#pelakMineCategories{display:flex;flex-wrap:wrap;gap:6px}</style><header class="nav pelak-premium-header"></header><main id="home"><button id="myListings">آگهی‌های من</button><section id="cars"></section>${mine}</main><div id="editingId"></div><script type="module">
import {attachPelakCategoryHome} from '/staging/category-listings/pelak-category-live-host.mjs';
const A='00000000-0000-4000-8000-000000000101',B='00000000-0000-4000-8000-000000000102';
const ids=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
let actor=A,failCar=false,failCategory=false,delay=0,queries=0;const listeners=new Set();
const timestamp=i=>new Date(Date.UTC(2026,1,i)).toISOString();
const car=(i,user_id=A)=>({listing:{id:ids(i),user_id,title:'car '+i,listing_status:'published',created_at:timestamp(i)},category:'published'});
const catalog=(i,owner_id=A)=>({id:ids(i),owner_id,category:'services',title:'category '+i,city:'رشت',status:'approved',created_at:timestamp(i)});
const cars=[20,18,16,14,12,10,8,6,4,2].map(i=>car(i));cars.push(car(90,B));
const cats=[19,17,15,13,11,9,7,5,3,1].map(i=>catalog(i));cats.push(catalog(91,B));
let user={id:actor},myRows=[];const $=id=>document.getElementById(id);const errText=e=>String(e?.message||e);function msg(){}function clearForm(){}
const newest=(a,b)=>a.created_at>b.created_at?-1:a.created_at<b.created_at?1:a.id>b.id?-1:1;
const before=(row,t,id)=>!t||row.created_at<t||row.created_at===t&&row.id<id;
const db={auth:{getUser:async()=>({data:{user:actor?{id:actor}:null}}),onAuthStateChange:f=>(listeners.add(f),{data:{subscription:{unsubscribe:()=>listeners.delete(f)}}})},
 from(table){let scope=[],lo=0,hi=Infinity,single=false,after=null;const q={select:()=>q,eq:(key,v)=>(scope.push([key,v]),q),or:v=>{const quote=String(v).split('"');const parts=String(v).split(',id.lt.');if(quote.length<5||parts.length!==2)throw Error('wrong keyset');after={t:quote[1],id:parts[1].slice(0,-1)};return q;},order:()=>q,range:(a,b)=>(lo=a,hi=b,q),limit:()=>q,maybeSingle:()=>{single=true;return q;},then:async yes=>{if(table!=='pelak_category_listing_drafts')return yes({data:[]});queries++;if(delay)await new Promise(r=>setTimeout(r,delay));if(failCategory)return yes({error:{message:'unavailable'}});const matching=cats.filter(r=>scope.every(([k,v])=>r[k]===v)&&(!after||before(r,after.t,after.id))).sort(newest);return yes({data:single?matching[0]??null:matching.slice(lo,hi+1).map(r=>({...r}))});}};return q;},
 rpc:async(name,p)=>{if(name==='pelak_my_listing_management_page'){const uid=actor;if(delay)await new Promise(r=>setTimeout(r,delay));if(failCar)return {error:{message:'unavailable'}};return {data:cars.filter(x=>x.listing.user_id===uid&&(p.p_category==='all'||x.category===p.p_category)&&before(x.listing,p.p_before_at,p.p_before_id)).sort((a,b)=>newest(a.listing,b.listing)).slice(0,p.p_page_size+1)};}
 if(name==='pelak_cancel_my_listing'){const row=cars.find(x=>x.listing.id===p.p_listing_id&&x.listing.user_id===actor);if(!row)return {data:false};row.listing.listing_status='archived';row.category='archived';return {data:true};}
 if(name==='pelak_category_withdraw'){const row=cats.find(x=>x.id===p.p_id&&x.owner_id===actor&&x.status==='approved');if(!row)return {error:{message:'denied'}};row.status='returned';return {data:null,error:null};}return {data:[]};},storage:{from:()=>({})}};
function card(row){const a=document.createElement('article');a.dataset.listingId=row.id;const title=document.createElement('strong');title.textContent=row.title;a.append(title);if(row.listing_status==='published'){const b=document.createElement('button');b.textContent='حذف آگهی';b.onclick=()=>pelakCancelMyListing(row.id);a.append(b);}return a;}
async function loadMineLegacy(){throw Error('unexpected legacy');}async function loadPublic(){}function pelakLifeNotices(){}
${region}
${carCancel}
window.pelakNavigate=route=>{if(route==='mine')$('pelakMineSection').classList.remove('hidden');return true;};
attachPelakCategoryHome({db,capabilities:{public:['services','motor','property','other'],owner:true,media:true}});
$('myListings').onclick=()=>{$('pelakMineSection').classList.remove('hidden');void loadMine();};
$('myRefresh').onclick=()=>void loadMine();
window.changeActor=next=>{actor=next;user=next?{id:next}:null;pelakMinePageUseOwner(next);for(const listener of listeners)listener(next?'SIGNED_IN':'SIGNED_OUT',next?{user}:null);return loadMine();};
window.fixture={A,B,get queries(){return queries},setFail:(a,b)=>{failCar=a;failCategory=b;},setDelay:v=>delay=v,carState:i=>cars.find(x=>x.listing.id===ids(i)).category,categoryState:i=>cats.find(x=>x.id===ids(i)).status};
</script>`;
const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/'){res.setHeader('content-type','text/html;charset=utf-8');return res.end(fixture);}
 try{const file=path.resolve(process.cwd(),'.'+u.pathname);if(!file.startsWith(process.cwd()+'/'))throw Error();res.setHeader('content-type',file.endsWith('.mjs')||file.endsWith('.js')?'text/javascript':'application/json');return res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await browserType.launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
try{
 for(const width of [320,390,1365]){
  const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'}),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>window.fixture);
  assert.equal(await p.evaluate(()=>fixture.queries),0,'never fetch private category list before opening mine');
  await p.getByRole('button',{name:'آگهی‌های من',exact:true}).click();
  const grid=p.locator('#myGrid');const loadStatus=p.locator('#pelakMineLoadStatus');
  await grid.getByText('car 20',{exact:true}).waitFor();await grid.getByText('category 19',{exact:true}).waitFor();
  assert.equal(await grid.locator('article').count(),12);
  assert.equal(await grid.locator('[data-owner-category-listing]').getByRole('button',{name:'ویرایش آگهی',exact:true}).count(),6);
  const titleOrder=()=>grid.locator('article strong').allTextContents();
  assert.deepEqual(await titleOrder(),Array.from({length:12},(_,i)=>(i%2?'category ':'car ')+(20-i)));
  assert.equal(await p.locator('#pelakOtherMine').isVisible(),false);assert.equal(await p.locator('#pelakJumpOtherMine').isVisible(),false);assert.equal(await p.locator('.pelak-mine-heading').isVisible(),false);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await p.getByRole('button',{name:'بعدی ←',exact:true}).click();await grid.getByText('car 8',{exact:true}).waitFor();
  assert.deepEqual(await titleOrder(),Array.from({length:8},(_,i)=>(i%2?'category ':'car ')+(8-i)));
  await p.getByRole('button',{name:'→ قبلی',exact:true}).click();await grid.getByText('car 20',{exact:true}).waitFor();
  await p.evaluate(()=>fixture.setFail(true,false));await p.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await loadStatus.getByRole('button',{name:'تلاش دوباره',exact:true}).waitFor();assert.equal(await grid.locator('article').count(),10);assert.ok((await titleOrder()).every(x=>x.startsWith('category ')));
  assert.doesNotMatch(await loadStatus.innerText(),/نداری/);
  await p.evaluate(()=>fixture.setFail(false,true));await loadStatus.getByRole('button',{name:'تلاش دوباره',exact:true}).click();await grid.getByText('car 20',{exact:true}).waitFor();
  assert.equal(await grid.locator('article').count(),10);assert.ok((await titleOrder()).every(x=>x.startsWith('car ')));
  await p.evaluate(()=>fixture.setFail(false,false));await loadStatus.getByRole('button',{name:'تلاش دوباره',exact:true}).click();await grid.getByText('category 19',{exact:true}).waitFor();
  // Existing withdraw actions use the same common screen.
  p.once('dialog',d=>d.accept());await grid.getByRole('button',{name:'حذف آگهی category 19',exact:true}).click();
  await p.locator('#pelakMineActionStatus').getByText('آگهی از نمایش عمومی حذف شد.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fixture.categoryState(19)),'returned');
  await p.getByRole('button',{name:'نیازمند اصلاح',exact:true}).click();await grid.getByText('category 19',{exact:true}).waitFor();assert.equal(await grid.locator('article').count(),1);
  await p.getByRole('button',{name:'منتشرشده',exact:true}).click();await grid.getByText('car 20',{exact:true}).waitFor();assert.equal(await grid.getByText('category 19',{exact:true}).count(),0);
  p.once('dialog',d=>d.accept());await grid.locator('[data-listing-id]').first().getByRole('button',{name:'حذف آگهی',exact:true}).click();
  await p.locator('#pelakMineActionStatus').getByText('آگهی از نمایش عمومی حذف شد؛ سابقه محفوظ است.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fixture.carState(20)),'archived');
  await p.getByRole('button',{name:'بایگانی‌شده',exact:true}).click();await grid.getByText('car 20',{exact:true}).waitFor();
  await p.evaluate(()=>{fixture.setDelay(80);void changeActor(fixture.A);void changeActor(fixture.B);});await grid.getByText('category 91',{exact:true}).waitFor();assert.deepEqual(await titleOrder(),['category 91','car 90']);
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('Unified real My Ads entry '+engine+': responsive widths 320/390/1365; pagination, statuses, source failures/retry, withdrawals and account isolation passed');
}finally{await browser.close();server.close();}
