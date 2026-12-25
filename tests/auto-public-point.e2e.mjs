import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const source=await readFile(new URL('../index.html',import.meta.url),'utf8');
const code=source.slice(source.indexOf('let pelakAutoPointEditor=null;'),source.indexOf('function clearForm()'));
const base=process.env.PELAK_POINT_SHARED||'.';
const server=createServer(async(req,res)=>{
 const file=new URL(req.url,'http://localhost').pathname;
 if(file==='/'){
  res.setHeader('content-type','text/html');return res.end(
   '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href=/pelak-location.css><form id=listingForm><input id=country value=ایران><input id=cityProvince value=گیلان><input id=city value=رشت><input id=editingId value=""><section id=pelakAutoPublicPoint hidden></section></form><script>'+
   "const $=id=>document.getElementById(id); const user={id:'fixture-owner'};let pelakPublishedRevision=null; const db={from(){return {select(){return this},limit(){return Promise.resolve({status:200,error:null})}}}};"+
   code+"pelakAutoPointOpen();window.readPayload=async()=>{const p={};await pelakApplyAutoPoint(p,user.id,$('editingId').value);return p;};</script>");
 }
 try{
  assert.match(file,/^\/pelak-[a-z0-9.-]+$/);
  res.setHeader('content-type',file.endsWith('.mjs')?'application/javascript':file.endsWith('.css')?'text/css':'application/json');
  res.end(await readFile(path.join(base,file)));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:820}});
  await page.route('https://tile.openstreetmap.org/**', route=>route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')}));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();
  const map=page.locator('.pelak-geo-map');await map.waitFor(); await page.locator('.leaflet-tile-loaded').first().waitFor({timeout:15000});
  const box=await map.boundingBox();await page.mouse.click(box.x+box.width*.52,box.y+box.height*.52);
  assert.deepEqual(await page.evaluate(()=>window.readPayload()),{});
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();
  const payload=await page.evaluate(()=>window.readPayload());
  assert.equal(typeof payload.public_latitude,'number');assert.equal(typeof payload.public_longitude,'number');
  await page.locator('#city').fill('لاهیجان');
  assert.deepEqual(await page.evaluate(()=>window.readPayload()),{public_latitude:null,public_longitude:null});
  const approved=await page.evaluate(async()=>{
    const module=await import('/pelak-public-point.mjs?v=1');
    const filters=[];
    const fake={from(){return {select(){return this},limit(){return Promise.resolve({status:200})},eq(...x){filters.push(x);return this},or(x){filters.push(x);return this},maybeSingle(){const valid=filters.some(x=>Array.isArray(x)&&x.join(':')==='listing_status:published');return Promise.resolve({data:valid?{city:'رشت',public_latitude:37.2,public_longitude:49.6}:null})}}}};
    const host=document.createElement('section');document.body.append(host);
    await module.mountPublishedPoint(host,{db:fake,table:'listings',id:'fixture',read:()=>({city:'رشت'})});
    return {filters,label:host.querySelector('button')?.textContent};
  });
  assert.deepEqual(approved.filters[1],['listing_status','published']);
  assert.match(approved.filters[2],/^expires_at\.is\.null,expires_at\.gt\./);
  assert.equal(approved.label,'موقعیت روی نقشه');
  await page.close();
 }
 console.log('Auto map draft fixture passed in Chromium at 390px and 1280px.');
}finally{await browser?.close();server.close();}
