import test from 'node:test';
import assert from 'node:assert/strict';
import {availableIntakeChoices,suggestIntakeChoices} from '../pelak-listing-intake.mjs';
import {categoryLabels,categoryFields} from '../staging/category-listings/pelak-category-drafts.mjs';
import {queueLabels} from '../staging/category-listings/pelak-category-admin-queue.mjs';
import {marketDetail} from '../pelak-market-public.mjs';
import {publicAllFeed} from '../functions/api/public-all-feed.js';
test('general fallback is distinct, offer-only, explicit and modern capability gated',()=>{
 const without=availableIntakeChoices({public:['newspaper']});assert.ok(without.some(c=>c.id==='newspaper'));assert.ok(!without.some(c=>c.id==='other'));
 const choices=availableIntakeChoices({public:['other','newspaper']});const other=choices.find(c=>c.id==='other');assert.deepEqual(other,{id:'other',category:'other',label:'سایر',intent:'offer'});assert.equal(categoryLabels.other,'سایر');assert.equal(queueLabels.other,'سایر');assert.deepEqual(categoryFields.other,['متن آگهی']);assert.deepEqual(suggestIntakeChoices('موضوع نامشخص',choices),[]);
});
test('approved Other canonical detail retains All context, escapes content and excludes private text fields',async()=>{
 const id='00000000-0000-4000-8000-0123456789ab',now=Date.parse('2026-12-26T01:00Z');
 const row={id,category:'other',title:'آگهی عمومی',city:'رشت',details:JSON.stringify({'متن آگهی':'توضیحات واقعی آگهی <b>ضروری</b>','private':'hidden'}),intent:'offer',published_at:'2026-12-25T01:00Z',expires_at:'2026-12-30T01:00Z',storefront_id:null};
 const response=await marketDetail(new Request('https://pelakauto.ir/market/ad/'+id+'/'),'ad',id,async()=>Response.json([row]),now);
 assert.equal(response.status,200);const body=await response.text();assert.ok(body.includes('/all/?focus=ad:'+id));assert.ok(body.includes('&lt;b&gt;'));assert.ok(!body.includes('hidden'));
});
test('early All feed includes Other through bounded anonymous source projection',async()=>{
 const id='00000000-0000-4000-8000-0123456789ab',now=new Date('2026-12-26T01:00:00Z');
 const response=await publicAllFeed(new Request('https://pelakauto.ir/api/public-all-feed'),async(input,opt)=>{const u=new URL(input);if(u.pathname.includes('property_market_ready'))return Response.json(true);if(u.pathname.includes('search_public'))return Response.json([]);assert.ok(u.searchParams.get('category').includes('other'));return Response.json([{id,category:'other',published_at:'2026-12-25T00:00:00Z',expires_at:'2027-01-01T00:00:00Z',photo_paths:[],private:'abc'}]);},now);
 assert.equal(response.status,200);const body=await response.json();assert.ok(body.categoryKey.split('|').includes('other'));assert.equal(body.catalog[0].category,'other');assert.ok(!('private' in body.catalog[0]));
});
