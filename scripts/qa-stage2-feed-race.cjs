/* Exercise the exact feed-race code and the pinned PostgREST client's
   AbortSignal on an isolated local server, no user data or real backend. */
const {chromium}=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const input=fs.readFileSync('index.html','utf8');
const previous=process.env.PELAK_BASELINE_HTML?fs.readFileSync(process.env.PELAK_BASELINE_HTML,'utf8'):null;
const vendor=fs.readFileSync('vendor/supabase.js');
const race=html=>html.slice(html.indexOf('function pelakRaceFirstFeed('),html.indexOf('async function loadPublic()'));
const user='11111111-2222-4333-8444-555555555555',row={id:user,listing_status:'published',description:'x'.repeat(14000)};
(async()=>{
 let variant='candidate',winner='edge',stats;
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/vendor/supabase.js'){res.writeHead(200,{'content-type':'application/javascript'});res.end(vendor);return;}
  if(u.pathname==='/'){const code=race(variant==='base'?previous:input);
   res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><script src="/vendor/supabase.js"></script><script>'+code+'</script><script>window.run=async()=>{const ec=new AbortController(),dc=new AbortController();const edge=fetch("/api/public-feed",{signal:ec.signal}).then(r=>r.json()).catch(()=>null);const db=window.supabase.createClient(location.origin,"qa-publishable-key",{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});const direct=()=>db.from("listings").select("*").abortSignal(dc.signal);const start=performance.now();const value=await pelakRaceFirstFeed(edge,direct,0,{edge:()=>ec.abort(),direct:()=>dc.abort()});return {winner:value.edge?"edge":"direct",ms:performance.now()-start,ok:!value.result.error,rows:value.result.data.length};}</script>');return;}
  const which=u.pathname==='/api/public-feed'?'edge':u.pathname==='/rest/v1/listings'?'direct':null;
  if(!which){res.writeHead(404);res.end();return;}
  const data=Buffer.from(JSON.stringify(which==='edge'?{v:1,rows:[row],hasMore:false,snapshot:new Date().toISOString()}:[row])),s=stats[which]={requests:1,bytes:0,completed:false,aborted:false,total:data.length};
  let timer;res.on('close',()=>{clearInterval(timer);s.aborted=!s.completed;});
  res.writeHead(200,{'content-type':'application/json','cache-control':'no-store','content-length':data.length});
  const chunk=which===winner?data.length:2048;
  timer=setInterval(()=>{if(res.destroyed){clearInterval(timer);return;}const end=Math.min(s.bytes+chunk,data.length);res.write(data.subarray(s.bytes,end));s.bytes=end;if(end===data.length){s.completed=true;clearInterval(timer);res.end();}},which===winner?250:300);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
 try{
 for(winner of ['edge','direct'])for(variant of previous?['base','candidate']:['candidate']){
  stats={};const page=await browser.newPage();await page.goto(origin);const result=await page.evaluate(()=>run());assert.equal(result.winner,winner);assert.equal(result.ok,true);assert.equal(result.rows,1);await page.waitForTimeout(2500);const loser=winner==='edge'?'direct':'edge';assert.ok(stats[winner].completed);assert.equal(stats[loser].requests,1);assert.equal(stats[loser].aborted,variant==='candidate');if(variant==='candidate')assert.ok(stats[loser].bytes<stats[loser].total);else assert.ok(stats[loser].completed);
  console.log(JSON.stringify({variant,winner,result,requests:stats}));await page.close();
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
