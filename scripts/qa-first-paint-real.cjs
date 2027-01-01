// Exercise the real homepage, not just the startup controller fixture.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {chromium,firefox,webkit}=require('playwright');
const root=process.cwd();
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep))throw Error('invalid path');
  const bytes=await fs.readFile(file);
  res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(bytes);
 }catch(e){res.writeHead(404);res.end('Not found')}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  for(const [name,engine] of Object.entries({chromium,firefox,webkit}).filter(([,engine])=>engine)){
   if(process.env.PELAK_ENGINE&&name!==process.env.PELAK_ENGINE)continue;
   const browser=await engine.launch(name==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox']}:{});
   try{
    for(const mode of [{name:'desktop browser',width:1280,installed:false},{name:'mobile browser',width:390,installed:false},{name:'installed web app',width:390,installed:true}]){
     const context=await browser.newContext({viewport:{width:mode.width,height:844},serviceWorkers:'block'});
     try{
      await context.addInitScript(installed=>{
       Object.defineProperty(navigator,'standalone',{configurable:true,value:installed});
       window.__legacyFrames=[];window.__startupFrames=[];
       const selectors=['header.nav','main#home','footer.foot','.pelak-header-tagline','.pelak-search-symbol'];
       function frame(){
        const root=document.documentElement;
        if(document.getElementById('pelak-startup-intro')||root?.classList.contains('pelak-startup-pending'))window.__startupFrames.push(performance.now());
        if(root&&!root.classList.contains('pelak-approved-ui')&&!root.classList.contains('pelak-site-fallback')){
         for(const selector of selectors){
          const el=document.querySelector(selector);
          if(!el||!el.getBoundingClientRect().width)continue;
          let visible=true;
          for(let n=el;n;n=n.parentElement){const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0){visible=false;break}}
          if(visible)window.__legacyFrames.push(selector);
         }
        }
        requestAnimationFrame(frame);
       }
       requestAnimationFrame(frame);
      },mode.installed);
      await context.route('**/*',async route=>{
       const u=new URL(route.request().url());
       if(u.origin!==origin){await route.abort();return}
       // Hold the real approved script long enough for many possible intermediate paints.
       if(u.pathname==='/pelak-approved-ui.js')await new Promise(r=>setTimeout(r,1800));
       await route.continue();
      });
      const p=await context.newPage();
      await p.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:60000});
      await p.waitForFunction(()=>window.pelakStartupUiReady===true,{},{timeout:20000});
      if(mode.installed){
       // Backend is deliberately disconnected: loading listings must not block first interaction.
       const overlay=p.locator('#pelak-startup-intro');
       await overlay.waitFor({state:'detached',timeout:5000});
      }else await p.locator('#pelak-site-startup').waitFor({state:'detached',timeout:5000});
      assert.deepEqual(await p.evaluate(()=>window.__legacyFrames),[],name+' '+mode.name+' rendered legacy frames');
      assert.deepEqual(await p.evaluate(()=>window.__startupFrames),[],name+' '+mode.name+' must never paint startup animation');
      assert.ok(await p.locator('.pelak-header-account').isVisible(),name+' '+mode.name+' new account icon');
      assert.ok(await p.locator('#pelakQuickSubmit svg').isVisible(),name+' '+mode.name+' new search icon');
      for(const obsolete of ['.pelak-header-tagline','.pelak-header-brand-stack>.brand','.pelak-search-symbol','#pelakResumeSearch','#pelakNextOpen','#pelak-discovery-links','header.nav nav.links'])assert.equal(await p.locator(obsolete).count(),0,name+' '+mode.name+' obsolete node must be absent: '+obsolete);
      assert.equal(await p.locator('#pelakApprovedTools').count(),1);
      assert.equal(await p.locator('.pelak-header-account').count(),1);
      assert.equal(await p.locator('.pelak-shortcuts > button .pv-shortcut-icon').count(),5);
      assert.doesNotMatch(await p.locator('.pelak-shortcuts').textContent(),/🚘|🔎|👤|💬|❤️|♡/u);
      assert.equal(await p.locator('.pv-footer-old-tagline').count(),0);
      assert.doesNotMatch(await p.locator('footer.foot').textContent(),/نسخهٔ آزمایشی متصل به Supabase/);
      assert.deepEqual(await p.locator('#pelakApprovedTools .pelak-tool-grid > [data-label-index]').evaluateAll(es=>es.map(e=>e.dataset.labelIndex)),['9','10','11','12','3']);
      if(mode.width<760)assert.ok(await p.locator('#pelakPwaBottomNav').isVisible());
      await p.locator('#pelakMenuTrigger').click();
      assert.equal(await p.locator('#pelakDrawer').getAttribute('aria-hidden'),'false');
      assert.ok(await p.locator('#pelakMenuItems button[data-target="listings"]').first().isVisible());
      await p.locator('#pelakCloseMenu').click();
      assert.equal(await p.locator('#pelakDrawer').getAttribute('aria-hidden'),'true');
      if(!mode.installed&&mode.width<760){
       assert.equal(await p.evaluate(()=>getComputedStyle(document.body).paddingBottom),'0px');
       await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
       const gap=await p.evaluate(()=>document.documentElement.scrollHeight-(document.querySelector('footer.foot').getBoundingClientRect().bottom+scrollY));
       assert.ok(gap<=4,name+' white gap below footer: '+gap);
      }
      console.log(name,mode.name,'actual homepage passed');
     }finally{await context.close()}
    }
    if(name!=='webkit'){
     const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
     try{
      await ctx.route('**/*',r=>new URL(r.request().url()).origin!==origin||new URL(r.request().url()).pathname==='/pelak-approved-ui.js'?r.abort():r.continue());
      const p=await ctx.newPage();await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#pelak-site-startup').waitFor({state:'detached',timeout:15000});
      assert.ok(await p.locator('header.nav').isVisible());
      await p.locator('#pelakMenuTrigger').click();
      assert.equal(await p.locator('#pelakDrawer').getAttribute('aria-hidden'),'false');
      assert.ok(await p.locator('#pelakMenuItems button[data-target="listings"]').first().isVisible());
      console.log(name,'blocked approved script: fallback navigation passed');
     }finally{await ctx.close()}
    }
   }finally{await browser.close()}
  }
 }finally{server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
