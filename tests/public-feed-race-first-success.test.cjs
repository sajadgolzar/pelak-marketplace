const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {performance}=require('node:perf_hooks');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const race=html.slice(html.indexOf('function pelakRaceFirstFeed'),html.indexOf('let pelakPublicFeedController'));
const fn=Function('return ('+race+')')();
const after=(ms,value)=>new Promise(resolve=>setTimeout(resolve,ms,value));
const edge={rows:[{id:'one'}],snapshot:'2026-12-18T00:00:00.000Z'};
const ok=(data=[])=>({result:{data,error:null}});
const failure={result:{data:null,error:new Error('Direct source failed')}};
test('edge result wins during grace without starting the SDK request',async()=>{
 let started=0;
 const r=await fn(Promise.resolve(edge),()=>{started++;return ok();},{grace:20});
 assert.equal(r.edge,edge);assert.equal(started,0);
});
test('a fulfilled SDK error cannot suppress successful pending edge rows',async()=>{
 const begin=performance.now();
 const r=await fn(after(36,edge),()=>after(3,failure),{grace:3});
 assert.equal(r.edge,edge);
 console.log('Edge rows, despite early direct error, in '+Math.round(performance.now()-begin)+' ms (injected delay 36 ms)');
});
test('edge wins after direct starts and signals its cancellation',async()=>{
 let aborted=false;
 const r=await fn(after(20,edge),signal=>new Promise(resolve=>signal.addEventListener('abort',()=>{aborted=true;resolve(failure);})),{grace:3});
 assert.equal(r.edge,edge);assert.equal(aborted,true);
});
test('a successful empty direct result cancels the pending edge request',async()=>{
 let cancelled=false;
 const r=await fn(new Promise(()=>{}),()=>ok(),{grace:2,cancelEdge:()=>{cancelled=true;}});
 assert.deepEqual(r.direct.result.data,[]);assert.equal(cancelled,true);
});
test('an immediate edge failure skips grace and preserves direct error if both fail',async()=>{
 const r=await fn(Promise.resolve(null),()=>failure,{grace:5000});
 assert.equal(r.direct.result.error,failure.result.error);
});
test('direct-only form also survives rejected transport with explicit error',async()=>{
 const r=await fn(null,()=>Promise.reject());
 assert.match(r.direct.result.error.message,/unavailable/);
});
test('superseding navigation cancels either pending feed without stale data',async()=>{
 const c=new AbortController();let edgeCancelled=0,aborted=false;
 const p=fn(new Promise(()=>{}),signal=>new Promise(resolve=>signal.addEventListener('abort',()=>{aborted=true;resolve(failure);})),{grace:1,signal:c.signal,cancelEdge:()=>edgeCancelled++});
 await after(10);c.abort();assert.equal(await p,null);assert.equal(aborted,true);assert.equal(edgeCancelled,1);
});
test('direct first page filters expiry before limit and shares a snapshot for pagination',()=>{
 const start=html.indexOf('async function loadPublic()');const end=html.indexOf('async function loadMineLegacy',start);const body=html.slice(start,end);
 assert.match(body,/\.eq\('listing_status','published'\)\s*\.or\('expires_at.is.null,expires_at.gt.'\+snapshot\)\.order/);
 assert.match(body,/\.limit\(PELAK_PAGE_SIZE\+1\)\.abortSignal\(signal\)/);
 assert.match(body,/pelakPublicSnapshot=edge\?\.snapshot\|\|snapshot/);
 assert.match(body,/if\(generation!==pelakPublicGeneration\|\|!entry\)return false/);
 assert.match(body,/if\(!signal.aborted&&missingContact\(result.error\)\)/);
});
