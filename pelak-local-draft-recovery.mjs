// Device-local recovery only; callers must verify account identity before loading.
// This stores no session/token/contact credentials and never transmits data.
export function createLocalDraftRecovery({owner,kind,indexedDB=globalThis.indexedDB}={}){
 if(typeof owner!=='string'||!owner||typeof kind!=='string'||!kind||owner.length>128||kind.length>100)throw Error('شناسهٔ ذخیرهٔ محلی معتبر نیست.');
 const key=JSON.stringify([owner,kind]);let tail=Promise.resolve();
 const fail=()=>new Error('ذخیرهٔ محلی روی این مرورگر در دسترس نیست. تا پایان ارسال این صفحه را نبند.');
 let dbp;function db(){if(!indexedDB)throw fail();if(!dbp)dbp=new Promise((resolve,reject)=>{let r;try{r=indexedDB.open('pelak-private-draft-recovery-v1',1);}catch{reject(fail());return;}r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('drafts'))r.result.createObjectStore('drafts');};r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result);};r.onerror=r.onblocked=()=>reject(fail());});return dbp;}
 function transaction(mode,op){return Promise.resolve().then(db).then(d=>new Promise((resolve,reject)=>{let tx,r;try{tx=d.transaction('drafts',mode);r=op(tx.objectStore('drafts'));}catch{reject(fail());return;}tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(fail());}));}
 function run(fn){const p=tail.catch(()=>{}).then(fn);tail=p;return p;}
 return Object.freeze({
  load:()=>run(async()=>{const v=await transaction('readonly',s=>s.get(key));return v?.owner===owner&&v?.kind===kind?v.data:null;}),
  save:data=>{const snapshot=structuredClone(data);return run(()=>transaction('readwrite',s=>s.put({owner,kind,data:snapshot,updated:Date.now()},key)));},
  clear:()=>run(()=>transaction('readwrite',s=>s.delete(key)))
 });
}
