import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=process.cwd();
const host=await fs.readFile('staging/category-listings/pelak-category-live-host.mjs','utf8');
const intake=host.slice(host.indexOf(' let intakeDialog=null'),host.indexOf(" if(linkedNav==='register')"));
assert.ok(intake.includes('intakeAuth=db.auth.onAuthStateChange'));
const harness=`
import {createLocalDraftRecovery} from '/pelak-local-draft-recovery.mjs';
let closed=false,actor='user-A',pending=null,delay=false;const handlers=new Set(),win=window,doc=document;
const A='user-A',B='user-B',capabilities={owner:true,public:['property','services','other','newspaper']};
const db={auth:{getUser:()=>{const identity=actor;if(delay){delay=false;return new Promise(resolve=>{pending=()=>resolve({data:{user:identity?{id:identity}:null}});});}return Promise.resolve({data:{user:identity?{id:identity}:null}});},onAuthStateChange:fn=>{handlers.add(fn);return {data:{subscription:{unsubscribe:()=>handlers.delete(fn)}}};}}};
function nav(){}function close(){}function modal(){throw Error('unexpected target');}
${intake}
window.qa={
 seed:async()=>{await createLocalDraftRecovery({owner:A,kind:'listing-intake'}).save({step:1,title:'PRIVATE A DRAFT',selected:'property',files:[]});await createLocalDraftRecovery({owner:B,kind:'listing-intake'}).save({step:1,title:'B OWN DRAFT',selected:'services',files:[]});},
 start:()=>chooseRegistration(),delayNext:()=>{delay=true;},pending:()=>!!pending,
 switchAccount:direct=>{if(!direct){actor=null;for(const fn of handlers)fn('SIGNED_OUT',null);}actor=B;for(const fn of handlers)fn('SIGNED_IN',{user:{id:B}});},
 refresh:()=>{for(const fn of handlers)fn('TOKEN_REFRESHED',{user:{id:actor}});},
 finishOldAuth:()=>pending?.(),
 title:()=>window.document.querySelector('.pelak-intake-dialog input[type=text]')?.value??null
};
`;
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/fixture'){res.setHeader('content-type','text/html');return res.end('<!doctype html><html dir=rtl lang=fa><meta name=viewport content="width=device-width, initial-scale=1"><body><script type=module src=/harness.mjs></script></body></html>');}
 if(u.pathname==='/harness.mjs'){res.setHeader('content-type','text/javascript');return res.end(harness);}
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type','text/javascript');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const width of (process.env.QA_WIDTHS||'320,390').split(',').map(Number))for(const direct of [false,true]){
  const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await p.goto(origin+'/fixture');await p.waitForFunction(()=>window.qa);
  await p.evaluate(()=>qa.seed());
  await p.evaluate(()=>{qa.delayNext();void qa.start();});await p.waitForFunction(()=>qa.pending());
  await p.evaluate(d=>{qa.switchAccount(d);qa.finishOldAuth();},direct);await p.waitForTimeout(300);
  assert.notEqual(await p.evaluate(()=>qa.title()),'PRIVATE A DRAFT','stale auth result must not display account A draft under account B');
  if(await p.locator('.pelak-intake-dialog').count()===0)await p.evaluate(()=>qa.start());
  await p.locator('.pelak-intake-dialog input[type=text]').waitFor();assert.equal(await p.evaluate(()=>qa.title()),'B OWN DRAFT','actual current account recovers only its own form');
  await p.evaluate(()=>qa.refresh());assert.equal(await p.evaluate(()=>qa.title()),'B OWN DRAFT','same-account token refresh must preserve editor');assert.deepEqual(errors,[]);await p.close();console.log(width,direct?'direct switch':'signout/signin','PASS stale auth response cannot show another account draft; token refresh preserved form');
 }
}finally{await browser.close();server.close();}
