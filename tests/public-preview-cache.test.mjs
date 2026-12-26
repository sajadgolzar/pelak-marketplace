import test from 'node:test';
import assert from 'node:assert/strict';
import {createRevalidatedPreviewCache} from '../pelak-listing-preview.mjs';
import {listingCover} from '../pelak-public-ads.mjs';
import {marketCover} from '../pelak-market-public.mjs';
const id='11111111-2222-4333-8444-555555555555',other='22222222-2222-4222-8222-222222222222',now=Date.parse('2026-12-25T00:00:00Z'),published_at='2026-12-24T00:00:00Z',expires_at='2026-12-30T00:00:00Z';
const jpeg=new Uint8Array([255,216,255,217]);
test('strict thumbnail cache revalidates publication and never signs original on failure',async()=>{
 const cache=createRevalidatedPreviewCache({ttl:90000});let row={id,listing_status:'published',expires_at,image_paths:['photos/one.jpg']};let reads=0,signs=0,bytes=0,fail=false,wantsWebp=false,oversize=false;
 const fetcher=async(u,o)=>{const a=new URL(u);if(a.pathname.startsWith('/rest/')){reads++;return Response.json(row?[row]:[]);}if(o.method==='POST'){signs++;const body=JSON.parse(o.body);assert.ok(body.transform,'strict preview cannot sign original');if(fail)return new Response(null,{status:503});return Response.json({signedURL:a.pathname.replace('/storage/v1/object/sign/','/render/image/sign/')+'?token=fixture'});}bytes++;assert.equal(o.redirect,'manual');assert.equal(Boolean(o.headers?.Accept?.includes('image/webp')),wantsWebp);return new Response(oversize?new Uint8Array(513*1024):jpeg,{headers:{'Content-Type':'image/jpeg'}});};
 const get=(time=now,acceptWebp=false)=>listingCover(id,fetcher,time,0,true,480,{strict:true,cache,acceptWebp});
 let r=await get();assert.equal(r.status,200);assert.equal(r.headers.get('X-Pelak-Preview-Cache'),'MISS');assert.equal(r.headers.get('Cache-Control'),'no-store');assert.match(r.headers.get('Server-Timing'),/^publication;dur=\d+, sign;dur=\d+, media;dur=\d+, preview;dur=\d+$/);assert.equal(r.headers.get('Location'),null);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),jpeg);
 r=await get(now+100);assert.equal(r.headers.get('X-Pelak-Preview-Cache'),'HIT');assert.equal(reads,2);assert.equal(signs,1);assert.equal(bytes,1);assert.match(r.headers.get('Server-Timing'),/^publication;dur=\d+, preview;dur=\d+$/);
 const good=row;row={...row,listing_status:'draft'};const denied=await get(now+200);assert.equal(denied.status,404);assert.equal(denied.headers.get('Server-Timing'),null);assert.equal(signs,1);row={...good,expires_at:'2000-01-01'};assert.equal((await get(now+300)).status,404);assert.equal(signs,1);
 row={...good,image_paths:['photos/two.jpg']};assert.equal((await get(now+400)).headers.get('X-Pelak-Preview-Cache'),'MISS');assert.equal(signs,2);
 wantsWebp=true;r=await get(now+500,true);assert.equal(r.headers.get('X-Pelak-Preview-Cache'),'MISS');assert.equal(signs,3);
 wantsWebp=false;oversize=true;row={...good,image_paths:['photos/huge.jpg']};assert.equal((await get(now+550)).status,503);assert.equal(signs,4,'over-budget strict preview never returns original bytes');oversize=false;fail=true;row={...good,image_paths:['photos/new.jpg']};assert.equal((await get(now+600)).status,503);assert.equal(signs,5,'no fallback to original');
 row=good;assert.equal((await get(now+91000)).status,503);assert.equal(signs,6,'short TTL expires');
});
test('category strict cache denies absent/reclassified/sold attachment on every request',async()=>{
 const cache=createRevalidatedPreviewCache();let row={id,category:'services',intent:'offer',title:'نمونه',city:'رشت',published_at,expires_at,photo_paths:[id+'/'+other+'.jpg'],storefront_id:null};let signs=0,reads=0;
 const fetcher=async(u,o)=>{const a=new URL(u);if(a.pathname.startsWith('/rest/')){reads++;return Response.json(row?[row]:[]);}if(o.method==='POST'){signs++;return Response.json({signedURL:a.pathname.replace('/storage/v1/object/sign/','/render/image/sign/')+'?token=fixture'});}return new Response(jpeg,{headers:{'Content-Type':'image/jpeg'}});};
 const get=()=>marketCover(id,fetcher,now,0,true,480,{strict:true,cache});const cold=await get();assert.equal(cold.status,200);assert.match(cold.headers.get('Server-Timing'),/^publication;dur=\d+, sign;dur=\d+, media;dur=\d+, preview;dur=\d+$/);const warm=await get();assert.equal(warm.headers.get('X-Pelak-Preview-Cache'),'HIT');assert.match(warm.headers.get('Server-Timing'),/^publication;dur=\d+, preview;dur=\d+$/);assert.equal(signs,1);assert.equal(reads,2);row={...row,category:'lost_documents'};assert.equal((await get()).status,404);row=null;assert.equal((await get()).status,404);assert.equal(signs,1);
});

test('320 square thumbnails coalesce simultaneous authorized requests, never a withdrawn request',async()=>{
 const cache=createRevalidatedPreviewCache();let row={id,listing_status:'published',expires_at,image_paths:['photos/one.jpg']},reads=0,signs=0,media=0;
 let started,release;const signStarted=new Promise(r=>started=r),gate=new Promise(r=>release=r);
 const fetcher=async(u,o)=>{const a=new URL(u);if(a.pathname.startsWith('/rest/')){reads++;return Response.json(row?[row]:[]);}if(o.method==='POST'){signs++;assert.deepEqual(JSON.parse(o.body),{expiresIn:120,transform:{width:320,height:320,quality:68,resize:'contain'}});started();await gate;return Response.json({signedURL:a.pathname.replace('/storage/v1/object/sign/','/render/image/sign/')+'?token=fixture'});}media++;return new Response(jpeg,{headers:{'Content-Type':'image/webp'}});};
 const get=()=>listingCover(id,fetcher,now,0,true,320,{strict:true,cache,acceptWebp:true});
 const first=get();await signStarted;const second=get();await new Promise(r=>setImmediate(r));assert.equal(reads,2);assert.equal(signs,1);
 row={...row,listing_status:'draft'};assert.equal((await get()).status,404);assert.equal(reads,3);release();
 const result=await Promise.all([first,second]);assert.deepEqual(result.map(x=>x.headers.get('X-Pelak-Preview-Cache')),['MISS','COALESCED']);
 for(const r of result){assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.deepEqual(new Uint8Array(await r.arrayBuffer()),jpeg);}
 assert.equal(media,1);assert.equal(signs,1);assert.equal((await get()).status,404);
 row={...row,listing_status:'published'};assert.equal((await get()).headers.get('X-Pelak-Preview-Cache'),'HIT');assert.equal(signs,1);assert.equal(reads,5);
});

test('320 variant also keeps category attachments private and original paths unchanged',async()=>{
 const cache=createRevalidatedPreviewCache();let row={id,category:'services',intent:'offer',title:'نمونه',city:'رشت',published_at,expires_at,photo_paths:[id+'/'+other+'.jpg'],storefront_id:null},calls=[];
 const fetcher=async(u,o)=>{const a=new URL(u);if(a.pathname.startsWith('/rest/'))return Response.json(row?[row]:[]);
 if(o.method==='POST'){const body=JSON.parse(o.body);calls.push(body);return Response.json({signedURL:a.pathname.replace('/storage/v1','').replace('/object/sign/',body.transform?'/render/image/sign/':'/object/sign/')+'?token=fixture'});}return new Response(jpeg,{headers:{'Content-Type':'image/webp'}});};
 const get=(width=320)=>marketCover(id,fetcher,now,0,true,width,{strict:true,cache,acceptWebp:true});
 assert.equal((await get()).status,200);assert.deepEqual(calls[0],{expiresIn:120,transform:{width:320,height:320,quality:68,resize:'contain'}});
 assert.equal((await get(400)).status,200);assert.deepEqual(calls[1],{expiresIn:120,transform:{width:400,height:400,quality:68,resize:'contain'}});
 const full=await marketCover(id,fetcher,now,0,true,0);assert.equal(full.status,200);assert.deepEqual(calls[2],{expiresIn:120});
 row={...row,photo_paths:[other+'/'+id+'.jpg']};assert.equal((await get()).status,404);assert.equal(calls.length,3);
});
