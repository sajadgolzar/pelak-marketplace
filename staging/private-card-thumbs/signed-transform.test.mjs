import test from 'node:test';import assert from 'node:assert/strict';
import * as M from '@imagemagick/magick-wasm';import {readFileSync} from 'node:fs';
import {makeSignedTransform,checkWebp} from './signed-transform.mjs';import {generateOne} from './core.mjs';
await M.initializeImageMagick(readFileSync(new URL(import.meta.resolve('@imagemagick/magick-wasm/magick.wasm'))));
const image=M.ImageMagick.read(M.MagickColors.Red,240,320,i=>i.write(M.MagickFormat.WebP,b=>Uint8Array.from(b)));
const large=M.ImageMagick.read(M.MagickColors.Red,401,400,i=>i.write(M.MagickFormat.WebP,b=>Uint8Array.from(b)));
const origin='https://qa.example',key='service-fixture',path='owner/listing/photo.jpg',source={source_bucket:'car-images',source_path:path};
const route='/render/image/sign/car-images/'+path+'?token=short-fixture';
const response=(b=image,h={})=>new Response(b,{headers:{'Content-Type':'image/webp',...h}});
function fixture({sign=route,body=response(),requests=[]}={}){
 return makeSignedTransform({origin,key,fetcher:async(url,opts)=>{requests.push([url,opts]);return opts.method==='POST'?Response.json({signedURL:sign}):body}})
}
test('exact signed transformation and token-only upstream GET',async()=>{
 let requests=[];const bytes=await fixture({requests})(source,320);assert.deepEqual(bytes,image);assert.equal(requests.length,2);
 const [[a,post],[b,get]]=requests;assert.equal(a,origin+'/storage/v1/object/sign/car-images/'+path);assert.deepEqual(JSON.parse(post.body),{expiresIn:120,transform:{width:320,height:320,quality:68,resize:'contain'}});assert.equal(b,origin+'/storage/v1'+route);assert.equal(get.headers.Accept,'image/webp');assert.equal(get.headers.Authorization,undefined);assert.equal(get.headers.apikey,undefined);assert.equal(get.redirect,'error');
});
test('refuse wrong path, origin, unsigned, signed-original, extra/duplicate parameter',async()=>{
 for(const sign of ['https://evil.example'+route,'/object/sign/car-images/'+path+'?token=x',route.replace('photo.jpg','other.jpg'),route.split('?')[0],route+'&width=800',route+'&token=another']){const requests=[];await assert.rejects(fixture({sign,requests})(source,320));assert.equal(requests.length,1);}
 for(const source_path of ['../test','a/b?x','a/b#x','a/\\evil','a//b']){const requests=[];await assert.rejects(fixture({requests})({...source,source_path},320));assert.equal(requests.length,0);}
});
test('reject incorrect type, bogus signature, dimensions exceeding cap, streaming oversize and redirect',async()=>{
 assert(checkWebp(image,320));assert(!checkWebp(large,400));
 for(const body of [response(large),response(new Uint8Array(50)),response(image,{'Content-Type':'image/jpeg'}),response(image,{'Content-Length':'65537'}),response(new Uint8Array(65537)),new Response(null,{status:302,headers:{Location:'https://evil.example'}})])await assert.rejects(fixture({body})(source,320));
});
const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0'),w=320,row={...source,source_id:id(1),source_version:id(2),source_owner:id(3),source_bytes:120000,thumb_path:'v1/'+id(1)+'/'+id(2)+'/320.webp'};
test('generator claims once, rechecks version after transform, never downloads source, immutable upload',async()=>{
 let current={...row},calls=0,uploads=0,deferred=0;const api={enabled:true,candidates:async()=>[{kind:'car',listing_id:id(4),slot:1,width:w}],resolve:async()=>current&&{...current},claim:async()=>true,release:async()=>true,defer:async()=>{deferred++},download:async()=>{throw Error('must not fetch raw')},encode:()=>{throw Error('must not encode raw')},transform:async()=>{calls++;return image},upload:async(b,p,v,o)=>{assert.equal(b,'pelak-card-thumbs');assert.equal(p,row.thumb_path);assert.equal(o.upsert,false);uploads++;current={...current,thumb_id:id(5),thumb_version:id(6),thumb_bytes:v.length}}};
 assert.equal((await generateOne({...api,enabled:false})).result,'disabled');assert.equal(calls,0);assert.equal((await generateOne(api)).result,'ready');assert.equal(uploads,1);assert.equal((await generateOne(api)).result,'none');assert.equal(calls,1);
 current={...row};assert.equal((await generateOne({...api,transform:async()=>{current={...row,source_version:id(7),thumb_path:'v1/'+id(1)+'/'+id(7)+'/320.webp'};return image}})).result,'changed');assert.equal(uploads,1);
 current={...row};assert.equal((await generateOne({...api,transform:async()=>{current=null;return image}})).result,'changed');assert.equal(uploads,1);
 current={...row};assert.equal((await generateOne({...api,transform:async()=>{throw Error('transform denied')}})).result,'deferred');assert.equal(deferred,1);assert.equal(uploads,1);
});
