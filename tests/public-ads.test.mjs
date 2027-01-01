import test from 'node:test';import assert from 'node:assert/strict';import {detail,directory,sitemap,listingCover,listingLastmod,headOf} from '../pelak-public-ads.mjs';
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

test('one crawlable cover is in the first HTML; share metadata uses the same sized cover without signing during HTML',async()=>{
 const row={...r,image_paths:['photos/front.jpg','photos/other.jpg']};
 let calls=0;
 const out=await detail(req,id,async(url,opts)=>{calls++;assert.ok(new URL(url).pathname.startsWith('/rest/'));return Response.json([row]);},now);
 assert.equal(calls,1);
 const page=await out.text();
 assert.equal(out.status,200);
 assert.equal((page.match(/<img\b/g)||[]).length,1);
 assert.ok(page.includes('cover?photo=2'));
 assert.ok(!page.includes('loading="lazy"'));
 assert.ok(page.includes('data-pelak-original-src="/ads/'+id+'/cover"'));assert.ok(page.includes('src="/ads/'+id+'/cover?relay=1&amp;preview=640&amp;card=1"'));
 assert.ok(page.includes('alt="عکس تویوتا پرادو &lt;script&gt;'));
 assert.ok(page.includes('property="og:image" content="https://pelakauto.ir/ads/'+id+'/cover"'));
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
 for(const signedURL of ['https://unrelated.example/path','/render/image/sign/car-images/photos/other.jpg?token=fixture','/render/image/sign/car-images/photos/front.jpg?width=640']){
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

test('sitemap emits only verified public publication dates without a later unsupported edit',async()=>{
 const base={...r,created_at:'2026-11-25T10:00:00+03:30',published_at:'2026-11-26T14:00:00+03:30',updated_at:'2026-11-26T14:00:00+03:30'};
 const expected='2026-11-26T10:30:00.000Z';
 assert.equal(listingLastmod(base,now),expected);
 for(const x of [{...base,published_at:null},{...base,published_at:'2026-11-29T14:00:00Z'},{...base,published_at:'2026-11-24T14:00:00Z'},{...base,updated_at:'2026-11-27T14:00:00Z'},{...base,updated_at:'garbage'}]){
  assert.equal(listingLastmod(x,now),null);
 }
 const changed={...base,id:'22222222-2222-4222-8222-222222222222',updated_at:'2026-11-27T14:00:00Z'};
 const draft={...base,id:'33333333-3333-4333-8333-333333333333',listing_status:'draft'};
 const xml=await (await sitemap(stub([base,changed,draft]),now)).text();
 assert.ok(xml.includes('<loc>https://pelakauto.ir/ads/'+id+'/</loc><lastmod>'+expected+'</lastmod>'));
 assert.ok(xml.includes('<loc>https://pelakauto.ir/ads/'+changed.id+'/</loc></url>'));
 assert.ok(!xml.includes(draft.id));
 assert.equal((xml.match(/<lastmod>/g)||[]).length,1);
});

test('GitHub Pages fallback sends only precise .com listing paths to the .ir equivalent',async()=>{
 const fs=await import('node:fs/promises');const {runInNewContext}=await import('node:vm');
 const html=await fs.readFile(new URL('../404.html',import.meta.url),'utf8');
 const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 assert.match(html,/name="robots" content="noindex,follow"/);
 const test=(hostname,pathname)=>{
  const nav=[],nodes={};runInNewContext(js,{location:{hostname,pathname,replace:u=>nav.push(u)},document:{getElementById:k=>nodes[k]??=(Object.create(null))}});return nav;
 };
 assert.deepEqual(test('pelakauto.com','/ads/'+id),['https://pelakauto.ir/ads/'+id+'/']);
 assert.deepEqual(test('www.pelakauto.com','/ads/'+id.toUpperCase()+'/'),['https://pelakauto.ir/ads/'+id+'/']);
 const code=Buffer.from(id.replaceAll('-',''),'hex').toString('base64url');
 assert.deepEqual(test('pelakauto.com','/a/'+code),['https://pelakauto.ir/a/'+code]);
 assert.deepEqual(test('pelakauto.com','/a/'+code.slice(0,-1)+'B'),[]);
 for(const [host,path] of [['pelakauto.ir','/ads/'+id],['test.pelakauto.com','/ads/'+id],['pelakauto.com','/ads/'+id+'/cover'],['pelakauto.com','/ads/'],['pelakauto.com','/random']])assert.deepEqual(test(host,path),[]);
});

test('domestic year and city in crawlable ad title agree with the marketplace; only exact price guides link',async()=>{
 const iran={...r,make:'ايران‌خودرو',model:'رانا پلاس',trim:'',city:'رشت',year:2022};
 const page=await (await detail(req,id,stub([iran]),now)).text();
 assert.match(page,/<title>فروش ايران‌خودرو رانا پلاس ۱۴۰۱ در رشت \| پلاک<\/title>/);
 assert.match(page,/<dt>سال مدل<\/dt><dd>۱۴۰۱<\/dd>/);
 assert.match(page,/href="\/prices\/runna-plus\/">راهنمای قیمت رانا پلاس/);
 const cards=await (await directory(new Request('https://pelakauto.ir/ads/'),stub([iran]),now)).text();
 assert.match(cards,/<h2>ايران‌خودرو رانا پلاس ۱۴۰۱<\/h2>/);
 const manual=await (await detail(req,id,stub([{...iran,make:'IKCO',model:'پژو ۲۰۷',city:''}]),now)).text();
 assert.match(manual,/href="\/prices\/peugeot-207\/">راهنمای قیمت پژو ۲۰۷/);
 assert.doesNotMatch(manual,/۱۴۰۱ در /);
 const foreign=await (await detail(req,id,stub([{...iran,make:'کیا',model:'K5',year:2025}]),now)).text();
 assert.match(foreign,/<title>فروش کیا K5 2025 در رشت \| پلاک<\/title>/);
 assert.doesNotMatch(foreign,/href="\/prices\/[a-z][^"]*"/);
 assert.match(foreign,/href="\/car-price">تخمین قیمت خودروی کارکرده/);
 const differentBrand=await (await detail(req,id,stub([{...iran,make:'تویوتا'}]),now)).text();
 const differentModel=await (await detail(req,id,stub([{...iran,model:'رانا'}]),now)).text();
 assert.doesNotMatch(differentBrand,/href="\/prices\/runna-plus\//);
 assert.doesNotMatch(differentModel,/href="\/prices\/runna-plus\//);
});

test('public directory keeps retry and useful links but does not signal a valid crawl on source failure',async()=>{
 const out=await directory(new Request('https://pelakauto.ir/ads/'),async()=>new Response('',{status:502}),now);
 assert.equal(out.status,503);
 assert.equal(out.headers.get('Retry-After'),'60');
 assert.equal(out.headers.get('X-Robots-Tag'),null);
 const page=await out.text();
 assert.match(page,/دریافت فهرست زنده آگهی‌ها موقتاً ممکن نیست/);
 assert.match(page,/href="\/sell-car\//);
 assert.doesNotMatch(page,/آگهی فعالی برای نمایش وجود ندارد|rel="canonical"|name="robots"/);
});

test('search metadata never promotes seller-entered neighborhood or street text to a city',async()=>{
 const row={...r,make:'کیا',model:'K5',city:'رشت، خیابان نمونه، پلاک ۱۰',country:'USER-ENTERED-COUNTRY',year:2025};
 const h=await (await detail(req,id,stub([row]),now)).text();
 assert.match(h,/<title>فروش کیا K5 2025 \| پلاک<\/title>/);
 const heading=h.match(/<h1>(.*?)<\/h1>/)[1], head=h.split('</head>')[0];
 assert.equal(heading,'فروش کیا K5 2025');
 assert.doesNotMatch(head,/خیابان نمونه|USER-ENTERED-COUNTRY/);
 assert.match(h,/<dt>موقعیت<\/dt><dd>رشت، خیابان نمونه/);
});

test('directory compares real mileage and suppresses detailed locations on cards',async()=>{
 const zero={...r,mileage_km:0,city:'تهران'}, used={...r,id:'22222222-2222-4222-8222-222222222222',mileage_km:32000,city:'کوچه خصوصی'}, unknown={...r,id:'33333333-3333-4333-8333-333333333333',mileage_km:null};
 const html=await (await directory(new Request('https://pelakauto.ir/ads/'),stub([zero,used,unknown]),now)).text();
 assert.match(html,/تهران · صفر کیلومتر/);
 assert.match(html,/۳۲٬۰۰۰ کیلومتر/);
 assert.doesNotMatch(html,/کوچه خصوصی/);
 assert.equal((html.match(/کیلومتر/g)||[]).length,2);
 assert.match(html,/<a class="button secondary" href="\/sell-car\/">ثبت رایگان آگهی فروش خودرو/);
});

test('numbered gallery reads only a published listing image, falls back to original with short TTL, rejects invalid slots',async()=>{
 const row={...r,image_paths:['photos/front.jpg','photos/other.jpg']},calls=[];
 const f=async(url,opts)=>{
  const u=new URL(url); calls.push(u.pathname);
  if(u.pathname.startsWith('/rest/'))return Response.json([row]);
  assert.match(u.pathname,/photos\/other.jpg$/);
  const payload=JSON.parse(opts.body);
  if(payload.transform)return new Response('',{status:400});
  assert.equal(payload.expiresIn,120);
  return Response.json({signedURL:'/object/sign/car-images/photos/other.jpg?token=fixture'});
 };
 const out=await listingCover(id,f,now,1);
 assert.equal(out.status,307);assert.match(out.headers.get('Location'),/photos\/other.jpg\?token=fixture$/);assert.equal(calls.length,3);
 assert.equal((await listingCover(id,()=>{throw Error('must not fetch')},now,8)).status,404);
 assert.equal((await listingCover(id,stub([row]),now,2)).status,404);
});

test('canonical vehicle HEAD preserves GET status, public headers and error privacy without response body',async()=>{
 for(const [rows,status] of [[[r],200],[[{...r,listing_status:'draft'}],404],[[{...r,expires_at:'2026-10-01'}],404],[[],404]]){
  const get=await detail(req,id,stub(rows),now);const head=await headOf(detail(req,id,stub(rows),now));assert.equal(head.status,status);assert.equal(head.headers.get('Content-Type'),get.headers.get('Content-Type'));assert.equal(head.headers.get('X-Robots-Tag'),get.headers.get('X-Robots-Tag'));assert.equal(await head.text(),'');
 }
 const head=await headOf(detail(req,id,async()=>new Response('',{status:500}),now));assert.equal(head.status,503);assert.equal(head.headers.get('Retry-After'),'60');assert.equal(await head.text(),'');
 const xml=await headOf(sitemap(stub([r]),now));assert.equal(xml.status,200);assert.match(xml.headers.get('Content-Type'),/xml/);assert.equal(await xml.text(),'');
});
test('Pages routes register bodyless HEAD handlers for vehicle ads, directory, covers and sitemap',async()=>{
 for(const path of ['../functions/ads/[id].js','../functions/ads/index.js','../functions/ads/[id]/cover.js','../functions/sitemap-listings.xml.js']){
  const route=await import(path);assert.equal(typeof route.onRequestHead,'function');assert.equal(typeof route.onRequestGet,'function');
 }
 const route=await import('../functions/ads/[id].js');const result=await route.onRequestHead({request:new Request('https://pelakauto.ir/ads/bad/',{method:'HEAD'}),params:{id:'bad'}});assert.equal(result.status,404);assert.equal(await result.text(),'');
});

test('rescue fetch signs only the original approved attachment and never follows upstream redirects',async()=>{
 const row={...r,image_paths:['photos/front.jpg']},calls=[];
 const res=await listingCover(id,async(url,opts)=>{
  const u=new URL(url);calls.push([u.pathname,opts.method]);
  if(u.pathname.startsWith('/rest/'))return Response.json([row]);
  if(opts.method==='POST'){
   assert.deepEqual(JSON.parse(opts.body),{expiresIn:120});
   return Response.json({signedURL:'/object/sign/car-images/photos/front.jpg?token=fixture'});
  }
  assert.equal(u.pathname,'/storage/v1/object/sign/car-images/photos/front.jpg');
  assert.equal(opts.redirect,'manual');
  return new Response(new Uint8Array([255,216,255,217]),{headers:{'Content-Type':'image/jpeg'}});
 },now,0,true);
 assert.equal(res.status,200);assert.equal(calls.length,3);assert.equal(res.headers.get('Cache-Control'),'no-store');assert.equal(res.headers.get('Location'),null);
});

test('card rescue returns the requested bounded thumbnail; original only on explicit compatibility fallback',async()=>{
 const row={...r,image_paths:['photos/front.jpg','photos/other.jpg']},calls=[];
 async function run(item,previewWidth,failPreview=false){
  calls.length=0;return listingCover(id,async(url,opts)=>{
   const u=new URL(url);if(u.pathname.startsWith('/rest/'))return Response.json(item?[item]:[]);
   if(opts.method==='POST'){
    assert.match(u.pathname,/\/photos\/front\.jpg$/);const body=JSON.parse(opts.body);calls.push(body);
    if(body.transform&&failPreview)return new Response(null,{status:503});
    return Response.json({signedURL:(body.transform?'/render/image/sign/':'/object/sign/')+'car-images/photos/front.jpg?token=fixture'});
   }
   assert.equal(opts.redirect,'manual');return new Response(new Uint8Array(u.pathname.includes('/render/')?67808:748434),{headers:{'Content-Type':'image/jpeg'}});
  },now,0,true,previewWidth);
 }
 for(const width of [480,640]){
  const out=await run(row,width);assert.equal(out.status,200);assert.equal((await out.arrayBuffer()).byteLength,67808);
  assert.deepEqual(calls,[{expiresIn:120,transform:{width,quality:width===480?58:68,resize:'contain'}}]);assert.equal(out.headers.get('Cache-Control'),'no-store');
 }
 let out=await run(row,480,true);assert.equal((await out.arrayBuffer()).byteLength,748434);assert.equal(calls.length,2);assert.equal(calls[1].transform,undefined);
 out=await run(row,0);assert.equal((await out.arrayBuffer()).byteLength,748434);assert.deepEqual(calls,[{expiresIn:120}]);
 for(const item of [null,{...row,listing_status:'draft'},{...row,listing_status:'archived'},{...row,expires_at:'2000-01-01'},{...row,image_paths:[]},{...row,id:'22222222-2222-4222-8222-222222222222'}]){assert.equal((await run(item,480)).status,404);assert.equal(calls.length,0);}
});
