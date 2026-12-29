import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { onRequestGet } from '../functions/index.js';
import { detail } from '../pelak-public-ads.mjs';
import { onRequestGet as followShortLink } from '../functions/a/[code].js';
import { listingShareTitle } from '../pelak-listing-share-title.mjs';

const id='03683def-d8c6-46b8-8c25-0618e089b610', origin='https://pelakauto.ir';
const row={id,title:'عنوان ویژهٔ فروشنده & "ب", <>',make:'هوندا',model:'سیویک',year:2017,listing_status:'published',expires_at:null,image_paths:['demo/photo.jpg']};
const escaped='عنوان ویژهٔ فروشنده &amp; &quot;ب&quot;, &lt;&gt; | پلاک';
function upstream(data,calls){
 return async (u)=>{const url=new URL(u);calls.push(url);
  return new Response(JSON.stringify(url.pathname.startsWith('/storage/')?
    {signedURL:'/object/sign/car-images/demo/photo.jpg?token=synthetic'}:[data]),{headers:{'Content-Type':'application/json'}});
 };
}
test('canonical detail preserves search metadata, secure escaping and same-domain cover; ignores query headline',async()=>{
 const calls=[];const rsp=await detail(new Request(origin+'/ads/'+id+'/?title=BAD'),id,upstream(row,calls));
 const page=await rsp.text();
 assert.equal(rsp.status,200);
 assert.ok(page.includes('<meta property="og:title" content="'+escaped+'">'));
 assert.ok(page.includes('<title>فروش هوندا سیویک 2017 | پلاک</title>'));
 assert.ok(page.includes('<link rel="canonical" href="'+origin+'/ads/'+id+'/">'));
 assert.ok(page.includes('content="'+origin+'/ads/'+id+'/cover"'));assert.equal(calls.length,1);assert.ok(!page.includes('BAD'));
 assert.equal(calls[0].searchParams.get('listing_status'),'eq.published');
 assert.match(calls[0].searchParams.get('select'),/\btitle\b/);
});
test('legacy query rewrites actual title; homepage, expired and non-public rows are not rewritten',async()=>{
 const originalFetch=globalThis.fetch, savedRewriter=globalThis.HTMLRewriter, calls=[];
 let html='', canonical=null;
 class TestRewriter {
  constructor(){this.handlers={}}
  on(name,handler){this.handlers[name]=handler;return this}
  transform(page){this.handlers.head.element({prepend:value=>html=value});
   this.handlers['link[rel=canonical]'].element({setAttribute:(prop,value)=>canonical=value});return page;}
 }
 const next=()=>new Response('normal',{headers:{'Content-Type':'text/html'}});
 globalThis.HTMLRewriter=TestRewriter;
 try {
  globalThis.fetch=upstream(row,calls);
  await onRequestGet({request:new Request(origin+'/?listing='+id+'&model=BAD&title=BAD'),next});
  assert.ok(html.includes('<meta property="og:title" content="'+escaped+'">'));
  assert.ok(!html.includes('BAD'));assert.ok(html.includes('content="'+origin+'/ads/'+id+'/cover"'));assert.equal(calls.length,1);
  assert.equal(canonical,origin+'/ads/'+id+'/');
  const count=calls.length;
  await onRequestGet({request:new Request(origin+'/'),next});
  await onRequestGet({request:new Request(origin+'/?listing='+id+'&listing='+id),next});
  assert.equal(calls.length,count);
  for(const changed of [{listing_status:'draft'},{listing_status:'archived'},{expires_at:'2000-01-01'},{expires_at:'invalid'}]){
   html='';globalThis.fetch=upstream({...row,...changed},calls);
   await onRequestGet({request:new Request(origin+'/?listing='+id),next});assert.equal(html,'');
  }
 } finally {globalThis.fetch=originalFetch;globalThis.HTMLRewriter=savedRewriter;}
});
test('frontend native share matches category preview; copy contains one URL and SMS retains headline',async()=>{
 const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const block=source.match(/ function shareableListing[\s\S]*?(?= function publishLabel)/)[0];
 const calls=[],writes=[];
 const context={ URL,btoa,isUUID:value=>value===id,navigator:{share: async x=>calls.push(x),clipboard:{writeText:async x=>writes.push(x)}},alert(){} };
 runInNewContext(block,context);
 await context.nativeShare(row); await context.pelakCopyLink(row);
 assert.equal(calls[0].title,row.title);assert.equal(Object.hasOwn(calls[0],'text'),false);assert.equal(calls[0].url,origin+'/a/'+Buffer.from(id.replaceAll('-',''),'hex').toString('base64url'));
 const code=new URL(calls[0].url).pathname.split('/').at(-1);
 assert.equal(followShortLink({params:{code}}).headers.get('Location'),origin+'/ads/'+id+'/?src=share');
 assert.ok(calls[0].url.length<(origin+'/?listing='+id+'&src=share').length);
 assert.equal(writes[0],calls[0].url);assert.equal(context.shareMessage(row),row.title+'\n'+calls[0].url);
 await context.nativeShare({...row,listing_status:'draft'});
 await context.pelakCopyLink({...row,expires_at:'2000-01-01'});
 assert.equal(calls.length,1);assert.equal(writes.length,1);
 context.navigator.share=async()=>{throw Object.assign(Error('user cancelled'),{name:'AbortError'});};await context.nativeShare(row);assert.equal(writes.length,1);
 context.navigator.share=undefined;await context.nativeShare(row);assert.equal(writes[1],calls[0].url);
 context.navigator.share=async x=>calls.push(x);context.btoa=undefined;
 await context.nativeShare(row);
 assert.equal(calls[1].url,origin+'/?listing='+id+'&src=share');
});
test('headline fallback and safe Unicode truncation',()=>{
 assert.equal(listingShareTitle({title:'\n\u202e',make:'Honda',model:'Civic'}),'Honda Civic');
 assert.equal(Array.from(listingShareTitle({title:'🚗'.repeat(250)})).length,120);
});

test('expired publication preserves unrelated detail actions but never shows share actions',()=>{
 const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const gate=source.match(/ function shareableListing[^\n]+/)[0];
 const toolbar=source.match(/ function addShareToolbar[\s\S]*?(?= window\.pelakPublicDetailExtras)/)[0];
 class Element {
  constructor(){this.children=[];}
  append(...items){this.children.push(...items);}
  querySelector(){return null;}
  addEventListener(){}
 }
 const context={document:{createElement:()=>new Element()},isUUID:value=>value===id,adminRole:'super_admin'};
 runInNewContext(gate+'\n'+toolbar,context);
 const render=(r,detail=true)=>context.addShareToolbar(new Element(),r,{detail});
 assert.equal(render(row).children.length,4);
 for(const expires_at of ['2000-01-01','invalid',undefined]){
  const item={...row,expires_at};
  const bar=render(item);
  assert.deepEqual(bar.children.map(n=>n.className),['pelak-owner-remove-admin']);
  assert.equal(render(item,false),undefined);
 }
 context.adminRole=null;
 const expiredBar=render({...row,expires_at:'2000-01-01'});
 assert.ok(expiredBar,'published detail still provides the container for the report action');
 assert.equal(expiredBar.children.length,0);
 assert.equal(render({...row,listing_status:'draft'}),undefined);
 const {expires_at,...missing}=row;
 assert.equal(context.shareableListing(missing),false);
});
test('direct, edge and favorites public listing queries carry status and expiry',()=>{
 const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const edge=readFileSync(new URL('../functions/api/public-feed.js',import.meta.url),'utf8');
 assert.match(source,/let common='[^']*listing_status[^']*expires_at/);
 assert.match(source,/published_at,listing_status,expires_at'\)\.in\('id',batch\)/);
 assert.match(edge,/const FIELDS[\s\S]*?listing_status[\s\S]*?expires_at/);
});

test('external legacy share URL redirects to canonical detail, internal listing CTA stays available',async()=>{
 const request=new Request(origin+'/?listing='+id+'&src=share');
 const out=await onRequestGet({request,next:()=>{throw Error('must not fetch homepage')}});
 assert.equal(out.status,302);
 assert.equal(out.headers.get('Location'),origin+'/ads/'+id+'/?src=share');
 const response=await detail(new Request(out.headers.get('Location')),id,upstream(row,[]));
 const html=await response.text();
 assert.ok(html.includes('href="/all/?focus=car:'+id+'"'));
 assert.ok(html.includes('data-share-target="/all/?focus=car:'+id+'"'));
 assert.ok(html.includes('href="/?listing='+id+'"'));

});

test('all supported public category share pages carry their own title and canonical URL; sensitive categories keep their safe image policy',async()=>{
 const {marketDetail}=await import('../pelak-market-public.mjs');
 const path=origin+'/market/ad/'+id+'/';
 const photo=id+'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
 for(const category of ['property','motor','parts','services','car_wanted','newspaper','other','jobs','lost_items','lost_documents','roommates']){
  const privatePreview=['lost_items','lost_documents','roommates'].includes(category);
  const title='عنوان آگهی '+category;
  const item={id,category,intent:'offer',title,city:'رشت',published_at:'2026-01-01T00:00:00Z',expires_at:'2030-01-01T00:00:00Z',photo_paths:[photo]};
  const fetcher=async()=>new Response(JSON.stringify([item]));
  const res=await marketDetail(new Request(path), 'ad',id,fetcher,Date.parse('2026-12-29'));
  const page=await res.text();
  assert.equal(res.status,200,category);
  assert.match(page,new RegExp('<meta property="og:title" content="'+title+' \\|'));
  assert.ok(page.includes('<meta property="og:url" content="'+path+'">'),category);
  assert.ok(page.includes('<meta property="og:image" content="'+(privatePreview?origin+'/pelak-icon-512.png':path+'cover')+'">'),category);
  assert.equal(res.headers.has('X-Robots-Tag'),privatePreview,category);
  assert.ok(page.includes('data-share-target="/all/?focus=ad:'+id+'"'),category);
 }
 const card=readFileSync(new URL('../staging/category-listings/pelak-category-card.mjs',import.meta.url),'utf8');
 assert.match(card,/navigator\.share\(\{title:row\.title\?\?row\.name,url:link\}\)/);
 assert.match(card,/navigator\.clipboard\.writeText\(link\)/);
});
