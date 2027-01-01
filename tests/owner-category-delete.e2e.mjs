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
assert.match(html,/cancel\.textContent='حذف آگهی'/);
assert.match(html,/pelakFetchOwnerCategoryMine\(owner,filter,catLook,limit\)/);
const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><html dir="rtl" lang="fa"><style>.hidden,[hidden]{display:none!important}.row{display:flex;flex-wrap:wrap;gap:6px}button{min-height:44px}#pelakOtherMine{padding:8px}.pelak-owner-other-card{padding:8px;border:1px solid #ccc;overflow-wrap:anywhere}</style><header class="nav pelak-premium-header"></header><main id="home"><button id="account">پلاک من</button><button id="myListings">آگهی‌های من</button><section id="cars"></section>${mine}</main><div id="editingId"></div><script type="module">
import {attachPelakCategoryHome} from '/staging/category-listings/pelak-category-live-host.mjs';
const A='00000000-0000-4000-8000-000000000101',B='00000000-0000-4000-8000-000000000102';
const ids=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
let actor=A,fail=false,delay=0,filter='all',calls=[],listeners=new Set(),changes=0,queries=0;
const categories=['motor','property','services','parts','jobs','lost_items','lost_documents','roommates','car_wanted','newspaper','other','stay','services','property','jobs'];
const rows=categories.map((category,i)=>({id:ids(i+1),owner_id:A,category,title:'آگهی '+i,city:'رشت',status:i===11?'draft':i===12?'returned':i===13?'sold':i===14?'pending':'approved',created_at:new Date(2026,1,i+1).toISOString()}));rows.push({id:ids(90),owner_id:B,category:'services',title:'خصوصی حساب دوم',status:'approved',city:'رشت',created_at:new Date().toISOString()});
const car={id:ids(100),user_id:A,title:'پژو آزمایشی',listing_status:'published'};
let user={id:actor},myRows=[car];const $=id=>document.getElementById(id);const errText=e=>String(e?.message||e);function msg(){}function clearForm(){}
window.addEventListener('pelak:listing-withdrawn',()=>changes++);
const db={auth:{getUser:async()=>({data:{user:actor?{id:actor}:null}}),onAuthStateChange:f=>(listeners.add(f),{data:{subscription:{unsubscribe:()=>listeners.delete(f)}}})},
 from(table){let scope=[],lo=0,hi=Infinity,single=false;const q={select:()=>q,eq:(key,v)=>(scope.push([key,v]),q),order:()=>q,range:(a,b)=>(lo=a,hi=b,q),limit:()=>q,maybeSingle:()=>{single=true;return q;},then:async yes=>{if(table!=='pelak_category_listing_drafts')return yes({data:[]});queries++;if(delay)await new Promise(r=>setTimeout(r,delay));const matching=rows.filter(r=>scope.every(([k,v])=>r[k]===v));return yes({data:single?matching[0]??null:matching.slice(lo,hi+1).map(r=>({...r}))});}};return q;},
 rpc:async(name,p)=>{if(name==='pelak_cancel_my_listing'){calls.push([name,p.p_listing_id]);if(car.user_id!==actor||car.listing_status!=='published')return {data:false};car.listing_status='archived';return {data:true};}
  if(name==='pelak_category_withdraw'){calls.push([name,p.p_id]);const row=rows.find(r=>r.id===p.p_id&&r.owner_id===actor&&r.status==='approved');if(!row||fail)return {error:{message:'denied'}};row.status='returned';return {data:null,error:null};}return {data:[]};},
 storage:{from:()=>({})}};
 function drawCar(){const g=$('myGrid');g.replaceChildren();if(car.user_id===actor){const a=document.createElement('article');a.textContent=car.title;if(car.listing_status==='published'){const b=document.createElement('button');b.textContent='حذف آگهی';b.onclick=()=>pelakCancelMyListing(car.id);a.append(b);}g.append(a);}}
 async function loadMine(){drawCar();await window.pelakRefreshOwnerCategoryMine?.(actor,filter);}
 async function loadPublic(){}
 ${carCancel}
 window.pelakReloadMyListings=()=>loadMine();
 window.pelakNavigate=()=>true;
 attachPelakCategoryHome({db,capabilities:{public:['services','motor','property','other'],owner:true,media:true}});
 $('myListings').onclick=()=>{$('pelakMineSection').classList.remove('hidden');loadMine();};
 window.setFilter=f=>{filter=f;return loadMine();};
 window.changeActor=next=>{actor=next;user=next?{id:next}:null;for(const listener of listeners)listener(next?'SIGNED_IN':'SIGNED_OUT',next?{user}:null);return loadMine();};
 window.fixture={rows,car,A,B,calls,get changes(){return changes},get queries(){return queries},setFail:x=>fail=x,setDelay:x=>delay=x,tryWithdraw:id=>db.rpc('pelak_category_withdraw',{p_id:id})};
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
  const other=p.locator('#pelakOtherMine');await other.locator('article').first().waitFor();
  assert.equal(await other.locator('article').count(),12);
  assert.equal(await other.getByText('خصوصی حساب دوم').count(),0);
  assert.equal(await p.locator('#myGrid').getByText('پژو آزمایشی',{exact:false}).count(),1);
  assert.equal(await p.locator('#pelakJumpOtherMine').isVisible(),true);
  assert.equal(await p.locator('#pelakMineSection').getByRole('button',{name:'کسب‌وکارهای من',exact:true}).count(),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await other.getByRole('button',{name:'آگهی‌های بیشتر',exact:true}).click();await other.getByText('آگهی 13',{exact:true}).waitFor();assert.equal(await other.locator('article').count(),3);
  await other.getByRole('button',{name:'آگهی‌های قبلی',exact:true}).click();await other.getByText('آگهی 0',{exact:true}).waitFor();
  p.once('dialog',d=>d.dismiss());await other.getByRole('button',{name:'حذف آگهی آگهی 0',exact:true}).click();assert.equal(await p.evaluate(()=>fixture.calls.length),0);
  await p.evaluate(()=>fixture.setFail(true));p.once('dialog',d=>d.accept());await other.getByRole('button',{name:'حذف آگهی آگهی 0',exact:true}).click();await other.getByText('حذف آگهی انجام نشد؛ اتصال اینترنت را بررسی و دوباره تلاش کن.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixture.rows[0].status),'approved');
  await p.evaluate(()=>fixture.setFail(false));p.once('dialog',d=>d.accept());await other.getByRole('button',{name:'حذف آگهی آگهی 0',exact:true}).click();await other.getByText('آگهی از نمایش عمومی حذف شد.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fixture.rows[0].status),'returned');assert.equal(await p.evaluate(()=>fixture.changes),1);
  assert.equal(await other.getByRole('button',{name:'حذف آگهی آگهی 0',exact:true}).count(),0);
  await p.evaluate(()=>setFilter('published'));await other.getByText('آگهی 1',{exact:true}).waitFor();assert.equal(await other.getByText('آگهی 0',{exact:true}).count(),0);
  await p.evaluate(()=>setFilter('all'));await other.getByText('آگهی 0',{exact:true}).waitFor();
  p.once('dialog',d=>d.accept());await p.locator('#myGrid').getByRole('button',{name:'حذف آگهی',exact:true}).click();await p.locator('#pelakMineActionStatus').getByText('آگهی از نمایش عمومی حذف شد؛ سابقه محفوظ است.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>fixture.car.listing_status),'archived');assert.equal(await p.evaluate(()=>fixture.changes),2);
  if(width===390){for(let i=1;i<=10;i++){p.once('dialog',d=>d.accept());await other.getByRole('button',{name:'حذف آگهی آگهی '+i,exact:true}).click();await other.getByText('آگهی از نمایش عمومی حذف شد.',{exact:true}).waitFor();assert.equal(await p.evaluate(i=>fixture.rows[i].status,i),'returned');}}
  // Change to another account during a slow read; no old owner rows may remain or reappear.
  await p.evaluate(()=>{fixture.setDelay(80);void setFilter('pending');void changeActor(fixture.B);});await p.evaluate(()=>setFilter('all'));await other.getByText('خصوصی حساب دوم',{exact:true}).waitFor();assert.equal(await other.locator('article').count(),1);
  const denied=await p.evaluate(async()=>{const old=fixture.rows[1];const before=old.status;const res=await fixture.tryWithdraw(old.id);return !!res.error&&old.status===before;});assert(denied);
  await p.evaluate(()=>changeActor(null));await other.waitFor({state:'hidden'});assert.equal(await other.locator('article').count(),0);
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log(`owner listing withdrawal: ${engine}, 320/390/1365 px, owner and account switch, confirmation, failure, pagination, status, car and categories passed`);
}finally{await browser.close();server.close();}
