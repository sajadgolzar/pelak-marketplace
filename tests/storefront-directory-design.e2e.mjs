import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import {createServer} from 'node:http';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),root=process.cwd();
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/fixture'){res.setHeader('content-type',mime['.html']);return res.end('<html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/pelak-font.css"><body><main id="root"></main></body></html>');}const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW.chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
try{for(const width of [320,390,1365])for(const category of ['business','property','motor','parts']){
 const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'}),p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await p.goto(origin+'/fixture');await p.evaluate(async(category)=>{
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',ad='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const store={id,category,name:'فروشگاه آزمایشی',city:'رشت',neighborhood:'معلم',description:'توضیحات واقعی فروشگاه '.repeat(80),trade_key:category==='business'?'craftshop':null,contact_phone:'+989120000000'};
 const calls=[];window.calls=calls;const db={auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async(name)=>({data:name==='pelak_search_storefronts_v1'?[store]:false,error:null}),from(table){let columns='';const q={select(c){columns=c;return q;},eq(){return q;},or(){return q;},in(){return q;},order(){return q;},range(){if(table==='pelak_public_category_storefronts')return Promise.resolve({data:[store]});if(columns==='id,storefront_id'){calls.push('count');return Promise.resolve({count:category==='business'?1:0,data:category==='business'?[{id:ad,storefront_id:id}]:[]});}return Promise.resolve({data:category==='business'?[{id:ad,category:'services',intent:'offer',title:'محصول آزمایشی',city:'رشت',storefront_id:id,photo_paths:[]}]:[]});}};return q;}};
 const {mountStorefrontDirectory}=await import('/staging/category-listings/pelak-storefronts.mjs');mountStorefrontDirectory(document.querySelector('#root'),db,{category});
 },category);
 await p.locator('.pelak-category-card--store').waitFor();
 await p.getByText(category==='business'?'۱ آگهی فعال':'۰ آگهی فعال',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>calls.filter(x=>x==='count').length),1);
 const card=await p.locator('.pelak-category-card--store').evaluate(n=>({width:n.getBoundingClientRect().width,media:n.querySelector('.pelak-category-card-media').getBoundingClientRect().width,share:n.querySelector('.pelak-store-share').getBoundingClientRect().width}));
 assert.ok(Math.abs(card.media/card.width-.4)<.02,JSON.stringify(card));assert.ok(card.share>=44);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.getByRole('button',{name:'مشاهدهٔ فروشگاه',exact:true}).click();
 await p.locator('.pelak-store-profile').waitFor();assert.equal(await p.locator('.pelak-store-profile-avatar').evaluate(n=>n.getBoundingClientRect().width),76);
 await p.getByRole('button',{name:'بیشتر',exact:true}).click();assert.equal(await p.locator('.pelak-store-profile-description').evaluate(n=>n.classList.contains('is-expanded')),true);
 assert.equal(await p.locator('.pelak-store-call').getAttribute('href'),'tel:+989120000000');assert.equal(await p.locator('.pelak-store-sms').getAttribute('href'),'sms:+989120000000');const actionGeometry=await p.locator('.pelak-store-profile-actions').evaluate(n=>({width:n.getBoundingClientRect().width,items:[...n.children].map(c=>({t:Math.round(c.getBoundingClientRect().top),w:c.getBoundingClientRect().width,min:getComputedStyle(c).minWidth,flex:getComputedStyle(c).flex,margin:getComputedStyle(c).margin}))}));assert.equal(new Set(actionGeometry.items.map(x=>x.t)).size,1,JSON.stringify(actionGeometry));
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
 await fs.mkdir('/tmp/store-redesign-previews',{recursive:true});await p.screenshot({path:'/tmp/store-redesign-previews/'+category+'-'+width+'.png'});await ctx.close();console.log(category,width,'PASS');
}}finally{await browser.close();server.close();}
