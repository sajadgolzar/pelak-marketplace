import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {marketDetail,marketSitemap,categoryLanding,pagesRef} from '../pelak-market-public.mjs';
const now=Date.parse('2026-12-22T02:12:34Z');
const id=n=>n.toString(16).padStart(8,'0')+'-0000-4000-8000-0123456789ab';
const old='2026-12-21T02:12:34Z',future='2026-12-23T02:12:34Z';
const makeAd=(n,rest={})=>({id:id(n),category:'motor',title:'موتور تست <script>alert(9)</script>',city:'رشت',details:'{"مدل":"موتور & مدل","ناشناس":"نباید نمایش داده شود"}',intent:'offer',amount_toman:123456789,storefront_id:null,published_at:old,expires_at:future,contact_phone:'+989111234567',owner_id:'private-only',...rest});
const makeShop=(n,rest={})=>({id:id(n),category:'motor',name:'فروشگاه موتور',city:'رشت',neighborhood:'سیاه‌اسطلخ',description:'توضیح فروشگاه',published_at:old,contact_phone:'+989111234567',...rest});
const req=(kind,key,{slash=true,method='GET',host='pelakauto.ir'}={})=>new Request('https://'+host+'/market/'+kind+'/'+key+(slash?'/':''),{method});
const fixture=({ads=[],shops=[],forceCode=null,ignoreOrder=false}={})=>{
 const calls=[];
 const fetch=async (input,params)=>{
  const u=new URL(input);calls.push({u,params});
  assert.equal(u.hostname,'wzhnkciopeqdbnbknwun.supabase.co');
  assert.ok(['/rest/v1/pelak_category_public_listings','/rest/v1/pelak_public_category_storefronts'].includes(u.pathname));
  assert.equal(params.method,'GET');assert.equal(params.redirect,'manual');
  assert.ok(params.headers.apikey.startsWith('sb_publishable_'));assert.ok(!params.headers.Authorization);
  assert.ok(!u.searchParams.get('select').includes('contact_phone'));
  assert.ok(!u.searchParams.get('select').includes('owner_id'));
  if(forceCode)return new Response('unavailable',{status:forceCode});
  const f=u.searchParams.get('id');const pick=u.pathname.endsWith('listings')?ads:shops;
  let rows=f?.startsWith('eq.')?pick.filter(x=>x.id===f.slice(3)):f?.startsWith('gt.')?pick.filter(x=>x.id>f.slice(3)):f?.startsWith('in.(')?pick.filter(x=>f.slice(4,-1).split(',').includes(x.id)):pick;
  const cat=u.searchParams.get('category');if(cat?.startsWith('in.('))rows=rows.filter(x=>cat.slice(4,-1).split(',').includes(x.category));
  return Response.json((ignoreOrder?rows:[...rows].sort((a,b)=>a.id.localeCompare(b.id))).slice(0,Number(u.searchParams.get('limit'))));
 };
 return {fetch,calls};
};
test('real approved listing template escapes user input and links back to full browser UI',async()=>{
 const {fetch}=fixture({ads:[makeAd(1)]});
 const out=await marketDetail(req('ad',id(1)),'ad',id(1),fetch,now);
 assert.equal(out.status,200);assert.equal(out.headers.get('x-robots-tag'),null);
 const body=await out.text();
 assert.match(body,new RegExp('https://pelakauto.ir/market/ad/'+id(1)+'/'));
 assert.match(body,/href="\/motorcycles\/\?ad=/);
 assert.match(body,/موتور &amp; مدل/);
 assert.ok(body.includes('&lt;script&gt;'));assert.ok(!body.includes('<script>'));
 assert.ok(!body.includes('نباید نمایش داده شود'));
 assert.ok(!body.includes('989111234567')&&!body.includes('private-only'));
});
test('approved storefront SSR uses stable shop canonical and links to proper inventory',async()=>{
 const {fetch}=fixture({shops:[makeShop(12,{category:'business'})]});
 const out=await marketDetail(req('shop',id(12)),'shop',id(12),fetch,now);
 assert.equal(out.status,200);const body=await out.text();
 assert.match(body,/فروشگاه موتور/);assert.match(body,/سیاه‌اسطلخ/);
 assert.match(body,/href="\/businesses\/\?store=/);assert.ok(!body.includes('989111234567'));
});
test('wrong kind, invalid ids, unavailable, expired, inactive rules never create SEO content',async()=>{
 const {fetch,calls}=fixture({ads:[makeAd(2,{expires_at:old}),makeAd(3,{category:'property'}),makeAd(4,{category:'stay'}),makeAd(5,{published_at:future}),makeAd(6,{expires_at:null,storefront_id:id(90)}),makeAd(7,{city:''})],shops:[makeShop(40,{category:'stay'})]});
 for(const n of [2,4,5,6,7,9]){
  const out=await marketDetail(req('ad',id(n)),'ad',id(n),fetch,now);
  assert.equal(out.status,404,n);assert.match(out.headers.get('x-robots-tag'),/noindex/);
  assert.ok(!(await out.text()).includes('rel="canonical"'));
 }
 const property=await marketDetail(req('ad',id(3)),'ad',id(3),fetch,now);assert.equal(property.status,200);assert.match(await property.text(),/مالکیت ملک توسط پلاک استعلام نشده/);
 const out=await marketDetail(req('shop',id(40)),'shop',id(40),fetch,now);assert.equal(out.status,404);
 const count=calls.length;
 assert.equal((await marketDetail(req('ad','untrusted'),'ad','untrusted',fetch,now)).status,404);
 assert.equal(calls.length,count);
});
test('SEO redirects only a verified canonical duplicate; supports GET/HEAD and retryable outage',async()=>{
 const {fetch}=fixture({ads:[makeAd(1)]});
 const out=await marketDetail(req('ad',id(1),{slash:false}),'ad',id(1),fetch,now);
 assert.equal(out.status,308);assert.equal(out.headers.get('Location'),'https://pelakauto.ir/market/ad/'+id(1)+'/');
 assert.equal((await marketDetail(req('ad',id(19),{slash:false}),'ad',id(19),fetch,now)).status,404);
 const head=await pagesRef(req('ad',id(1),{method:'HEAD'}),()=>marketDetail(req('ad',id(1)),'ad',id(1),fetch,now));
 assert.equal(head.status,200);assert.equal(await head.text(),'');
 const post=await pagesRef(req('ad',id(1),{method:'POST'}),()=>{throw Error('POST should not query');});assert.equal(post.status,405);
 const bad=await marketDetail(req('ad',id(1)),'ad',id(1),fixture({forceCode:503}).fetch,now);
 assert.equal(bad.status,503);assert.equal(bad.headers.get('Retry-After'),'60');assert.equal(bad.headers.get('X-Robots-Tag'),null);
});
test('sitemap lists real approved eligible rows only, handling lifetime and sensitive categories',async()=>{
 const ads=[makeAd(1),makeAd(2,{expires_at:old}),makeAd(3,{category:'property'}),makeAd(4,{category:'stay'}),makeAd(5,{published_at:future}),makeAd(6,{expires_at:null,storefront_id:id(90)}),makeAd(7,{expires_at:null,storefront_id:id(20)}),makeAd(8,{category:'services',expires_at:null,storefront_id:id(21)}),makeAd(9,{category:'lost_documents'}),makeAd(10,{city:''}),makeAd(11,{expires_at:null,storefront_id:id(21)})];
 const shops=[makeShop(20),makeShop(21,{category:'business'}),makeShop(22,{category:'stay'}),makeShop(23,{published_at:future})];
 const {fetch}=fixture({ads,shops});
 const out=await marketSitemap(fetch,now);assert.equal(out.status,200);const xml=await out.text();
 const loc=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
 assert.deepEqual(loc,[...['/all/','/businesses/','/motorcycles/','/property/','/services/'].map(p=>'https://pelakauto.ir'+p),... [['ad',1],['ad',3],['ad',7],['ad',8],['shop',20],['shop',21]].map(([k,n])=>'https://pelakauto.ir/market/'+k+'/'+id(n)+'/')].sort());
 const sensitive=await marketDetail(req('ad',id(9)),'ad',id(9),fetch,now);
 assert.equal(sensitive.status,200);assert.equal(sensitive.headers.get('X-Robots-Tag'),'noindex, follow');
 assert.match(await sensitive.text(),/section=lost_documents/);
 const empty=await marketSitemap(fixture().fetch,now);assert.equal((await empty.text()).includes('<loc>'),false);
});
test('sitemap pagination does not silently truncate or cache stale inventory',async()=>{
 const ads=Array.from({length:1001},(_,i)=>makeAd(i+1));
 const {fetch,calls}=fixture({ads});let out=await marketSitemap(fetch,now);
 assert.equal(out.status,200);assert.equal(out.headers.get('Cache-Control'),'no-store');
 assert.equal((await out.text()).match(/<loc>/g).length,1003);assert.equal(calls.length,3);
 out=await marketSitemap(fixture({ads:[makeAd(2),makeAd(1)],ignoreOrder:true}).fetch,now);assert.equal(out.status,503);
 out=await marketSitemap(fixture({forceCode:500}).fetch,now);assert.equal(out.status,503);
});
test('GitHub Pages canonical fallback handles only exact known paths and preserves old car redirect',async()=>{
 const html=await fs.readFile(new URL('../404.html',import.meta.url),'utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const run=(hostname,pathname)=>{
  let redirected=null;
  vm.runInNewContext(js,{location:{hostname,pathname,replace:v=>redirected=v},document:{getElementById:()=>({})}});
  return redirected;
 };
 for(const kind of ['ad','shop'])assert.equal(run('pelakauto.com','/market/'+kind+'/'+id(1)),'https://pelakauto.ir/market/'+kind+'/'+id(1)+'/');
 assert.equal(run('pelakauto.com','/ads/'+id(1)),'https://pelakauto.ir/ads/'+id(1)+'/');
 assert.equal(run('pelakauto.ir','/market/ad/'+id(1)),null);assert.equal(run('bad.example','/market/ad/'+id(1)),null);assert.equal(run('pelakauto.com','/market/ad/'+id(1)+'/extra'),null);
});

const landingRequest=(path)=>new Request('https://pelakauto.ir'+path);
const staticLanding=(path)=>async()=>new Response('<!doctype html><meta name="robots" content="noindex,follow"><link rel="canonical" href="https://pelakauto.ir'+path+'"><main><h1>دسته</h1><div id="category-content"><p data-loading role="status">در حال دریافت آگهی‌ها…</p></div></main>',{headers:{'Content-Type':'text/html','ETag':'old'}});
test('category only indexes when approved non-sensitive inventory is crawlable and canonical',async()=>{
 const {fetch}=fixture({ads:[makeAd(1,{category:'property',title:'ملک <script>bad</script> $&'})]});
 let out=await categoryLanding(landingRequest('/property/'),staticLanding('/property/'),fetch,now);
 assert.equal(out.status,200);assert.equal(out.headers.get('Cache-Control'),'no-store');assert.equal(out.headers.get('ETag'),null);
 let page=await out.text();assert.doesNotMatch(page,/noindex|<script>/);assert.match(page,/ملک &lt;script&gt;bad/);assert.match(page,/\$&amp;/);assert.doesNotMatch(page,/data-loading/);assert.match(page,/href="\/market\/ad\//);
 out=await categoryLanding(landingRequest('/property/?ad='+id(1)),staticLanding('/property/'),fetch,now);assert.match(await out.text(),/noindex,follow/);
 out=await categoryLanding(landingRequest('/newspaper/'),staticLanding('/newspaper/'),fixture({ads:[makeAd(3,{category:'lost_documents'})]}).fetch,now);assert.match(await out.text(),/noindex,follow/);
});
test('empty, expired, future, unpublished lifetime and failed category reads keep the static noindex shell',async()=>{
 for(const data of [{},{ads:[makeAd(1,{category:'property',expires_at:old})]},{ads:[makeAd(1,{category:'property',published_at:future})]},{ads:[makeAd(1,{category:'property',expires_at:null,storefront_id:id(90)})]},{forceCode:503}]){
  const res=await categoryLanding(landingRequest('/property/'),staticLanding('/property/'),fixture(data).fetch,now);assert.match(await res.text(),/noindex,follow/);
 }
});
test('valid lifetime offer can use an approved storefront while category sitemap includes its route',async()=>{
 const {fetch}=fixture({ads:[makeAd(1,{category:'services',expires_at:null,storefront_id:id(20)})],shops:[makeShop(20,{category:'business'})]});
 const res=await categoryLanding(landingRequest('/services/'),staticLanding('/services/'),fetch,now);assert.doesNotMatch(await res.text(),/noindex/);
 const xml=await (await marketSitemap(fetch,now)).text();assert.match(xml,/https:\/\/pelakauto.ir\/services\//);assert.match(xml,/https:\/\/pelakauto.ir\/all\//);
});

test('real-estate business projection has the Property landing and shop link, never Business landing',async()=>{const broker=makeShop(45,{category:'business',trade_key:'realestate',name:'دفتر املاک آزمایشی'});const {fetch}=fixture({shops:[broker]});const home=await categoryLanding(landingRequest('/property/'),staticLanding('/property/'),fetch,now);assert.match(await home.text(),/دفتر املاک آزمایشی/);const business=await categoryLanding(landingRequest('/businesses/'),staticLanding('/businesses/'),fetch,now);assert.doesNotMatch(await business.text(),/دفتر املاک آزمایشی/);const detail=await marketDetail(req('shop',id(45)),'shop',id(45),fetch,now);assert.match(await detail.text(),/href="\/property\/\?store=/);const sitemap=await marketSitemap(fetch,now);const xml=await sitemap.text();assert.match(xml,/pelakauto.ir\/property\//);assert.doesNotMatch(xml,/pelakauto.ir\/businesses\//);});
