import test from 'node:test';import assert from 'node:assert/strict';
import {marketDetail,marketCover} from '../pelak-market-public.mjs';import {detail} from '../pelak-public-ads.mjs';
const ID='91234567-0000-4000-8000-0123456789ab', OTHER='81234567-0000-4000-8000-0123456789ab';
const now=Date.parse('2026-12-23T12:00Z'), published_at='2026-12-22T12:00Z', expires_at='2026-12-24T12:00Z';
const path=ID+'/'+OTHER+'.jpg', ad={id:ID,category:'services',intent:'offer',storefront_id:null,published_at,expires_at,title:'نقاشی </script><script>alert(1)</script>',city:'رشت',photo_paths:[path],details:'{}',owner_id:'private-only',contact_phone:'TEST-PRIVATE'};
const req=new Request('https://pelakauto.ir/market/ad/'+ID+'/');
test('approved cover SEO stays row-bound, short-lived, and excludes sensitive categories',async()=>{
 let count=0;const signed='/render/image/sign/pelak-category-photos/'+path+'?token=synthetic';
 const fetcher=(row,{fallback=false,wrong=false,shop=null}={})=>async(input,opts)=>{
  const u=new URL(input);if(u.pathname.startsWith('/rest/')){assert(!u.search.includes('contact_phone'));return Response.json(u.pathname.endsWith('pelak_public_category_storefronts')?(shop?[shop]:[]):(row?[row]:[]));}
  count++;assert.equal(opts.method,'POST');assert.equal(u.pathname,'/storage/v1/object/sign/pelak-category-photos/'+path);assert.equal(JSON.parse(opts.body).expiresIn,120);
  const thumb=!!JSON.parse(opts.body).transform;if(fallback&&thumb)return new Response(null,{status:400});return Response.json({signedURL:wrong?'/render/image/sign/car-images/'+path+'?token=bad':thumb?signed:'/object/sign/pelak-category-photos/'+path+'?token=synthetic'});
 };
 let resp=await marketDetail(req,'ad',ID,fetcher(ad),now),html=await resp.text();assert.equal(resp.status,200);assert.equal(count,0);assert.match(html,/og:image[^>]+\/cover"/);assert.match(html,/width="640" height="480" loading="eager" fetchpriority="high"/);assert(!html.includes('TEST-PRIVATE'));assert(!html.includes('private-only'));assert(!html.includes('<script>alert'));
 const json=JSON.parse(html.match(/id="pelak-detail-breadcrumbs">([^<]+)<\/script>/)[1]);assert.equal(json.itemListElement[2].name,ad.title);
 assert.equal((await marketCover(ID,fetcher(ad),now)).status,307);assert.equal((await marketCover(ID,fetcher(ad,{fallback:true}),now)).status,307);assert.equal((await marketCover(ID,fetcher(ad,{wrong:true}),now)).status,503);
 let before=count;for(const row of [null,{...ad,expires_at:published_at},{...ad,published_at:expires_at},{...ad,id:OTHER},{...ad,photo_paths:[OTHER+'/x.jpg']},{...ad,photo_paths:[ID+'/../x.jpg']},{...ad,category:'lost_documents'},{...ad,category:'roommates'},{...ad,category:'lost_items'}])assert.equal((await marketCover(ID,fetcher(row),now)).status,404);assert.equal(count,before);
 const shop={id:OTHER,category:'business',published_at};assert.equal((await marketCover(ID,fetcher({...ad,expires_at:null,storefront_id:OTHER},{shop}),now)).status,307);
 assert.equal((await marketCover(ID,fetcher({...ad,expires_at:null,storefront_id:OTHER}),now)).status,404);
 for(const category of ['lost_documents','roommates','lost_items']){let res=await marketDetail(req,'ad',ID,fetcher({...ad,category}),now);assert.match(res.headers.get('x-robots-tag'),/noindex/);let h=await res.text();assert(!h.includes('id="pelak-detail-breadcrumbs"'));assert(!h.includes('/cover"'));}
});
test('vehicle detail retains image priority and canonical breadcrumb',async()=>{
 let car={id:ID,listing_status:'published',expires_at,title:'فروش',make:'سایپا',model:'پراید',year:2020,currency:'IRR',price:10000000,image_paths:['test.jpg'],city:'رشت'};
 let cr=await detail(new Request('https://pelakauto.ir/ads/'+ID+'/'),ID,async()=>Response.json([car]),now);assert.equal(cr.status,200);let ch=await cr.text();assert.match(ch,/id="pelak-detail-breadcrumbs"/);assert.match(ch,/\/ads\/.*\/cover/);assert.match(ch,/fetchpriority="high"/);
});
test('category secondary slots remain row-bound, noindex-protected and request-free until selected',async()=>{
 const second=ID+'/71234567-0000-4000-8000-0123456789ab.jpg',other=OTHER+'/71234567-0000-4000-8000-0123456789ab.jpg';
 let row={...ad,photo_paths:[path,second,other]},requests=[];
 const fetcher=async(input,opts)=>{
  const u=new URL(input);if(u.pathname.startsWith('/rest/'))return Response.json([row]);
  requests.push(u.pathname);assert.equal(u.pathname,'/storage/v1/object/sign/pelak-category-photos/'+second);
  assert.equal(JSON.parse(opts.body).expiresIn,120);return Response.json({signedURL:'/render/image/sign/pelak-category-photos/'+second+'?token=synthetic'});
 };
 const html=await (await marketDetail(req,'ad',ID,fetcher,now)).text();
 assert.equal(requests.length,0);assert.match(html,/data-pelak-public-gallery/);assert.match(html,/data-pelak-public-count/);assert.match(html,/data-pelak-gallery-alternative[^>]+cover\?photo=2/);assert.doesNotMatch(html,/cover\?photo=3|<img[^>]+photo=2/);
 assert.equal((await marketCover(ID,fetcher,now,1)).status,307);assert.equal((await marketCover(ID,fetcher,now,2)).status,404);assert.equal((await marketCover(ID,fetcher,now,8)).status,404);assert.equal(requests.length,1);
 row={...row,category:'lost_documents'};assert.equal((await marketCover(ID,fetcher,now,1)).status,404);
 row={...ad,photo_paths:[path]};let single=await (await marketDetail(req,'ad',ID,fetcher,now)).text();assert.doesNotMatch(single,/data-pelak-public-count|data-pelak-gallery-alternative/);assert.match(single,/data-pelak-public-gallery/);
});

test('category rescue fetch uses only the approved selected original, no thumbnail sign or upstream redirect',async()=>{
 const calls=[];const fixture=async(input,opts)=>{
  const u=new URL(input);calls.push([u.pathname,opts.method]);
  if(u.pathname.startsWith('/rest/'))return Response.json([ad]);
  if(opts.method==='POST'){
   assert.deepEqual(JSON.parse(opts.body),{expiresIn:120});
   return Response.json({signedURL:'/object/sign/pelak-category-photos/'+path+'?token=synthetic'});
  }
  assert.equal(u.pathname,'/storage/v1/object/sign/pelak-category-photos/'+path);assert.equal(opts.redirect,'manual');
  return new Response(new Uint8Array([255,216,255,217]),{headers:{'Content-Type':'image/jpeg'}});
 };
 let out=await marketCover(ID,fixture,now,0,true);
 assert.equal(out.status,200);assert.equal(calls.length,3);assert.equal(out.headers.get('Cache-Control'),'no-store');assert.equal(out.headers.get('Location'),null);
 calls.length=0;out=await marketCover(ID,async(input,opts)=>new URL(input).pathname.startsWith('/rest/')?Response.json([{...ad,category:'lost_documents'}]):fixture(input,opts),now,0,true);
 assert.equal(out.status,404);assert.equal(calls.length,0);
});

test('category card rescue verifies public ownership and selects bounded resized image; full detail unchanged',async()=>{
 const calls=[];let row=ad;const fixture=async(input,opts)=>{
  const u=new URL(input);if(u.pathname.startsWith('/rest/'))return Response.json(row?[row]:[]);
  if(opts.method==='POST'){calls.push(JSON.parse(opts.body));return Response.json({signedURL:(calls.at(-1).transform?'/render/image/sign/':'/object/sign/')+'pelak-category-photos/'+path+'?token=fixture'});}
  assert.equal(opts.redirect,'manual');return new Response(new Uint8Array(u.pathname.includes('/render/')?46464:535277),{headers:{'Content-Type':'image/jpeg'}});
 };
 let out=await marketCover(ID,fixture,now,0,true,480);assert.equal(out.status,200);assert.equal((await out.arrayBuffer()).byteLength,46464);assert.deepEqual(calls,[{expiresIn:120,transform:{width:480,quality:58,resize:'contain'}}]);assert.equal(out.headers.get('Cache-Control'),'no-store');
 calls.length=0;out=await marketCover(ID,fixture,now,0,true);assert.equal((await out.arrayBuffer()).byteLength,535277);assert.deepEqual(calls,[{expiresIn:120}]);
 for(const bad of [null,{...ad,category:'lost_documents'},{...ad,photo_paths:[OTHER+'/x.jpg']},{...ad,photo_paths:[]},{...ad,expires_at:published_at}]){row=bad;calls.length=0;assert.equal((await marketCover(ID,fixture,now,0,true,480)).status,404);assert.equal(calls.length,0);}
});
