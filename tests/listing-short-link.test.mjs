import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {listingIdFromShareCode,onRequestGet,onRequestHead} from '../functions/a/[code].js';
import {detail,sitemap} from '../pelak-public-ads.mjs';

const origin='https://pelakauto.ir';
const id='0cbf5a00-8c99-4f0c-b7dd-ed851bb9febb';
const code=Buffer.from(id.replaceAll('-',''),'hex').toString('base64url');
test('canonical encodings preserve all UUID bits: zero/ones and 256 random examples',()=>{
 const words=[Buffer.alloc(16),Buffer.alloc(16,255),...Array.from({length:256},()=>randomBytes(16))];
 for(const word of words){
  const hex=word.toString('hex');
  assert.equal(listingIdFromShareCode(word.toString('base64url')).replaceAll('-',''),hex);
 }
});
test('short path redirects GET and HEAD once to the exact existing listing, with no arbitrary destination',()=>{
 const incoming=new Request(origin+'/a/'+code+'?listing=wrong&next=https%3A%2F%2Fexample.com');
 for(const route of [onRequestGet,onRequestHead]){
  const res=route({request:incoming,params:{code}});
  assert.equal(res.status,302);
  assert.equal(res.headers.get('Location'),origin+'/ads/'+id+'/?src=share');
  assert.equal(res.headers.get('Cache-Control'),'no-store');
 }
 assert.ok(JSON.parse(readFileSync(new URL('../_routes.json',import.meta.url))).include.includes('/a/*'));
});
test('invalid and non-canonical codes cannot redirect and are not indexable',()=>{
 for(const bad of [null,'','../','%',code+'=',code.slice(0,-1)+'B','https://other.invalid']) {
  const r=onRequestGet({params:{code:bad}});
  assert.equal(r.status,404);
  assert.equal(r.headers.get('X-Robots-Tag'),'noindex');
  assert.equal(r.headers.get('Location'),null);
 }
});
test('short path is not a new indexable listing; canonical and sitemap continue to name /ads/',async()=>{
 const row={id,title:'نمونه آگهی',make:'کیا',model:'سورنتو',listing_status:'published',expires_at:null,image_paths:['demo/cover.jpg']};
 const f=async()=>Response.json([row]);
 const path=origin+'/ads/'+id+'/';
 const html=await (await detail(new Request(path),id,f)).text();
 const xml=await (await sitemap(f)).text();
 assert.ok(html.includes('rel="canonical" href="'+path+'"'));
 assert.ok(html.includes('content="'+path+'cover"'));
 assert.ok(xml.includes('<loc>'+path+'</loc>'));
 assert.ok(!xml.includes(origin+'/a/'));
});

test('short entry preserves canonical cover while opening exact shared card in All',async()=>{
 const row={id,title:'نمونه آگهی',make:'کیا',model:'سورنتو',listing_status:'published',expires_at:null,image_paths:['demo/cover.jpg']};
 const path=origin+'/ads/'+id+'/';
 const html=await (await detail(new Request(path+'?src=share'),id,async()=>Response.json([row]))).text();
 assert.ok(html.includes('rel="canonical" href="'+path+'"'));
 assert.ok(html.includes('content="'+path+'cover"'));
 assert.ok(html.includes('data-share-target="/all/?focus=car:'+id+'"'));
});
