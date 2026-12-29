import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalDraftRecovery} from '../pelak-local-draft-recovery.mjs';
function fakeDB({rejectBlobs=true}={}){
 const data=new Map(),writes=[];
 const hasMedia=v=>v instanceof Blob||Array.isArray(v)&&v.some(hasMedia)||!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Object.values(v).some(hasMedia);
 const db={transaction(){const tx={error:null,objectStore(){return {
 get(key){const r={result:data.get(key)};queueMicrotask(()=>tx.oncomplete());return r;},
 put(record,key){const r={result:key,error:null};writes.push(record);queueMicrotask(()=>{if(rejectBlobs&&hasMedia(record.data)){tx.error={name:'UnknownError'};r.error=tx.error;tx.onerror();return;}data.set(key,structuredClone(record));tx.oncomplete();});return r;},
 delete(key){const r={result:undefined};queueMicrotask(()=>{data.delete(key);tx.oncomplete();});return r;}
 };}};return tx;},close(){},objectStoreNames:{contains:()=>true}};
 const indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
 return {indexedDB,data,writes};
}
test('WebKit-style Blob commit rejection falls back to exact local bytes, nested File metadata and account isolation',async()=>{
 const f=fakeDB(),a=createLocalDraftRecovery({owner:'a',kind:'vehicle',indexedDB:f.indexedDB}),b=createLocalDraftRecovery({owner:'b',kind:'vehicle',indexedDB:f.indexedDB});
 const file=new File([new Uint8Array([255,216,255,217])],'sample.jpg',{type:'image/jpeg',lastModified:12345}),blob=new Blob([new Uint8Array([1,2,3])],{type:'image/jpeg'});
 await a.save({title:'نمونه',photos:[file],jobs:[{jpeg:blob,missing:undefined}]});assert.equal(f.writes.length,2);assert.equal(f.writes[1].format,'bytes-v1');
 const recovered=await a.load();assert.equal(recovered.title,'نمونه');assert.ok(recovered.photos[0] instanceof File);assert.equal(recovered.photos[0].name,file.name);assert.equal(recovered.photos[0].lastModified,12345);assert.equal(recovered.photos[0].type,file.type);assert.deepEqual([...new Uint8Array(await recovered.photos[0].arrayBuffer())],[255,216,255,217]);assert.ok(recovered.jobs[0].jpeg instanceof Blob);assert.deepEqual([...new Uint8Array(await recovered.jobs[0].jpeg.arrayBuffer())],[1,2,3]);assert.equal(await b.load(),null);
 await a.clear();assert.equal(await a.load(),null);
});
test('existing raw records and working raw File saves remain unchanged',async()=>{
 const f=fakeDB({rejectBlobs:false}),a=createLocalDraftRecovery({owner:'a',kind:'vehicle',indexedDB:f.indexedDB});f.data.set(JSON.stringify(['a','vehicle']),{owner:'a',kind:'vehicle',data:{title:'قبلی'}});
 assert.deepEqual(await a.load(),{title:'قبلی'});await a.save({photos:[new File(['hello'],'a.jpg',{type:'image/jpeg'})]});assert.equal(f.writes.length,1);assert.equal(f.writes[0].format,undefined);assert.equal((await a.load()).photos[0].size,5);
});
