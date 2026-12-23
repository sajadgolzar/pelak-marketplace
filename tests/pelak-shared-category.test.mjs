import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {marketDetail} from '../pelak-market-public.mjs';
import {fetchSharedCategoryAd} from '../staging/category-listings/pelak-category-shared.mjs';
import {publicShareURL} from '../staging/category-listings/pelak-category-card.mjs';
const id='11111111-2222-4333-8444-555555555555',storeId='11111111-2222-4333-8444-666666666666';
const now=Date.parse('2026-12-23T12:00:00Z');
const ad={id,category:'services',title:'نقاشی ساختگی',city:'رشت',details:'{"شرح خدمات":"آزمایش"}',intent:'offer',amount_toman:2000,photo_paths:[],contact_phone:'+989111234567',published_at:'2026-12-22T12:00:00Z',expires_at:'2026-12-24T12:00:00Z',storefront_id:null};
const shop={id:storeId,category:'business',name:'فروشگاه ساختگی',city:'رشت',published_at:ad.published_at};
const cats=['services','motor','property','parts','car_wanted','newspaper','jobs','lost_items','lost_documents','roommates'];
const shops=['business','motor','parts','property'];
function dbMock(row,store=shop){
 const calls=[];return {calls,from(table){const q={table,columns:'',filters:[]};calls.push(q);const b={select(value){q.columns=value;return b},eq(k,v){q.filters.push([k,v]);return b},maybeSingle:async()=>({data:table==='pelak_category_public_listings'?row:store})};return b;}};
}
test('all category shares retain verified canonical route; auto uses direct card route from All',()=>{
 for(const category of cats)assert.equal(publicShareURL({id,category}),'https://pelakauto.ir/market/ad/'+id+'/');
 for(const category of shops)assert.equal(publicShareURL({id,category},{store:true}),'https://pelakauto.ir/market/shop/'+id+'/');
 assert.equal(publicShareURL({id,category:'auto'}),'https://pelakauto.ir/?listing='+id+'&src=share');
 assert.equal(publicShareURL({id:'invalid',category:'services'}),null);
});
test('direct card queries only exact approved public category and ID across all listing categories',async()=>{
 for(const category of cats){
  const row={...ad,category},db=dbMock(row);
  assert.equal(await fetchSharedCategoryAd(db,id,category,now),row);
  assert.deepEqual(db.calls.map(c=>[c.table,c.filters]),[['pelak_category_public_listings',[['id',id],['category',category]]]]);
  assert.ok(!db.calls[0].columns.includes('owner_id'));
 }
});
test('wrong identity, wrong category, expired/future publication, hidden or malformed row cannot open',async()=>{
 for(const row of [null,{...ad,id:storeId},{...ad,category:'motor'},{...ad,expires_at:'2026-12-21'},{...ad,published_at:'2026-12-25'},{...ad,expires_at:'bad'},{...ad,intent:'draft'},{...ad,expires_at:undefined}]){
  assert.equal(await fetchSharedCategoryAd(dbMock(row),id,'services',now),null);
 }
 const db=dbMock(ad);assert.equal(await fetchSharedCategoryAd(db,'invalid','services',now),null);assert.equal(db.calls.length,0);
});
test('lifetime offer requires the correct still-published storefront (services can use a business)',async()=>{
 const row={...ad,expires_at:null,storefront_id:storeId};
 assert.equal(await fetchSharedCategoryAd(dbMock(row),id,'services',now),row);
 for(const other of [null,{...shop,id},{...shop,category:'motor'},{...shop,published_at:'2026-12-25'}])assert.equal(await fetchSharedCategoryAd(dbMock(row,other),id,'services',now),null);
 assert.equal(await fetchSharedCategoryAd(dbMock({...row,intent:'wanted'}),id,'services',now),null);
});
test('all canonical routes keep crawlable information and bootstrap the same real card, without including phone or private data',async()=>{
 for(const [kind,categories] of [['ad',cats],['shop',shops]])for(const category of categories){
  const row=kind==='ad'?{...ad,category}:{...shop,id,category,contact_phone:ad.contact_phone};
  const link='https://pelakauto.ir/market/'+kind+'/'+id+'/';
  const response=await marketDetail(new Request(link),kind,id,async()=>Response.json([row]),now);
  const html=await response.text();
  assert.equal(response.status,200);assert.ok(html.includes('rel="canonical" href="'+link+'"'));
  assert.ok(html.includes('data-kind="'+kind+'" data-id="'+id+'" data-category="'+category+'"'));
  assert.match(html,/pelak-category-live\.js\?v=18/);assert.match(html,/activateShared\(root,db/);
  assert.ok(!html.includes(ad.contact_phone));assert.match(html,/pelak-shared-detail-gate/);
 }
});
test('gate starts before old content, bootstrap shows only current card or explicit error',async()=>{
 const res=await marketDetail(new Request('https://pelakauto.ir/market/ad/'+id+'/'),'ad',id,async()=>Response.json([ad]),now);
 const html=await res.text();
 assert.ok(html.indexOf('pelak-shared-detail-gate')<html.indexOf('<header>'));
 const boot=html.match(/<script id="pelak-shared-detail-bootstrap">([\s\S]*?)<\/script>/)[1];
 let start,options,clock,ready;
 const el={'pelak-share-entry':{dataset:{kind:'ad',id,category:'services'}},'pelak-shared-live':{hidden:true},'pelak-share-wait':{hidden:false},'pelak-share-message':{textContent:''},'pelak-share-actions':{hidden:true}};
 const context={document:{getElementById:k=>el[k],addEventListener:(type,fn)=>start=fn},window:{supabase:{createClient:()=>({})},PelakCategories:{activateShared:(root,db,o)=>options=o}},setTimeout:fn=>{clock=fn;return 1},clearTimeout:()=>{}};
 vm.runInNewContext(boot,context);start();assert.equal(options.id,id);
 clock();assert.equal(el['pelak-share-actions'].hidden,false);
 options.fail('در دسترس نیست');assert.equal(el['pelak-share-message'].textContent,'در دسترس نیست');
 options.ready('ad');assert.equal(el['pelak-share-wait'].hidden,true);assert.equal(el['pelak-share-entry'].dataset.ready,'ad');assert.equal(el['pelak-shared-live'].hidden,true);
 options.ready('shop');assert.equal(el['pelak-shared-live'].hidden,false);
});
