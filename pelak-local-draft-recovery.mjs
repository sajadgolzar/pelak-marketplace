// Device-local recovery only; callers must verify account identity before loading.
// This stores no session/token/contact credentials and never transmits data.
// Some WebKit versions reject Blob/File objects during the IndexedDB commit.
// Preserve the exact bytes and file metadata in the same private record only
// when that structured write fails; old records remain readable.
function containsMedia(v){if(v instanceof Blob)return true;if(Array.isArray(v))return v.some(containsMedia);if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)return Object.values(v).some(containsMedia);return false;}
// File objects are immutable; keep their original metadata if a structured
// clone implementation demotes them to a plain Blob.
function preserveFileMetadata(original,copy,seen=new WeakSet()){
 if(typeof File!=='undefined'&&original instanceof File&&!(copy instanceof File))return original;
 if(original&&typeof original==='object'){if(seen.has(original))return copy;seen.add(original);}
 if(Array.isArray(original)&&Array.isArray(copy)){for(let i=0;i<original.length;i++)copy[i]=preserveFileMetadata(original[i],copy[i],seen);}
 else if(original&&copy&&typeof original==='object'&&Object.getPrototypeOf(original)===Object.prototype){for(const k of Object.keys(original))Object.defineProperty(copy,k,{value:preserveFileMetadata(original[k],copy[k],seen),writable:true,enumerable:true,configurable:true});}
 return copy;
}
async function encodeRecovery(v){
 if(v instanceof Blob){const file=typeof File!=='undefined'&&v instanceof File;return {t:file?'file':'blob',bytes:await v.arrayBuffer(),mime:v.type,...(file?{name:v.name,lastModified:v.lastModified}:{})};}
 if(Array.isArray(v)){const a=[];for(const x of v)a.push(await encodeRecovery(x));return {t:'array',a};}
 if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype){const a=[];for(const [k,x] of Object.entries(v))a.push([k,await encodeRecovery(x)]);return {t:'object',a};}
 return {t:'value',v};
}
function decodeRecovery(n){
 if(!n||typeof n!=='object')throw Error('ذخیرهٔ محلی معتبر نیست.');
 if(n.t==='array')return n.a.map(decodeRecovery);
 if(n.t==='object')return Object.fromEntries(n.a.map(([k,v])=>[k,decodeRecovery(v)]));
 if(n.t==='file')return new File([n.bytes],n.name,{type:n.mime,lastModified:n.lastModified});
 if(n.t==='blob')return new Blob([n.bytes],{type:n.mime});
 if(n.t==='value')return n.v;
 throw Error('ذخیرهٔ محلی معتبر نیست.');
}
export function createLocalDraftRecovery({owner,kind,indexedDB=globalThis.indexedDB}={}){
 if(typeof owner!=='string'||!owner||typeof kind!=='string'||!kind||owner.length>128||kind.length>100)throw Error('شناسهٔ ذخیرهٔ محلی معتبر نیست.');
 const key=JSON.stringify([owner,kind]);let tail=Promise.resolve();
 const fail=code=>Object.assign(new Error('ذخیرهٔ محلی روی این مرورگر در دسترس نیست. تا پایان ارسال این صفحه را نبند.'),{storageCode:code});
 let dbp;function db(){if(!indexedDB)throw fail();if(!dbp)dbp=new Promise((resolve,reject)=>{let r;try{r=indexedDB.open('pelak-private-draft-recovery-v1',1);}catch{reject(fail());return;}r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('drafts'))r.result.createObjectStore('drafts');};r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result);};r.onerror=r.onblocked=()=>reject(fail());});return dbp;}
 function transaction(mode,op){return Promise.resolve().then(db).then(d=>new Promise((resolve,reject)=>{let tx,r;try{tx=d.transaction('drafts',mode);r=op(tx.objectStore('drafts'));}catch(e){reject(fail(e?.name));return;}tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(fail(tx.error?.name||r?.error?.name));}));}
 function run(fn){const p=tail.catch(()=>{}).then(fn);tail=p;return p;}
 // Move only within the same owner namespace, and never overwrite another draft.
 // Source removal and target creation share one IndexedDB transaction. Encoding
 // before opening the transaction also supports WebKit's Blob commit limitations.
 async function move(targetKind,data,guard=()=>true){
  if(typeof targetKind!=='string'||!targetKind||targetKind===kind||targetKind.length>100)throw Error('مقصد پیش‌نویس معتبر نیست.');
  const target=JSON.stringify([owner,targetKind]);const encoded=await encodeRecovery(preserveFileMetadata(data,structuredClone(data)));
  return run(async()=>{if(!guard())throw Error('حساب کاربری تغییر کرد.');const d=await db();if(!guard())throw Error('حساب کاربری تغییر کرد.');return new Promise((resolve,reject)=>{
   let tx,reason;try{tx=d.transaction('drafts','readwrite');const store=tx.objectStore('drafts'),read=store.get(target);
    read.onsuccess=()=>{try{if(!guard())throw Error('حساب کاربری تغییر کرد.');if(read.result)throw Error('در این دسته پیش‌نویس دیگری داری؛ آن را ابتدا تکمیل کن. پیش‌نویس فعلی محفوظ است.');store.add({owner,kind:targetKind,format:'bytes-v1',data:encoded,updated:Date.now()},target);store.delete(key);}catch(e){reason=e;tx.abort();}};
   }catch(e){reject(e);return;}tx.oncomplete=()=>resolve(true);tx.onabort=tx.onerror=()=>reject(reason||fail(tx.error?.name));
  });});
 }
 return Object.freeze({
  load:()=>run(async()=>{const v=await transaction('readonly',s=>s.get(key));return v?.owner===owner&&v?.kind===kind?(v.format==='bytes-v1'?decodeRecovery(v.data):v.data):null;}),
  save:data=>{const snapshot=preserveFileMetadata(data,structuredClone(data));return run(async()=>{try{return await transaction('readwrite',s=>s.put({owner,kind,data:snapshot,updated:Date.now()},key));}
   catch(e){if(!['UnknownError','DataCloneError'].includes(e?.storageCode)||!containsMedia(snapshot))throw e;const encoded=await encodeRecovery(snapshot);return transaction('readwrite',s=>s.put({owner,kind,format:'bytes-v1',data:encoded,updated:Date.now()},key));}});},
  move,
  clear:()=>run(()=>transaction('readwrite',s=>s.delete(key)))
 });
}
