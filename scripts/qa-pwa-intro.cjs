const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium,firefox,webkit}=require('playwright');
const html=fs.readFileSync('index.html','utf8');
assert.ok(!html.includes('pelak-early-startup-intro'));
assert.ok(!html.includes('pelak-startup-pending'));
assert.ok(!html.includes('pelak-pwa-startup-cover'));
assert.ok(!html.includes('id="pelak-site-startup-controller"'));
assert.ok(fs.readFileSync('pelak-approved-ui.js','utf8').includes("window.dispatchEvent(new Event('pelak:ui-ready'))"));
assert.ok(html.includes("window.dispatchEvent(new Event('pelak:public-loaded'))"));
const gate=html.match(/<script id="pelak-pwa-startup-gate">([\s\S]*?)<\/script>/)[1];
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>'+gate+'</script></head><body><main id="shell"><button id="tap" onclick="window.clicked=true">PELAK</button></main><script>window.shellInitialized=true;window.introWasPresent=!!document.getElementById("pelak-startup-intro")</script></body></html>';
(async()=>{
for(const [name,engine] of Object.entries({chromium,firefox,webkit}).filter(([,engine])=>engine)){
 if(process.env.PELAK_ENGINE&&name!==process.env.PELAK_ENGINE)continue;
 const browser=await engine.launch(name==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox']}:{});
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
    assert.equal(await p.evaluate(()=>window.introWasPresent),false,label);
    assert.equal(await overlay.count(),0,label);
    assert.equal(await p.locator('#pelak-site-startup').count(),0,label+' no legacy overlay');
    assert.equal(await p.locator('#shell').evaluate(e=>getComputedStyle(e).opacity),'1','both launches must render without waiting for public data');
    await p.locator('#tap').click();assert.equal(await p.evaluate(()=>window.clicked),true,'first tap works before UI-ready');
    await p.evaluate(()=>window.dispatchEvent(new Event('pelak:ui-ready')));
    assert.equal(await p.evaluate(()=>document.documentElement.classList.contains('pelak-site-fallback')),false);
    await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await overlay.count(),0,'reload must never show intro');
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
