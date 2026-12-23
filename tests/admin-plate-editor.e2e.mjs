import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,webkit,firefox,devices} from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const editor=fs.readFileSync(path.join(root,'pelak-admin-plate-editor.js'),'utf8');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Use the production modal's actual CSS, without initializing the real site or its database.
const modalCss=index.split('\n').filter(line=>line.trimStart().startsWith('.pelak-admin-editor')||line.trimStart().startsWith('.pelak-admin-review-confirm')).join('\n');
assert.ok(modalCss.includes('touch-action:none'),'production touch styling');
const harness=`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:14px Arial,sans-serif;}*{box-sizing:border-box;}${modalCss}</style><button id="open">Open test image</button><script>
window.user={id:'synthetic-admin'};
window.state={calls:[],uploaded:null,callback:0,failVerify:false,original:null};
window.db={storage:{from(bucket){if(bucket!=='car-images')throw Error('wrong bucket');return{
 async download(p){state.calls.push({op:'download',path:p});return p==='fixture.png'?{data:state.original,error:null}:state.failVerify?{data:null,error:{message:'simulated isolated failure'}}:{data:state.uploaded,error:null};},
 async upload(p,b,opt){state.calls.push({op:'upload',path:p,options:opt});state.uploaded=b;return{error:null};}
 };}},async rpc(name,args){state.calls.push({op:'rpc',name,args});return{data:true,error:null};}};
function fakePlate(c,cx,cy,w,h,ang,two){c.save();c.translate(cx,cy);c.rotate(ang);c.fillStyle='#e5e6e0';c.fillRect(-w/2,-h/2,w,h);c.fillStyle='#0a5bb2';c.fillRect(-w/2,-h/2,w*(two?.15:.1),h);c.fillStyle='#111419';for(let i=w*.18;i<w*.95;i+=w*.085){if(two){c.fillRect(-w/2+i,-h*.35,w*.022,h*.25);c.fillRect(-w/2+i,h*.05,w*.022,h*.27);}else c.fillRect(-w/2+i,-h*.33,w*.022,h*.66);}c.restore();}
window.prep=async()=>{const c=document.createElement('canvas');c.width=850;c.height=550;const x=c.getContext('2d');x.fillStyle='#222731';x.fillRect(0,0,c.width,c.height);fakePlate(x,240,350,189,39,-.15,false);fakePlate(x,606,238,104,52,.28,true);state.original=await new Promise(r=>c.toBlob(r,'image/png'));};
document.getElementById('open').onclick=()=>{window.pelakAdminEditPlate({listingId:'synthetic-listing',photoPath:'fixture.png'},()=>{state.callback++}).catch(e=>{state.error=String(e)});};
</script><script src="/editor.js"></script></html>`;
const server=http.createServer((req,res)=>{if(req.url==='/editor.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(editor);}else if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(harness);}else{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const cases=[
 {name:'iPhone-like WebKit',engine:webkit,opts:{...devices['iPhone 13']}},
 {name:'Android-like Chromium',engine:chromium,opts:{...devices['Pixel 7']}},
 {name:'desktop Firefox',engine:firefox,opts:{viewport:{width:1365,height:900}}}
];
function nthCounter(t){return Number(t.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).match(/\d+/)?.[0]||0);}
async function canvasPoint(page,x,y){const l=page.locator('.pelak-admin-editor-image canvas');await l.scrollIntoViewIfNeeded();const b=await l.boundingBox();assert.ok(b);const s=await l.evaluate(el=>({w:el.width,h:el.height}));return {x:b.x+x*b.width/s.w,y:b.y+y*b.height/s.h};}
async function tapPoint(page,x,y,touch){const p=await canvasPoint(page,x,y);if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);}
async function open(page){
 await page.locator('#open').click();
 await page.locator('.pelak-admin-editor').waitFor();
 await page.waitForFunction(()=>{const b=document.querySelector('[data-do="detect"]');return b&&!b.disabled&&document.querySelector('[data-counter]')?.textContent.includes('کادر')},null,{timeout:30000});
 // The dialog initially renders before the scan begins; wait for its result.
 await page.waitForFunction(()=>document.querySelector('.pelak-editor-error')?.textContent.includes('پوشش پیشنهادی')||document.querySelector('.pelak-editor-error')?.textContent.includes('پوشش جدید مطمئنی')||document.querySelector('.pelak-editor-error')?.textContent.includes('تشخیص محلی'),null,{timeout:30000});
}
try{
 for(const c of cases){
  const browser=await c.engine.launch({headless:true});
  try{
   const ctx=await browser.newContext(c.opts),page=await ctx.newPage();const pageErrors=[],outbound=[];
   page.on('pageerror',err=>pageErrors.push(String(err)));
   await page.route('**/*',route=>{if(route.request().url().startsWith(base)||route.request().url().startsWith('blob:')||route.request().url().startsWith('data:'))return route.continue();outbound.push(route.request().url());return route.abort();});
   await page.goto(base);await page.evaluate(()=>prep());
   assert.equal(await page.evaluate(()=>state.calls.length),0,'no work on public page load');
   await open(page);
   const count=()=>page.locator('[data-counter]').textContent().then(nthCounter);
   const autoCount=await count();assert.ok(autoCount>=2,`${c.name}: two auto proposals (got ${autoCount})`);
   assert.equal(await page.locator('[data-do="save"]').isDisabled(),true);
   assert.equal(await page.evaluate(()=>state.calls.filter(x=>x.op==='upload').length),0);
   // Remove automatic proposal selected by tap, and restore it using four touch points.
   await tapPoint(page,240,350,!!c.opts.hasTouch);
   await page.locator('[data-do="undo"]').click();
   assert.equal(await count(),autoCount-1);
   await page.locator('[data-do="corners"]').click();
   for(const p of [[135,311],[338,293],[349,367],[145,389]])await tapPoint(page,...p,!!c.opts.hasTouch);
   assert.equal(await count(),autoCount);
   await page.locator('[data-do="reviewed"]').check();
   assert.equal(await page.locator('[data-do="save"]').isEnabled(),true);
   // Independent-corner motion must revoke the earlier confirmation.
   const corner=await canvasPoint(page,135,311),target=await canvasPoint(page,127,305);
   await page.mouse.move(corner.x,corner.y);await page.mouse.down();await page.mouse.move(target.x,target.y,{steps:5});await page.mouse.up();
   assert.equal(await page.locator('[data-do="reviewed"]').isChecked(),false);
   assert.equal(await page.locator('[data-do="save"]').isDisabled(),true);
   await page.locator('[data-do="reviewed"]').check();await page.locator('[data-do="save"]').click();
   await page.locator('.pelak-admin-editor').waitFor({state:'detached'});
   const exported=await page.evaluate(async()=>{
    const blob=state.uploaded,im=new Image(),url=URL.createObjectURL(blob);await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=url;});
    const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext('2d');x.drawImage(im,0,0);
    const originalURL=URL.createObjectURL(state.original);const orig=new Image();await new Promise((ok,no)=>{orig.onload=ok;orig.onerror=no;orig.src=originalURL});
    const oc=document.createElement('canvas');oc.width=orig.naturalWidth;oc.height=orig.naturalHeight;const ox=oc.getContext('2d');ox.drawImage(orig,0,0);
    URL.revokeObjectURL(url);URL.revokeObjectURL(originalURL);
    return {w:c.width,h:c.height,type:blob.type,pixel:[...x.getImageData(149,363,1,1).data],original:[...ox.getImageData(149,363,1,1).data],calls:state.calls,callback:state.callback};
   });
   assert.equal(exported.w,850);assert.equal(exported.h,550);assert.equal(exported.type,'image/jpeg');
   assert.ok(exported.pixel[2]<90&&exported.pixel[0]<90,'underlay hides blue stripe');assert.ok(exported.original[2]>100,'original remains unchanged');
   assert.deepEqual(exported.calls.map(x=>x.op),['download','upload','download','rpc']);assert.equal(exported.calls[3].name,'pelak_admin_replace_listing_photo');assert.equal(exported.calls[3].args.p_old_path,'fixture.png');assert.equal(exported.callback,1);
   // Failed verification must not replace the original or dismiss the dialog.
   await page.evaluate(()=>{state.calls=[];state.failVerify=true;state.uploaded=null;});
   await open(page);await page.locator('[data-do="reviewed"]').check();await page.locator('[data-do="save"]').click();
   await page.waitForFunction(()=>document.querySelector('.pelak-editor-error')?.textContent.includes('عکس قبلی در آگهی باقی می‌ماند'));
   assert.deepEqual(await page.evaluate(()=>state.calls.map(x=>x.op)),['download','upload','download']);
   assert.equal(await page.locator('[data-do="reviewed"]').isChecked(),false);
   await page.locator('[data-do="cancel"]').last().click();await page.locator('.pelak-admin-editor').waitFor({state:'detached'});
   assert.deepEqual(pageErrors,[]);assert.deepEqual(outbound,[]);
   console.log('PASS',c.name,'auto proposals, four corners, review gate, JPEG, mock replacement, verify-failure rollback, no external traffic');
   await ctx.close();
  }finally{await browser.close();}
 }
}finally{await new Promise(r=>server.close(r));}
