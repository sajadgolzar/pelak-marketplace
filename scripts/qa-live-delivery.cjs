const {firefox,chromium}=require('playwright');
const fs=require('node:fs');fs.mkdirSync('live-diagnostics',{recursive:true});
const domains=['https://pelakauto.ir','https://pelakauto.com'];
(async()=>{
for(const [name,engine] of Object.entries({firefox,chromium})){
 const browser=await engine.launch();
 try{
 for(const domain of domains){
  const ctx=await browser.newContext({viewport:{width:360,height:800}});
  const page=await ctx.newPage();const issues=[];
  page.on('pageerror',e=>issues.push('pageerror '+e.message));
  page.on('requestfailed',r=>issues.push('failed '+r.url().split('?')[0]+' '+r.failure()?.errorText));
  page.on('response',r=>{if(r.status()>=400)issues.push('http '+r.status()+' '+r.url().split('?')[0]);});
  for(const [mode,path] of [['fresh','/'],['reload','/'],['classic','/?classic=1']]){
   const label=name+'-'+new URL(domain).hostname+'-'+mode;
   try{
    if(mode==='reload')await page.reload({waitUntil:'domcontentloaded',timeout:30000});
    else await page.goto(domain+path,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForTimeout(3000);
    const layout=await page.evaluate(()=>{
     const f=document.querySelector('footer.foot'),b=document.body,d=document.documentElement,t=document.getElementById('pelakMenuTrigger'),drawer=document.getElementById('pelakDrawer'),rect=f?.getBoundingClientRect();
     const footerEnd=rect?rect.bottom+scrollY:null;
     return {url:location.href,build:window.pelakLoadedWebBuild??null,ready:document.readyState,classes:d.className,sw:navigator.serviceWorker?.controller?.scriptURL??null,menu:!!t,early:typeof window.pelakSetMenuOpen,route:typeof window.pelakNavigate,footer:f?getComputedStyle(f).display:null,footerEnd,scrollHeight:d.scrollHeight,gap:rect&&getComputedStyle(f).display!=='none'?d.scrollHeight-footerEnd:null,bodyPadding:getComputedStyle(b).paddingBottom,drawerZ:drawer?getComputedStyle(drawer).zIndex:null,afterFooter:rect?[...b.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();return r.height>5&&r.bottom>rect.bottom+8&&getComputedStyle(e).position!=='fixed'&&e!==b&&!e.contains(f)&&!e.closest('footer')}).slice(0,20).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className).slice(0,120),h:Math.round(e.getBoundingClientRect().height),bottom:Math.round(e.getBoundingClientRect().bottom+scrollY)})):[]};
    });
    let menu={};
    try{await page.locator('#pelakMenuTrigger').click({timeout:5000});menu=await page.evaluate(()=>{const d=document.getElementById('pelakDrawer');return {open:d.classList.contains('open'),aria:d.getAttribute('aria-hidden'),display:getComputedStyle(d).display,rect:d.getBoundingClientRect().toJSON()}});await page.locator('#pelakCloseMenu').click({timeout:3000});}catch(e){menu.error=String(e).slice(0,400);}
    console.log(JSON.stringify({label,layout,menu,issues:issues.splice(0,40)}));
    await page.screenshot({path:'live-diagnostics/'+label+'.png',fullPage:false,timeout:5000}).catch(()=>{});
   }catch(e){console.log(JSON.stringify({label,error:String(e).slice(0,500),issues:issues.splice(0,40)}));}
  }
  await ctx.close();
 }
 }finally{await browser.close()}
}
})().catch(e=>{console.error(e);process.exit(1)});
