import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const source=await readFile(new URL('../functions/api/native-photo-upload.js',import.meta.url),'utf8');
const {handle}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
// All writes are in-memory; no production network calls. This models the desired
// client workflow, not the execution of the actual Android binary or database.
const id=n=>'20000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const auth=owner=>'Bearer e30.'+Buffer.from(JSON.stringify({role:'authenticated',sub:owner})).toString('base64url')+'.test';
const bytes=new Uint8Array(128*1024);bytes.set([255,216,255]);
let reports=[];
for(const users of [1,10,50,100,500]){
 const objects=new Map(), drafts=new Map(), attempts=new Map(), lostPatch=new Set();
 let before=0,after=0,patchLost=0,checks=0;
 const upstream=async(url,options)=>{
   const u=new URL(url);
   assert.equal(u.hostname,'wzhnkciopeqdbnbknwun.supabase.co');
   if(u.pathname.endsWith('/object/list/car-images')){
     const q=JSON.parse(options.body);
     assert.equal(options.headers.Authorization,auth(q.prefix));
     checks++;
     const found=objects.get(q.prefix+'/'+q.search);
     return Response.json(found?[{name:q.search,metadata:{size:found}}]:[]);
   }
   const key=u.pathname.split('/car-images/')[1],owner=key.split('/')[0];
   assert.equal(options.headers.Authorization,auth(owner));
   assert.equal(options.headers['x-upsert'],'false');
   if(objects.has(key))return Response.json({message:'already exists'},{status:409});
   const n=parseInt(key.split('-').at(-1),16);
   const count=(attempts.get(key)||0)+1;attempts.set(key,count);
   if(count===1&&n%7===0){before++;throw Error('offline before commit');}
   objects.set(key,options.body.byteLength);
   if(n%11===0){after++;throw Error('reply lost after commit');}
   return Response.json({ok:true});
 };
 await Promise.all(Array.from({length:users},(_,u)=>(async()=>{
   const owner=id(u+1),token=auth(owner),draft=id(u+1000);
   assert(!drafts.has(draft));drafts.set(draft,{owner,paths:[]});
   let queue=Array.from({length:8},(_,i)=>({photo:id(10000+8*u+i),path:null}));
   let saved=JSON.stringify(queue);
   async function attach(paths){
      const record=drafts.get(draft);assert.equal(record.owner,owner);
      assert(paths.every(p=>p.startsWith(owner+'/')&&objects.has(p)));
      record.paths=[...paths];
      const key=draft+':'+paths.length;
      if(!lostPatch.has(key)){lostPatch.add(key);patchLost++;throw Error('attachment response lost');}
   }
   for(let pass=0;pass<2;pass++){
     queue=JSON.parse(saved);
     for(const item of queue.filter(x=>!x.path)){
       const url='https://example.invalid/api/native-photo-upload?owner='+owner+'&photo='+item.photo;
       const response=await handle(new Request(url,{method:'POST',headers:{Authorization:token,'Content-Type':'image/jpeg'},body:bytes}),upstream);
       let confirmed=response.ok;
       if(!confirmed){
         const probe=await handle(new Request(url+'&size='+bytes.length,{headers:{Authorization:token}}),upstream);
         confirmed=probe.ok;
       }
       if(confirmed)item.path=owner+'/'+item.photo+'.jpg';
       saved=JSON.stringify(queue);
     }
     const paths=queue.flatMap(x=>x.path?[x.path]:[]);
     try{await attach(paths)}catch{assert.deepEqual(drafts.get(draft).paths,paths);}
   }
   assert.equal(queue.filter(x=>x.path).length,8);
   assert.deepEqual(drafts.get(draft).paths,queue.map(x=>x.path));
   assert.equal(new Set(drafts.get(draft).paths).size,8);
 })()));
 assert.equal(drafts.size,users);assert.equal(objects.size,users*8);
 const report={users,drafts:drafts.size,photos:objects.size,disconnectBeforeCommit:before,lostUploadReplies:after,lostAttachReplies:patchLost,recoveryProbes:checks,missing:0,duplicateObjects:0};
 console.log(JSON.stringify(report));reports.push(report);
}
await mkdir('capacity-results',{recursive:true});
await writeFile('capacity-results/draft-flow-offline.json',JSON.stringify({scope:'Synthetic offline workflow; simulated database and client, real relay handler only; no live infrastructure claim',reports},null,2));
