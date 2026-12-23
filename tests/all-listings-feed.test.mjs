import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePublishedAds,takeMergedAds,buildAllCategoryQueries} from '../staging/category-listings/pelak-all-category-search.mjs';
const a=(id,day)=>({id,published_at:day===null?null:'2026-12-'+String(day).padStart(2,'0')+'T00:00:00Z'});
test('newly published artwork and all other categories interleave with cars',()=>{
 const painting={...a('painting',23),category:'services'};
 const buffers={car:[a('car-late',22),a('car-old',18)],catalog:[painting,{...a('property',21),category:'property'},{...a('motor',19),category:'motor'}]};
 assert.deepEqual(takeMergedAds(buffers,{car:{done:true},catalog:{done:true}}).map(x=>x.row.id),['painting','car-late','property','motor','car-old']);
});
test('refill unknown stream before emitting possibly older rows',()=>{
 const buffers={car:[a('newest',23)],catalog:[a('middle',21),a('old',12)]},pages={car:{done:false},catalog:{done:true}};
 assert.deepEqual(takeMergedAds(buffers,pages).map(x=>x.row.id),['newest']);
 buffers.car.push(a('second',22),a('last',10));pages.car.done=true;
 assert.deepEqual(takeMergedAds(buffers,pages).map(x=>x.row.id),['second','middle','old','last']);
});
test('many pages: every ad exactly once and globally sorted; legacy missing dates last',()=>{
 const car=Array.from({length:77},(_,i)=>a('c'+String(i).padStart(3,'0'),i===0?null:i%23+1)).sort(comparePublishedAds);
 const catalog=Array.from({length:55},(_,i)=>a('s'+String(i).padStart(3,'0'),i===0?null:i%23+1)).sort(comparePublishedAds);
 const expected=[...car,...catalog].sort(comparePublishedAds).map(r=>r.id),buffers={car:[],catalog:[]},pages={car:{},catalog:{}},sources={car,catalog},received=[];
 for(let i=0;i<100;i++){
  for(const key of ['car','catalog'])if(!buffers[key].length&&!pages[key].done){buffers[key].push(...sources[key].splice(0,key==='car'?12:24));pages[key].done=!sources[key].length;}
  received.push(...takeMergedAds(buffers,pages).map(x=>x.row.id));
  if(Object.keys(buffers).every(k=>!buffers[k].length&&pages[k].done))break;
 }
 assert.deepEqual(received,expected);assert.equal(new Set(received).size,132);
});
test('query exposes independent business/arts listing, same geography, publication ordering',()=>{
 const queries=[];function builder(table){const calls=[];queries.push({table,calls});const q={};for(const m of ['select','in','eq','or','order','range'])q[m]=(...args)=>{calls.push([m,...args]);return q;};return q;}
 const db={rpc:builder,from:builder};
 const result=buildAllCategoryQueries(db,{capabilities:{public:['business','motor','parts','property','newspaper']},location:{city:'رشت'}});
 assert.ok(result.categories.has('services'));assert.ok(result.categories.has('jobs'));assert.ok(!result.categories.has('business'));
 for(const item of queries){assert.ok(item.calls.some(c=>c[0]==='order'&&c[1]==='published_at'&&c[2].ascending===false));assert.ok(item.calls.some(c=>c[0]==='eq'&&c[1]==='city'&&c[2]==='رشت'))}
 assert.ok(!queries.find(x=>x.table==='pelak_category_public_listings').calls.some(c=>c[0]==='eq'&&c[1]==='storefront_id'));
});
