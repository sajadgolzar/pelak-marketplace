import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {localityIndex,kmBetween,geographicMatch,geoName} from '../pelak-geography-core.mjs';
import {createLocationRegistry,createLocationStore} from '../staging/category-listings/pelak-location-core.mjs';
import {buildAllCategoryQueries} from '../staging/category-listings/pelak-all-category-search.mjs';
const dataset=JSON.parse(fs.readFileSync(new URL('../pelak-geography-data.json',import.meta.url)));
const official=JSON.parse(fs.readFileSync(new URL('../staging/category-listings/iran-provinces-cities.json',import.meta.url)));
const index=localityIndex(dataset),registry=createLocationRegistry(official);
test('official city picker retains all 31 provinces / 1478 pairs; map only sourced matches',()=>{
 assert.equal(registry.provinces.length,31);assert.equal(Object.values(official).flat().length,1478);
 assert.equal(index.cities.length,1223);assert.equal(index.cities.reduce((n,x)=>n+x[5].length,0),2425);
 for(const c of index.cities){assert.ok(registry.cities(c[0]).includes(c[1]));assert.ok(c[2]>=24&&c[2]<=41&&c[3]>=44&&c[3]<=64);assert.ok(Number.isInteger(c[4]));assert.ok(c[5].every(a=>a.length===4&&Number.isInteger(a[3])));}
 assert.ok(index.outline.length>0);assert.equal(dataset.sources.license,'CC BY 4.0');
});
test('real public locality anchor, radius, near-city and ambiguous invalid input',()=>{
 assert.equal(geoName('محله گلسار'),'گلسار');const a=index.find('گیلان','رشت');assert.ok(a[5].some(x=>x[0]==='گلسار'));
 const center=index.anchor('گیلان','رشت','گلسار');assert.ok(kmBetween(center,a.slice(2,4))<5);
 assert.equal(index.nearest([37.28,49.58]).city[1],'رشت');
 assert.equal(index.find('گیلان','تهران'),null);assert.deepEqual(index.range('گیلان','تهران','',10),[]);
 const short=index.scopedRange('گیلان','رشت','گلسار',5),long=index.scopedRange('گیلان','رشت','گلسار',50);assert.equal(short.rangeCities.length,1);assert.ok(long.rangeCities.length>short.rangeCities.length);
 assert.ok(long.rangeCities.some(c=>c[1]==='فومن'));assert.ok(short.rangeAreas[0][2].includes('گلسار'));assert.ok(short.rangeAreas[0][3].includes('حمیدیان'));
});
test('exact explicit locality and conservative legacy/no-coordinate behavior in all categories',()=>{
 const state={province:'گیلان',city:'رشت',neighborhood:'گلسار',neighborhoodNames:['گلسار','حمیدیان']};
 const ad=(value,category='property')=>({city:'رشت',category,details:JSON.stringify({'محله':value})});
 assert.equal(geographicMatch(ad('گلسار'),state),'match');assert.equal(geographicMatch(ad('حمیدیان'),state),'outside');
 assert.equal(geographicMatch({city:'رشت',description:'گلسار، آدرس شخصی'},state),'unknown');
 assert.equal(geographicMatch({city:'رشت'},state),'unknown');assert.equal(geographicMatch({city:'رشت',neighborhood:'گلسار'},state),'match');
 assert.equal(geographicMatch(ad('گلسار خیابان نمونه'),state),'unknown');
 const r={...state,radiusKm:5,...index.scopedRange('گیلان','رشت','گلسار',5)};
 assert.equal(geographicMatch(ad('گلسار'),r),'match');assert.equal(geographicMatch(ad('حمیدیان'),r),'outside');assert.equal(geographicMatch({city:'رشت'},r),'city-only');
 assert.equal(geographicMatch(ad('حمیدیان'),{}),'ordinary');
});
test('selected scope persists only validated public names, no GPS or precision, and changes with neighborhood',()=>{
 const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
 const store=createLocationStore(registry,storage);let changes=0;store.subscribe(()=>changes++);
 const scope={province:'گیلان',city:'رشت',neighborhood:'گلسار',radiusKm:20,...index.scopedRange('گیلان','رشت','گلسار',20),latitude:37.123456,longitude:49.123456,accuracy:3};
 assert.equal(store.set(scope),true);assert.equal(changes,1);assert.ok(store.get().cities.includes('رشت'));
 const saved=mem.get('pelakLocationV1');assert.doesNotMatch(saved,/latitude|longitude|accuracy|37\.123456|49\.123456/);
 assert.equal(createLocationStore(registry,storage).get().radiusKm,20);assert.equal(store.set(scope),false);
 assert.equal(store.set({province:'گیلان',city:'رشت',neighborhood:'حمیدیان'}),true);assert.equal(changes,2);
 const invalid=registry.state({province:'گیلان',city:'رشت',radiusKm:100,rangeCities:[['گیلان','تهران'],['گیلان','فومن'],['نامعتبر','xx']]});assert.deepEqual(invalid.rangeCities,[['گیلان','فومن']]);
 store.set({});assert.equal(store.get().neighborhood,undefined);assert.equal(store.get().cities.length,0);
});
test('map radius combines existing term/category/cursor filters across car, catalog and directory',()=>{
 const query=()=>{const ops=[];const q={ops};for(const n of ['select','eq','in','or','order','limit'])q[n]=(...a)=>(ops.push([n,...a]),q);return q;};
 const db={from:query,rpc:query};const location=registry.state({province:'گیلان',city:'رشت',radiusKm:50,...index.scopedRange('گیلان','رشت','',50)});
 const set=buildAllCategoryQueries(db,{capabilities:{public:['motor','parts','property','business','newspaper','services']},term:'نقاشی',location});
 for(const q of [set.car,set.catalog,set.shops])assert.ok(q.ops.some(([op,k,v])=>op==='in'&&k==='city'&&v.includes('فومن')&&v.includes('رشت')));
});
