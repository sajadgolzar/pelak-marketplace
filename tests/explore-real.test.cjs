const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {clean,category}=require('../pelak-explore.js');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const now=Date.parse('2026-12-20T12:00Z');
const car=(n,p={})=>({id:id(n),listing_status:'published',title:' خودرو '+n,expires_at:null,created_at:'2026-12-'+(10+n),seller_phone:'fixture-private',...p});
test('public feed contract, deduplication, expiry, no private fields',()=>{
 const rows=clean({v:1,rows:[car(1),car(1),car(2,{listing_status:'draft'}),car(3,{expires_at:'2026-12-19'}),car(4,{expires_at:'bad'}),car(5,{id:'https://bad.invalid/'})]},now);
 assert.deepEqual(rows.map(x=>x.id),[id(1)]); assert.ok(!('seller_phone' in rows[0]));
 assert.throws(()=>clean({v:2,rows:[]},now));assert.throws(()=>clean({v:1,rows:Array(10).fill(car(1))},now));
});
test('categories have distinct ranks, no cross-currency comparison, null is not zero',()=>{
 const rows=clean({v:1,rows:[car(1,{currency:'IRR',price:1000,mileage_km:0}),car(2,{currency:'IRR',price:500,mileage_km:null}),car(3,{currency:'USD',price:1,mileage_km:20}),car(4,{currency:'IRR',price:1,price_negotiable:true,mileage_km:-2})]},now);
 const n=k=>category(rows,k).map(x=>x.id);
 assert.deepEqual(n(0),[4,3,2,1].map(id));assert.deepEqual(n(1),[1,3].map(id));assert.deepEqual(n(2),[2,1].map(id));
});
test('entry is standalone and link is official, script does not use account or contact data',()=>{
 const html=readFileSync(__dirname+'/../explore.html','utf8'),js=readFileSync(__dirname+'/../pelak-explore.js','utf8');
 assert.match(html,/href="\/" aria-label="بازگشت به صفحهٔ اصلی پلاک".*\/pelak-wordmark-original-20261208\.png/);
 assert.match(html,/data-pelak-explore-auto/);assert.match(js,/https:\/\/pelakauto\.ir\/ads\//);assert.match(js,/credentials:'omit'/);assert.doesNotMatch(js,/supabase|seller_phone|image_paths/);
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
 const fixture={v:1,rows:[car(1,{currency:'IRR',price:1000,mileage_km:0}),car(2,{currency:'IRR',price:500,mileage_km:20})]};
 const ctx={window:{},document:{createElement:t=>new Node(t),querySelectorAll:()=>[root],documentElement:{lang:'fa'}},location:{search:''},URLSearchParams,AbortController,setTimeout,clearTimeout,fetch:async()=>{requests++;return requests===1?{ok:false}:{ok:true,json:async()=>fixture}}};
 vm.runInNewContext(readFileSync(__dirname+'/../pelak-explore.js','utf8'),ctx);
 const finish=()=>new Promise(setImmediate);await finish();
 const [title,note,filters,status,retry,list]=root.children;
 assert.equal(root.dir,'rtl');assert.equal(retry.hidden,false);assert.equal(list.children.length,0);
 retry.events.click();await finish();
 assert.equal(retry.hidden,true);assert.equal(list.children[0].children[0].href,'https://pelakauto.ir/ads/'+id(2)+'/');
 filters.children[1].events.click();
 assert.equal(list.children[0].children[0].href,'https://pelakauto.ir/ads/'+id(1)+'/');
 filters.children[2].events.click();assert.equal(filters.children[2].attributes['aria-pressed'],'true');
 assert.equal(list.children[0].children[0].href,'https://pelakauto.ir/ads/'+id(2)+'/');
 ctx.window.pelakMountExplore(root,{lang:'fa'});await finish();assert.equal(requests,2);
});
