import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const code=html.slice(html.indexOf('const PELAK_MAX_LISTING_PHOTOS='),html.indexOf('async function saveListing(e)'));
function fixture({uploadError,attachError,concurrent=false,wrongSize=false}={}){
 let uploads=0,updates=0,probes=0,row={id:'draft',image_paths:[],updated_at:'original'};
 const objects=new Map();
 const bucket={
  async upload(path,file,options){uploads++;assert.equal(options.upsert,false);
   if(uploadError==='denied')return {error:{statusCode:403,message:'denied'}};
   objects.set(path,wrongSize?file.size+1:file.size);
   return uploadError==='lost'?{error:{message:'network error timeout'}}: {error:null};
  },
  async list(folder,{search}){probes++;const size=objects.get(folder+'/'+search);return {data:size==null?[]:[{name:search,metadata:{size}}]};}
 };
 function from(){let changes,expected;
  const q={select(){return q},eq(k,v){if(k==='updated_at')expected=v;return q},is(){expected=null;return q},update(v){changes=v;return q},
   async maybeSingle(){
    if(!changes)return {data:{...row,image_paths:[...row.image_paths]}};
    updates++;
    if(concurrent&&updates===1){row={...row,image_paths:['concurrent.jpg'],updated_at:'other'};return {data:null};}
    if(expected!==row.updated_at)return {data:null};
    if(attachError==='denied'&&updates===1)return {error:{statusCode:403,message:'denied'}};
    row={...row,...changes};
    if(attachError==='lost'&&updates===1)return {error:{message:'timeout'}};
    return {data:{...row}};
   }};return q;
 }
 const ctx=vm.createContext({window:{},db:{from,storage:{from:()=>bucket}},user:{id:'owner'},$:()=>null,errText:e=>e?.message||String(e),crypto:{subtle:webcrypto.subtle,randomUUID},setTimeout:f=>f(),Uint8Array});
 vm.runInContext(code,ctx);
 vm.runInContext('pelakPrepareDraftImage=async file=>file',ctx);
 const file={name:'a.jpg',type:'image/jpeg',size:3,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
 return {run:(count=1)=>ctx.uploadFiles(Array.from({length:count},()=>file),'draft'),stats:()=>({uploads,updates,probes,paths:[...row.image_paths],objects:[...objects.keys()]})};
}
test('lost upload response is reconciled by exact object and size',async()=>{const f=fixture({uploadError:'lost'});await f.run();assert.equal(f.stats().uploads,1);assert.equal(f.stats().paths.length,1);assert.equal(f.stats().probes,1);});
test('lost database acknowledgement does not duplicate upload or link',async()=>{const f=fixture({attachError:'lost'});await f.run();await f.run();assert.equal(f.stats().uploads,1);assert.equal(f.stats().updates,1);assert.equal(f.stats().paths.length,1);});
test('retry after denied link reuses existing upload in same edit',async()=>{const f=fixture({attachError:'denied'});await assert.rejects(f.run());await f.run();assert.equal(f.stats().uploads,1);assert.equal(f.stats().paths.length,1);});
test('concurrent draft update is preserved',async()=>{const f=fixture({concurrent:true});await f.run();assert.equal(f.stats().paths[0],'concurrent.jpg');assert.equal(f.stats().paths.length,2);});
test('permission failure does not retry',async()=>{const f=fixture({uploadError:'denied'});await assert.rejects(f.run());assert.equal(f.stats().uploads,1);assert.equal(f.stats().paths.length,0);});
test('mismatched size cannot be accepted as recovered',async()=>{const f=fixture({uploadError:'lost',wrongSize:true});await assert.rejects(f.run());assert.equal(f.stats().paths.length,0);assert.equal(f.stats().uploads,3);});

test('eight photos accepted and retry does not upload again',async()=>{const f=fixture();assert.equal((await f.run(8)).length,8);assert.equal((await f.run(8)).length,8);assert.equal(f.stats().uploads,8);});
test('nine photos rejected before any upload',async()=>{const f=fixture();await assert.rejects(f.run(9),/۸ عکس/);assert.equal(f.stats().uploads,0);assert.equal(f.stats().paths.length,0);});
