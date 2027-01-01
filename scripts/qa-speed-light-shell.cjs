/* Private synthetic Chromium A/B of the real homepage with actual gzip/static cache. */
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),zlib=require('node:zlib');
const {chromium}=require('playwright');
const root=process.cwd(),before=fs.readFileSync(process.env.PELAK_BASELINE_HTML),after=fs.readFileSync('index.html');
let html=before;
const mime={html:'text/html;charset=utf-8',js:'application/javascript',mjs:'application/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',png:'image/png',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml'};
const car={id:'11111111-2222-4333-8444-555555555551',user_id:'11111111-2222-4333-8444-555555555552',listing_status:'published',expires_at:null,published_at:'2026-12-25T00:00:00Z',created_at:'2026-12-25T00:00:00Z',title:'خودرو آزمایشی',make:'BMW',model:'320',year:2022,city:'رشت',country:'ایران',price:200000000,currency:'IRR',image_paths:[]};
const art={id:'11111111-2222-4333-8444-555555555553',category:'services',intent:'offer',title:'خدمت آزمایشی',city:'رشت',details:'{}',amount_toman:50000,photo_paths:[],published_at:'2026-12-26T00:00:00Z',expires_at:null};
const server=http.createServer((req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),rel=u.pathname==='/'?'index.html':u.pathname.slice(1),f=path.resolve(root,rel);if(!f.startsWith(root+'/'))throw Error();if(u.pathname==='/api/public-feed'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({v:1,snapshot:'2026-12-26T00:00:00Z',rows:[car],hasMore:false}));}const ext=path.extname(f).slice(1),b=rel==='index.html'?html:fs.readFileSync(f),gzip=['html','js','mjs','css','json','svg'].includes(ext)&&/gzip/.test(req.headers['accept-encoding']||'');res.setHeader('content-type',mime[ext]||'application/octet-stream');res.setHeader('cache-control',rel==='index.html'?'no-store':'public, max-age=600');if(gzip)res.setHeader('content-encoding','gzip');res.end(gzip?zlib.gzipSync(b,{level:6}):b);}catch{res.statusCode=404;res.end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,b=await chromium.launch({executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
for(const speed of (process.env.QA_SPEEDS||'125000,350000').split(',').map(Number))for(const rep of Array.from({length:Number(process.env.QA_REPS||3)},(_,i)=>i))for(const variant of (rep%2?['candidate','baseline']:['baseline','candidate'])){
 html=variant==='baseline'?before:after;
 const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'}),p=await ctx.newPage(),cdp=await ctx.newCDPSession(p),errors=[];p.on('pageerror',e=>errors.push(e.message));
 // All remote operations mocked; requests never leave the fixture except failed external styles.
 await p.addInitScript(({car,art})=>{const real=fetch.bind(window);window.fetch=async(input,init)=>{const req=input instanceof Request?input:new Request(input,init),u=new URL(req.url);if(u.origin===location.origin)return real(input,init);if(!u.hostname.endsWith('supabase.co'))return new Response('',{status:404});const n=u.pathname;if(n.startsWith('/auth/'))return Response.json({user:null,session:null});let json=[];if(n==='/rest/v1/listings'||n.endsWith('/pelak_search_public_v1'))json=[car];else if(n.endsWith('/pelak_category_public_listings'))json=[art];else if(n.endsWith('/pelak_property_market_ready_v1')||n.endsWith('/pelak_category_safety_ready_v1')||n.endsWith('/pelak_storefront_avatar_ready_v1'))json=true;return Response.json(json);};},{car,art});
 await cdp.send('Network.enable');await cdp.send('Network.setBlockedURLs',{urls:['https://*','http://pelakauto*']});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:speed,uploadThroughput:1000000});await cdp.send('Emulation.setCPUThrottlingRate',{rate:2});
 for(const warm of [false,true]){
  if(warm)await p.reload({waitUntil:'domcontentloaded',timeout:90000});else await p.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:90000});
  await p.locator('#pelakRealCategoryTabs').waitFor({timeout:40000});await p.locator('.pelak-unified-ad-feed [data-pelak-all-id]').first().waitFor({timeout:40000});
  const stats=await p.evaluate(()=>{const nav=performance.getEntriesByType('navigation')[0],res=performance.getEntriesByType('resource'),core=res.find(x=>x.name.includes('pelak-public-card-core.js'));return {html:nav.encodedBodySize,dom:Math.round(nav.domContentLoadedEventEnd),paint:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),firstCard:Math.round(performance.now()),core:core?{transfer:core.transferSize,duration:Math.round(core.duration)}:null,bytes:res.reduce((a,x)=>a+x.transferSize,nav.transferSize),shell:!!window.PelakPublicCard,overflow:document.documentElement.scrollWidth>innerWidth};});
  assert.ok(stats.shell&&!stats.overflow);assert.deepEqual(errors,[]);console.log(JSON.stringify({speed,rep,variant,warm,...stats}));
  await p.locator('#pelakMenuTrigger').click();assert.equal(await p.locator('#pelakDrawer').getAttribute('aria-hidden'),'false');await p.locator('#pelakCloseMenu').click();
 }
 await ctx.close();
}
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
