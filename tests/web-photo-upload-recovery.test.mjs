import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
const html=readFileSync(process.env.PELAK_UPLOAD_TEST_HTML||'index.html','utf8');
const code=html.slice(html.indexOf('const PELAK_MAX_LISTING_PHOTOS='),html.indexOf('async function saveListing(e)'));
function fixture({uploadError,attachError,concurrent=false,wrongSize=false,latency=0,changeOwner=false,initialPaths=[],connection={effectiveType:'4g'},deviceMemory=4,navigatorMissing=false,uploadLatency=0,failNames=[]}={}){
 let uploads=0,updates=0,reads=0,probes=0,row={id:'draft',image_paths:[...initialPaths],updated_at:'original'};
 const objects=new Map(),names=new Map(),bytes=new Map(),fail=new Set(failNames);let active=0,peak=0;
 const bucket={
  async upload(path,file,options){uploads++;assert.equal(options.upsert,false);
   active++;peak=Math.max(peak,active);
   if(uploadLatency)await new Promise(r=>globalThis.setTimeout(r,file.name==='photo-0.jpg'?2*uploadLatency:uploadLatency));
   active--;
   if(fail.has(file.name)||uploadError==='denied')return {error:{statusCode:403,message:'denied'}};
   names.set(path,file.name);objects.set(path,wrongSize?file.size+1:file.size);bytes.set(path,file);
   return uploadError==='lost'?{error:{message:'network error timeout'}}: {error:null};
  },
  async download(path){return {data:bytes.get(path)};},
  async list(folder,{search}){probes++;const size=objects.get(folder+'/'+search);return {data:size==null?[]:[{name:search,metadata:{size}}]};}
 };
 function from(){let changes,expected;
  const q={select(){return q},eq(k,v){if(k==='updated_at')expected=v;return q},is(){expected=null;return q},update(v){changes=v;return q},
   async maybeSingle(){
    if(latency)await new Promise(r=>globalThis.setTimeout(r,latency));
    if(!changes){reads++;return {data:{...row,image_paths:[...row.image_paths]}};}
    updates++;
    if(concurrent&&updates===1){row={...row,image_paths:[...row.image_paths,'concurrent.jpg'],updated_at:'other'};return {data:null};}
    if(expected!==row.updated_at)return {data:null};
    if(attachError==='denied'&&updates===1)return {error:{statusCode:403,message:'denied'}};
    row={...row,...changes};
    if(changeOwner)ctx.user={id:'someone-else'};
    if(attachError==='lost'&&updates===1)return {error:{message:'timeout'}};
    return {data:{...row}};
   }};return q;
 }
 const ctx=vm.createContext({window:{},navigator:navigatorMissing?{}:{connection,deviceMemory},db:{from,storage:{from:()=>bucket}},user:{id:'owner'},$:()=>null,errText:e=>e?.message||String(e),crypto:{subtle:webcrypto.subtle,randomUUID},setTimeout:(f,ms)=>ms>=5000?setTimeout(f,ms):setTimeout(f,1),clearTimeout,AbortController,Uint8Array});
 vm.runInContext(code,ctx);
 vm.runInContext('pelakPrepareDraftImage=async file=>file',ctx);
 const file={name:'a.jpg',type:'image/jpeg',size:3,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
 const prepared=async count=>{
  const files=Array.from({length:count},(_,i)=>({...file,name:'ready-'+(i+1)+'.jpg',arrayBuffer:async()=>new Uint8Array([i+1]).buffer}));
  const keyStore=vm.runInContext('pelakUploadedPhotoKeys',ctx);
  for(let i=0;i<files.length;i++){
   const digest=await ctx.pelakDraftPhotoDigest(files[i]),path='owner/draft/'+files[i].name;
   keyStore.set('owner|draft|'+i+'|'+digest,{path,safe:files[i],uploaded:true,attempted:false});
   objects.set(path,files[i].size);
  }
  return files;
 };
 return {run:(count=1)=>ctx.uploadFiles(Array.from({length:count},()=>file),'draft'),runDistinct:(count=8)=>ctx.uploadFiles(Array.from({length:count},(_,i)=>({...file,name:'photo-'+i+'.jpg',arrayBuffer:async()=>new Uint8Array([i]).buffer})),'draft'),allow:name=>fail.delete(name),peak:()=>peak,linkedNames:()=>row.image_paths.map(p=>names.get(p)),runPrepared:async count=>ctx.uploadFiles(await prepared(count),'draft'),stats:()=>({uploads,updates,reads,probes,paths:[...row.image_paths],objects:[...objects.keys()]})};
}
test('lost upload response is reconciled by exact object and size',async()=>{const f=fixture({uploadError:'lost'});await f.run();assert.equal(f.stats().uploads,1);assert.equal(f.stats().paths.length,1);assert.equal(f.stats().probes,1);});
test('lost database acknowledgement does not duplicate upload or link',async()=>{const f=fixture({attachError:'lost'});await f.run();await f.run();assert.equal(f.stats().uploads,1);assert.equal(f.stats().updates,1);assert.equal(f.stats().paths.length,1);});
test('retry after denied link reuses existing upload in same edit',async()=>{const f=fixture({attachError:'denied'});await assert.rejects(f.run());await f.run();assert.equal(f.stats().uploads,1);assert.equal(f.stats().paths.length,1);});
test('concurrent draft update is preserved',async()=>{const f=fixture({concurrent:true});await f.run();assert.equal(f.stats().paths[0],'concurrent.jpg');assert.equal(f.stats().paths.length,2);});
test('permission failure does not retry',async()=>{const f=fixture({uploadError:'denied'});await assert.rejects(f.run());assert.equal(f.stats().uploads,1);assert.equal(f.stats().paths.length,0);});
test('mismatched size cannot be accepted as recovered',async()=>{const f=fixture({uploadError:'lost',wrongSize:true});await assert.rejects(f.run());assert.equal(f.stats().paths.length,0);assert.equal(f.stats().uploads,1);});

test('eight photos accepted and retry does not upload again',async()=>{const f=fixture();assert.equal((await f.run(8)).length,8);assert.equal((await f.run(8)).length,8);assert.equal(f.stats().uploads,8);});
test('nine photos rejected before any upload',async()=>{const f=fixture();await assert.rejects(f.run(9),/۸ عکس/);assert.equal(f.stats().uploads,0);assert.equal(f.stats().paths.length,0);});

test('already transferred eight photos are attached in order by one checked write',async()=>{
 const f=fixture({latency:Number(process.env.PELAK_UPLOAD_TEST_RTT||0)});
 const start=performance.now(), paths=await f.runPrepared(8), elapsed=performance.now()-start;
 const {uploads,reads,updates}=f.stats();
 if(process.env.PELAK_UPLOAD_TEST_RTT)console.info('prepared-save',JSON.stringify({elapsedMs:Math.round(elapsed),uploads,reads,updates}));
 assert.deepEqual(Array.from(paths),Array.from({length:8},(_,i)=>'owner/draft/ready-'+(i+1)+'.jpg'));
 assert.equal(uploads,0);
 if(!process.env.PELAK_UPLOAD_TEST_HTML){assert.equal(reads,1);assert.equal(updates,1);}
});
test('prepared batch reconciles a lost response and retry without extra writes or uploads',async()=>{
 const f=fixture({attachError:'lost'});
 await f.runPrepared(3);await f.runPrepared(3);
 assert.equal(f.stats().uploads,0);assert.equal(f.stats().updates,1);assert.equal(f.stats().paths.length,3);
});
test('prepared batch preserves concurrent editor changes and refuses overflow on conflict',async()=>{
 const f=fixture({concurrent:true,initialPaths:['already.jpg']});
 await f.runPrepared(3);
 assert.deepEqual(Array.from(f.stats().paths),['already.jpg','concurrent.jpg','owner/draft/ready-1.jpg','owner/draft/ready-2.jpg','owner/draft/ready-3.jpg']);assert.equal(f.stats().updates,2);
 const full=fixture({concurrent:true,initialPaths:['a','b','c','d','e','f']});
 await assert.rejects(full.runPrepared(2),/۸ عکس/);
 assert.equal(full.stats().uploads,0);
 assert.deepEqual(Array.from(full.stats().paths),['a','b','c','d','e','f','concurrent.jpg']);
});
test('prepared batch fails closed on permission denial and account change',async()=>{
 const denied=fixture({attachError:'denied'});
 await assert.rejects(denied.runPrepared(2),error=>error.statusCode===403);
 assert.equal(denied.stats().paths.length,0);assert.equal(denied.stats().updates,1);
 const switched=fixture({changeOwner:true});
 await assert.rejects(switched.runPrepared(2),/حساب کاربری تغییر کرده/);
 assert.equal(switched.stats().updates,1);assert.equal(switched.stats().uploads,0);
});

test('fallback transfers overlap at most twice and attach eight in selection order with one write',async()=>{
 const f=fixture({uploadLatency:10});
 await f.runDistinct();
 assert.equal(f.peak(),2);
 assert.deepEqual(Array.from(f.linkedNames()),Array.from({length:8},(_,i)=>'photo-'+i+'.jpg'));
 assert.equal(f.stats().uploads,8);assert.equal(f.stats().updates,1);
});
test('data saver, slow connection, low memory and unknown capability keep transfers sequential',async()=>{
 for(const policy of [{connection:{effectiveType:'4g',saveData:true}},{connection:{effectiveType:'3g'}},{deviceMemory:2},{navigatorMissing:true},{connection:{}},{deviceMemory:null}]){
  const f=fixture({...policy,uploadLatency:5});await f.runDistinct(4);assert.equal(f.peak(),1);assert.equal(f.stats().updates,1);
 }
});
test('fallback partial failure retains only the prefix and reuses out-of-order success on retry',async()=>{
 const f=fixture({failNames:['photo-2.jpg'],uploadLatency:5});
 await assert.rejects(f.runDistinct(6),/دسترسی|denied/);
 assert.deepEqual(Array.from(f.linkedNames()),['photo-0.jpg','photo-1.jpg']);
 assert.equal(f.stats().uploads,4);assert.equal(f.stats().updates,1);
 f.allow('photo-2.jpg');
 await f.runDistinct(6);
 assert.deepEqual(Array.from(f.linkedNames()),Array.from({length:6},(_,i)=>'photo-'+i+'.jpg'));
 assert.equal(f.stats().uploads,7);
});
