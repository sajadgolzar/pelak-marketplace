import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPublishedCursor,applySearchLocation,buildAllCategoryQueries,comparePublishedAds,takeMergedAds,beginAllFirstPage,matchAllFirstPage} from '../staging/category-listings/pelak-all-category-search.mjs';
const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0');
const row=(n,date)=>({id:id(n),published_at:date});
test('published-at ordering retains microseconds, UUID ties and nulls last',()=>{
 const rows=[row(9,null),row(3,'2026-12-01T10:00:00.001001Z'),row(1,'2026-12-01T10:00:00.001002+00:00'),row(2,'2026-12-01T10:00:00.001002Z'),row(8,null)];
 assert.deepEqual(rows.sort(comparePublishedAds).map(r=>r.id),[id(2),id(1),id(3),id(9),id(8)]);
});
test('two-source merge stops at unknown pages, preserves global order and drains 132 records',()=>{
 const rows=Array.from({length:132},(_,i)=>row(i+1,new Date(1760000000000+1000*i).toISOString())).sort(comparePublishedAds);
 const source={car:rows.filter((_,i)=>i%3!==0),catalog:rows.filter((_,i)=>i%3===0)},buffers={car:[],catalog:[]},pages={};
 const got=[];let calls=0;
 while(got.length<rows.length&&++calls<100){
  for(const k of ['car','catalog'])if(!buffers[k].length&&!pages[k]?.done){buffers[k]=source[k].splice(0,k==='car'?12:24);pages[k]={done:!source[k].length};}
  got.push(...takeMergedAds(buffers,pages).map(x=>x.row));
 }
 assert.deepEqual(got,rows);assert.equal(new Set(got.map(r=>r.id)).size,132);
});
const query=()=>{const ops=[];const q=new Proxy({ops},{get(t,k){return k==='ops'?ops:(...args)=>{ops.push([k,...args]);return q;};}});return q;};
test('cursor is strict and includes legacy nulls without offset; invalid input rejected',()=>{
 const q=query();applyPublishedCursor(q,row(5,'2026-12-01T10:00:00.001002+00:00'));
 assert.deepEqual(q.ops,[['or','published_at.lt.2026-12-01T10:00:00.001002+00:00,and(published_at.eq.2026-12-01T10:00:00.001002+00:00,id.lt.'+id(5)+'),published_at.is.null']]);
 const z=query();applyPublishedCursor(z,row(5,null));assert.deepEqual(z.ops,[['is','published_at',null],['lt','id',id(5)]]);
 assert.throws(()=>applyPublishedCursor(query(),{id:'foo',published_at:null}));assert.throws(()=>applyPublishedCursor(query(),row(1,'x,junk')));
});
test('all active category capability gates, geography, search, expiry and page ordering',()=>{
 let filters;
 const db={rpc:(n,p)=>(filters=p,query()),from:()=>query()};
 const q=buildAllCategoryQueries(db,{capabilities:{public:['motor','parts','property','business','car_wanted','newspaper']},term:'نقاشی',location:{province:'گیلان',city:'رشت',cities:['رشت']}});
 assert.deepEqual([...q.categories].sort(),['car_wanted','jobs','lost_documents','lost_items','motor','newspaper','parts','property','roommates','services']);
 assert.deepEqual(filters,{p_filters:{q:'نقاشی',country:'ایران'}});
 for(const k of ['car','catalog','shops']){
  assert(q[k].ops.some(op=>op[0]==='in'&&op[1]==='city'&&op[2].length===1&&op[2][0]==='رشت'));
  assert(q[k].ops.some(op=>op[0]==='order'&&op[1]==='published_at'&&op[2].ascending===false&&op[2].nullsFirst===false));
  assert(q[k].ops.some(op=>op[0]==='order'&&op[1]==='id'&&op[2].ascending===false));
  assert(q[k].ops.some(op=>op[0]==='limit'));assert(!q[k].ops.some(op=>op[0]==='range'));
 }
 assert(q.catalog.ops.some(op=>op[0]==='or'&&op[1].startsWith('expires_at.is.null,expires_at.gt.')));
 assert(q.catalog.ops.some(op=>op[0]==='or'&&op[1].includes('نقاشی')));
 const empty=buildAllCategoryQueries(db,{capabilities:{public:[]}});assert.equal(empty.catalog,null);assert.equal(empty.shops,null);
 const p=query();applySearchLocation(p,{province:'گیلان',cities:['رشت','انزلی']});assert.deepEqual(p.ops,[['in','city',['رشت','انزلی']]]);
});

test('initial mixed page prefetch is consumed only for identical capability, geography, title and fresh window',async()=>{
 const calls=[];const q=name=>{let proxy;proxy=new Proxy({},{get(_t,k){if(k==='then')return resolve=>{calls.push(name);resolve({data:name==='pelak_property_market_ready_v1'?true:[],error:null});};return ()=>proxy;}});return proxy;};
 const db={rpc:name=>q(name),from:name=>q(name)},caps={public:['motor','property']},loc={province:'گیلان',city:'رشت',cities:['رشت']};
 const initial=beginAllFirstPage(db,{capabilities:caps,location:loc});await Promise.all([initial.car,initial.catalog]);assert.deepEqual([...calls].sort(),['pelak_category_public_listings','pelak_property_market_ready_v1','pelak_search_public_v1']);
 const same=buildAllCategoryQueries(db,{capabilities:caps,location:loc,pages:{shops:{done:true}}});
 assert.equal(matchAllFirstPage(initial,same,{location:loc}).car,initial.car);assert.equal(matchAllFirstPage(initial,same,{location:loc}).catalog,initial.catalog);
 const fewer=buildAllCategoryQueries(db,{capabilities:{public:['motor']},location:loc,pages:{shops:{done:true}}});
 assert.equal(matchAllFirstPage(initial,fewer,{location:loc}).car,initial.car);assert.equal(matchAllFirstPage(initial,fewer,{location:loc}).catalog,null);
 assert.deepEqual(matchAllFirstPage(initial,same,{location:{city:'تهران'}}),{});assert.deepEqual(matchAllFirstPage(initial,same,{location:loc,term:'خودرو'}),{});assert.deepEqual(matchAllFirstPage(initial,same,{location:loc,now:initial.created+21000}),{});
});

test('valid early anonymous page supplies both streams without SDK requests; failure falls back exactly once each',async()=>{
 const calls=[];const q=name=>{let proxy;proxy=new Proxy({},{get(_t,k){if(k==='then')return resolve=>{calls.push(name);resolve({data:name==='pelak_property_market_ready_v1'?true:[],error:null});};return ()=>proxy;}});return proxy;};
 const db={rpc:name=>q(name),from:name=>q(name)},caps={public:['motor','parts','property','business','car_wanted','newspaper','other']};const src=buildAllCategoryQueries(db,{capabilities:caps});
 const columns='id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,expires_at,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent';const p={v:1,snapshot:new Date().toISOString(),propertyReady:true,columns,categoryKey:[...src.categories].sort().join('|'),car:[],catalog:[]};let canceled=0;
 const fast=beginAllFirstPage(db,{capabilities:caps,early:{started:Date.now(),task:Promise.resolve(p),cancel:()=>canceled++}});assert.equal(await fast.verified,p);assert.deepEqual(await Promise.all([fast.car,fast.catalog]),[{data:[],error:null},{data:[],error:null}]);assert.equal(calls.length,0);assert.equal(canceled,0);
 const stale={...p,categoryKey:p.categoryKey.split('|').filter(k=>k!=='other').join('|')};assert.notEqual(stale.categoryKey,p.categoryKey);assert.ok(src.categories.has('other'));
 const denied=beginAllFirstPage(db,{capabilities:caps,early:{started:Date.now(),task:Promise.resolve(stale),cancel:()=>canceled++}});assert.equal(await denied.verified,null);await Promise.all([denied.car,denied.catalog]);assert.deepEqual([...calls].sort(),['pelak_category_public_listings','pelak_property_market_ready_v1','pelak_search_public_v1']);assert.equal(canceled,1);
 calls.length=0;
 const fallback=beginAllFirstPage(db,{capabilities:caps,early:{started:Date.now(),task:Promise.resolve(null),cancel:()=>canceled++}});await Promise.all([fallback.car,fallback.catalog]);assert.deepEqual([...calls].sort(),['pelak_category_public_listings','pelak_property_market_ready_v1','pelak_search_public_v1']);assert.equal(canceled,2);
});

test('vehicles scope uses existing car search and only motorcycle catalog, without directory fetches or unrelated categories',()=>{
 const db={rpc:()=>query(),from:()=>query()},capabilities={public:['motor','parts','business','car_wanted','property','newspaper','other']};
 const got=buildAllCategoryQueries(db,{capabilities,scope:'vehicles',term:'نمونه',location:{city:'رشت'}});
 assert.deepEqual([...got.categories],['motor']);assert.equal(got.shops,null);
 assert.ok(got.car.ops.some(op=>op[0]==='eq'&&op[1]==='city'&&op[2]==='رشت'));
 assert.deepEqual(got.catalog.ops.find(op=>op[0]==='in'&&op[1]==='category'),['in','category',['motor']]);
 assert.ok(got.catalog.ops.some(op=>op[0]==='eq'&&op[1]==='city'&&op[2]==='رشت'));
 assert.ok(got.catalog.ops.some(op=>op[0]==='or'&&op[1].includes('نمونه')));
 const unavailable=buildAllCategoryQueries(db,{capabilities:{public:['property','services']},scope:'vehicles'});
 assert.equal(unavailable.catalog,null);assert.ok(unavailable.car);assert.equal(unavailable.shops,null);
});

import {browseFilterGroups,normalizeAllBrowseFilter} from '../staging/category-listings/pelak-all-browse-filter.mjs';
test('hierarchy only exposes enabled schema-backed groups and canonical leaves',()=>{
 const caps={public:['motor','parts','services','property','newspaper','other','car_wanted']};
 const groups=browseFilterGroups(caps);
 assert.ok(groups.find(g=>g.id==='home').children.some(c=>c.id==='trade:furniture'));
 assert.ok(groups.find(g=>g.id==='property').children.some(c=>c.propertyType==='آپارتمان'));
 assert.deepEqual(groups.find(g=>g.id==='auto').children.map(c=>c.category),['auto','motor','parts','car_wanted']);
 assert.deepEqual(browseFilterGroups({public:[]}).map(g=>g.id),['all','auto']);
 assert.deepEqual(browseFilterGroups(caps,'vehicles').map(g=>g.id),['all','auto']);
 assert.equal(normalizeAllBrowseFilter({group:'property',leaf:'trade:illegal'},caps).state.leaf,'');
 assert.equal(normalizeAllBrowseFilter({group:'all',min:'100'},caps).state.min,'','mixed currency price not exposed');
 assert.equal(normalizeAllBrowseFilter({group:'property',min:'100',propertyDeal:'rent'},caps).state.min,'','rent/deposit not mislabeled as sale price');
 assert.throws(()=>normalizeAllBrowseFilter({group:'home',min:'500',max:'400'},caps));
 assert.throws(()=>normalizeAllBrowseFilter({group:'digital',min:'1.2'},caps));
});
test('precise hierarchy filters apply actual category, trade, image array, published date and numeric price before pagination',()=>{
 const db={rpc:()=>query(),from:()=>query()},caps={public:['motor','parts','services','property','newspaper','other','car_wanted']};
 const selected=buildAllCategoryQueries(db,{capabilities:caps,browseFilter:{group:'home',leaf:'trade:furniture',photoOnly:true,days:7,min:'۲۰۰۰۰',max:'۵۰۰۰۰'}});
 assert.equal(selected.car,null);assert.equal(selected.carEnabled,false);assert.equal(selected.shops,null);assert.deepEqual([...selected.categories],['services']);
 assert.ok(selected.catalog.ops.some(op=>op[0]==='or'&&op[1].includes('furniture')&&!op[1].includes('electronics')));
 assert.ok(selected.catalog.ops.some(op=>op[0]==='not'&&op[1]==='photo_paths'&&op[2]==='is'&&op[3]===null));
 assert.ok(selected.catalog.ops.some(op=>op[0]==='neq'&&op[1]==='photo_paths'&&op[2]==='{}'));
 assert.ok(selected.catalog.ops.some(op=>op[0]==='gte'&&op[1]==='published_at'));
 assert.ok(selected.catalog.ops.some(op=>op[0]==='gte'&&op[1]==='amount_toman'&&op[2]==='20000'));
 assert.ok(selected.catalog.ops.some(op=>op[0]==='lte'&&op[1]==='amount_toman'&&op[2]==='50000'));
 const car=buildAllCategoryQueries(db,{capabilities:caps,browseFilter:{group:'auto',leaf:'car',photoOnly:true,days:1,min:'100'}});
 assert.equal(car.catalog,null);assert.ok(car.car.ops.some(op=>op[0]==='eq'&&op[1]==='currency'&&op[2]==='IRR'));
 assert.ok(car.car.ops.some(op=>op[0]==='neq'&&op[1]==='image_paths'&&op[2]==='{}'));
 const property=buildAllCategoryQueries(db,{capabilities:caps,browseFilter:{group:'property',leaf:'property:0',propertyDeal:'sale',min:'100'}});
 assert.equal(property.car,null);assert.ok(property.catalog.ops.some(op=>op[0]==='ilike'&&op[2].includes('آپارتمان')));
 assert.ok(property.catalog.ops.some(op=>op[0]==='eq'&&op[1]==='intent'&&op[2]==='offer'));
 const jobs=buildAllCategoryQueries(db,{capabilities:caps,browseFilter:{group:'jobs'}});
 assert.deepEqual([...jobs.categories],['jobs']);assert.ok(!jobs.catalog.ops.some(op=>op[0]==='or'&&op[1].includes('رستهٔ شغلی')));
});
