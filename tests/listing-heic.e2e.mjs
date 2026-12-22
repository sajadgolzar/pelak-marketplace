import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
// Synthetic fixture encoded locally using pillow-heif 1.1.1; color blocks,
// no identifiable subject or production/user content.
const fixture=(await readFile('tests/fixtures/pelak-synthetic-heic.base64','utf8')).replace(/\s/g,'');
const allowed=new Set(['/pelak-listing-image.mjs','/pelak-heic-worker.mjs','/vendor/libheif-1.23.7.mjs']);
const requests=[];
const server=createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname;
  requests.push(name);
  if(name==='/'){res.setHeader('content-type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>HEIC fixture</title>');return;}
  if(!allowed.has(name)){res.statusCode=404;res.end();return;}
  try{res.setHeader('content-type','text/javascript; charset=utf-8');res.end(await readFile(path.join(process.cwd(),name)));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const external=[];
  await page.context().route('**/*',route=>{
    if(!route.request().url().startsWith(base+'/')){external.push(route.request().url());return route.abort();}
    return route.continue();
  });
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base);
  const ordinary=await page.evaluate(async()=>{
    const api=await import('/pelak-listing-image.mjs');
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
    const c=canvas.getContext('2d');c.fillStyle='#336699';c.fillRect(0,0,512,256);
    return await Promise.all(['image/jpeg','image/png','image/webp'].map(async type=>{
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,.8));
      const filename='fixture.'+type.split('/')[1];const file=new File([blob],filename,{type});
      const result=await api.prepareListingJpeg(file,{maxEdge:128});
      const bitmap=await createImageBitmap(result);const size=[bitmap.width,bitmap.height];bitmap.close();
      return {accepted:api.isListingImageCandidate(file),type:result.type,size,bytes:result.size};
    }));
  });
  for(const item of ordinary){assert.equal(item.accepted,true);assert.equal(item.type,'image/jpeg');assert.deepEqual(item.size,[128,64]);assert(item.bytes>0);}
  assert(!requests.some(r=>r.includes('heic-worker')||r.includes('libheif')),'ordinary images must not download HEIC decoder');
  const results=await page.evaluate(async fixture=>{
    const api=await import('/pelak-listing-image.mjs');
    const bytes=Uint8Array.from(atob(fixture),c=>c.charCodeAt(0));
    const named=new File([bytes],'sample.HEIC',{type:'image/heic'});
    const empty=new File([bytes],'sample.HEIF');
    const generic=new File([bytes],'sample.heic',{type:'application/octet-stream'});
    const asJpeg=new File([bytes],'mislabelled.jpg',{type:'image/jpeg'});
    const decoded=[];
    for(const input of [named,empty,generic,asJpeg]){
      const jpeg=await api.prepareListingJpeg(input,{maxEdge:320});
      const bitmap=await createImageBitmap(jpeg);
      const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
      const p1=[...ctx.getImageData(25,25,1,1).data],p2=[...ctx.getImageData(280,210,1,1).data];
      decoded.push({accepted:api.isListingImageCandidate(input),detected:await api.detectListingImageType(input),type:jpeg.type,size:[canvas.width,canvas.height],p1,p2,bytes:jpeg.size});
    }
    const reject=async(file,opts)=>{try{await api.prepareListingJpeg(file,opts);return '';}catch(error){return error.message;}};
    const malformed=new File([bytes.slice(0,32)],'truncated.heic',{type:'image/heic'});
    const fake=new File(['<svg>'], 'fake.heic',{type:'image/heic'});
    return {decoded,malformed:await reject(malformed),fake:await reject(fake),pixelLimit:await reject(named,{maxPixels:1000}),sizeLimit:await reject(named,{maxBytes:100}),unsupported:api.isListingImageCandidate(new File(['x'],'fake.svg',{type:'image/svg+xml'}))};
  },fixture);
  assert(requests.includes('/pelak-heic-worker.mjs'),'actual HEIC fallback worker loaded');
  assert(requests.includes('/vendor/libheif-1.23.7.mjs'),'pinned local WASM decoder loaded');
  for(const item of results.decoded){
    assert(item.accepted);assert.equal(item.detected,'heif');assert.equal(item.type,'image/jpeg');assert.deepEqual(item.size,[320,240]);assert(item.bytes>0);
    // Verify decoded image content after scaling, not just a JPEG header.
    assert(item.p1[0]>item.p1[1]+40 && item.p1[0]>item.p1[2]+40,JSON.stringify(item.p1));
    assert(item.p2[2]>item.p2[0]+40 && item.p2[2]>item.p2[1]+40,JSON.stringify(item.p2));
  }
  assert(results.malformed);assert(results.fake);assert.match(results.pixelLimit,/ابعاد/);assert.match(results.sizeLimit,/حجم/);
  assert.equal(results.unsupported,false);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS JPEG/PNG/WebP; real HEIC (four MIME/name cases); HEIC color and dimensions; corrupt, oversized and unsupported rejection; lazy local-only fallback.');
}finally{await browser.close();server.close();}
