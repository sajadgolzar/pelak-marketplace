const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium,firefox,webkit}=require('playwright');
const html=fs.readFileSync('index.html','utf8');
const src=fs.readFileSync('pelak-startup-intro.js','utf8').trim();
const extracted=html.match(/<script id="pelak-early-startup-intro">([\s\S]*?)<\/script>/)?.[1]?.trim();
assert.equal(extracted,src);
assert.ok(html.includes('html.pelak-startup-pending body> :not(#pelak-startup-intro)'));
assert.ok(!src.includes('pelak-intro-shown'));
assert.ok(html.indexOf('pelak-pwa-startup-cover')<html.indexOf('<header class="nav'));
assert.ok(!html.includes('id="pelak-site-startup-controller"'),'ordinary web must not restore the retired blocking overlay');
assert.ok(!html.includes('pelak-approved-layout-fallback'));
assert.ok(fs.readFileSync('pelak-approved-ui.js','utf8').includes("window.dispatchEvent(new Event('pelak:ui-ready'))"));
assert.ok(html.indexOf('pelak-early-startup-intro')<html.indexOf('<header class="nav'));
assert.ok(!fs.readFileSync('pelak-approved-ui.js','utf8').includes('/pelak-startup-intro.js?v='));
assert.ok(html.includes("window.dispatchEvent(new Event('pelak:public-loaded'))"));
const gate=html.match(/<script id="pelak-pwa-startup-gate">([\s\S]*?)<\/script>/)[1];
const css=html.match(/<style id="pelak-pwa-startup-cover">([\s\S]*?)<\/style>/)[1];
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>'+gate+'</script><style>'+css+'</style></head><body><script>'+src+'</script><main id="shell">PELAK</main><script>window.shellInitialized=true;window.introWasPresent=!!document.getElementById("pelak-startup-intro")</script></body></html>';
(async()=>{
for(const [name,engine] of Object.entries({chromium,firefox,webkit}).filter(([,engine])=>engine)){
 const browser=await engine.launch();
 try{
  async function scenario(label,{installed=true,reduced=false,query='',delay=0,mode='fast',width=390}={}){
   const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:reduced?'reduce':'no-preference'});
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
    const eligible=installed&&!query&&!reduced;
    assert.equal(await p.evaluate(()=>window.introWasPresent),eligible,label);
    if(eligible){
     assert.equal(await overlay.count(),1,label);
     assert.equal(await p.locator('#shell').evaluate(e=>getComputedStyle(e).opacity),'0','legacy shell must not paint');
     if(mode==='fast'){
      await p.evaluate(()=>window.dispatchEvent(new Event('pelak:ui-ready')));
      await overlay.waitFor({state:'detached',timeout:2400});
      assert.ok(await p.evaluate(()=>performance.now())>=1000,'branding remains briefly visible');
     }else{
      // No data or UI events: the menu/shell must still become reachable.
      await overlay.waitFor({state:'detached',timeout:2400});
      assert.ok(await p.evaluate(()=>document.documentElement.classList.contains('pelak-site-fallback')));
      await p.evaluate(()=>window.dispatchEvent(new Event('pelak:ui-ready')));
      assert.equal(await p.evaluate(()=>document.documentElement.classList.contains('pelak-site-fallback')),false);
     }
     assert.equal(await p.locator('#shell').evaluate(e=>getComputedStyle(e).opacity),'1');
     await p.reload({waitUntil:'domcontentloaded'});
     assert.equal(await overlay.count(),1,'reload must show intro until ready');
    }else{
     assert.equal(await overlay.count(),0,label);
     // The actual public shell replaced this legacy cover before stage 2.
     // A regular browser, shared link and reduced-motion launch never hide the shell.
     assert.equal(await p.locator('#pelak-site-startup').count(),0,label+' no legacy overlay');
     assert.equal(await p.locator('#shell').evaluate(e=>getComputedStyle(e).opacity),'1','browser must render without waiting for public data');
     await p.evaluate(()=>window.dispatchEvent(new Event('pelak:ui-ready')));
     assert.equal(await p.evaluate(()=>document.documentElement.classList.contains('pelak-site-fallback')),false);
     assert.equal(await p.locator('#shell').evaluate(e=>getComputedStyle(e).opacity),'1');
    }
    console.log(name,label,'passed');
   }finally{await ctx.close()}
  }
  await scenario('ready');
  await scenario('timeout',{mode:'slow'});
  await scenario('regular browser',{installed:false});
  await scenario('regular browser slow HTML',{installed:false,delay:850});
  await scenario('desktop browser',{installed:false,width:1280});
  await scenario('explicit classic browser',{installed:false,query:'?classic=1'});
  await scenario('reduced motion',{reduced:true});
  await scenario('deep link',{query:'?listing=sample'});
  await scenario('slow HTML',{delay:850});
  await scenario('slow HTML and data',{delay:850,mode:'slow'});
 }finally{await browser.close()}
}
})().catch(e=>{console.error(e);process.exit(1)});
