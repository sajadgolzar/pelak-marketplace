/* Run with Node and Playwright's chromium, firefox, and webkit installed. Uses no real accounts or requests. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const {chromium,firefox,webkit,devices}=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
function page(file){
 const html=fs.readFileSync(file,'utf8');
 const start=html.indexOf('const PELAK_MAX_LISTING_PHOTOS=');
 const upload=html.slice(start,html.indexOf('async function saveListing(e)',start));
 const controller=html.match(/<script id="pelak-photo-first-inline">([\s\S]+?)<\/script>/)[1];
 return `<!doctype html><html lang="fa"><meta charset="utf-8"><form id="listingForm">
  <input id="photos" type="file" multiple accept="image/*"><input id="editingId" value="draft">
  <div id="pelakPhotoStatus"></div><div id="pelakEarlyPhotoGrid"></div>
  <button type="button" id="save">ذخیره</button></form>
  <script>
  const $=id=>document.getElementById(id);
  const errText=e=>e?.message||String(e);
  let myRows=[],smartShots=[],user={id:'owner'},paths=[],revision=0;
  const objects=new Map();
  const stats=window.stats={reads:0,updates:0,uploads:0,copies:0,errors:[]};
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  const bucket={
   async upload(path,file,options){await delay(5);if(options.upsert||!path.startsWith('owner/preupload/')||file.type!=='image/jpeg')throw Error('wrong upload');objects.set(path,file);stats.uploads++;return {};},
   async copy(from,to){await delay(5);if(!objects.has(from)||!to.startsWith('owner/draft/'))throw Error('wrong copy');objects.set(to,objects.get(from));stats.copies++;return {};},
   async remove(ps){ps.forEach(p=>objects.delete(p));return {};},
   async list(){throw Error('no probes expected');}
  };
  const db={auth:{onAuthStateChange(){}},storage:{from:()=>bucket},from(table){
   if(table!=='listings')throw Error('wrong table');
   let payload;const filters={};
   const q={eq(k,v){filters[k]=v;return q;},select(){return q;},update(v){payload=v;return q;},async maybeSingle(){
    await delay(50);
    if(filters.user_id!=='owner'||filters.id!=='draft'||filters.listing_status!=='draft')throw Error('missing owner/status boundary');
    if(payload){stats.updates++;if(filters.updated_at!==revision)return {data:null};
    if(payload.image_paths.some(p=>!objects.has(p)))throw Error('missing object');paths=payload.image_paths;revision++;}
    else stats.reads++;
    return {data:{id:'draft',image_paths:paths.slice(),updated_at:revision}};
   }};
   return q;
  }};
  ${upload}${controller}
  $('save').onclick=async()=>{const t=performance.now();try{
   stats.paths=await uploadFiles(window.pelakGalleryFiles(),'draft');stats.ms=Math.round(performance.now()-t);
  }catch(e){stats.errors.push(errText(e));}};
  </script></html>`;
}
const scenarios=[
 ['Chrome',chromium,{...devices['Pixel 7']}],
 ['Firefox',firefox,{viewport:{width:393,height:873},hasTouch:true}],
 ['WebKit mobile',webkit,{...devices['iPhone 13']}]
];
const files=Array.from({length:8},(_,i)=>({name:`car-${i}.png`,mimeType:'image/png',
 buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPI0AAAAASUVORK5CYII=','base64')}));
(async()=>{
 const baseline=process.env.PELAK_UPLOAD_TEST_HTML;
 const server=http.createServer((req,res)=>{res.setHeader('content-type','text/html; charset=utf-8');res.end(page(req.url==='/baseline'&&baseline?baseline:'index.html'));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  for(const [name,engine,settings] of scenarios){
   const b=await engine.launch();
   try{
    for(const mode of baseline?['baseline','candidate']:['candidate']){
     const c=await b.newContext(settings),p=await c.newPage();
     try{
      await p.goto('http://127.0.0.1:'+server.address().port+'/'+mode);
      await p.locator('#photos').setInputFiles(files);
      await p.waitForFunction(()=>window.stats?.uploads===8,undefined,{timeout:8000});
      await p.locator('#save').click();
      await p.waitForFunction(()=>window.stats.paths||window.stats.errors.length,undefined,{timeout:8000});
      const stats=await p.evaluate(()=>window.stats);
      assert.deepEqual(stats.errors,[]);
      assert.equal(stats.uploads,8);assert.equal(stats.copies,8);
      assert.equal(new Set(stats.paths).size,8);
      const tiles=await p.locator('#pelakEarlyPhotoGrid > div').count();
      assert.equal(tiles,8);
      assert.deepEqual([stats.reads,stats.updates],mode==='baseline'?[9,8]:[1,1]);
      console.log(name,mode,{ms:stats.ms,reads:stats.reads,updates:stats.updates,uploads:stats.uploads,copies:stats.copies});
     }finally{await c.close();}
    }
   }finally{await b.close();}
  }
 }finally{server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
