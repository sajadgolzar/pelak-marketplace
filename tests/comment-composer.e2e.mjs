import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
const root=process.cwd();
const server=createServer((req,res)=>{
 if(req.url==='/fixture'){res.setHeader('content-type','text/html; charset=utf-8');return res.end('<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="host"></div></body></html>');}
 const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!path.startsWith(root+'/')||!['.js','.mjs'].includes(extname(path))){res.statusCode=404;return res.end();}
 try{res.setHeader('content-type','application/javascript; charset=utf-8');res.end(readFileSync(path));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const engine=process.env.QA_BROWSER||'chromium';
const browser=await ({chromium,firefox,webkit})[engine].launch({headless:true});
try{
 for(const scope of ['vehicle','category'])for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:width===1280?900:700},serviceWorkers:'block'});
  try{
   await page.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
   await page.goto(url+'/fixture');
   if(scope==='vehicle')await page.addScriptTag({url:url+'/pelak-listing-social.js?v=38'});
   await page.evaluate(async({scope})=>{
    const listing={id:'11111111-1111-4111-8111-111111111111',listing_status:'published'};
    const parent={id:'22222222-2222-4222-8222-222222222222',body:'Synthetic comment',display_name:'QA',created_at:'2026-01-01T00:00:00Z',replies:0,likes:0};
    window.qa={posts:[],logins:0,fail:false,guest:false};
    const db={auth:{getSession:async()=>({data:{session:window.qa.guest?null:{user:{id:'qa'}}}})},from:()=>({}),storage:{from:()=>({})},rpc:async(name,args)=>{
     const action=args.p_action;
     if(['stats','status','comments','post'].includes(action))window.qa.lastGateway=name;
     if(action==='status')return {data:{enabled:true}};
     if(action==='stats')return {data:{likes:0,dislikes:0,comments:1,my_vote:0,is_owner:false,bookmarked:false}};
     if(action==='comments')return {data:args.p_data.parent_id?[]:[parent]};
     if(action==='post'){if(window.qa.fail)return {error:new Error('synthetic failure')};window.qa.posts.push(args.p_data);return {data:{ok:true}};}
     return {data:{}};
    }};
    const options={db,listing,host:document.querySelector('#host'),onLogin:()=>window.qa.logins++};
    if(scope==='category'){const mod=await import('/staging/category-listings/pelak-category-social.mjs');window.qaBind=mod.bind(options);}
    else window.qaBind=await window.PelakListingSocial.mount(options);
   },{scope});
   const comment=page.locator('#host .ps-bar button[data-action=comments]');
   await comment.waitFor({state:'visible',timeout:10000}).catch(async e=>{console.error('composer mount diagnostic',scope,width,await page.evaluate(()=>({lang:document.documentElement.lang,hasUI:typeof window.PelakListingSocial?.mount,bound:!!window.qaBind,host:document.querySelector('#host')?.innerHTML,lastGateway:window.qa?.lastGateway})));throw e});
   assert.equal(await comment.getAttribute('aria-label'),'دیدگاه‌ها');
   await comment.click();
   const sheet=page.locator('dialog.ps-sheet[open]'),input=sheet.locator('.ps-compose input'),button=sheet.getByRole('button',{name:'ارسال دیدگاه',exact:true});
   await sheet.getByText('Synthetic comment',{exact:true}).waitFor();
   const close=sheet.getByRole('button',{name:'بستن',exact:true});assert.equal(await close.textContent(),'بستن');
   assert.ok(await close.evaluate(e=>{const b=e.getBoundingClientRect(),c=getComputedStyle(e);return b.width>=72&&b.height>=44&&c.color==='rgb(180, 35, 24)'&&parseFloat(c.fontSize)>=15;}),'clear, readable red close action');
   await close.click();await sheet.waitFor({state:'hidden'});await comment.click();await sheet.getByText('Synthetic comment',{exact:true}).waitFor();

   assert.equal(await input.getAttribute('placeholder'),null);
   assert.ok(await input.getAttribute('aria-label'));
   assert.equal(await button.textContent(),'');
   assert.equal(await button.locator('svg').count(),1);
   assert.equal(await button.isDisabled(),true);
   assert.ok(await button.evaluate(e=>{const b=e.getBoundingClientRect(),r=e.closest('.ps-inputrow').getBoundingClientRect();return b.width>=44&&b.height>=44&&b.left>=r.left-1&&b.right<=r.right+1&&r.left>=0&&r.right<=innerWidth+1;}));
   let inactive=await button.evaluate(e=>getComputedStyle(e).backgroundColor);
   await input.fill('   ');assert.equal(await button.isDisabled(),true);
   await input.fill('first');assert.equal(await button.isEnabled(),true);
   assert.notEqual(await button.evaluate(e=>getComputedStyle(e).backgroundColor),inactive);
   await button.click();await page.waitForFunction(()=>window.qa.posts.length===1);
   await page.waitForFunction(()=>document.querySelector('.ps-compose input').value==='');
   assert.equal(await input.inputValue(),'');
   assert.equal(await button.isDisabled(),true);
   await sheet.getByRole('button',{name:'پاسخ',exact:true}).click();
   const reply=sheet.getByRole('button',{name:'ارسال پاسخ',exact:true});
   assert.equal(await input.getAttribute('placeholder'),null);
   assert.equal(await reply.textContent(),'');assert.equal(await reply.locator('svg').count(),1);
   assert.equal(await sheet.locator('.ps-replybar').isVisible(),true);
   await input.fill('reply');await page.evaluate(()=>window.qa.fail=true);
   await reply.click();await sheet.locator('.ps-status').getByText('عملیات انجام نشد. دوباره تلاش کنید.',{exact:true}).waitFor();
   assert.equal(await input.inputValue(),'reply');assert.equal(await reply.isEnabled(),true);
   await page.evaluate(()=>window.qa.fail=false);
   await input.press('Enter');await page.waitForFunction(()=>window.qa.posts.length===2);
   const posts=await page.evaluate(()=>window.qa.posts);
   assert.equal(posts[0].reply_to_id,null);assert.equal(posts[1].reply_to_id,'22222222-2222-4222-8222-222222222222');
   await sheet.locator('.ps-replybar').waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.querySelector('.ps-send').disabled);
   assert.equal(await sheet.locator('.ps-replybar').isVisible(),false);
   assert.equal(await button.isDisabled(),true);
   assert.equal(await page.evaluate(()=>window.qa.lastGateway),scope==='vehicle'?'pelak_social_api_v1':'pelak_category_social_api_v1');
   await page.evaluate(()=>window.qa.guest=true);
   await input.fill('guest');await button.click();await page.waitForFunction(()=>window.qa.logins===1);
   assert.equal(await page.evaluate(()=>window.qa.posts.length),2);
   console.log('PASS',engine,scope,width);
  }finally{await page.close();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
