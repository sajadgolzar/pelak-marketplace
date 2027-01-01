const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require('playwright');
const root=process.cwd(),baseline=process.env.PELAK_COMBINED_BASELINE;
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
(async()=>{
 assert.ok(baseline,'exact combined baseline must be provided');
 const script=(await fs.readFile('pelak-metrics-v3-tracker.js','utf8')+await fs.readFile('pelak-metrics-v3.js','utf8')),bundle=await fs.readFile('pelak-analytics.js','utf8');
 assert.ok(bundle.startsWith(script+'\n/* Existing legacy analytics UI follows. */\n'),'analytics source must match existing fetched bundle exactly');
 const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),old=u.pathname.startsWith('/baseline/'),r=old?baseline:root,rel=old?u.pathname.replace('/baseline/','/'):u.pathname;const index=u.searchParams.has('baseline')||old;
 // Baseline assets resolve through an independent local hostname/port, not path rewriting.
 const base=req.headers.host.endsWith(':'+oldServer.address().port)?baseline:root;
 let f=path.resolve(base,'.'+rel);if(!f.startsWith(path.resolve(base)+'/')&&f!==path.resolve(base))throw Error();if((await fs.stat(f)).isDirectory())f=path.join(f,'index.html');
 res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 const oldServer=http.createServer((req,res)=>server.emit('request',req,res));
 await Promise.all([new Promise(r=>server.listen(0,'127.0.0.1',r)),new Promise(r=>oldServer.listen(0,'127.0.0.1',r))]);
 const b=await chromium.launch({executablePath:process.env.PELAK_CHROME,headless:true,args:['--no-sandbox']});let checks=1;
 try{for(const width of [320,390,1365]){const observed=[];
 for(const srv of [oldServer,server]){
 const origin='http://127.0.0.1:'+srv.address().port,p=await b.newPage({viewport:{width,height:844},serviceWorkers:'block'}),requests=[],errors=[],remote=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(new URL(r.url()).pathname));
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin){remote.push(u.pathname);return r.abort();}return r.continue();});
 await p.goto(origin,{waitUntil:'domcontentloaded'});
 await p.locator('#pelakStage9Tabs button[data-service]').first().waitFor();
 assert.deepEqual(await p.locator('#pelakStage9Tabs button[data-service]').evaluateAll(nodes=>nodes.map(n=>n.dataset.service)),['market','taxi','food']);checks++;
 assert.equal(await p.locator('#pelakStage9Tabs button[data-service]').first().getAttribute('aria-current'),'page');checks++;
 const h=await p.locator('#pelakStage9Shell').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,top:el.querySelector('.navin').getBoundingClientRect().height,overflow:[...el.querySelectorAll('button[data-service]')].some(b=>b.scrollWidth>b.clientWidth+1)}));
 assert.equal(h.bg,'rgb(255, 255, 255)');assert.ok(h.top>0&&!h.overflow);checks+=2;
 assert.equal(requests.filter(x=>x==='/pelak-analytics.js').length,1);assert.equal(requests.filter(x=>x==='/pelak-metrics-v3.js').length,0);assert.ok(!remote.some(x=>x.includes('pelak_metrics_v3')));checks+=3;
 for(const [i,key] of [[1,'taxi'],[2,'food']]){const t=p.locator('#pelakStage9Tabs button[data-service]').nth(i);await t.click();assert.equal(await t.getAttribute('aria-pressed'),'true');assert.ok(await p.locator('#pelakServicePanel-'+key).isVisible());checks+=2;}
 await p.locator('#pelakStage9Tabs button[data-service]').first().click();assert.ok(await p.locator('#pelakQuickQuery').isVisible());checks++;
 assert.deepEqual(errors,[]);checks++;
 observed.push({analyticsAssets:requests.filter(x=>/analytics|metrics-v3/.test(x)).sort(),header:h});
 await p.close();}
 assert.deepEqual(observed[0],observed[1],'baseline and candidate have same analytics asset paths and header geometry');checks++;
 // Direct category routes already load one category bundle; tracker must not be a new request.
 for(const route of ['/all/','/property/','/motorcycles/','/parts/','/services/','/newspaper/','/wanted-cars/','/businesses/']){
  const paths=[];for(const srv of [oldServer,server]){
   const origin='http://127.0.0.1:'+srv.address().port,p=await b.newPage({viewport:{width,height:844},serviceWorkers:'block'}),requests=[],external=[],errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(new URL(r.url()).pathname));
   await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.pathname);return r.abort();}return r.continue();});
   await p.goto(origin+route,{waitUntil:'domcontentloaded'});await p.locator('.pelak-standalone-header').waitFor();
   assert.equal(await p.locator('.pelak-standalone-header').evaluate(e=>e.getBoundingClientRect().height),48);checks++;
   assert.equal(requests.filter(x=>x==='/pelak-category-live.js').length,1);assert.ok(!requests.some(x=>x.includes('pelak-metrics-v3')));assert.ok(!external.some(x=>x.includes('pelak_metrics_v3')));assert.deepEqual(errors,[]);checks+=4;
   paths.push(requests.filter(x=>/category-live|analytics|metrics-v3/.test(x)).sort());await p.close();
  }assert.deepEqual(paths[0],paths[1]);checks++;
 }

 }
 console.log(checks+' combined-source header/first paint checks passed');
 }finally{await b.close();server.close();oldServer.close();}
})().catch(e=>{console.error(e);process.exit(1)});
