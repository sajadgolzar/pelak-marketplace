import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const file=name=>readFileSync(new URL(name,root),'utf8');
const code=file('functions/api/public-feed.js');
const {publicFeed}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const at=new Date('2026-12-12T02:55:00Z');
const rows=Array.from({length:10},(_,i)=>({id:'c1111111-2222-4333-8444-55555555555'+i,listing_status:'published',expires_at:'2026-12-25T02:55:00Z',image_paths:[],title:'test listing '+i,unlisted_private_property:'not passed'}));
test('early feed uses only fixed anonymous first-page query and never passes identity headers or private fields',async()=>{
 const req=new Request('https://pelakauto.ir/api/public-feed?limit=999&listing_status=eq.draft',{headers:{authorization:'Bearer blocked',cookie:'a=b',origin:'https://pelakauto.com'}});
 const res=await publicFeed(req,async (u,o)=>{
  const url=new URL(u);assert.equal(url.hostname,'wzhnkciopeqdbnbknwun.supabase.co');assert.equal(url.pathname,'/rest/v1/listings');
  assert.equal(url.searchParams.get('limit'),'10');assert.equal(url.searchParams.get('listing_status'),'eq.published');
  assert.equal(url.searchParams.get('order'),'created_at.desc,id.desc');
  assert.match(url.searchParams.get('or'),/expires_at\.gt\.2026-12-12T02:55:00\.000Z/);
  assert.ok(o.headers.apikey);assert.equal(o.headers.authorization,undefined);assert.equal(o.headers.cookie,undefined);assert.equal(o.redirect,'manual');
  return Response.json(rows);
 },at);
 assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.equal(res.headers.get('access-control-allow-origin'),'https://pelakauto.com');
 const out=await res.json();assert.equal(out.v,1);assert.equal(out.rows.length,9);assert.equal(out.hasMore,true);assert.equal(out.rows[0].unlisted_private_property,undefined);
});
test('private or expired payloads and upstream errors fail closed without an empty success cache', async()=>{
 const req=new Request('https://pelakauto.ir/api/public-feed',{headers:{origin:'https://other.invalid'}});
 for(const result of [Response.json([{...rows[0],listing_status:'draft'}]),Response.json([{...rows[0],expires_at:'2026-12-01'}]),new Response('error',{status:500}),new Response(null,{status:302,headers:{Location:'https://other.invalid'}}),Response.json({not:'an array'})]){
  const r=await publicFeed(req,async()=>result,at);assert.equal(r.status,503);assert.equal(r.headers.get('access-control-allow-origin'),null);assert.equal(r.headers.get('cache-control'),'no-store');
 }
 const empty=await publicFeed(req,async()=>Response.json([]),at);assert.deepEqual((await empty.json()).rows,[]);
});
const html=file('index.html');
test('first input shell, search RPC, guest thumbnails and exact fallback remain wired',()=>{
 assert.match(html,/id="pelak-fast-home-bootstrap"/);
 assert.ok(html.indexOf('id="pelak-fast-home-bootstrap"')<html.indexOf('async function pelakLoadSdk'));
 assert.match(html,/if\(edge\)\{window\.pelakPublicFetchColumns/);
 assert.match(html,/\.limit\(PELAK_PAGE_SIZE\+1\)/);
 assert.match(html,/rpc\('pelak_search_public_v1'/);
 assert.match(html,/\.range\(offset,offset\+PELAK_PAGE_SIZE\)/);
 assert.match(html,/publicGallery\?paintPublicImages\(r,opts\.publicCard\):paintImages\(urls\)/);
 assert.match(html,/const \{urls,fail\}=publicGallery\?\{urls:\[\],fail:\[\]\}:await signedPhotos\(r\)/);
 assert.match(html,/const transform=preview\?\{width:compact\?480:640,quality:compact\?58:68,resize:'contain'\}:null/);
 assert.match(html,/createSignedUrl\(path,600,transform\?\{transform\}:undefined\)/);
 assert.match(html,/catch\(_\)\{await original\(\);\}/);
 assert.doesNotMatch(html,/<script[^>]+src="[^"]*pelak-admin-plate-editor/);
 assert.match(html,/pelakLoadScreenScript\('\/pelak-admin-plate-editor/);
 assert.ok(JSON.parse(file('_routes.json')).include.includes('/api/public-feed'));
 assert.doesNotMatch(file('pelak-sw.js'),/api\/public-feed/);
});
test('startup request skips protected/non-home entry points and never forwards browser credentials',async()=>{
 const src=html.match(/<script id="pelak-fast-home-bootstrap">([\s\S]*?)<\/script>/)[1];
 for(const [host,query,dest] of [
  ['pelakauto.ir','','/api/public-feed'],['pelakauto.com','','https://pelakauto.ir/api/public-feed'],
  ['pelakauto.ir','?pelakView=admin',null],['pelakauto.ir','?listing=one',null],
  ['pelakauto.ir','?q=p',null]
 ]){
  const calls=[];const ctx={window:{},location:{hostname:host,pathname:'/',search:query},URLSearchParams,AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{calls.push({url,options});return Response.json({v:1,snapshot:at.toISOString(),rows:rows.slice(0,9),hasMore:true});}};
  vm.runInNewContext(src,ctx);
  if(dest){assert.ok(await ctx.window.pelakStartedPublicFeed);assert.equal(calls.length,1);assert.equal(calls[0].url,dest);assert.equal(calls[0].options.credentials,'omit');}
  else {assert.equal(calls.length,0);assert.equal(ctx.window.pelakStartedPublicFeed,undefined);}
 }
});
test('late edge response stays eligible once direct fallback starts',async()=>{
 const source=html.slice(html.indexOf('function pelakRaceFirstFeed('),html.indexOf('async function loadPublic()'));
 let timer=null,cleared=false,started=0,edgeDone,directDone;
 const ctx=vm.createContext({setTimeout:f=>{timer=f;return 1},clearTimeout:()=>{cleared=true}});
 vm.runInContext(source,ctx);
 const edgeTask=new Promise(resolve=>{edgeDone=resolve});
 const direct=()=>{started++;return new Promise(resolve=>{directDone=resolve});};
 const load=ctx.pelakRaceFirstFeed(edgeTask,direct);
 timer();await Promise.resolve();assert.equal(started,1);
 edgeDone({rows:[rows[0]]});
 const resolved=await load;assert.equal(resolved.edge.rows[0].id,rows[0].id);assert.equal(cleared,true);
 directDone({data:[]});
});
test('healthy edge avoids a redundant direct call; absent edge falls back',async()=>{
 const code=html.slice(html.indexOf('function pelakRaceFirstFeed('),html.indexOf('async function loadPublic()'));
 const ctx=vm.createContext({setTimeout,clearTimeout});vm.runInContext(code,ctx);
 let n=0;
 const direct=()=>{n++;return {data:[]};};
 const edge=await ctx.pelakRaceFirstFeed(Promise.resolve({rows}),direct);
 assert.equal(edge.edge.rows,rows);assert.equal(n,0);
 assert.equal((await ctx.pelakRaceFirstFeed(Promise.reject(Error('offline')),direct)).edge,null);
 assert.equal((await ctx.pelakRaceFirstFeed(null,direct)).edge,null);
 assert.equal(n,2);
});
test('public detail reuses only the loaded same-listing cover and clears it on a different frame',()=>{
 assert.match(html,/source\.dataset\.pelakLoadedPhoto===paths\[0\]/);
 assert.match(html,/publicCard\.dataset\.listingId===String\(row\.id\)/);
 assert.match(html,/if\(index!==0\)discardCover\(\)/);
 assert.match(html,/discardCover\(\);showPreview\(i,url\)/);
 assert.match(html,/img\.dataset\.pelakLoadedPhoto=paths\[frame\]/);
});

test('direct failure does not invalidate a still-pending anonymous edge success',async()=>{
 const code=html.slice(html.indexOf('function pelakRaceFirstFeed('),html.indexOf('async function loadPublic()'));
 const ctx=vm.createContext({setTimeout,clearTimeout});vm.runInContext(code,ctx);
 for(const direct of [()=>Promise.resolve({error:{message:'offline'}}),()=>Promise.reject(Error('offline'))]){
  let resolveEdge;const edge=new Promise(r=>resolveEdge=r);
  let completed=false;const task=ctx.pelakRaceFirstFeed(edge,direct,0).then(r=>{completed=true;return r;});
  await new Promise(r=>setTimeout(r,15));assert.equal(completed,false);
  resolveEdge({rows:[]});const r=await task;assert.deepEqual(r.edge.rows,[]);
 }
});
test('both failed sources retain the original direct error and never hang',async()=>{
 const code=html.slice(html.indexOf('function pelakRaceFirstFeed('),html.indexOf('async function loadPublic()'));
 const ctx=vm.createContext({setTimeout,clearTimeout});vm.runInContext(code,ctx);
 const result={error:{message:'missing column'}};
 assert.equal((await ctx.pelakRaceFirstFeed(Promise.resolve(null),()=>result,0)).result,result);
 await assert.rejects(ctx.pelakRaceFirstFeed(Promise.resolve(null),()=>Promise.reject(Error('offline')),0),/offline/);
});
test('early edge grace is based on actual request age, not SDK readiness',()=>{
 assert.match(html,/window\.pelakPublicFeedStartedAt=Date\.now\(\);\s*window\.pelakStartedPublicFeed=fetch/);
 assert.match(html,/const grace=Math\.max\(0,625-elapsed\)/);
 assert.match(html,/pelakRaceFirstFeed\(first,\(\)=>generation===pelakPublicGeneration\?fetchCols\(common\+eng\+contact,directController\?\.signal\):null,grace,\{edge:cancelEdge,direct:/);
});

test('first valid source cancels a still-pending losing request, not the winner or failed alternative',async()=>{
 const code=html.slice(html.indexOf('function pelakRaceFirstFeed('),html.indexOf('async function loadPublic()'));
 const c=vm.createContext({setTimeout,clearTimeout});vm.runInContext(code,c);
 for(const winner of ['edge','direct']){
  let cancelEdge=0,cancelDirect=0,resolveEdge,resolveDirect;
  const edge=new Promise(r=>resolveEdge=r),direct=new Promise(r=>resolveDirect=r);
  const task=c.pelakRaceFirstFeed(edge,()=>direct,0,{edge:()=>{cancelEdge++;resolveEdge(null)},direct:()=>{cancelDirect++;resolveDirect({error:Error('cancelled')})}});
  await new Promise(r=>setTimeout(r,10));
  if(winner==='edge')resolveEdge({rows});else resolveDirect({data:rows,error:null});
  const result=await task;assert.equal(!!result.edge,winner==='edge');
  assert.equal(cancelEdge,winner==='direct'?1:0);assert.equal(cancelDirect,winner==='edge'?1:0);
 }
 let cancelled=0,resolveEdge;
 const delayed=new Promise(r=>resolveEdge=r);
 const wait=c.pelakRaceFirstFeed(delayed,()=>({error:Error('unavailable')}),0,{edge:()=>cancelled++,direct:()=>cancelled++});
 await new Promise(r=>setTimeout(r,10));assert.equal(cancelled,0);resolveEdge({rows});
 assert.ok((await wait).edge);assert.equal(cancelled,0);
});
