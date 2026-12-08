const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium,firefox,webkit}=require('playwright');
const html=fs.readFileSync('index.html','utf8');
const src=fs.readFileSync('pelak-startup-intro.js','utf8').trim();
const extracted=html.match(/<script id="pelak-early-startup-intro">([\s\S]*?)<\/script>/)?.[1]?.trim();
assert.equal(extracted,src);
assert.ok(html.indexOf('pelak-early-startup-intro')<html.indexOf('<header class="nav'));
assert.ok(!fs.readFileSync('pelak-approved-ui.js','utf8').includes('/pelak-startup-intro.js?v='));
assert.ok(html.includes("window.dispatchEvent(new Event('pelak:public-loaded'))"));
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>'+src+'</script><main id="shell">PELAK</main><script>window.shellInitialized=true;window.introWasPresent=!!document.getElementById("pelak-startup-intro")</script></body></html>';
(async()=>{
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
  async function scenario(label,{installed=true,reduced=false,query='',delay=0,mode='fast'}={}){
   const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:reduced?'reduce':'no-preference'});
   await ctx.addInitScript(flag=>Object.defineProperty(navigator,'standalone',{configurable:true,value:flag}),installed);
   await ctx.route('https://pelak.test/**',async route=>{
     if(delay)await new Promise(r=>setTimeout(r,delay));
     await route.fulfill({contentType:'text/html',body:fixture});
   });
   const p=await ctx.newPage();
   try{
    await p.goto('https://pelak.test/'+query,{waitUntil:'domcontentloaded'});
    assert.equal(await p.evaluate(()=>window.shellInitialized),true);
    const overlay=p.locator('#pelak-startup-intro');
    const eligible=installed&&!reduced&&!query&&!delay;
    assert.equal(await p.evaluate(()=>window.introWasPresent),eligible,label);
    if(eligible){
     assert.equal(await overlay.count(),1,label);
     if(mode==='fast'){
      await p.evaluate(()=>window.dispatchEvent(new Event('pelak:public-loaded')));
      assert.equal(await overlay.count(),0,'ready must immediately close intro');
     }else{
      await overlay.waitFor({state:'detached',timeout:2200});
      assert.ok(await p.evaluate(()=>performance.now())<2400,'slow data must not block shell');
     }
     await p.reload({waitUntil:'domcontentloaded'});
     assert.equal(await overlay.count(),0,'reload must not replay intro');
    }else{
     assert.equal(await overlay.count(),0,label);
    }
    console.log(name,label,'passed');
   }finally{await ctx.close()}
  }
  await scenario('ready');
  await scenario('timeout',{mode:'slow'});
  await scenario('regular browser',{installed:false});
  await scenario('reduced motion',{reduced:true});
  await scenario('deep link',{query:'?listing=sample'});
  await scenario('slow HTML',{delay:850});
 }finally{await browser.close()}
}
})().catch(e=>{console.error(e);process.exit(1)});
