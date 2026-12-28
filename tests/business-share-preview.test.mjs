import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {marketDetail,shopAvatar,pagesRef} from '../pelak-market-public.mjs';
import {publicShowroomPreview,showroomPreviewImage,showroomShareAvatar} from '../pelak-business-share-preview.mjs';
import {onRequestGet} from '../functions/index.js';
const ID='91234567-0000-4000-8000-0123456789ab',PIC='81234567-0000-4000-8000-0123456789ab';
const now=Date.parse('2026-12-28T12:00Z'),photo=ID+'/'+PIC+'.jpg',slug='showroom-'+ID.replaceAll('-',''),showPhoto=ID+'/avatar-1797446698556-ar8q9t.jpg';
const publicStore={id:ID,category:'business',published_at:'2026-12-20T12:00Z',name:'نام & فروشگاه',city:'رشت',avatar_path:photo,contact_phone:'+989111234567',owner_id:'private-only'};
const publicShowroom={slug,name:'نمایشگاه <نمونه>',city:'رشت',verified:true,avatar_path:showPhoto,phone:'private-only',logo:'https://evil.example/private.jpg'};
const jpg=new Uint8Array([255,216,255,1,2,255,217]);
const api='https://wzhnkciopeqdbnbknwun.supabase.co';
const origin='https://pelakauto.ir';
const fixture=({store=publicStore,showroom=publicShowroom,signed,mediaType='image/jpeg',mediaStatus=200,mediaBytes=jpg,mediaLength}={})=>{
 const calls=[];return {calls,fetcher:async(input,opts)=>{
  const u=new URL(input);calls.push({u,opts});assert.equal(u.origin,api);assert.equal(opts.redirect,'manual');assert.ok(!opts.headers.Authorization);
  if(u.pathname==='/rest/v1/pelak_public_category_storefronts'){assert.equal(opts.method,'GET');assert.equal(u.searchParams.get('id'),'eq.'+ID);assert.match(u.searchParams.get('select'),/\bavatar_path\b/);assert.doesNotMatch(u.searchParams.get('select'),/contact_phone|owner_id/);return Response.json(store?[store]:[]);}
  if(u.pathname==='/rest/v1/rpc/pelak_free_showroom_public'){assert.equal(opts.method,'POST');assert.deepEqual(JSON.parse(opts.body),{p_slug:slug});return Response.json(showroom);}
  if(opts.method==='POST'){
   assert.equal(u.pathname,'/storage/v1/object/sign/pelak-storefront-avatars/'+photo);assert.deepEqual(JSON.parse(opts.body),{expiresIn:120});
   return Response.json({signedURL:signed??'/object/sign/pelak-storefront-avatars/'+photo+'?token=synthetic'});
  }
  assert.ok([ '/storage/v1/object/sign/pelak-storefront-avatars/'+photo,'/storage/v1/object/public/pelak-showrooms/'+showPhoto].includes(u.pathname));
  return new Response(mediaBytes,{status:mediaStatus,headers:{'Content-Type':mediaType,...(mediaLength?{'Content-Length':String(mediaLength)}:{})}});
 }};
};
test('store share card uses stable approved profile image on canonical origin without fetching image or exposing private data',async()=>{
 for(const host of ['pelakauto.ir','pelakauto.com']){
  const {fetcher,calls}=fixture();const page=await marketDetail(new Request('https://'+host+'/market/shop/'+ID+'/?src=share'),'shop',ID,fetcher,now);
  assert.equal(page.status,200);assert.equal(calls.length,1);const html=await page.text();
  assert.match(html,new RegExp('property="og:image" content="'+origin+'/market/shop/'+ID+'/avatar"'));
  assert.match(html,new RegExp('data-share-target="/all/\\?focus=shop:'+ID+'" data-share-auto="1"'));
  assert.doesNotMatch(html,/synthetic|private-only|989111234567|pelak-storefront-avatars/);
 }
 for(const avatar_path of [null,PIC+'/'+ID+'.jpg',ID+'/../private.jpg','https://evil.example/x.jpg']){
  const {fetcher}=fixture({store:{...publicStore,avatar_path}});const html=await (await marketDetail(new Request(origin+'/market/shop/'+ID+'/'),'shop',ID,fetcher,now)).text();assert.match(html,/og:image[^>]+pelak-icon-512.png/);
 }
});
test('store avatar relay rechecks approval and exact path every time; no arbitrary redirect or signed URL escapes',async()=>{
 const {fetcher,calls}=fixture();const out=await shopAvatar(ID,fetcher,now);assert.equal(out.status,200);assert.equal(calls.length,3);assert.equal(out.headers.get('Content-Type'),'image/jpeg');assert.equal(out.headers.get('Cache-Control'),'no-store');assert.equal(out.headers.get('Location'),null);assert.deepEqual(new Uint8Array(await out.arrayBuffer()),jpg);
 for(const store of [null,{...publicStore,id:PIC},{...publicStore,published_at:'2026-12-29T12:00Z'},{...publicStore,category:'private'},{...publicStore,avatar_path:null},{...publicStore,avatar_path:PIC+'/'+ID+'.jpg'}]){
  const {fetcher,calls}=fixture({store});assert.equal((await shopAvatar(ID,fetcher,now)).status,404);assert.equal(calls.length,1);
 }
 for(const signed of ['https://evil.example/secret','/object/sign/pelak-storefront-avatars/'+PIC+'/'+ID+'.jpg?token=wrong','/object/sign/pelak-storefront-avatars/'+photo]){
  const {fetcher,calls}=fixture({signed});assert.equal((await shopAvatar(ID,fetcher,now)).status,503);assert.equal(calls.length,2);
 }
 for(const input of [{mediaStatus:302},{mediaType:'text/html'},{mediaLength:1024*1024+1},{mediaBytes:new Uint8Array(1024*1024+1)},{mediaBytes:new Uint8Array([1,2,3])}]){
  const {fetcher}=fixture(input);assert.equal((await shopAvatar(ID,fetcher,now)).status,503);
 }
 const {fetcher:unused,calls:badCalls}=fixture();assert.equal((await shopAvatar('../bad',unused,now)).status,404);assert.equal(badCalls.length,0);
 const head=await pagesRef(new Request(origin+'/market/shop/'+ID+'/avatar',{method:'HEAD'}),()=>shopAvatar(ID,fetcher,now));assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);
});
test('showroom approved profile artwork resolves exact owned path; pending, withdrawn, mismatched and arbitrary external media fail closed',async()=>{
 const {fetcher,calls}=fixture();const row=await publicShowroomPreview(slug,fetcher);assert.deepEqual(row,{slug,name:publicShowroom.name,city:publicShowroom.city,verified:true,avatar_path:showPhoto});assert.equal(showroomPreviewImage(row),origin+'/market/showroom/'+slug+'/avatar');
 const preview=await showroomShareAvatar(slug,fetcher);assert.equal(preview.status,200);assert.deepEqual(new Uint8Array(await preview.arrayBuffer()),jpg);assert.equal(calls.length,3);assert.equal(preview.headers.get('Cache-Control'),'no-store');
 for(const showroom of [null,{...publicShowroom,verified:false},{...publicShowroom,slug:'showroom-mismatch'},{...publicShowroom,avatar_path:null},{...publicShowroom,avatar_path:PIC+'/avatar-1797446698556-ar8q9t.jpg'},{...publicShowroom,avatar_path:publicShowroom.logo}]){
  const {fetcher,calls}=fixture({showroom});assert.equal((await showroomShareAvatar(slug,fetcher)).status,404);assert.equal(calls.length,1);
 }
 for(const input of [{mediaStatus:302},{mediaType:'image/svg+xml'},{mediaLength:5*1024*1024+1}]){const {fetcher}=fixture(input);assert.equal((await showroomShareAvatar(slug,fetcher)).status,503);}
});
test('existing showroom query share preserves interactive page and rewrites approved public OG metadata only',async()=>{
 const saveFetch=globalThis.fetch,saveRewriter=globalThis.HTMLRewriter;let html='',canonical=null,removed=[];
 class TestRewriter{constructor(){this.handlers={}}on(name,handler){this.handlers[name]=handler;return this}transform(page){for(const [key,value] of Object.entries(this.handlers))if(key.startsWith('meta'))value.element({remove:()=>removed.push(key)});this.handlers.head.element({prepend:value=>html=value});this.handlers['link[rel=canonical]'].element({setAttribute:(prop,value)=>canonical=value});return page;}}
 const next=()=>new Response('existing interactive body',{headers:{'Content-Type':'text/html'}});
 try{
  globalThis.HTMLRewriter=TestRewriter;globalThis.fetch=fixture().fetcher;
  const response=await onRequestGet({request:new Request(origin+'/?showroom='+slug+'&src=share'),next});assert.equal(await response.text(),'existing interactive body');assert.equal(response.headers.get('Cache-Control'),'no-store');assert.equal(canonical,origin+'/?showroom='+slug);assert.match(html,/og:title[^>]+نمایشگاه &lt;نمونه&gt;/);assert.match(html,/og:image[^>]+\/avatar/);assert.doesNotMatch(html,/private-only|evil.example/);assert.ok(removed.includes('meta[property="og:image"]'));
  globalThis.fetch=fixture({showroom:{...publicShowroom,verified:false}}).fetcher;html='';await onRequestGet({request:new Request(origin+'/?showroom='+slug),next});assert.equal(html,'');
  globalThis.fetch=fixture({showroom:{...publicShowroom,avatar_path:null}}).fetcher;await onRequestGet({request:new Request(origin+'/?showroom='+slug),next});assert.doesNotMatch(html,/og:image/);
 }finally{globalThis.fetch=saveFetch;globalThis.HTMLRewriter=saveRewriter;}
});
test('both domain UIs generate fresh canonical share links and asset routing is narrow',()=>{
 const card=readFileSync('staging/category-listings/pelak-category-card.mjs','utf8'),showroom=readFileSync('pelak-showroom-profile.mjs','utf8');
 assert.match(card,/https:\/\/pelakauto\.ir\/market\/[^\n]+store\?'\/\?src=share#share'/);
 assert.match(showroom,/https:\/\/pelakauto\.ir\/\?showroom=[^\n]+&src=share/);
 const routes=JSON.parse(readFileSync('_routes.json','utf8'));assert.ok(routes.include.includes('/market/shop/*'));assert.ok(routes.include.includes('/market/showroom/*'));
});
