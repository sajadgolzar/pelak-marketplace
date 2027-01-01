import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
// Run from the repository root. Browser traffic is local-only; all records, accounts,
// storage files and role checks below are in-memory synthetic data, not Supabase.
const root=process.cwd();
const styles=[...(await readFile('index.html','utf8')).matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/g)].map(m=>m[0]).join('\n');
function fixture(){
 const A='00000000-0000-4000-8000-000000000101',B='00000000-0000-4000-8000-000000000102',M='00000000-0000-4000-8000-000000000103';
 let saved=JSON.parse(sessionStorage.getItem('mock_db')||'null');let actor=saved?.actor??null;let failure='',offline=false;let seq=saved?.seq??1;let calls=saved?.calls??[];let records=saved?.records??[];const objects=new Map(saved?.objects??[]);const subscribers=new Set(),reservations=saved?.reservations??[];const reservationMode=new URLSearchParams(location.search).has('reservation'),safetyMode=new URLSearchParams(location.search).has('safety');
 function saveMock(){sessionStorage.setItem('mock_db',JSON.stringify({actor,seq,calls,records,reservations,objects:[...objects]}));}
 let delayNextAuth=false,staleAuthRelease=null,phoneVerified=true,pendingPhone='';
 const clone=v=>JSON.parse(JSON.stringify(v));
 const err=(message='permission denied',code='42501')=>({data:null,error:{message,code}});
 const ok=data=>({data,error:null});
 const me=()=>actor&&({id:actor,...(phoneVerified?{phone:pendingPhone||'+989999999999',phone_confirmed_at:'2026-01-01'}:{email:'synthetic@example.invalid',email_confirmed_at:'2026-01-01'}),role:'authenticated',app_metadata:{},user_metadata:{}});
 function auth(as){actor=as;saveMock();for(const f of subscribers)f(as?'SIGNED_IN':'SIGNED_OUT',as?{user:me()}:null);}
 const wantedOnly=k=>k==='car_wanted';
 const optionalCats=['services','jobs','lost_items','lost_documents','roommates'];
 function violation(row){
  const k=row.category,kind=row.intent;
  let d;try{d=JSON.parse(row.details)}catch{return 'Invalid details'}
  if(!['services','car_wanted','motor','parts','property','newspaper','other','jobs','lost_items','lost_documents','roommates'].includes(k))return 'This category is not enabled for public listing';
  if(!row.share_verified_phone)return 'Contact consent is required';
  if(wantedOnly(k)&&kind!=='wanted')return 'Wrong intent';
  const photos=row.photo_paths??[];
  if((kind==='offer'&&!optionalCats.includes(k))||photos.length){
    if(photos.length<1||photos.length>8||new Set(photos).size!==photos.length||photos.some(p=>!objects.has(p)||!p.startsWith(row.id+'/')))return 'A valid photo is required';
  }
  if(k==='property'&&(!['آپارتمان','خانه و ویلا','زمین','مغازه و تجاری','اداری','سایر'].includes(d['نوع ملک'])||!(kind==='wanted'?['خرید','رهن و اجاره'].includes(d['نوع درخواست خرید یا اجاره']):['فروش','رهن و اجاره'].includes(d['نوع معامله']))))return 'PELAK_PROPERTY_FIELDS_REQUIRED';
  const len=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max;
  if(['newspaper','other'].includes(k)&&!len(d['متن آگهی'],10,1300))return 'A valid body is required';
  if(k==='jobs'&&(!len(d['نام کارفرما'],2,100)||!d['رستهٔ شغلی']||!['تمام‌وقت','پاره‌وقت','پروژه‌ای','کارآموزی'].includes(d['نوع همکاری'])||!['حضوری','دورکاری','ترکیبی'].includes(d['شیوهٔ کار'])||!len(d['شرح موقعیت'],10,1100)))return 'A valid job profile is required';
  if(k==='services'&&(!d['رستهٔ شغلی']||!len(d['شرح خدمات'],8,1100)))return 'Service details required';
  if(['lost_items','lost_documents','roommates'].includes(k)&&!len(d['توضیحات'],8,950))return 'Notice text is invalid';
  if(k==='lost_items'&&(!['گمشده','پیداشده'].includes(d['وضعیت'])||!len(d['نوع وسیله'],2,80)))return 'Item details required';
  if(k==='lost_documents'&&(photos.length!==0||!['مدرک هویتی','مدرک خودرو','مدرک تحصیلی','سایر مدارک'].includes(d['نوع مدرک'])||Object.keys(d).some(x=>!['نوع مدرک','محدودهٔ تقریبی','توضیحات'].includes(x))))return 'Do not attach photos or identifiers to document notices';
  if(k==='lost_documents'&&(/([0-9۰-۹٠-٩][\s:;,.‌-]*){5}/u.test(row.title+' '+row.details)||/[a-z0-9._%+-]+@[a-z0-9.-]+/i.test(row.title+' '+row.details)))return 'Document identification is not allowed';
  if(k==='roommates'&&(!['دنبال هم‌خانه‌ام','دنبال اتاق در خانهٔ مشترک هستم'].includes(d['نوع درخواست'])||!len(d['محلهٔ تقریبی'],2,80)))return 'Roommate details required';
  return '';
 }
 function query(table){
  let mode='read',payload=null,scope=[],limit=null,countOnly=false,pointProbe=false,single=false,from=0,to=Infinity,result;
  const isDraft=table==='pelak_category_listing_drafts';
  const isStore=table==='pelak_storefront_drafts';
  const isPublic=table==='pelak_category_public_listings';
  function rows(){return (isDraft||isStore)?records.filter(x=>x.table===table&&(actor===M||x.owner_id===actor)):isPublic?records.filter(x=>x.table==='pelak_category_listing_drafts'&&x.status==='approved'):[];}
  function active(){return rows().filter(x=>scope.every(([f,v,op])=>op==='eq'?(Array.isArray(x[f])&&typeof v==='string'&&v.startsWith('{')?'{'+x[f].join(',')+'}'===v:x[f]===v):op==='in'?v.includes(x[f]):op==='neq'?x[f]!==v:true));}
  function execute(){
    if(result)return result;
    if(pointProbe&&limit===0)return result=new URLSearchParams(location.search).has('point')?{data:[],error:null,status:204}:{data:null,error:{code:'42703'},status:400};
    if(offline&&(isDraft||isStore))return result=err('تلاش مجدد: اینترنت قطع است','FETCH');
    if(!isDraft&&!isStore){const r=active().slice(from,Math.min(to+1,limit===null?Infinity:from+limit));return result=countOnly?{data:null,count:r.length,error:null}:ok(single?(r[0]??null):clone(r));}
    if(!actor)return result=err();
    if(mode==='read'){const r=active().slice(from,Math.min(to+1,limit===null?Infinity:from+limit));return result=countOnly?{data:null,error:null,count:active().length}:ok(single?(r[0]?clone(r[0]):null):clone(r));}
    if(mode==='insert'){
      if(actor===M||payload.owner_id!==undefined||payload.status!==undefined||payload.id!==undefined||!payload.title&&!payload.name||!payload.city)return result=err('Invalid private draft','22023');
      let row={id:'00000000-0000-4000-8000-'+String(1000+seq++).padStart(12,'0'),table,owner_id:actor,status:'draft',created_at:new Date().toISOString(),photo_paths:[],share_verified_phone:false,...clone(payload)};
      records.push(row);calls.push({kind:'insert',id:row.id,category:row.category});saveMock();
      if(failure==='insert-ack'){failure='';return result=err('network response lost','FETCH');}
      return result=ok(clone(row));
    }
    const match=active().filter(x=>x.owner_id===actor&&['draft','returned'].includes(x.status));
    if(match.length!==1)return result=ok(null);
    const row=match[0];Object.assign(row,clone(payload));calls.push({kind:'update',id:row.id,fields:Object.keys(payload)});saveMock();
    return result=ok(clone(row));
  }
  const q={select:(cols,opt)=>{countOnly=opt?.head===true;pointProbe=cols==='public_latitude,public_longitude';return q;},insert:x=>{mode='insert';payload=x;return q;},update:x=>{mode='update';payload=x;return q;},eq:(f,v)=>{scope.push([f,v,'eq']);return q;},in:(f,v)=>{scope.push([f,v,'in']);return q;},neq:(f,v)=>{scope.push([f,v,'neq']);return q;},order:()=>q,limit:n=>{limit=n;return q;},range:(a,b)=>{from=a;to=b;return q;},ilike:()=>q,or:()=>q,gte:()=>q,lte:()=>q,not:()=>q,maybeSingle:()=>{single=true;return Promise.resolve(execute());},single:()=>{single=true;return Promise.resolve(execute());},then:(yes,no)=>Promise.resolve(execute()).then(yes,no)};
  return q;
 }
 const db={
  auth:{getUser:async()=>{const result={data:{user:me()},error:null};if(!delayNextAuth)return result;delayNextAuth=false;return new Promise(resolve=>{staleAuthRelease=()=>{staleAuthRelease=null;resolve(result);};});},updateUser:async({phone})=>{pendingPhone=phone;calls.push({kind:'sms-mock'});return ok({user:me()});},verifyOtp:async({phone,token,type})=>{calls.push({kind:'otp-mock'});if(token!=='123456'||phone!==pendingPhone||type!=='phone_change')return err('invalid mock code');phoneVerified=true;return ok({user:me()});},getSession:async()=>({data:{session:actor?{user:me(),access_token:'synthetic-not-a-token'}:null},error:null}),onAuthStateChange:f=>{subscribers.add(f);return{data:{subscription:{unsubscribe:()=>subscribers.delete(f)}}};}},
  storage:{from:bucket=>({
   upload:async(p,blob)=>{const x=records.find(r=>r.id===p.split('/')[0]&&r.owner_id===actor&&['draft','returned'].includes(r.status))||reservations.find(r=>r.id===p.split('/')[0]&&r.owner_id===actor&&!r.materialized&&r.category!=='lost_documents'&&r.state==='reserved');if(offline)return err('تلاش مجدد: اینترنت قطع است','FETCH');calls.push({kind:'upload_attempt',path:p});if(failure==='uploadhang')return new Promise(()=>{});if(failure==='upload403')return {error:{status:403,message:'mock denied'}};if(failure==='upload500'||failure==='upload500-once'){if(failure==='upload500-once')failure='';return {error:{status:500,message:'mock storage failure'}};}if(bucket!=='pelak-category-photos'||!x||!blob.size||blob.type!=='image/jpeg'||objects.has(p))return err();objects.set(p,{size:blob.size,owner_id:actor});calls.push({kind:'upload',path:p,id:x.id});saveMock();return ok({path:p});},
   createSignedUrl:async p=>{const x=records.find(r=>r.id===p.split('/')[0])||reservations.find(r=>r.id===p.split('/')[0]);if(!x||!objects.has(p)||!(x.owner_id===actor||actor===M||x.status==='approved'))return err();return ok({signedUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR00AAAAASUVORK5CYII='});},
   remove:async paths=>{for(const p of paths){const x=records.find(r=>r.id===p.split('/')[0])||reservations.find(r=>r.id===p.split('/')[0]&&!r.materialized);if(!x||x.owner_id!==actor||!(x.state==='reserved'||x.state==='canceled'||['draft','returned'].includes(x.status)))return err();objects.delete(p);}saveMock();return ok([]);},
   list:async prefix=>ok([...objects].filter(([p,v])=>p.startsWith(prefix+'/')&&v.owner_id===actor).map(([p,v])=>({name:p.split('/').pop(),metadata:{size:v.size}})))
  })},from:query,rpc:async(name,params={})=>{
   if(name==='pelak_property_market_ready_v1')return ok(true);
   if(name==='pelak_category_reservation_ready_v2')return ok(reservationMode&&!!actor);
   if(name==='pelak_category_reserve_draft_v2'){
    if(!reservationMode||!actor||offline)return err('تلاش مجدد: اینترنت قطع است','FETCH');
    let r=reservations.find(x=>x.owner_id===actor&&x.attempt_id===params.p_attempt_id);
    if(r&&r.category!==params.p_category)return err('PELAK_RESERVATION_INVALID','22023');
    if(!r){r={id:'00000000-0000-4000-8000-'+String(1000+seq++).padStart(12,'0'),owner_id:actor,category:params.p_category,attempt_id:params.p_attempt_id,state:'reserved',expires_at:new Date(Date.now()+3600e3).toISOString(),materialized:false};reservations.push(r);calls.push({kind:'reserve',id:r.id});saveMock();}
    return ok(clone(r));
   }
   if(name==='pelak_category_materialize_draft_v2'){
    if(!actor||offline)return err('تلاش مجدد: اینترنت قطع است','FETCH');
    const r=reservations.find(x=>x.id===params.p_reservation_id&&x.owner_id===actor&&x.category===params.p_category);
    if(!r||r.state==='canceled')return err('PELAK_RESERVATION_INVALID','22023');
    if(r.materialized)return ok(clone(records.find(x=>x.id===r.id)));
    const paths=params.p_photo_paths??[];
    if(paths.length>8||new Set(paths).size!==paths.length||paths.some(p=>!p.startsWith(r.id+'/')||!objects.has(p))||r.category==='lost_documents'&&paths.length)return err('PELAK_RESERVATION_PHOTO_INVALID','22023');
    if(!params.p_title||!params.p_city)return err('PELAK_DRAFT_FIELDS_REQUIRED','22023');
    let row={table:'pelak_category_listing_drafts',id:r.id,owner_id:actor,status:'draft',created_at:new Date().toISOString(),category:r.category,title:params.p_title,city:params.p_city,details:params.p_details,intent:params.p_intent,amount_toman:params.p_amount_toman,photo_paths:paths,share_verified_phone:params.p_share_verified_phone};
    records.push(row);r.materialized=true;r.state='materialized';calls.push({kind:'materialize',id:r.id});saveMock();
    if(failure==='insert-ack'){failure='';return err('network response lost','FETCH');}
    return ok(clone(row));
   }
   if(name==='pelak_category_reservation_cancel_v2'){
    const r=reservations.find(x=>x.id===params.p_reservation_id&&x.owner_id===actor&&!x.materialized);if(!r)return ok(false);r.state='canceled';saveMock();return ok(true);
   }
   // Optional resubmission flag is not assumed deployed: no fabricated availability.
   if(name==='pelak_category_safety_ready_v1')return ok(safetyMode);
   if(name==='pelak_search_storefronts_v1'||name==='pelak_search_public_v1'||name==='pelak_public_showroom_directory')return ok([]);
   if(name==='pelak_category_review_counts'){if(actor!==M)return err();return ok([...new Set(records.map(r=>r.category))].map(category=>({category,pending_count:records.filter(r=>r.category===category&&r.status==='pending').length}))); }
   const row=records.find(x=>x.id===params.p_id);
   if(name==='pelak_category_draft_submit'){
     if(offline||failure==='submit-before'){return err('تلاش مجدد: اینترنت قطع است','FETCH');}
     if(!row||row.owner_id!==actor||!['draft','returned'].includes(row.status))return err('Draft is unavailable','22023');
     const issue=violation(row);if(issue){calls.push({kind:'rejected',category:row.category,message:issue});return err(issue,'22023');}
     if(safetyMode&&row.status==='returned')row.resubmitted_after_return=true;row.status='pending';calls.push({kind:'submit',id:row.id});saveMock();
     if(failure==='submit-ack'){failure='';return err('network response lost','FETCH');}
     return ok(null);
   }
   if(name==='pelak_category_draft_return'){if(actor!==M||row?.status!=='pending')return err();row.status='returned';calls.push({kind:'return',id:row.id});saveMock();return ok(null);}
   if(name==='pelak_category_withdraw'){if(row?.owner_id!==actor||row?.status!=='approved')return err();row.status='returned';calls.push({kind:'withdraw',id:row.id});saveMock();return ok(null);}
   if(name==='pelak_category_approve'){if(actor!==M||row?.status!=='pending')return err();const issue=violation(row);if(issue)return err(issue,'22023');row.status='approved';return ok(null);}
   if(name==='pelak_storefront_review'||name==='pelak_storefront_draft_submit'){if(row?.owner_id!==actor)return err();row.status='pending';return ok(null);}
   return ok([]);
  }
 };
 window.qa={db,A,B,M,auth,delayNextAuth:()=>{delayNextAuth=true;},hasPausedAuth:()=>!!staleAuthRelease,releaseAuth:()=>staleAuthRelease?.(),setFailure:v=>failure=v,setOffline:v=>offline=v,setPhoneVerified:v=>phoneVerified=v,records:()=>clone(records),calls:()=>clone(calls),reset:()=>{records=[];calls=[];reservations.length=0;objects.clear();failure='';offline=false;phoneVerified=true;pendingPhone='';saveMock();}};
 window.pelakNavigate=(route)=>{window.qa.lastRoute=route;};window.pelakSetMenuOpen=()=>{};
 (async()=>{if(!await window.PelakCategories.activateHome(db))throw new Error('bundle not activated');window.ready=true;})().catch(e=>{window.qa.initError=e.message;});
}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/fixture'){
  res.setHeader('content-type','text/html; charset=utf-8');
  return res.end(`<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles}<link rel="stylesheet" href="/pelak-location.css"><body><header class="nav pelak-premium-header"></header><main id="home"><nav id="pelakVehicleSubtabs"></nav><nav id="pelakMenuItems"></nav><button id="pelakHomeFreeListing" data-pelak-view="sell">ثبت آگهی</button><section id="cars"></section><section id="pelakMineSection"><div id="pelakOtherMine"></div></section></main><main id="queue"></main><script src="/pelak-location.js"></script><script>const PELAK_ACCOUNT_PHONE_ENROLLMENT=${u.searchParams.has('phoneEnrollment')};</script><script src="/pelak-category-live.js"></script><script>(${fixture.toString()})();</script></body></html>`);
 }
 try{const p=path.resolve(root,'.'+u.pathname);if(!p.startsWith(root+'/'))throw Error();res.setHeader('content-type',u.pathname.endsWith('.mjs')||u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':'application/octet-stream');res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
const fail=[];
const cases=[
 {k:'property',intent:'offer',deal:'فروش',photo:true},
 {k:'property',intent:'offer',deal:'رهن و اجاره',photo:true},
 {k:'property',intent:'wanted',deal:'خرید'},
 {k:'property',intent:'wanted',deal:'رهن و اجاره'},
 {k:'motor',intent:'offer',photo:true},{k:'motor',intent:'wanted'},
 {k:'parts',intent:'offer',photo:true},{k:'parts',intent:'wanted'},
 {k:'services',intent:'offer'},{k:'services',intent:'wanted'},
 {k:'car_wanted',intent:'wanted'},
 {k:'newspaper',photo:true},{k:'jobs'},{k:'lost_items'},{k:'lost_documents'},{k:'roommates'}
];
const views={'property':'آگهی‌های املاک','motor':'آگهی‌های موتورسیکلت','parts':'آگهی‌های لوازم یدکی','services':'آگهی‌های خدمات'};
const paper={'newspaper':'ثبت آگهی روزنامه‌ای','jobs':'ثبت فرصت شغلی','lost_items':'ثبت گمشده یا پیداشده','lost_documents':'ثبت گمشده یا پیداشده','roommates':'ثبت آگهی هم‌خانه'};
async function load(p){await p.goto(origin+'/fixture?'+(process.env.QA_RESERVATION==='1'?'reservation=1&':'')+(process.env.QA_SAFETY==='1'?'safety=1&':'')+(process.env.QA_MAP==='1'?'point=1&':'')+(process.env.QA_CATEGORY_PHONE==='1'&&process.env.QA_PHONE_ENROLLMENT==='1'?'phoneEnrollment=1':''));await p.waitForFunction(()=>window.ready,{timeout:10000});}
const rowData=p=>p.evaluate(()=>window.qa.records());
const status=p=>p.locator('.pelak-ad-editor:visible .pelak-ad-editor__message').last();
async function open(p,c){
 if(c.k==='car_wanted')await p.getByRole('button',{name:'درخواست خرید خودرو',exact:true}).click();
 else if(Object.hasOwn(paper,c.k)){
  await p.locator('#pelakRealCategoryTabs button[data-category=newspaper]').click();
  const sub=c.k==='lost_documents'?'lost_items':c.k;
  await p.locator('button[data-newspaper-category='+sub+']').click();await p.getByRole('button',{name:paper[c.k],exact:true}).click();
  if(['lost_items','lost_documents'].includes(c.k))await p.getByLabel('نوع مورد گمشده یا پیداشده',{exact:true}).selectOption(c.k);
 }else{
  if(['services','parts'].includes(c.k)){
   await p.locator('#pelakRealCategoryTabs button[data-category=services]').click();
   await p.locator('#pelakRealCategoryHost [data-market-subgroup='+(c.marketGroup||c.k)+']').click();
   if(c.k==='parts')await p.getByRole('button',{name:views.parts,exact:true}).click();
  }else{
   if(c.k==='motor'){await p.locator('#pelakRealCategoryTabs button[data-category=auto]').click();await p.locator('[data-pelak-vehicle-type]').selectOption('motor');}else await p.locator('#pelakRealCategoryTabs button[data-category='+c.k+']').click();
   await p.getByRole('button',{name:views[c.k],exact:true}).click();
  }
  const intent=p.locator('#pelakRealCategoryHost button[data-intent='+c.intent+']');if(await intent.count())await intent.click();
 }
 if(!Object.hasOwn(paper,c.k))await p.getByRole('button',{name:'＋ ثبت آگهی'}).click();
 const f=p.getByRole('form',{name:'فرم ثبت آگهی'}).filter({visible:true});await f.waitFor({state:'visible',timeout:5000});await f.locator('input').first().waitFor({state:'attached'});await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));return f;
}
async function star(f){
 const missing=await f.locator('input[required],select[required],textarea[required]').evaluateAll(nodes=>nodes.filter(n=>!n.closest('label')?.querySelector('.pelak-required-star')).map(n=>n.getAttribute('aria-label')||n.outerHTML.slice(0,100)));
 assert.deepEqual(missing,[],'required marker');
 const colors=await f.locator('.pelak-required-star').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color));
 assert(colors.every(x=>x==='rgb(198, 40, 40)'),'required marker red: '+colors.join(','));
}
async function fillDetails(f,c){
 const section=f.locator('section.pelak-ad-editor__section:visible').first();
 const req=section.locator('input[required],select[required],textarea[required]');
 for(const n of await req.all()){
  const label=await n.getAttribute('aria-label');
  const tag=await n.evaluate(e=>e.tagName);
  if(label==='جست‌وجوی رستهٔ شغلی'){
   const wrapper=n.locator('xpath=ancestor::div[contains(@class,"pelak-store-trade-field")]');
   const canonical=wrapper.locator('select');
   assert.equal(await canonical.count(),1);assert.equal(await canonical.isVisible(),false);
   const options=await canonical.locator('option').evaluateAll(es=>es.map(e=>({value:e.value,label:e.label})).filter(o=>o.value));
   const choice=c.trade?options.find(v=>v.value===c.trade):c.marketGroup==='goods'?options.find(v=>v.value==='craftshop'):options.find(v=>/electric|plumb|repair/i.test(v.value))||options[0];
   assert(choice,'no valid trade option');
   await n.focus();assert.equal(await wrapper.locator('[data-trade-id]').count(),options.length);
   await n.fill('نام نامعتبر و بدون رسته');assert.equal(await canonical.inputValue(),'');assert.equal(await n.evaluate(e=>e.checkValidity()),false);
   assert(await wrapper.getByText('رسته‌ای پیدا نشد.',{exact:false}).isVisible());
   await n.fill(c.trade?choice.label:c.marketGroup==='goods'?'سیاه قلم':choice.label.slice(0,Math.min(5,choice.label.length)));
   const button=wrapper.locator('[data-trade-id="'+choice.value+'"]');if(await canonical.inputValue()!==choice.value){assert(await button.isVisible());await button.click();}
   assert.equal(await canonical.inputValue(),choice.value);assert.equal(await n.inputValue(),choice.label);assert(await n.evaluate(e=>e.checkValidity()));
   await n.fill(choice.label);assert.equal(await canonical.inputValue(),choice.value);assert.equal(await n.getAttribute('aria-expanded'),'false');
   assert.equal(await canonical.inputValue(),choice.value);assert(await n.evaluate(e=>e.checkValidity()));
  }else if(tag==='SELECT'){
   const vals=await n.locator('option').evaluateAll(es=>es.map(e=>({value:e.value,disabled:e.disabled})).filter(o=>o.value&&!o.disabled));
   const value=label==='نوع معامله'||label==='نوع درخواست خرید یا اجاره'?c.deal:label==='رستهٔ شغلی'?(vals.find(v=>/electric|plumb|repair/i.test(v.value))?.value||vals[0]?.value):vals[0]?.value;
   assert(value,'no valid option '+label);await n.selectOption(value);
  }else await n.fill(label==='نوع وسیله'?'کیف کوچک':label==='محلهٔ تقریبی'?'مرکز شهر':label==='نام کارفرما'?'شرکت آزمایشی':'متن معتبر برای آزمون محلی فرم آگهی');
 }
}
async function photoFile(p,f){
 if(process.env.QA_HEIC_FILE){await f.locator('input[type=file]').setInputFiles({name:'fixture.heic',mimeType:'image/heic',buffer:await readFile(process.env.QA_HEIC_FILE)});return;}
 const data=await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=48;canvas.height=48;canvas.getContext('2d').fillStyle='green';canvas.getContext('2d').fillRect(0,0,48,48);return canvas.toDataURL('image/png').split(',')[1]});
 await f.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
}
async function fillForm(p,f,c,{validation=true,wrongPhoto=false,title='آگهی آزمایشی محلی'}={}){
 await star(f);
 const file=f.locator('input[type=file]');
 assert.equal(await file.count(),c.k==='lost_documents'?0:1,c.k+' file control');
 if(c.photo&&!wrongPhoto){await photoFile(p,f);if(process.env.QA_RESERVATION==='1'){await p.waitForFunction(()=>window.qa.calls().some(c=>c.kind==='upload'));assert.equal((await rowData(p)).length,0,'photo upload before form filled must remain private reservation');}}
 const next=f.getByRole('button',{name:'مرحلهٔ بعد',exact:true});
 if(c.k!=='lost_documents')await next.click();
 const titleInput=f.locator('input[required]:visible').first();await titleInput.fill(title);
 if(validation){await next.click();await status(p).filter({hasText:'استان محل آگهی'}).waitFor({state:'visible',timeout:2000});}
 const province=f.getByLabel('استان محل آگهی *',{exact:true}),city=f.getByLabel('شهر محل آگهی *',{exact:true});
 assert(await city.isDisabled());await province.selectOption('گیلان');assert.equal(await city.isDisabled(),false);
 assert.equal(await city.locator('option[value="تهران"]').count(),0);
 if(validation){await next.click();await status(p).filter({hasText:'شهر محل آگهی'}).waitFor({state:'visible',timeout:2000});}
 await city.selectOption('رشت');
 if(validation){await province.selectOption('تهران');assert.equal(await city.inputValue(),'');await province.selectOption('گیلان');await city.selectOption('رشت');}
 if(process.env.QA_MAP==='1'){
  const map=f.getByRole('button',{name:'انتخاب موقعیت روی نقشه',exact:true});
  if(['lost_items','lost_documents','roommates'].includes(c.k))assert.equal(await map.count(),0,'sensitive notices cannot publish an exact point');
  else{await map.click();await f.locator('.leaflet-tile-loaded').first().waitFor({timeout:15000});const box=await f.locator('.pelak-street-map').boundingBox();await f.locator('.pelak-street-map').click({position:{x:box.width*.55,y:box.height*.55}});await f.getByRole('button',{name:'ثبت و نمایش موقعیت',exact:true}).click();await f.getByText('موقعیت انتخاب شد؛ پس از تأیید آگهی نمایش داده می‌شود.').waitFor();}
 }
 if(c.intent&&c.k!=='car_wanted'){const i=f.getByLabel('نوع آگهی',{exact:true});assert.equal(await i.inputValue(),c.intent);}
 await next.click();await star(f);await fillDetails(f,c);
 assert.equal(await f.getByRole('checkbox').count(),0);
 assert.equal(await f.locator('.pelak-ad-editor__primary:visible').count(),1,'one primary action on final edit step');
 const previewBtn=f.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true});await previewBtn.click();
 if(wrongPhoto){await status(p).filter({hasText:'دست‌کم یک عکس'}).waitFor({state:'visible',timeout:3000});return;}
 const preview=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});
 await preview.waitFor();
 assert.equal(await f.isVisible(),false,'editing controls must not remain in final preview');
 assert.equal(await preview.locator('.pelak-ad-editor__primary:visible').count(),1);
 assert.equal(await preview.locator('.pelak-contact-notice').count(),1,'one contact-consent notice');
 return preview;
}
async function submit(p,preview){await preview.getByRole('button',{name:'ارسال برای بررسی',exact:true}).click();}
async function close(p,c){
 const d=p.locator('dialog.pelak-real-category-dialog--register');if(await d.count())await d.getByRole('button',{name:'بستن',exact:true}).click();
 else await p.locator('#pelakRealCategoryTabs button[data-category=auto]').click();
}
async function account(p,c,row){
 await p.evaluate(()=>window.pelakRefreshOwnerCategoryMine(window.qa.A,'all',true));
 const item=p.locator('#pelakOtherMine article').filter({hasText:row.title});await item.getByRole('button',{name:'ویرایش آگهی',exact:true}).click();
 const d=p.locator('dialog.pelak-real-category-dialog');await d.locator('[data-owner-category-listing]').filter({hasText:row.title}).getByRole('button',{name:'ویرایش آگهی',exact:true}).waitFor();await p.waitForFunction(title=>[...document.querySelectorAll('dialog.pelak-real-category-dialog form input')].some(e=>e.value===title),row.title);
 return d.getByRole('form',{name:'فرم ثبت آگهی'}).filter({visible:true});
}
async function assertReturnedEditAndManager(p,c,row){
 const result=await p.evaluate(async ({id,k})=>{
  const {qa,PelakCategories}=window;
  qa.auth(qa.B);
  const own=await qa.db.from('pelak_category_listing_drafts').select('id').eq('id',id).maybeSingle();
  const denial=await qa.db.rpc('pelak_category_draft_return',{p_id:id});
  qa.auth(qa.M);
  const count=await PelakCategories.adminQueue.categoryReviewCount(qa.db,{status:'pending',category:k});
  const rows=await PelakCategories.adminQueue.categoryReviewRows(qa.db,{status:'pending',category:k,offset:0,limit:30});
  const adminCard=PelakCategories.adminQueue.categoryReviewCard(document,qa.db,rows.find(r=>r.id===id),{active:()=>true,refresh:async()=>{},notice:()=>{}});
  document.querySelector('#queue').append(adminCard);return {own:own.data,denied:!!denial.error,count,row:rows.find(r=>r.id===id)};
 },{id:row.id,k:c.k});
 assert.equal(result.own,null);assert(result.denied);assert(result.count>=1);assert(result.row);
 await p.locator('#queue').getByRole('button',{name:'برگرداندن برای اصلاح',exact:true}).click();
 await p.waitForFunction(id=>window.qa.records().find(x=>x.id===id)?.status==='returned',row.id);
 await p.evaluate(()=>{window.qa.auth(window.qa.A);document.querySelector('#queue').replaceChildren();});
 const form=await account(p,c,row);await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));
 const next=form.getByRole('button',{name:'مرحلهٔ بعد',exact:true});
 if(c.k!=='lost_documents')await next.click();
 const input=form.locator('input[required]:visible').first();assert.equal(await input.inputValue(),row.title);await input.fill(row.title+' اصلاح');
 await next.click();
 if(['services','jobs'].includes(c.k)){
  const trade=form.getByLabel('جست‌وجوی رستهٔ شغلی',{exact:true}),canonical=form.locator('.pelak-store-trade-field select');
  const expected=JSON.parse(row.details)['رستهٔ شغلی'];
  assert.equal(await canonical.inputValue(),expected,'restored canonical trade');
  assert.equal(await trade.inputValue(),await canonical.locator('option:checked').textContent(),'restored visible trade label');
 }
 const previewBtn=form.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true});await previewBtn.click();
 const preview=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});await submit(p,preview);await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible',timeout:5000});
 const result2=await rowData(p);if(c.k==='lost_documents'){const details=JSON.parse(result2.find(r=>r.id===row.id).details);assert(!Object.hasOwn(details,'وضعیت'));if(process.env.QA_RESERVATION==='1')assert.match(details['توضیحات'],/^وضعیت: (گمشده|پیداشده)\n/);}assert.equal(result2.filter(r=>r.id===row.id).length,1);assert.equal(result2.find(r=>r.id===row.id).status,'pending');if(process.env.QA_MAP==='1'&&!['lost_items','lost_documents','roommates'].includes(c.k)){assert.equal(result2.find(r=>r.id===row.id).public_latitude,row.public_latitude);assert.equal(result2.find(r=>r.id===row.id).public_longitude,row.public_longitude);}
 await p.evaluate(async ({id,k})=>{const {qa,PelakCategories}=window;qa.auth(qa.M);const rows=await PelakCategories.adminQueue.categoryReviewRows(qa.db,{status:'pending',category:k,offset:0,limit:30});const row=rows.find(r=>r.id===id);if(!row)throw Error('Resubmission absent from queue');const card=PelakCategories.adminQueue.categoryReviewCard(document,qa.db,row,{active:()=>true,refresh:async()=>{},notice:()=>{}});document.querySelector('#queue').replaceChildren(card);},{id:row.id,k:c.k});
 if(process.env.QA_SAFETY==='1')assert(await p.locator('#queue').getByText('ویرایش‌شده',{exact:true}).isVisible());
 // Authenticated normal owner must be able to open the next form; test-only manager view is discarded.
 await p.evaluate(()=>{window.qa.auth(window.qa.A);document.querySelector('#queue').replaceChildren();});

 await p.locator('dialog.pelak-real-category-dialog').getByRole('button',{name:'بستن',exact:true}).click();
}
async function runCase(p,c,width){
 const label=(c.marketGroup||c.k)+' '+(c.intent??'offer')+' '+(c.deal??'');
 try{
  await p.evaluate(()=>{window.qa.reset();window.qa.auth(window.qa.A);});
  const form=await open(p,c);
  let preview=await fillForm(p,form,c,{validation:true});
  if(c.photo){const img=preview.locator('img:not([hidden])').first();await img.waitFor({state:'visible',timeout:15000});assert(await img.evaluate(e=>e.complete&&e.naturalWidth>0),'preview must decode a real image');}
  assert(await preview.getByText('با ارسال آگهی برای بررسی',{exact:false}).isVisible());
  await p.evaluate(()=>window.qa.setFailure('submit-before'));await submit(p,preview);
  await status(p).filter({hasText:/ناموفق|انجام نشد|دریافت یا ذخیره|اینترنت|تلاش/}).waitFor({state:'visible',timeout:5000});
  assert.equal((await rowData(p)).length,1);assert.equal((await rowData(p))[0].status,'draft');
  assert(await preview.isVisible());
  await p.evaluate(()=>window.qa.setFailure(''));const send=preview.getByRole('button',{name:'ارسال برای بررسی',exact:true});
  // Double dispatch during first click: submission lock must prevent duplicate.
  await send.evaluate(b=>{b.click();b.click();});
  await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible',timeout:5000});
  const resultPage=p.getByRole('region',{name:'نتیجهٔ ثبت آگهی'}).filter({visible:true});assert(await resultPage.isVisible());assert.equal(await form.isVisible(),false);assert.equal(await preview.isVisible(),false);assert.equal(await resultPage.locator('.pelak-ad-editor__primary:visible').count(),1);
  const records=await rowData(p);assert.equal(records.length,1);const row=records[0];assert.equal(row.category,c.k);assert.equal(row.intent,c.intent??'offer');assert.equal(row.status,'pending');assert.equal(row.share_verified_phone,true);assert.equal(row.photo_paths.length,c.photo?1:0);if(process.env.QA_MAP==='1'&&!['lost_items','lost_documents','roommates'].includes(c.k)){assert.equal(typeof row.public_latitude,'number');assert.equal(typeof row.public_longitude,'number');}
  assert.equal((await p.evaluate(()=>window.qa.calls())).filter(x=>x.kind==='submit').length,1);
  await close(p,c);await assertReturnedEditAndManager(p,c,row);
  if(process.env.QA_OWNER_APPROVED==='1'){
   const edited=(await rowData(p))[0];await p.evaluate(async id=>{qa.auth(qa.M);const {error}=await qa.db.rpc('pelak_category_approve',{p_id:id});if(error)throw Error(error.message);qa.auth(qa.A);await window.pelakRefreshOwnerCategoryMine(qa.A,'all',true);},edited.id);
   const item=p.locator('#pelakOtherMine article').filter({hasText:edited.title});const action=item.getByRole('button',{name:'ویرایش آگهی',exact:true});await action.waitFor();
   p.once('dialog',d=>d.dismiss());await action.click();const d=p.locator('dialog.pelak-real-category-dialog');await d.locator('[data-owner-category-listing]').filter({hasText:edited.title}).getByRole('button',{name:'ویرایش آگهی',exact:true}).waitFor();await p.waitForTimeout(100);
   assert.equal((await rowData(p))[0].status,'approved');assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>c.kind==='withdraw').length,0);await d.getByRole('button',{name:'بستن',exact:true}).click();
   await p.evaluate(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');await createLocalDraftRecovery({owner:qa.A,kind:'category:services'}).save({title:'پیش‌نویس دیگری محفوظ است',step:0,intent:'offer',details:{},photos:[],queued:[]});});
   await action.click();await d.getByText('پیش‌نویس دیگری در این دسته باز است؛ ابتدا آن را تکمیل کن. اطلاعات و عکس‌ها محفوظ‌اند.',{exact:true}).waitFor();assert.equal((await rowData(p))[0].status,'approved');await p.waitForFunction(()=>[...document.querySelectorAll('dialog.pelak-real-category-dialog form input')].some(e=>e.value==='پیش‌نویس دیگری محفوظ است'));await d.getByRole('button',{name:'بستن',exact:true}).click();
   await p.evaluate(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');await createLocalDraftRecovery({owner:qa.A,kind:'category:services'}).clear();});
   p.once('dialog',dialog=>dialog.accept());await action.click();await p.waitForFunction(title=>[...document.querySelectorAll('dialog.pelak-real-category-dialog form input')].some(e=>e.value===title),edited.title);
   const updated=(await rowData(p))[0];assert.equal(updated.status,'returned');assert.deepEqual(updated.photo_paths,edited.photo_paths);assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>c.kind==='withdraw').length,1);await d.getByRole('button',{name:'بستن',exact:true}).click();
   console.log('PASS',width,'approved edit confirmation/cancel, previous photo paths retained, returned only after confirmation');
  }
  console.log('PASS',width,label);
 }catch(e){const data=await p.evaluate(()=>({records:window.qa.records(),calls:window.qa.calls(),visible:[...document.querySelectorAll('.pelak-ad-editor__message')].filter(n=>n.offsetParent).map(n=>n.textContent)})).catch(()=>null);fail.push({width,label,error:String(e),data});console.log('FAIL',width,label,String(e).slice(0,250),JSON.stringify(data?.calls?.slice(-4)));await load(p);}
}

async function networkCases(p,width){
 const c=cases.find(x=>x.k==='property'&&x.intent==='wanted'&&x.deal==='خرید');
 await p.evaluate(()=>{window.qa.reset();window.qa.auth(window.qa.A);});
 // Complete and persist form in IndexedDB, simulate reload before first network save.
 let form=await open(p,c);let preview=await fillForm(p,form,c,{validation:false,title:'بازیابی آزمون محلی'});
 await p.waitForTimeout(300);
 await load(p);form=await open(p,c);
 // Restored current step may be one of 1..3; navigate backward to identity fields.
 let guard=0;
 while(!await form.getByLabel('استان محل آگهی *',{exact:true}).isVisible() && guard++<5){
  const prev=form.getByRole('button',{name:'مرحلهٔ قبل',exact:true});const next=form.getByRole('button',{name:'مرحلهٔ بعد',exact:true});
  if(await prev.isVisible())await prev.click();else await next.click();
 }
 assert.equal(await form.locator('input[required]:visible').first().inputValue(),'بازیابی آزمون محلی');
 assert.equal(await form.getByLabel('استان محل آگهی *',{exact:true}).inputValue(),'گیلان');
 assert.equal(await form.getByLabel('شهر محل آگهی *',{exact:true}).inputValue(),'رشت');
 await form.getByRole('button',{name:'مرحلهٔ بعد',exact:true}).click();
 assert.equal(await form.getByLabel('نوع درخواست خرید یا اجاره',{exact:true}).inputValue(),'خرید');
 await form.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true}).click();
 preview=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});
 await p.evaluate(()=>window.qa.setFailure('insert-ack'));await submit(p,preview);
 if(process.env.QA_RESERVATION==='1'){await p.waitForFunction(()=>window.qa.records().length===1);await p.waitForTimeout(300);if(await preview.isVisible())await submit(p,preview);}
 await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible',timeout:5000});
 assert.equal((await rowData(p)).length,1);assert.equal((await rowData(p))[0].status,'pending');
 await close(p,c);
 console.log('PASS',width,'reload retention + lost insert acknowledgment');
 await p.evaluate(()=>window.qa.reset());
 form=await open(p,c);preview=await fillForm(p,form,c,{validation:false,title:'تاخیر رسید ارسال'});
 await p.evaluate(()=>window.qa.setFailure('submit-ack'));await submit(p,preview);
 await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible',timeout:5000});
 assert.equal((await rowData(p)).length,1);assert.equal((await rowData(p))[0].status,'pending');assert.equal((await p.evaluate(()=>window.qa.calls())).filter(c=>c.kind==='submit').length,1);
 await close(p,c);console.log('PASS',width,'lost submit acknowledgment');
}


async function edgeCases(p,width){
 const c=cases.find(x=>x.k==='property'&&x.intent==='offer'&&x.deal==='فروش');
 await p.evaluate(()=>{window.qa.reset();window.qa.auth(window.qa.A);});
 let f=await open(p,c);
 // A required photo absent must produce visible copy, not create a draft / public row.
 await fillForm(p,f,c,{validation:false,wrongPhoto:true,title:'تست عکس اجباری'});
 assert.equal((await rowData(p)).length,0);
 await photoFile(p,f);
 await p.waitForFunction(()=>window.qa.calls().some(x=>x.kind==='upload'));
 assert.equal((await rowData(p)).length,0);
 await p.waitForTimeout(300);
 // Reload while a photo is uploaded only to the owner's reservation, before materialization.
 await load(p);f=await open(p,c);
 assert.equal(await f.getByText('بارگذاری شد',{exact:true}).isVisible()||await f.locator('img').count()>0,true,'photo recovery');
 await f.getByRole('button',{name:'مرحلهٔ بعد',exact:true}).click();
 assert.equal(await f.locator('input[required]:visible').first().inputValue(),'تست عکس اجباری');
 await f.getByRole('button',{name:'مرحلهٔ بعد',exact:true}).click();
 await f.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true}).click();
 let pr=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});
 await p.evaluate(()=>{window.qa.setOffline(true);Object.defineProperty(navigator,'onLine',{configurable:true,value:false});});
 await submit(p,pr);
 await status(p).filter({hasText:/اتصال اینترنت قطع/}).waitFor({state:'visible',timeout:5000});
 assert.equal((await rowData(p)).length,0);
 await p.evaluate(()=>{window.qa.setOffline(false);Object.defineProperty(navigator,'onLine',{configurable:true,value:true});dispatchEvent(new Event('online'));});
 await submit(p,pr);
 await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible',timeout:5000});
 const [row]=await rowData(p);assert.equal(row.photo_paths.length,1);assert.equal(row.status,'pending');
 assert.equal((await p.evaluate(()=>window.qa.calls())).filter(c=>c.kind==='upload').length,1);
 await close(p,c);console.log('PASS',width,'photo-required feedback, private photo reload, offline retry without duplicate upload');
}


async function explicitDraftCase(p,width){
 const c=cases.find(x=>x.k==='property'&&x.intent==='wanted'&&x.deal==='خرید');
 await p.evaluate(()=>{window.qa.reset();window.qa.auth(window.qa.A);});
 const f=await open(p,c),preview=await fillForm(p,f,c,{validation:false,title:'ذخیرهٔ آگاهانهٔ پیش‌نویس'});
 await preview.getByRole('button',{name:'برگشت به ویرایش',exact:true}).click();
 await f.getByText('گزینه‌های پیش‌نویس',{exact:true}).click();
 await f.getByRole('button',{name:'ذخیرهٔ پیش‌نویس',exact:true}).click();
 await status(p).filter({hasText:'پیش‌نویس ذخیره شد.'}).waitFor({state:'visible',timeout:5000});
 const [draft]=await rowData(p);assert.equal(draft.status,'draft');assert.equal(draft.share_verified_phone,false,'saving a draft is not contact consent');assert.equal((await rowData(p)).length,1);
 await f.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true}).click();await submit(p,preview);
 await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible',timeout:5000});
 const [sent]=await rowData(p);assert.equal(sent.id,draft.id);assert.equal(sent.status,'pending');assert.equal(sent.share_verified_phone,true);assert.equal((await rowData(p)).length,1);
 const result=p.getByRole('region',{name:'نتیجهٔ ثبت آگهی'}).filter({visible:true});await result.getByRole('button',{name:'ثبت آگهی جدید',exact:true}).click();await f.waitFor({state:'visible'});
 assert.equal(await f.getByLabel('عنوان آگهی',{exact:true}).inputValue(),'');assert.equal((await rowData(p)).length,1,'intentional new form preserves submitted ad');
 await close(p,c);console.log('PASS',width,'explicit draft still available, consent at submit only, dedicated success and deliberate new form');
}
async function previewRaceCase(p,width){
 const c={k:'services',intent:'offer',marketGroup:'goods',trade:'handicrafts',photo:false};
 await p.evaluate(()=>{window.qa.reset();window.qa.auth(window.qa.A);});
 const f=await open(p,c);
 // Hold JPEG preparation while moving through the real category route. Original
 // files are never displayed as unconverted preview URLs, even on a fast tap.
 const png=await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=48;canvas.height=48;canvas.getContext('2d').fillStyle='green';canvas.getContext('2d').fillRect(0,0,48,48);const bytes=canvas.toDataURL('image/png').split(',')[1];
  const native=HTMLCanvasElement.prototype.toBlob;window.qaRestorePhotoEncoding=()=>{HTMLCanvasElement.prototype.toBlob=native;};window.qaPhotoWaiters=[];window.qaReleasePhoto=false;
  HTMLCanvasElement.prototype.toBlob=function(cb,type,...rest){const canvas=this;if(type==='image/jpeg'&&!window.qaReleasePhoto){window.qaPhotoWaiters.push(()=>native.call(canvas,cb,type,...rest));return;}return native.call(canvas,cb,type,...rest);};return bytes;
 });
 await f.locator('input[type=file]').setInputFiles(Array.from({length:5},(_,i)=>({name:'fixture-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})));
 await p.waitForFunction(()=>window.qaPhotoWaiters.length>0);
 const preview=await fillForm(p,f,c,{validation:false,title:'پاپوش دست‌بافت آزمایشی'});
 assert.equal(await preview.locator('.pelak-ad-editor__preview-tile').count(),5);
 assert.equal(await preview.locator('img').count(),0,'no original/unprepared blob images');
 assert(await preview.getByText('در حال آماده‌سازی عکس…',{exact:true}).count()>0);
 assert(await preview.getByText(/رستهٔ شغلی: تولید و فروش صنایع دستی/).isVisible());
 assert.equal(await preview.getByText(/handicrafts/).count(),0);
 await p.evaluate(()=>{qa.setOffline(true);window.qaReleasePhoto=true;for(const done of window.qaPhotoWaiters.splice(0))done();});
 await p.waitForFunction(()=>{const photos=[...document.querySelectorAll('.pelak-ad-editor__preview:not([hidden]) .pelak-ad-editor__preview-tile img:not([hidden])')];return photos.length===5&&photos.every(img=>img.complete&&img.naturalWidth>0&&img.src.startsWith('blob:'));},null,{timeout:15000});
 await p.waitForFunction(()=>document.querySelectorAll('.pelak-ad-editor__preview:not([hidden]) figcaption[data-state=failed]').length===5);
 const before=await preview.locator('img').evaluateAll(imgs=>imgs.map(img=>img.src));
 await submit(p,preview);await status(p).filter({hasText:/بارگذاری همهٔ عکس‌ها کامل نشد|دریافت یا ذخیره انجام نشد|ارتباط با سرویس ذخیرهٔ عکس کامل نشد/}).waitFor({state:'visible',timeout:10000});
 assert.equal((await rowData(p)).length,0);
 assert.deepEqual(await preview.locator('img').evaluateAll(imgs=>imgs.map(img=>img.src)),before,'failed upload preserves all decoded previews');
 await p.evaluate(()=>{window.qa.setOffline(false);window.qaRestorePhotoEncoding();});
 await preview.getByRole('button',{name:'تلاش دوباره برای عکس‌ها',exact:true}).click();
 await p.waitForFunction(()=>document.querySelectorAll('.pelak-ad-editor__preview:not([hidden]) figcaption[data-state=uploaded]').length===5);
 await submit(p,preview);await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible',timeout:10000});
 const [row]=await rowData(p);assert.equal((await rowData(p)).length,1);assert.equal(row.photo_paths.length,5);assert.equal(new Set(row.photo_paths).size,5);assert.equal(row.status,'pending');assert.equal(JSON.parse(row.details)['رستهٔ شغلی'],'handicrafts');assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>c.kind==='upload').length,5);
 const done=p.getByRole('region',{name:'نتیجهٔ ثبت آگهی'}).filter({visible:true});await done.getByRole('button',{name:'مشاهدهٔ آگهی‌های من',exact:true}).click();await p.waitForFunction(()=>qa.lastRoute==='mine');
 console.log('PASS',width,'five real previews while JPEG encoding blocked; offline failure preserves them; successful retry and mine route');
}
async function invalidDetailsCases(p,width){
 for(const [k,label,invalid] of [['newspaper','متن آگهی','متن کوتاه'],['jobs','نام کارفرما','ا'],['jobs','شرح موقعیت','متن کوتاه'],['lost_items','نوع وسیله','ا'],['roommates','محلهٔ تقریبی','ا'],['lost_documents','توضیحات','شماره مدرک ۱۲۳۴۵۶۷۸۹']]){
  const c=cases.find(x=>x.k===k);await p.evaluate(()=>{window.qa.reset();window.qa.auth(window.qa.A);});
  const f=await open(p,c);await fillForm(p,f,c,{validation:false,title:'اعتبارسنجی محلی'});
  const preview=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});
  await preview.getByRole('button',{name:'برگشت به ویرایش',exact:true}).click();
  const field=f.getByLabel(label,{exact:true});await field.fill(invalid);await f.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true}).click();
  if(k==='lost_documents'){await status(p).filter({hasText:'شمارهٔ شناسایی'}).waitFor({state:'visible',timeout:3000});}
  else {await status(p).filter({hasText:label}).waitFor({state:'visible',timeout:3000});assert(await field.isVisible());}
  assert.equal((await rowData(p)).length,0);
  // Remove test-only local recovery state before next isolated case.
  await close(p,c);await p.evaluate(async()=>{await new Promise((resolve,reject)=>{const r=indexedDB.open('pelak-private-draft-recovery-v1',1);r.onsuccess=()=>{const d=r.result,t=d.transaction('drafts','readwrite');t.objectStore('drafts').clear();t.oncomplete=()=>{d.close();resolve();};t.onerror=reject;};r.onerror=reject;});});await load(p);
  console.log('PASS',width,'invalid',k,label);
 }
}

async function authRaceCase(p,width){
 const intake=p.locator('dialog.pelak-intake-dialog[open]'),title=intake.getByLabel('عنوان آگهی',{exact:true});
 await p.evaluate(async()=>{qa.reset();qa.auth(qa.A);const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');
  await createLocalDraftRecovery({owner:qa.A,kind:'listing-intake'}).save({step:1,title:'SYNTHETIC PRIVATE A',selected:'property',files:[]});
  await createLocalDraftRecovery({owner:qa.B,kind:'listing-intake'}).save({step:1,title:'SYNTHETIC OWN B',selected:'services',files:[]});
 });
 await p.waitForTimeout(100);
 await p.evaluate(()=>qa.delayNextAuth());await p.locator('#pelakHomeFreeListing').click();await p.waitForFunction(()=>qa.hasPausedAuth());
 await p.evaluate(()=>{qa.auth(null);qa.auth(qa.B);qa.releaseAuth();});await p.waitForTimeout(250);
 if(await title.count())assert.notEqual(await title.inputValue(),'SYNTHETIC PRIVATE A','shipped bundle must not reveal stale account A draft');
 if(!await intake.count())await p.locator('#pelakHomeFreeListing').click();
 await title.waitFor();assert.equal(await title.inputValue(),'SYNTHETIC OWN B');
 assert.equal((await rowData(p)).length,0,'no production/mock writes during account switch');
 await intake.getByRole('button',{name:'بستن',exact:true}).click();
 console.log('PASS',width,'shipped bundle registration entry, stale account response blocked, own draft only');
}
async function intakeBusinessCase(p,width){
 const intake=p.locator('dialog.pelak-intake-dialog[open]'), owner=p.locator('dialog.pelak-real-category-dialog[open]');
 // Business registration is a separate menu/tool link, never a listing category.
 const shell=await readFile('index.html','utf8');
 assert.match(shell,/href="\/businesses\/\?register=1"[^>]*id="pelakHomeBusinessRegister"/);
 assert.match(shell,/'business-register':'\/businesses\/\?register=1'/);
 const title='استخدام برقکار ماهر';
 await p.evaluate(()=>{qa.reset();qa.auth(null);window.pelakRememberListingLogin=intent=>{qa.loginIntent=intent;};});
 await p.locator('#pelakHomeFreeListing').click();await intake.getByRole('button',{name:'ادامه بدون عکس',exact:true}).click();
 await intake.getByLabel('عنوان آگهی',{exact:true}).fill(title);await intake.getByRole('button',{name:'ادامه',exact:true}).click();
 const search=intake.getByLabel('جست‌وجوی دسته یا رستهٔ شغلی',{exact:true});
 await search.waitFor();assert.equal(await search.getAttribute('aria-expanded'),'false');await search.click();assert.equal(await intake.getByRole('button',{name:/ثبت کسب‌وکار|نمایشگاه مجازی/}).count(),0);
 const suggested=intake.locator('[data-choice="job:electrician"]');assert.equal(await suggested.getAttribute('data-suggested'),'1');assert.equal(await suggested.getAttribute('aria-pressed'),'false');
 await search.fill('هیچ‌چیز یافت نمی‌شود');await intake.getByText('نتیجه‌ای پیدا نشد. عبارت دیگری جست‌وجو کن.').waitFor();
 await search.fill('نقاشی ساختمان');const corrected=intake.locator('[data-choice="trade:decor"]');await corrected.click();assert.equal(await search.getAttribute('aria-expanded'),'false');assert.match(await search.inputValue(),/نقاشی و دکوراسیون داخلی/);await search.click();await intake.locator('[data-section="خدمات"]').click();assert.equal(await corrected.getAttribute('aria-selected'),'true');await search.press('Escape');assert.equal(await search.getAttribute('aria-expanded'),'false');
 await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();await p.waitForFunction(()=>qa.lastRoute==='auth');
 assert.equal((await p.evaluate(()=>qa.loginIntent)).route,'intake');assert.equal((await rowData(p)).length,0);
 await p.evaluate(()=>{qa.auth(qa.A);window.pelakResumeListingIntakeAfterLogin();});
 const f=owner.getByRole('form',{name:'فرم ثبت آگهی'});await f.waitFor();await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));
 assert.equal(await f.locator('input[required]:visible').first().inputValue(),title);
 assert.equal(await f.locator('select[aria-label="رستهٔ شغلی"]').inputValue(),'decor');assert.equal(await f.locator('.pelak-store-trade-field').count(),0);
 assert.equal((await rowData(p)).length,0);
 console.log('PASS',width,'single searchable category+trade, advisory suggestion, manual override survives login, separate business entry');
}
async function otherIntakeCase(p,width){
 await p.evaluate(()=>{qa.reset();qa.auth(qa.A);});
 const title='فرصت مشترک برای علاقه‌مندان به کتاب';
 await p.locator('#pelakHomeFreeListing').click();
 const intake=p.locator('dialog.pelak-intake-dialog[open]');await intake.getByLabel('انتخاب عکس آگهی').waitFor();
 await photoFile(p,intake);await intake.locator('figure').waitFor();
 await intake.getByRole('button',{name:'ادامه',exact:true}).click();
 await intake.getByLabel('عنوان آگهی',{exact:true}).fill('فروش پژو ۲۰۷');await intake.getByRole('button',{name:'ادامه',exact:true}).click();
 await intake.getByRole('combobox').click();assert.match(await intake.locator('[data-choice=auto]').innerText(),/پیشنهاد/);
 await intake.locator('[data-section="سایر"]').click();assert.equal(await intake.locator('[data-choice=other]').count(),1);await intake.locator('[data-section=back]').click();await intake.locator('[data-section="اجتماعی و نیازمندی‌ها"]').click();assert.equal(await intake.locator('[data-choice=newspaper]').count(),1);
 await intake.getByRole('button',{name:'قبلی',exact:true}).click();await intake.getByLabel('عنوان آگهی',{exact:true}).fill(title);
 await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByRole('combobox').click();await intake.locator('[data-section="سایر"]').click();await intake.locator('[data-choice=other]').click();await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();
 const f=p.getByRole('form',{name:'فرم ثبت آگهی'}).filter({visible:true});await f.waitFor();await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));
 assert.equal(await f.locator('input[required]:visible').first().inputValue(),title);await f.getByRole('button',{name:'مرحلهٔ قبل',exact:true}).click();
 const c={k:'other',photo:false};const preview=await fillForm(p,f,c,{validation:true,title});await submit(p,preview);
 await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor();
 const records=await rowData(p);assert.equal(records.length,1);const row=records[0];assert.equal(row.category,'other');assert.equal(row.status,'pending');assert.equal(row.intent,'offer');assert.equal(row.photo_paths.length,1);assert.equal(row.title,title);
 await close(p,c);await assertReturnedEditAndManager(p,c,row);
 console.log('PASS',width,'independent Other even with suggestions; actual intake+photo+form+owner edit+admin approval');
}
async function intakePhotoCase(p,width){
 await p.evaluate(()=>{window.qa.reset();window.qa.auth(window.qa.A);});
 const title='فروش آپارتمان آزمایشی رشت';
 await p.locator('#pelakHomeFreeListing').click();
 const intake=p.locator('dialog.pelak-intake-dialog[open]');await intake.getByLabel('انتخاب عکس آگهی').waitFor();
 await photoFile(p,intake);await intake.locator('figure').waitFor({state:'visible'});
 if(width===390&&process.env.PELAK_PREVIEW_DIR)await intake.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/intake-photos.png'});
 assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>c.kind==='upload').length,0,'no upload before category selection');
 await intake.getByRole('button',{name:'ادامه',exact:true}).click();
 await intake.getByLabel('عنوان آگهی',{exact:true}).fill(title);
 if(width===390&&process.env.PELAK_PREVIEW_DIR)await intake.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/intake-title.png'});
 await intake.getByRole('button',{name:'ادامه',exact:true}).click();const suggestion=intake.locator('[data-choice="property:apartment"]');await intake.getByRole('combobox').click();
 assert.match(await suggestion.innerText(),/پیشنهاد/);assert.equal(await suggestion.getAttribute('aria-pressed'),'false');
 if(width===390&&process.env.PELAK_PREVIEW_DIR)await intake.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/intake-category.png'});
 await intake.getByRole('button',{name:'قبلی',exact:true}).click();assert.equal(await intake.getByLabel('عنوان آگهی',{exact:true}).inputValue(),title);
 await intake.getByRole('button',{name:'قبلی',exact:true}).click();assert.equal(await intake.locator('figure').count(),1);
 await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByRole('button',{name:'ادامه',exact:true}).click();
 await intake.getByRole('combobox').click();await suggestion.click();await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();
 const f=p.getByRole('form',{name:'فرم ثبت آگهی'}).filter({visible:true});await f.waitFor();await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));
 const input=f.locator('input[required]:visible').first();assert.equal(await input.inputValue(),title);
 await f.getByRole('button',{name:'مرحلهٔ قبل',exact:true}).click();
 const c={k:'property',intent:'offer',deal:'فروش',photo:false};const preview=await fillForm(p,f,c,{validation:true,title});
 await submit(p,preview);await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible'});
 const records=await rowData(p);assert.equal(records.length,1);assert.equal(records[0].title,title);assert.equal(records[0].photo_paths.length,1);assert.equal(records[0].status,'pending');
 assert.equal((await p.evaluate(()=>qa.calls())).filter(x=>x.kind==='upload').length,1);
 await close(p,c);
 // A second intake cannot overwrite an existing category draft.
 async function initialForm(title){await p.locator('#pelakHomeFreeListing').click();await intake.getByRole('button',{name:'ادامه بدون عکس',exact:true}).click();await intake.getByLabel('عنوان آگهی',{exact:true}).fill(title);await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByRole('combobox').click();await intake.getByRole('combobox').fill('آپارتمان');assert.equal(await intake.getByRole('combobox').getAttribute('aria-expanded'),'false');await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();await f.waitFor();await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));}
 await initialForm('پیش‌نویس قبلی ملک');assert.equal(await f.locator('input[required]:visible').first().inputValue(),'پیش‌نویس قبلی ملک');await close(p,c);
 await initialForm('عنوان جدید حساب اول');assert.equal(await f.locator('input[required]:visible').first().inputValue(),'پیش‌نویس قبلی ملک');await status(p).filter({hasText:'پیش‌نویس قبلی بازیابی شد'}).waitFor({state:'visible'});await close(p,c);
 await p.locator('#pelakHomeFreeListing').click();await intake.getByText('عنوان جدید حساب اول',{exact:true}).waitFor();await intake.getByRole('button',{name:'بستن',exact:true}).click();
 // Switching accounts never exposes the prior owner's initial information.
 await p.evaluate(()=>qa.auth(null));await p.evaluate(()=>qa.auth(qa.B));await p.locator('#pelakHomeFreeListing').click();await intake.getByRole('button',{name:'ادامه بدون عکس',exact:true}).click();assert.equal(await intake.getByLabel('عنوان آگهی',{exact:true}).inputValue(),'');
 await intake.getByRole('button',{name:'بستن',exact:true}).click();await p.evaluate(()=>qa.auth(qa.A));console.log('PASS',width,'photo-first intake, suggestion, owner handoff, upload/review, no cross-account data');
}

async function oneCategoryCase(p,width){
 for(const [title,id,kind,expected] of [['فروش تخت خواب دو نفره','trade:furniture','services','furniture'],['استخدام برقکار','job:electrician','jobs','electrician']]){
  await p.evaluate(()=>{qa.reset();qa.auth(qa.A)});
  await p.locator('#pelakHomeFreeListing').click();
  const intake=p.locator('dialog.pelak-intake-dialog[open]');
  await intake.getByRole('button',{name:'ادامه بدون عکس',exact:true}).click();
  await intake.getByLabel('عنوان آگهی',{exact:true}).fill(title);
  await intake.getByRole('button',{name:'ادامه',exact:true}).click();
  const combo=intake.getByRole('combobox');await combo.click();
  assert.equal(await intake.locator('[data-choice=services],[data-choice=goods],[data-choice=jobs]').count(),0);await intake.locator('[data-section='+JSON.stringify('وسایل نقلیه')+']').click();assert.ok(await intake.locator('[data-choice=auto]').count());await intake.locator('[data-section=back]').click();await intake.locator('[data-section='+JSON.stringify(kind==='services'?'خانه و آشپزخانه':'استخدام و کاریابی')+']').click();assert.ok(await intake.locator('[data-choice='+JSON.stringify(id)+']').count());
  await combo.fill(kind==='services'?'تخت خواب':'استخدام برقکار');await intake.locator('[data-choice='+JSON.stringify(id)+']').click();
  await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();
  const f=p.getByRole('form',{name:'فرم ثبت آگهی'}).filter({visible:true});await f.waitFor();
  await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));
  assert.equal(await f.getByRole('combobox',{name:'جست‌وجو در دستهٔ آگهی'}).isVisible(),false);
  assert.equal(await f.locator('.pelak-store-trade-field').count(),0);
  const summary=f.getByRole('button',{name:'تغییر دسته آگهی',exact:true});assert.equal(await summary.count(),1);
  assert.match(await summary.textContent(),kind==='services'?/مبلمان و دکوراسیون/:/برق‌کاری و روشنایی/);
  if(kind==='services'){await summary.click();const q=f.getByRole('combobox',{name:'جست‌وجو در دستهٔ آگهی'});await q.fill('لوازم خانه');await f.locator('[data-option-value="trade:homegoods"]').click();assert.equal(await q.isVisible(),false);assert.match(await summary.textContent(),/لوازم خانه/);await summary.click();await q.fill('تخت خواب');await f.locator('[data-option-value="trade:furniture"]').click();assert.equal(await q.isVisible(),false);}
  await f.getByLabel('استان محل آگهی *',{exact:true}).selectOption('گیلان');await f.getByLabel('شهر محل آگهی *',{exact:true}).selectOption('رشت');
  await f.getByRole('button',{name:'مرحلهٔ بعد',exact:true}).click();
  assert.equal(await f.getByRole('searchbox',{name:'جست‌وجوی رستهٔ شغلی'}).count(),0);
  await fillDetails(f,{k:kind});
  await f.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true}).click();
  const preview=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});await preview.waitFor();
  const finalCategory=preview.getByRole('combobox',{name:'جست‌وجو در دستهٔ آگهی'});assert.equal(await finalCategory.isVisible(),true);assert.match(await finalCategory.inputValue(),kind==='services'?/مبلمان و دکوراسیون/:/برق‌کاری و روشنایی/);
  assert.equal(await preview.getByRole('button',{name:'تغییر دسته آگهی',exact:true}).count(),0);
  await finalCategory.click();assert.ok(await preview.locator('[data-option-group]').count()>0);await finalCategory.fill(kind==='services'?'لوازم خانه':'لوله کش');await preview.locator('[data-option-value="'+(kind==='services'?'trade:homegoods':'job:plumber')+'"]').click();
  assert.match(await finalCategory.inputValue(),kind==='services'?/لوازم خانه/:/لوله‌کشی/);await finalCategory.click();await finalCategory.fill(kind==='services'?'تخت خواب':'استخدام برقکار');await preview.locator('[data-option-value="'+id+'"]').click();assert.equal(await finalCategory.inputValue(),kind==='services'?'مبلمان و دکوراسیون':'فرصت شغلی · برق‌کاری و روشنایی');
  await submit(p,preview);await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible'});
  const [row]=await rowData(p);assert.equal(row.category,kind);assert.equal(JSON.parse(row.details)['رستهٔ شغلی'],expected);assert.equal(row.title,title);
  await p.locator('dialog.pelak-real-category-dialog[open]').getByRole('button',{name:'بستن',exact:true}).click();
 }
 console.log('PASS',width,'single final category picker goods + jobs, no second trade question, change retains title, canonical trade reaches submit');
}
async function categorySwitchCase(p,width){
 await p.evaluate(()=>{qa.reset();qa.auth(qa.A)});
 const title='فروش آپارتمان آزمایشی رشت',body='شرح ثابت خصوصی و آزمایشی برای تغییر دسته';
 await p.locator('#pelakHomeFreeListing').click();const intake=p.locator('dialog.pelak-intake-dialog[open]');await intake.getByLabel('انتخاب عکس آگهی').waitFor();await photoFile(p,intake);await intake.locator('figure').waitFor();await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByLabel('عنوان آگهی',{exact:true}).fill(title);await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByRole('combobox').click();await intake.getByRole('combobox').fill('آپارتمان');assert.equal(await intake.getByRole('combobox').getAttribute('aria-expanded'),'false');await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();
 const f=p.getByRole('form',{name:'فرم ثبت آگهی'}).filter({visible:true});await f.waitFor();await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));
 const next=f.getByRole('button',{name:'مرحلهٔ بعد',exact:true});await f.getByLabel('استان محل آگهی *',{exact:true}).selectOption('گیلان');await f.getByLabel('شهر محل آگهی *',{exact:true}).selectOption('رشت');if(process.env.QA_MAP==='1'){await f.getByRole('button',{name:'انتخاب موقعیت روی نقشه',exact:true}).click();await f.locator('.leaflet-tile-loaded').first().waitFor({timeout:15000});const box=await f.locator('.pelak-street-map').boundingBox();await f.locator('.pelak-street-map').click({position:{x:box.width*.55,y:box.height*.55}});await f.getByRole('button',{name:'ثبت و نمایش موقعیت',exact:true}).click();await f.getByText('موقعیت انتخاب شد؛ پس از تأیید آگهی نمایش داده می‌شود.',{exact:false}).waitFor();}await next.click();await f.getByLabel('نوع معامله',{exact:true}).selectOption('فروش');assert.equal(await f.getByLabel('نوع ملک',{exact:true}).inputValue(),'آپارتمان');await f.getByLabel('توضیحات ملک',{exact:true}).fill(body);
 await p.waitForFunction(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');const v=await createLocalDraftRecovery({owner:qa.A,kind:'category:property'}).load();return v?.details?.['توضیحات ملک']&&v.queued?.length===1});
 const before=await p.evaluate(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');const v=await createLocalDraftRecovery({owner:qa.A,kind:'category:property'}).load(),file=v.queued[0].file;return {bytes:[...new Uint8Array(await file.arrayBuffer())],point:v.publicPoint,pointDirty:v.publicPointDirty}});if(process.env.QA_MAP==='1'){assert.equal(before.pointDirty,true);assert.equal(typeof before.point.public_latitude,'number');}
 const change=async(k,query)=>{await f.getByRole('button',{name:'تغییر دسته آگهی',exact:true}).click();const combo=f.getByRole('combobox',{name:'جست‌وجو در دستهٔ آگهی',exact:true});await combo.click();await combo.fill(query);if(await combo.getAttribute('aria-expanded')==='true')await f.locator('[data-option-value="'+k+'"]').click();await p.waitForFunction(k=>{const sel=document.querySelector('select[aria-label="دستهٔ آگهی"]');return sel?.value===k&&!sel.form.inert},k);};
 assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>['reserve','upload','materialize','insert','submit'].includes(c.kind)).length,0);
 await change('trade:electrician','برقکار');assert.equal(await f.getByLabel('عنوان آگهی',{exact:true}).inputValue(),title);assert.equal(await f.getByLabel('شهر محل آگهی *',{exact:true}).inputValue(),'رشت');await next.click();assert.equal(await f.getByLabel('شرح خدمات',{exact:true}).inputValue(),body);
 await change('newspaper','روزنامه');assert.equal(await f.getByLabel('تیتر آگهی',{exact:true}).inputValue(),title);await next.click();assert.equal(await f.getByLabel('متن آگهی',{exact:true}).inputValue(),body);
 await change('property:apartment','آپارتمان');await next.click();assert.equal(await f.getByLabel('نوع ملک',{exact:true}).inputValue(),'آپارتمان');assert.equal(await f.getByLabel('توضیحات ملک',{exact:true}).inputValue(),body);
 await change('other','سایر');assert.equal(await f.getByLabel('تیتر آگهی',{exact:true}).inputValue(),title);await next.click();assert.equal(await f.getByLabel('متن آگهی',{exact:true}).inputValue(),body);
 const stored=await p.evaluate(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');const rows={};for(const kind of ['property','services','newspaper','other']){let v=await createLocalDraftRecovery({owner:qa.A,kind:'category:'+kind}).load();rows[kind]=v?{title:v.title,city:v.city,files:await Promise.all(v.queued.map(async q=>({name:q.file.name,size:q.file.size,type:q.file.type,bytes:[...new Uint8Array(await q.file.arrayBuffer())]}))),details:v.details,prior:v.switchHistory,point:v.publicPoint,pointDirty:v.publicPointDirty}:null;}return rows;});assert.equal(stored.property,null);assert.equal(stored.services,null);assert.equal(stored.newspaper,null);assert.equal(stored.other.files.length,1);assert.equal(stored.other.files[0].name,'fixture.png');assert.deepEqual(stored.other.files[0].bytes,before.bytes);assert.deepEqual(stored.other.point,before.point);assert.equal(stored.other.pointDirty,before.pointDirty);assert.equal(stored.other.prior.property.details['نوع ملک'],'آپارتمان');
 assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>['reserve','upload','materialize','insert','submit'].includes(c.kind)).length,0);
 // Destination conflict must preserve both drafts and no server reservation.
 await p.evaluate(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');await createLocalDraftRecovery({owner:qa.A,kind:'category:services'}).save({title:'موجود و مستقل'});});
 await f.getByRole('button',{name:'تغییر دسته آگهی',exact:true}).click();let combo=f.getByRole('combobox',{name:'جست‌وجو در دستهٔ آگهی',exact:true});await combo.click();await combo.fill('برقکار');await f.locator('[data-option-value="trade:electrician"]').click();await status(p).filter({hasText:'پیش‌نویس دیگری داری'}).waitFor();assert.equal(await f.getByLabel('متن آگهی',{exact:true}).inputValue(),body);assert.equal(await p.evaluate(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');return (await createLocalDraftRecovery({owner:qa.A,kind:'category:services'}).load()).title}),'موجود و مستقل');
 // Actual final preview+send uses only selected category's reservation and one upload.
 await f.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true}).click();const preview=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});await preview.waitFor();assert.match(await preview.textContent(),/شمارهٔ تأییدشدهٔ حسابت/);await submit(p,preview);await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor({state:'visible'});const rows=await rowData(p);assert.equal(rows.length,1);assert.equal(rows[0].category,'other');assert.equal(rows[0].photo_paths.length,1);assert.equal(rows[0].share_verified_phone,true);assert.equal(rows[0].city,'رشت');assert.equal(JSON.parse(rows[0].details)['متن آگهی'],body);if(process.env.QA_MAP==='1'){assert.equal(rows[0].public_latitude,before.point.public_latitude);assert.equal(rows[0].public_longitude,before.point.public_longitude);}const calls=await p.evaluate(()=>qa.calls());assert.equal(calls.filter(c=>c.kind==='reserve').length,1);assert.equal(calls.filter(c=>c.kind==='upload').length,1);assert.equal(calls.filter(c=>c.kind==='materialize').length,1);assert.equal(calls.filter(c=>c.kind==='submit').length,1);
 // Force an old-account getUser response to arrive after sign-out and B sign-in.
 await p.locator('dialog.pelak-real-category-dialog[open]').getByRole('button',{name:'بستن',exact:true}).click();
 await p.locator('#pelakHomeFreeListing').click();await intake.getByRole('button',{name:'ادامه بدون عکس',exact:true}).click();await intake.getByLabel('عنوان آگهی',{exact:true}).fill('عنوان خصوصی حساب اول');await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByRole('combobox').click();await intake.getByRole('combobox').fill('آپارتمان');assert.equal(await intake.getByRole('combobox').getAttribute('aria-expanded'),'false');await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();await f.waitFor();await p.waitForFunction(()=>![...document.querySelectorAll('form[aria-label="فرم ثبت آگهی"]')].some(f=>f.offsetParent&&f.inert));
 // Wait for the initial recovery acknowledgement, then freeze the next auth lookup.
 await p.waitForFunction(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');return !(await createLocalDraftRecovery({owner:qa.A,kind:'listing-intake'}).load())});
 await p.evaluate(()=>qa.delayNextAuth());await f.getByRole('button',{name:'تغییر دسته آگهی',exact:true}).click();combo=f.getByRole('combobox',{name:'جست‌وجو در دستهٔ آگهی',exact:true});if(await combo.getAttribute('aria-expanded')==='false')await combo.click();await combo.fill('روزنامه');await f.locator('[data-option-value=newspaper]').click();await p.waitForFunction(()=>qa.hasPausedAuth());await p.evaluate(()=>{qa.auth(null);qa.auth(qa.B);qa.releaseAuth();});
 await p.waitForFunction(()=>![...document.querySelectorAll('input')].some(i=>i.value==='عنوان خصوصی حساب اول'));
 const result=await p.evaluate(async()=>{const {createLocalDraftRecovery}=await import('/pelak-local-draft-recovery.mjs');const read=(owner,kind)=>createLocalDraftRecovery({owner,kind:'category:'+kind}).load();return {a:(await read(qa.A,'property'))?.title,aTarget:await read(qa.A,'newspaper'),b:await read(qa.B,'newspaper')};});assert.equal(result.a,'عنوان خصوصی حساب اول');assert.equal(result.aTarget,null);assert.equal(result.b,null);assert.equal((await rowData(p)).length,1);assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>c.kind==='upload').length,1);
 console.log('PASS',width,'property→services→newspaper→property→other; exact details/photo/owner; conflict; one final upload/submit; stale auth/account switch blocked');
}

async function categoryPhoneUploadCase(p,width){
 await p.evaluate(()=>{qa.reset();qa.auth(qa.A);qa.setPhoneVerified(false);});
 await p.locator('#pelakHomeFreeListing').click();
 const intake=p.locator('dialog.pelak-intake-dialog[open]');await intake.getByLabel('انتخاب عکس آگهی').waitFor();await photoFile(p,intake);await intake.locator('figure').waitFor();
 await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByLabel('عنوان آگهی',{exact:true}).fill('تخت خواب آزمایشی');await intake.getByRole('button',{name:'ادامه',exact:true}).click();await intake.getByRole('combobox').click();await intake.getByRole('combobox').fill('لوازم خانه');await intake.locator('[data-choice="trade:homegoods"]').click();await intake.getByRole('button',{name:'ادامه ثبت آگهی',exact:true}).click();
 const f=p.getByRole('form',{name:'فرم ثبت آگهی'});await f.waitFor();await p.waitForFunction(()=>!document.querySelector('form[aria-label="فرم ثبت آگهی"]')?.inert);
 await f.getByLabel('استان محل آگهی *',{exact:true}).selectOption('گیلان');await f.getByLabel('شهر محل آگهی *',{exact:true}).selectOption('رشت');await f.getByRole('button',{name:'مرحلهٔ بعد',exact:true}).click();await f.getByLabel('شرح کالا و محصول').fill('توضیح آزمایشی تخت خواب سالم');await f.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true}).click();
 const preview=p.getByRole('region',{name:'پیش‌نمایش آگهی'}).filter({visible:true});await preview.waitFor();await preview.locator('img:not([hidden])').waitFor();
 const writeKinds=['reserve','upload','materialize','insert','submit'];const writes=()=>p.evaluate(kinds=>qa.calls().filter(c=>kinds.includes(c.kind)).length,writeKinds);
 assert.equal(await writes(),0);await submit(p,preview);await status(p).filter({hasText:/شمارهٔ همراه ایران/}).waitFor();assert.equal(await writes(),0);assert.equal(await preview.locator('img:not([hidden])').count(),1);assert.equal((await rowData(p)).length,0);
 const verifyBox=preview.locator('.pelak-category-review-phone');
 if(process.env.QA_PHONE_ENROLLMENT!=='1') {
  assert.equal(await verifyBox.isVisible(),false);assert.match(await status(p).textContent(),/ثبت شماره روی حساب فعلاً فعال نیست/);
  await p.evaluate(()=>qa.setPhoneVerified(true));
 }else{
  assert.equal(await verifyBox.isVisible(),true);await verifyBox.getByRole('textbox',{name:'شماره همراه ایران'}).fill('۰۹۱۱۰۰۰۰۰۰۰');await verifyBox.getByRole('button',{name:'ارسال کد تأیید'}).click();const code=verifyBox.getByRole('textbox',{name:'کد تأیید شماره'});await code.fill('000000');await verifyBox.getByRole('button',{name:'تأیید کد'}).click();await verifyBox.getByText(/کد تأیید نشد/).waitFor();await code.fill('۱۲۳۴۵۶');await verifyBox.getByRole('button',{name:'تأیید کد'}).click();await status(p).filter({hasText:'شماره تأیید شد'}).waitFor();assert.equal(await verifyBox.isVisible(),false);assert.equal(await writes(),0,'OTP must not submit');
 }
 if(process.env.QA_CATEGORY_DEADLINE==='1'){
  await p.evaluate(()=>qa.setFailure('uploadhang'));await submit(p,preview);
  await status(p).filter({hasText:'پاسخ سرور عکس به‌موقع نرسید'}).waitFor({timeout:20000});
  assert(await preview.getByRole('button',{name:'ارسال برای بررسی',exact:true}).isEnabled());
  assert.equal(await preview.locator('img:not([hidden])').count(),1);assert.equal((await rowData(p)).length,0);
  assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>c.kind==='upload_attempt').length,1);
  await p.evaluate(()=>qa.setFailure(''));await submit(p,preview);
  await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor();
  const rows=await rowData(p),calls=await p.evaluate(()=>qa.calls()),attempts=calls.filter(c=>c.kind==='upload_attempt');
  assert.equal(rows.length,1);assert.equal(rows[0].status,'pending');assert.equal(attempts.length,2);assert(attempts.every(c=>c.path===rows[0].photo_paths[0]));
  for(const k of ['reserve','upload','materialize','submit'])assert.equal(calls.filter(c=>c.kind===k).length,1);
  console.log('PASS',width,'hung storage releases preview in 12s, photo retained, manual retry exact path, one submission');return;
 }
 // Independent storage failure after verification: no draft/publication and exact retry path preserved.
 await p.evaluate(()=>qa.setFailure('upload403'));await submit(p,preview);await status(p).filter({hasText:'سرور اجازهٔ ذخیرهٔ عکس را نداد'}).waitFor();assert.equal(await preview.locator('img:not([hidden])').count(),1);assert.equal((await rowData(p)).length,0);
 const initial=await p.evaluate(()=>qa.calls().filter(c=>c.kind==='upload_attempt'));assert.equal(initial.length,1,'403 never retries');
 await p.evaluate(()=>qa.setFailure('upload500'));await submit(p,preview);await status(p).filter({hasText:'سرویس ذخیرهٔ عکس موقتاً پاسخ درست نداد'}).waitFor();assert.equal(await preview.locator('img:not([hidden])').count(),1);assert.equal((await rowData(p)).length,0);assert.equal((await p.evaluate(()=>qa.calls())).filter(c=>c.kind==='upload_attempt').length,4,'persistent 500 permits 3 attempts only');
 await p.evaluate(()=>qa.setFailure('upload500-once'));await submit(p,preview);await status(p).filter({hasText:'آگهی برای بررسی ارسال شد'}).waitFor();const rows=await rowData(p);assert.equal(rows.length,1);assert.equal(rows[0].status,'pending');assert.equal(rows[0].photo_paths.length,1);assert.equal(rows[0].title,'تخت خواب آزمایشی');assert.equal(JSON.parse(rows[0].details)['رستهٔ شغلی'],'homegoods');const calls=await p.evaluate(()=>qa.calls()),attempts=calls.filter(c=>c.kind==='upload_attempt');assert.equal(attempts.length,6);assert.ok(attempts.every(c=>c.path===rows[0].photo_paths[0]));for(const k of ['reserve','upload','materialize','submit'])assert.equal(calls.filter(c=>c.kind===k).length,1,k+' exactly once');
 console.log('PASS',width,'email-only review preflight, flag/no SMS vs same-owner OTP, 403 no retry, persistent 500 bounded, one-shot 500 automatically recovered same exact reservation/path');
}

try{
 const widths=process.env.QA_WIDTHS?process.env.QA_WIDTHS.split(',').map(Number):[320,390,1365];
 const chosen=process.env.QA_OWNER_APPROVED==='1'?cases.filter(c=>c.k==='services'&&c.intent!=='wanted').slice(0,1):process.env.QA_TRADE_GOODS==='1'?[{k:'services',intent:'offer',marketGroup:'goods'},{k:'services',intent:'wanted',marketGroup:'goods'}]:process.env.QA_CASE?cases.filter(c=>c.k===process.env.QA_CASE):cases;
 await Promise.all(widths.map(async width=>{
  const p=await browser.newPage({viewport:{width,height:900}});p.setDefaultTimeout(5000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>process.env.QA_MAP==='1'&&r.request().url().startsWith('https://tile.openstreetmap.org/')?r.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')}):r.request().url().startsWith(origin)||r.request().url().startsWith('data:')?r.continue():r.abort());
  await load(p);
  // Anonymous hits the actual owner route then the login CTA; no draft/write.
  await p.locator('#pelakRealCategoryTabs button[data-category=property]').click();await p.getByRole('button',{name:'＋ ثبت آگهی'}).click();
  await p.getByRole('button',{name:'ورود به پلاک'}).click();await p.waitForFunction(()=>window.qa.lastRoute==='auth');
  assert.equal((await rowData(p)).length,0);console.log('PASS',width,'anonymous gate');
  if(process.env.QA_CATEGORY_PHONE==='1')await categoryPhoneUploadCase(p,width);
  else if(process.env.QA_ONE_CATEGORY==='1')await oneCategoryCase(p,width);
  else if(process.env.QA_CATEGORY_SWITCH==='1')await categorySwitchCase(p,width);
  else if(process.env.QA_AUTH_RACE==='1')await authRaceCase(p,width);
  else if(process.env.QA_INTAKE_BUSINESS==='1')await intakeBusinessCase(p,width);
  else if(process.env.QA_OTHER==='1')await otherIntakeCase(p,width);
  else if(process.env.QA_INTAKE==='1')await intakePhotoCase(p,width);
  if(process.env.QA_CATEGORY_PHONE!=='1'&&process.env.QA_ONE_CATEGORY!=='1'&&process.env.QA_CATEGORY_SWITCH!=='1'&&process.env.QA_AUTH_RACE!=='1'&&process.env.QA_INTAKE!=='1'&&process.env.QA_INTAKE_BUSINESS!=='1'&&process.env.QA_OTHER!=='1')for(const c of chosen)await runCase(p,c,width);
  if(process.env.QA_NETWORK==='1')await networkCases(p,width);
  if(process.env.QA_EDGE==='1'){await edgeCases(p,width);await explicitDraftCase(p,width);await previewRaceCase(p,width);}
  if(process.env.QA_INVALID==='1')await invalidDetailsCases(p,width);
  assert.deepEqual(errors,[],'uncaught browser errors');
  await p.close();
 }));
}finally{await browser.close();server.close();}
if(fail.length){console.error(JSON.stringify(fail,null,2));process.exitCode=1;}

