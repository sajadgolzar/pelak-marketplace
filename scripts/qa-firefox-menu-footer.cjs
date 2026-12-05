const {chromium,firefox,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const origin='http://127.0.0.1:8765';
(async()=>{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});
   await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await context.newPage();
   await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:45000});
   await page.waitForFunction(()=>document.documentElement.classList.contains('pelak-approved-ui'),{},{timeout:20000});
   const trigger=page.locator('#pelakMenuTrigger'),drawer=page.locator('#pelakDrawer');
   await trigger.click();
   assert.equal(await drawer.getAttribute('aria-hidden'),'false',name+' drawer opens');
   assert(await drawer.isVisible(),name+' drawer visible');
   assert.equal(await trigger.getAttribute('aria-expanded'),'true');
   assert(await page.evaluate(()=>{const e=document.elementFromPoint(innerWidth-10,innerHeight-10);return !!e?.closest('#pelakDrawer')}),name+' drawer above bottom navigation');
   await page.locator('#pelakCloseMenu').click();
   assert(!(await drawer.isVisible()),name+' close button');
   await trigger.click();await page.keyboard.press('Escape');
   assert(!(await drawer.isVisible()),name+' Escape closes');
   await page.waitForTimeout(500);
   const layout=await page.evaluate(()=>{const f=document.querySelector('footer.foot');return {gap:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight)-Math.round(f.getBoundingClientRect().bottom+scrollY),footer:getComputedStyle(f).display,nav:getComputedStyle(document.getElementById('pelakPwaBottomNav')).display,overflow:[...document.body.children].filter(e=>e.getBoundingClientRect().bottom>f.getBoundingClientRect().bottom+4&&getComputedStyle(e).position!=='fixed').map(e=>[e.id,e.tagName,getComputedStyle(e).display])}});
   console.log(name,layout);
   assert.notEqual(layout.footer,'none',name+' mobile footer visible');
   assert.notEqual(layout.nav,'none',name+' bottom navigation retained');
   assert(layout.gap<=4,name+' extra space below footer: '+JSON.stringify(layout));
   await page.route('**/early-menu-test',r=>{const html=fs.readFileSync('index.html','utf8');return r.fulfill({contentType:'text/html',body:html.slice(0,html.indexOf('<main id="home">'))+'</body></html>'})});
   await page.goto(origin+'/early-menu-test',{waitUntil:'domcontentloaded'});
   await page.locator('#pelakMenuTrigger').click();
   assert(await page.locator('#pelakMenuFallback a[href="/android.html"]').isVisible(),name+' public menu works before app scripts');
   await page.locator('#pelakCloseMenu').click();
   assert(!(await page.locator('#pelakDrawer').isVisible()));
   console.log('PASS '+name);
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exit(1)});
