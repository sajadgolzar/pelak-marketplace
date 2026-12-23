// Public-card-only, memory-only signing reuse. Each card owns its entries;
// a session change or expiry clears them. Owner/admin media uses its own path.
const authVersions=new WeakMap();
function currentAuthVersion(db){
 if(!db?.auth?.onAuthStateChange)return null;
 let state=authVersions.get(db);
 if(!state){state={version:0};authVersions.set(db,state);try{db.auth.onAuthStateChange(event=>{if(['SIGNED_IN','SIGNED_OUT','USER_UPDATED','PASSWORD_RECOVERY'].includes(event))state.version++;});}catch{authVersions.delete(db);return null;}}
 return state.version;
}
export function categoryPhotoOptions({full=false,narrow=false,connection}={}){
 if(full)return undefined;
 // Keep mobile previews small; details use the original, not a cropped thumbnail.
 const small=narrow||connection?.saveData===true||['slow-2g','2g','3g'].includes(connection?.effectiveType);
 return {transform:{width:small?480:640,quality:68,resize:'contain'}};
}
export function createCategoryPhotoSigner(db,row,{category,store=false,now=Date.now}={}){
 const bucketName=store?'pelak-storefront-avatars':category==='auto'?'car-images':'pelak-category-photos';
 const issued=new Map();let authVersion=currentAuthVersion(db),revision=0;
 const published=Date.parse(row.published_at),expires=row.expires_at==null?Infinity:Date.parse(row.expires_at);
 const eligible=!store&&category!=='lost_documents'&&Number.isFinite(published)&&(!row.listing_status||row.listing_status==='published');
 const clear=()=>{revision++;issued.clear();};
 function valid(){const version=currentAuthVersion(db);if(version!==authVersion){clear();authVersion=version;}return eligible&&version!==null&&expires>now();}
 function sign(path,options){
  const key=path+'|'+(options?.transform?.width??'original'),cacheable=valid();
  const t=now();for(const [k,v] of issued)if(v.until<=t)issued.delete(k);
  if(cacheable&&issued.has(key)){
   const entry=issued.get(key);
   if(!entry.batch)return entry.task;
   if(entry.request)return entry.request;
   entry.request=entry.task.catch(()=>{
    if(!valid()||entry.generation!==authVersion||entry.revision!==revision)throw Error('session changed');
    if(issued.get(key)===entry)issued.delete(key);
    return sign(path,options);
   });
   return entry.request;
  }
  const generation=authVersion;
  const task=Promise.resolve().then(()=>db.storage.from(bucketName).createSignedUrl(path,store?120:600,options)).then(r=>{if(r?.error||!r?.data?.signedUrl)throw Error('photo unavailable');if(cacheable&&generation!==currentAuthVersion(db))throw Error('session changed');return r.data.signedUrl;});
  if(cacheable){while(issued.size>=16)issued.delete(issued.keys().next().value);issued.set(key,{task,until:Math.min(t+120000,expires)});task.catch(()=>{if(issued.get(key)?.task===task)issued.delete(key);});}
  return task;
 }
 // Sign the small set of public gallery paths together, without downloading
 // any neighbouring originals. A partial batch failure falls back per path.
 function primeOriginals(paths){
  if(!valid())return;
  const bucket=db.storage.from(bucketName);
  if(typeof bucket.createSignedUrls!=='function')return;
  const t=now(),generation=authVersion,rev=revision;
  const pending=[...new Set(paths)].slice(0,8).filter(path=>typeof path==='string'&&!path.includes('..')&&(category==='auto'||path.startsWith(row.id+'/'))&&(!issued.has(path+'|original')||issued.get(path+'|original').until<=t));
  if(!pending.length)return;
  const batch=Promise.resolve().then(()=>bucket.createSignedUrls(pending,600)).then(r=>{
   if(r?.error||!Array.isArray(r?.data)||generation!==currentAuthVersion(db))throw Error('photo unavailable');
   return new Map(r.data.filter(item=>item?.path&&item?.signedUrl&&!item?.error).map(item=>[item.path,item.signedUrl]));
  });
  for(const path of pending){
   const key=path+'|original',task=batch.then(data=>{const url=data.get(path);if(!url)throw Error('photo unavailable');return url;});
   while(issued.size>=16)issued.delete(issued.keys().next().value);
   issued.set(key,{task,batch:true,generation,revision:rev,until:Math.min(t+120000,expires)});
   task.catch(()=>{if(issued.get(key)?.task===task)issued.delete(key);});
  }
 }
 function invalidate(path,options,task){const key=path+'|'+(options?.transform?.width??'original');if(issued.get(key)?.task===task||issued.get(key)?.request===task)issued.delete(key);}
 return {sign,primeOriginals,invalidate,clear,scope:()=>valid()?authVersion:null};
}

