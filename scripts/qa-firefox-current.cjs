const {firefox}=require('playwright');
const assert=require('node:assert/strict');
const ua='Mozilla/5.0 (Android 13; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0';
(async()=>{
 const browser=await firefox.launch({headless:true});
 const failures=[];
 try{
 for(const mode of ['normal','blocked','delayed']){
  const cx=await browser.newContext({viewport:{width:360,height:740},userAgent:ua,hasTouch:true,locale:'fa-IR',serviceWorkers:'block'});
  const pg=await cx.newPage();
  const errors=[];
  pg.on('pageerror',err=>errors.push(err.message));
  await pg.route('**/*',async r=>{
   const url=new URL(r.request().url());if(url.hostname!=='127.0.0.1')return r.abort();
   if(url.pathname==='/api/public-feed')return r.fulfill({contentType:'application/json',body:JSON.stringify({v:1,snapshot:'2026-12-12T03:00:00Z',hasMore:false,rows:[]})});
   if(/pelak-(approved-ui|visual-polish)\.(js|css)$/.test(url.pathname)){
    if(mode==='blocked')return r.abort();
    if(mode==='delayed'&&url.pathname.endsWith('.js'))await new Promise(r=>setTimeout(r,3600));
   }
   return r.continue();
  });
  const start=Date.now();
  try{
   await pg.goto('http://127.0.0.1:8765/',{waitUntil:'commit'});
   const trigger=pg.locator('#pelakMenuTrigger'),drawer=pg.locator('#pelakDrawer');
   await trigger.tap({timeout:11000});
   const menuMs=Date.now()-start;
   assert.equal(await drawer.getAttribute('aria-hidden'),'false');
   await pg.locator('#pelakCloseMenu').tap();
   assert.equal(await drawer.getAttribute('aria-hidden'),'true');
   await pg.waitForLoadState('domcontentloaded');
   const footer=pg.locator('footer.foot');
   await footer.scrollIntoViewIfNeeded();
   const g=await pg.evaluate(()=>{
    const f=document.querySelector('footer.foot'),r=f.getBoundingClientRect(),more=f.querySelector('.pv-footer-more'),extra=more?.querySelector('.pv-footer-extra');
    return {visible:getComputedStyle(f).display!=='none'&&!!r.height,tail:Math.max(0,document.documentElement.scrollHeight-(r.bottom+scrollY)),overflow:document.documentElement.scrollWidth-innerWidth,hasMore:!!more,extraHeight:extra?.getBoundingClientRect().height??0};
   });
   assert.ok(g.visible&&g.tail<=20&&g.overflow<=4,JSON.stringify(g));
   if(g.hasMore){const details=footer.locator('.pv-footer-more'),toggle=details.locator('summary');await toggle.tap();assert.equal(await details.getAttribute('open'),'');await toggle.tap();assert.equal(await details.getAttribute('open'),null);}
   console.log('GECKO_RESULT',JSON.stringify({mode,menuMs,geometry:g,errors}));
  }catch(e){failures.push(mode+': '+e.message);console.log('GECKO_FAIL',mode,e.message,JSON.stringify(errors));}
  finally{await cx.close();}
 }
 }finally{await browser.close();}
 if(failures.length)throw Error(failures.join('\n'));
})().catch(err=>{console.error(err);process.exit(1);});
