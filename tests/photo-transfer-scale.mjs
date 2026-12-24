import {createServer} from 'node:http';
import {File} from 'node:buffer';
import {createHash,webcrypto,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';

const n=Number(process.env.PELAK_SYNTHETIC_LISTINGS||1000);
assert(Number.isInteger(n)&&n>=1&&n<=1000);
const html=readFileSync('index.html','utf8');
const start=html.indexOf('const PELAK_MAX_LISTING_PHOTOS='),end=html.indexOf('async function saveListing(e)',start);
assert(start>=0&&end>start);
const code=html.slice(start,end);
// Valid, tiny synthetic JPEG, padded with legal COM segments to match current mean photo bytes.
// Compression is intentionally not measured: this is a transfer/reconciliation benchmark.
const base=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCeAH02/9k=','base64');
const jpegParts=[base.subarray(0,2)];let remaining=180644-base.length;
while(remaining){const size=Math.min(remaining,65537);assert(size>=4);const b=Buffer.alloc(size,65);b[0]=255;b[1]=254;b.writeUInt16BE(size-2,2);jpegParts.push(b);remaining-=size;}
jpegParts.push(base.subarray(2));const bytes=Buffer.concat(jpegParts);
assert.equal(bytes.length,180644);
const sha=b=>createHash('sha256').update(b).digest('hex');
const expectedHash=sha(bytes);
const dir=await mkdtemp(join(tmpdir(),'pelak-photo-qa-'));
const objects=new Map(),drafts=new Map(),attempted=new Map();
let uploads=0,bytesReceived=0,lostUpload=0,preFailure=0,lostAttach=0,probes=0,nextOrdinal=0;
const send=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
const body=async req=>{const parts=[];for await(const chunk of req)parts.push(chunk);return Buffer.concat(parts);};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method==='POST'&&url.pathname==='/upload'){
   const path=url.searchParams.get('path');assert.match(path,/^owner-\d+\/draft-\d+\/[a-f0-9-]+\.jpg$/);
   const payload=await body(req);uploads++;bytesReceived+=payload.length;
   assert.equal(payload.length,bytes.length);assert.equal(sha(payload),expectedHash);
   const existing=objects.get(path);if(existing)return send(res,409,{message:'duplicate'});
   let ordinal=attempted.get(path);
   if(ordinal===undefined){ordinal=++nextOrdinal;attempted.set(path,ordinal);}
   if(ordinal%20===1&&ordinal>0&&!attempted.has(path+'-failed')){attempted.set(path+'-failed',1);preFailure++;req.socket.destroy();return;}
   const filename=join(dir,sha(path)+'.jpg');await writeFile(filename,payload,{flag:'wx'});
   objects.set(path,{size:payload.length,filename});
   if(ordinal%20===2){lostUpload++;req.socket.destroy();return;}
   return send(res,200,{ok:true});
  }
  if(req.method==='GET'&&url.pathname==='/list'){
   probes++;const folder=url.searchParams.get('folder'),name=url.searchParams.get('search');
   const obj=objects.get(folder+'/'+name);
   return send(res,200,obj?[{name,metadata:{size:obj.size}}]:[]);
  }
  if(url.pathname==='/draft'){
   const id=url.searchParams.get('id'),row=drafts.get(id);
   if(!row)return send(res,404,{message:'missing draft'});
   if(req.method==='GET')return send(res,200,row);
   if(req.method==='PATCH'){
    const update=JSON.parse((await body(req)).toString());
    if(update.expected!==row.updated_at)return send(res,200,null);
    assert(update.paths.length<=8&&new Set(update.paths).size===update.paths.length);
    assert(update.paths.every(p=>objects.has(p)&&p.startsWith(row.user_id+'/'+id+'/')));
    row.image_paths=update.paths;row.updated_at=String(Number(row.updated_at)+1);
    if(Number(id.slice(6))%20===3&&row.image_paths.length===8){lostAttach++;req.socket.destroy();return;}
    return send(res,200,row);
   }
  }
  return send(res,404,{message:'not found'});
 }catch(e){if(!res.headersSent&&!res.destroyed)send(res,500,{message:String(e.message)});}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
async function request(path,opts){
 try{const response=await fetch(origin+path,opts);const data=await response.json();return response.ok?{data,error:null}:{data:null,error:{statusCode:response.status,message:data?.message||'HTTP error'}};}
 catch(e){return {data:null,error:{message:'network request failed'}};}
}
const qstr=obj=>new URLSearchParams(obj).toString();
function fixture(i){
 const owner='owner-'+i,id='draft-'+i;
 drafts.set(id,{id,user_id:owner,image_paths:[],updated_at:'0'});
 const bucket={upload:(path,file,options)=>{assert.equal(options.upsert,false);return request('/upload?'+qstr({path}),{method:'POST',body:file});},
 list:(folder,{search})=>request('/list?'+qstr({folder,search}))};
 function from(){let update,expected;const q={select(){return q},eq(k,v){if(k==='updated_at')expected=v;return q;},is(){expected=null;return q;},update(v){update=v;return q;},maybeSingle(){const url='/draft?'+qstr({id});return update?request(url,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({expected,paths:update.image_paths})}):request(url);}};return q;}
 const ctx=vm.createContext({window:{},db:{from,storage:{from:()=>bucket}},user:{id:owner},$:()=>null,errText:e=>e?.message||String(e),crypto:{subtle:webcrypto.subtle,randomUUID},setTimeout,Uint8Array});
 vm.runInContext(code,ctx);
 // Prepared JPEG bytes supplied directly, not testing browser canvas.
 vm.runInContext('pelakPrepareDraftImage=async file=>file',ctx);
 const files=Array.from({length:8},(_,k)=>new File([bytes],'synthetic-'+k+'.jpg',{type:'image/jpeg'}));
 return {id,run:()=>ctx.uploadFiles(files,id)};
}
let cursor=0;const durations=[];
const began=performance.now();
try{
 await Promise.all(Array.from({length:10},async()=>{while(cursor<n){const i=cursor++;const f=fixture(i);const t=performance.now();const paths=await f.run();assert.equal(paths.length,8);assert.equal(new Set(paths).size,8);assert.equal((await f.run()).length,8);durations.push(performance.now()-t);}}));
 assert.equal(objects.size,n*8);assert.equal(drafts.size,n);
 const linked=new Set([...drafts.values()].flatMap(r=>r.image_paths));
 assert.equal(linked.size,n*8);
 for(const [path,obj] of objects){assert(linked.has(path));assert.equal(sha(await readFile(obj.filename)),expectedHash);}
 durations.sort((a,b)=>a-b);
 console.log(JSON.stringify({listings:n,unique_files:objects.size,linked_files:linked.size,verified_sha256:objects.size,bytes_received:bytesReceived,upload_requests:uploads,lost_response_after_store:lostUpload,disconnect_before_store:preFailure,lost_response_after_link:lostAttach,reconciliation_probes:probes,duplicate_objects:objects.size-linked.size,elapsed_seconds:Math.round((performance.now()-began)/1000),p95_listing_ms:Math.round(durations[Math.ceil(.95*durations.length)-1]),scope:'loopback HTTP and local disk, actual staged upload algorithm, prepared synthetic JPEG, no production or Supabase API'},null,2));
}finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
