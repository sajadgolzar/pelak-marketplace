const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,firefox,webkit}=require('playwright');
const source=fs.readFileSync('pelak-listing-social.js','utf8');
assert.doesNotMatch(source,/👍|👎/);
(async()=>{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
  const browser=await engine.launch();
  try{
   for(const compact of [true,false]){
    const p=await browser.newPage();
    try{
     await p.setContent('<html lang="en"><body><div id="host"></div></body></html>');
     await p.addScriptTag({content:source});
     await p.evaluate(compact=>{
      window.vote=0;
      const fake={auth:{getSession:async()=>({data:{session:{user:{id:'qa'}}}})},rpc:async(_,args)=>{
       if(args.p_action==='status')return {data:{enabled:true}};
       if(args.p_action==='stats'){await new Promise(r=>setTimeout(r,1400));return {data:{likes:12+(window.vote===1?1:0),dislikes:2+(window.vote===-1?1:0),comments:4,my_vote:window.vote,is_owner:false}}}
       if(args.p_action==='vote'){window.vote=args.p_data.vote;return {data:{ok:true}}}
       return {data:[]};
      }};
      window.mountPromise=window.PelakListingSocial.mount({db:fake,listing:{id:'qa',listing_status:'published'},host:document.getElementById('host'),compact,onLogin:()=>{}});
     },compact);
     const bar=p.locator('#host .ps-bar');
     await bar.locator('button[data-action=like] svg').waitFor();
     assert.equal(await bar.locator('button svg').count(),3);
     assert.equal(await bar.locator('button').first().isDisabled(),true);
     assert.equal(await bar.locator('.ps-action-count').first().textContent(),'');
     await p.evaluate(()=>{window.initialSvg=[...document.querySelectorAll('#host .ps-bar button svg')]});
     await p.evaluate(()=>window.mountPromise.then(()=>true));
     assert.deepEqual(await bar.locator('.ps-action-count').allTextContents(),['12','2','4']);
     assert.equal(await p.evaluate(()=>window.initialSvg.every((n,i)=>n===document.querySelectorAll('#host .ps-bar button svg')[i])),true,'stats must not replace any icon');
     await bar.locator('[data-action=like]').click();
     await p.waitForFunction(()=>document.querySelector('[data-action=like]').getAttribute('aria-pressed')==='true');
     await bar.locator('[data-action=dislike]').click();
     await p.waitForFunction(()=>document.querySelector('[data-action=dislike]').getAttribute('aria-pressed')==='true');
     assert.equal(await p.evaluate(()=>window.initialSvg.every((n,i)=>n===document.querySelectorAll('#host .ps-bar button svg')[i])),true);
     console.log(name,compact?'feed/detail':'noncompact','stable approved icons and votes passed');
    }finally{await p.close()}
   }
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exit(1)});
