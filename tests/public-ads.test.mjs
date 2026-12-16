import test from 'node:test';import assert from 'node:assert/strict';import {detail,directory,sitemap,listingCover} from '../pelak-public-ads.mjs';
const id='11111111-1111-4111-8111-111111111111',now=Date.parse('2026-11-28T00:00:00Z');
const r={id,listing_status:'published',expires_at:'2026-12-01T00:00:00Z',make:'تویوتا',model:'پرادو <script>alert(1)</script>',year:2022,price:150000000000,currency:'IRR',city:'رشت',mileage_km:12000};
const req=new Request('https://pelakauto.ir/ads/'+id+'/');
const stub=rows=>async(url,opts)=>{assert.equal(new URL(url).searchParams.get('listing_status'),'eq.published');assert.ok(opts.headers.apikey.startsWith('sb_publishable_'));assert.equal(opts.headers.Authorization,undefined);return Response.json(rows);};
test('public detail escapes fields and uses real listing deep link',async()=>{const out=await detail(req,id,stub([{...r,phone:'PRIVATE-PHONE',user_id:'PRIVATE-USER',description:'PRIVATE-DESC'}]),now);assert.equal(out.status,200);const h=await out.text();assert.ok(h.includes('۱۵٬۰۰۰٬۰۰۰٬۰۰۰ تومان'));assert.ok(h.includes('&lt;script&gt;'));assert.ok(!h.includes('<script>'));assert.ok(!h.includes('PRIVATE'));assert.ok(h.includes('/?listing='+id));assert.ok(h.includes('rel="canonical"'));});
test('draft, expired, archived, missing and malformed id are not indexable',async()=>{for(const rows of [[{...r,listing_status:'draft'}],[{...r,listing_status:'archived'}],[{...r,expires_at:'2026-11-01'}],[]]){const out=await detail(req,id,stub(rows),now);assert.equal(out.status,404);assert.ok(out.headers.get('X-Robots-Tag').includes('noindex'));assert.ok(!(await out.text()).includes('تویوتا'));}assert.equal((await detail(req,'bad',stub([r]),now)).status,404);});
test('upstream failure is 503, not false removal',async()=>{const out=await detail(req,id,async()=>new Response('',{status:500}),now);assert.equal(out.status,503);assert.equal(out.headers.get('Retry-After'),'60');assert.equal(out.headers.get('X-Robots-Tag'),null);assert.ok(!(await out.text()).includes('noindex'));});
test('directory and sitemap never include private listings',async()=>{const draft={...r,id:'22222222-2222-4222-8222-222222222222',listing_status:'draft'};const expired={...r,id:'33333333-3333-4333-8333-333333333333',expires_at:'2026-10-01'};const rows=[r,draft,expired];const out=await directory(new Request('https://pelakauto.ir/ads/'),stub(rows),now);const xml=await sitemap(stub(rows),now);for(const h of [await out.text(),await xml.text()]){assert.ok(h.includes(id));assert.ok(!h.includes(draft.id));assert.ok(!h.includes(expired.id));}assert.equal((await sitemap(async()=>new Response('',{status:500}),now)).status,503);});
test('empty inventory produces valid XML and truthful empty directory',async()=>{assert.match(await (await sitemap(stub([]),now)).text(),/<urlset[^>]*><\/urlset>/);assert.match(await (await directory(new Request('https://pelakauto.ir/ads/'),stub([]),now)).text(),/آگهی فعالی/);});

test('sitemap keeps scanning a full page of expired ads',async()=>{const expired=Array.from({length:1000},(_,i)=>({...r,id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),expires_at:'2026-10-01'}));let calls=0;const out=await sitemap(async(url)=>{const u=new URL(url);assert.equal(u.searchParams.has('or'),false);calls++;return Response.json(calls===1?expired:[r]);},now);assert.equal(out.status,200);assert.equal(calls,2);const xml=await out.text();assert.ok(xml.includes(r.id));assert.ok(!xml.includes(expired[0].id));});

test('one crawlable cover is in the first HTML; sharing still uses its existing image',async()=>{
 const row={...r,image_paths:['photos/front.jpg','photos/other.jpg']};
 const out=await detail(req,id,async(url,opts)=>new URL(url).pathname.startsWith('/rest/')?
  Response.json([row]):Response.json({signedURL:'/object/sign/car-images/photos/front.jpg?token=synthetic'}),now);
 const page=await out.text();
 assert.equal(out.status,200);
 assert.equal((page.match(/<img\b/g)||[]).length,1);
 assert.ok(page.includes('src="/ads/'+id+'/cover"'));
 assert.ok(page.includes('alt="عکس تویوتا پرادو &lt;script&gt;'));
 assert.ok(page.includes('property="og:image" content="https://wzhnkciopeqdbnbknwun.supabase.co/storage/v1/object/sign/'));
 assert.ok(!page.includes('other.jpg'));
});

test('public cover rechecks the listing and redirects only to its resized first image',async()=>{
 let count=0;
 const row={...r,image_paths:['photos/front.jpg','photos/other.jpg']};
 const result=await listingCover(id.toUpperCase(),async(url,opts)=>{
  ++count;const u=new URL(url);
  if(count===1){
   assert.equal(u.searchParams.get('id'),'eq.'+id);
   assert.equal(u.searchParams.get('listing_status'),'eq.published');
   assert.equal(u.searchParams.get('select'),'id,listing_status,expires_at,image_paths');
   assert.equal(opts.headers.Authorization,undefined);return Response.json([row]);
  }
  assert.equal(u.pathname,'/storage/v1/object/sign/car-images/photos/front.jpg');
  assert.deepEqual(JSON.parse(opts.body),{expiresIn:120,transform:{width:640,quality:68,resize:'contain'}});
  return Response.json({signedURL:'/render/image/sign/car-images/photos/front.jpg?token=fixture'});
 },now);
 assert.equal(count,2);assert.equal(result.status,307);
 assert.equal(result.headers.get('Cache-Control'),'no-store');
 assert.match(result.headers.get('Location'),/^https:\/\/[^/]+\/storage\/v1\/render\/image\/sign\/car-images\/photos\/front\.jpg\?token=fixture$/);
});

test('cover rejects unpublished, expired, wrong or unverified listings and unsafe image responses',async()=>{
 let calls=0;
 const row={...r,image_paths:['photos/front.jpg']};
 for(const item of [{...row,listing_status:'draft'},{...row,listing_status:'archived'},{...row,expires_at:'2000-01-01'},{...row,expires_at:undefined},{...row,id:'22222222-2222-4222-8222-222222222222'},{...row,image_paths:[]}]){
  const res=await listingCover(id,async()=>{++calls;return Response.json([item]);},now);
  assert.equal(res.status,404);assert.equal(res.headers.get('Location'),null);
 }
 assert.equal(calls,6);
 assert.equal((await listingCover('../image',()=>{throw Error('must not fetch')},now)).status,404);
 for(const signedURL of ['https://unrelated.example/path','/object/sign/car-images/photos/front.jpg?token=fixture','/render/image/sign/car-images/photos/other.jpg?token=fixture','/render/image/sign/car-images/photos/front.jpg?width=640']){
  const out=await listingCover(id,async(url)=>new URL(url).pathname.startsWith('/rest/')?Response.json([row]):Response.json({signedURL}),now);
  assert.equal(out.status,503);assert.equal(out.headers.get('Location'),null);
 }
});

test('sell landing shows one real above-the-steps CTA and retains the canonical page',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../sell-car/index.html',import.meta.url),'utf8');
 assert.equal((html.match(/<h1>/g)||[]).length,1);
 assert.match(html,/rel="canonical" href="https:\/\/pelakauto\.ir\/sell-car\/"/);
 assert.ok(html.indexOf('href="/?pelakView=sell"')>html.indexOf('<h1>'));
 assert.ok(html.indexOf('href="/?pelakView=sell"')<html.indexOf('id="sell-steps"'));
 assert.match(html,/بعد از تأیید منتشر/);
});
