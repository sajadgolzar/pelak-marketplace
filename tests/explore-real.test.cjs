const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {clean,category,listingHref,coverHref}=require('../pelak-explore.js');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const now=Date.parse('2026-12-20T12:00Z');
const car=(n,p={})=>({id:id(n),listing_status:'published',title:' خودرو '+n,expires_at:null,created_at:'2026-12-'+(10+n),seller_phone:'fixture-private',...p});
const catalog=(n,p={})=>({id:id(n),category:'property',title:'املاک '+n,expires_at:null,published_at:'2026-12-'+String(10+n).padStart(2,'0')+'T12:00:00Z',...p});
const feed=(car=[],catalog=[])=>({v:1,propertyReady:true,categoryKey:'car_wanted|jobs|lost_documents|lost_items|motor|newspaper|other|parts|property|roommates|services',car,catalog});
test('public feed contract, deduplication, expiry, no private fields',()=>{
 const rows=clean(feed([car(1),car(1),car(2,{listing_status:'draft'}),car(3,{expires_at:'2026-12-19'}),car(4,{expires_at:'bad'}),car(5,{id:'https://bad.invalid/'})],[catalog(6),catalog(6),catalog(7,{category:'bad'}),catalog(8,{listing_status:'draft'}),catalog(9,{expires_at:'2026-12-19'})]),now);
 assert.deepEqual(rows.map(x=>x.id),[id(1),id(6)]); assert.ok(!('seller_phone' in rows[0]));assert.ok(!('image_paths' in rows[0]));assert.ok(!('photo_paths' in rows[1]));
 assert.throws(()=>clean({v:2,rows:[]},now));assert.throws(()=>clean(feed(Array(14).fill(car(1))),now));
});
test('categories have distinct ranks, no cross-currency comparison, null is not zero',()=>{
 const rows=clean(feed([car(1,{currency:'IRR',price:1000,mileage_km:0}),car(2,{currency:'IRR',price:500,mileage_km:null}),car(3,{currency:'USD',price:1,mileage_km:20}),car(4,{currency:'IRR',price:1,price_negotiable:true,mileage_km:-2})],[catalog(5,{amount_toman:1}),catalog(6,{category:'jobs'}),catalog(7,{category:'motor'})]),now);
 const n=k=>category(rows,k).map(x=>x.id);
 assert.deepEqual(n('all'),[7,6,5,4,3,2,1].map(id));assert.deepEqual(n('mileage'),[1,3].map(id));assert.deepEqual(n('price'),[2,1].map(id));
});
test('entry is standalone and link is official, script does not use account or contact data',()=>{
 const html=readFileSync(__dirname+'/../explore.html','utf8'),js=readFileSync(__dirname+'/../pelak-explore.js','utf8');
 assert.match(html,/href="\/" aria-label="بازگشت به صفحهٔ اصلی پلاک".*\/pelak-wordmark-original-20261208\.png/);
 assert.match(html,/data-pelak-explore-auto/);assert.equal(listingHref({kind:'car',id:id(1)}),'/ads/'+id(1)+'/');assert.equal(coverHref({kind:'property',id:id(2)}),'/market/ad/'+id(2)+'/cover?relay=1&preview=320&card=1');assert.match(js,/credentials:'omit'/);assert.doesNotMatch(js,/supabase|seller_phone|contact_phone|user_id/);
});
test('standalone mount renders real cards, switches ranking, and recovers from network error',async()=>{
 const vm=require('node:vm');
 class Node {
   constructor(tag=''){this.tag=tag;this.children=[];this.events={};this.attributes={};this.classList={add(){}};this.hidden=false;this.textContent='';}
   replaceChildren(...n){this.children=n;}
   append(...n){this.children.push(...n);}
   setAttribute(k,v){this.attributes[k]=v;}
   addEventListener(k,f){this.events[k]=f;}
 }
 const root=new Node('main');let requests=0;
 const fixture=feed([car(1,{currency:'IRR',price:1000,mileage_km:0}),car(2,{currency:'IRR',price:500,mileage_km:20})],[catalog(5)]);
 const ctx={window:{},document:{createElement:t=>new Node(t),querySelectorAll:()=>[root],documentElement:{lang:'fa'}},location:{search:''},URLSearchParams,AbortController,setTimeout,clearTimeout,fetch:async(url,opts)=>{assert.equal(url,'/api/public-all-feed');assert.equal(opts.credentials,'omit');requests++;return requests===1?{ok:false}:{ok:true,json:async()=>fixture}}};
 vm.runInNewContext(readFileSync(__dirname+'/../pelak-explore.js','utf8'),ctx);
 const finish=()=>new Promise(setImmediate);await finish();
 const [title,note,filters,status,retry,list]=root.children;
 assert.equal(root.dir,'rtl');assert.equal(retry.hidden,false);assert.equal(list.children.length,0);
 retry.events.click();await finish();
 assert.equal(retry.hidden,true);assert.equal(list.children[0].children[0].href,'/market/ad/'+id(5)+'/');
 filters.children[6].events.click();
 assert.equal(list.children[0].children[0].href,'/ads/'+id(1)+'/');
 filters.children[7].events.click();assert.equal(filters.children[7].attributes['aria-pressed'],'true');
 assert.equal(list.children[0].children[0].href,'/ads/'+id(2)+'/');
 ctx.window.pelakMountExplore(root,{lang:'fa'});await finish();assert.equal(requests,2);
});

test('menu contains public Discover label and account-only my-listings entry',()=>{
 const src=readFileSync(__dirname+'/../index.html','utf8'),drawer=readFileSync(__dirname+'/../pelak-discovery-entry.js','utf8');
 assert.doesNotMatch(src,/\['آگهی‌های من','mine'\]/);
 assert.match(src,/data-pelak-view="mine"/);
 assert.match(drawer,/fa:'کشف آگهی‌ها'/);assert.match(drawer,/href='\/explore.html\?lang='/);
});
