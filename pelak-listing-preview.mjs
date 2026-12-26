const origin = "https://wzhnkciopeqdbnbknwun.supabase.co";
const publicKey = "sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d";
const buckets = new Set(["car-images","pelak-category-photos"]);

const firstPath = paths => {
  const path = Array.isArray(paths) ? paths[0] : null;
  return typeof path === "string" && path && !path.split("/").some(
    part => !part.trim() || part === "." || part === "..") ? path : null;
};

export function listingShareCover(id, paths) {
  return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id ?? "") && firstPath(paths)
    ? "https://pelakauto.ir/ads/" + id.toLowerCase() + "/cover" : null;
}

export async function publicListingPreview(paths, fetcher, {thumbnail=false,thumbnailWidth=640,originalExpiresIn=86400,bucket="car-images"}={}) {
  const path = firstPath(paths);
  const width=[320,400,480,640].includes(thumbnailWidth)?thumbnailWidth:640;
  if (!path || !buckets.has(bucket)) return null;
  const imageRoute = "/object/sign/"+bucket+"/";
  const renderedRoute = "/render/image/sign/"+bucket+"/";
  try {
    const object = path.split("/").map(encodeURIComponent).join("/");
    const response = await fetcher(origin + "/storage/v1" + imageRoute + object, {
      method: "POST",
      headers: {apikey: publicKey, "Content-Type": "application/json"},
      body: JSON.stringify(thumbnail
        ? {expiresIn: 120, transform: [320,400].includes(width)?{width,height:width,quality:68,resize:"contain"}:{width,quality:width===480?58:68,resize:"contain"}}
        : {expiresIn: originalExpiresIn}),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const {signedURL} = await response.json();
    if (typeof signedURL !== "string") return null;
    if (!thumbnail) {
      const prefix = imageRoute + object;
      if (!signedURL.startsWith(prefix + "?")) return null;
      const result = new URL(origin + "/storage/v1" + signedURL);
      return result.origin === origin && result.pathname === "/storage/v1" + prefix &&
        result.searchParams.get("token") ? result.href : null;
    }
    const prefix = renderedRoute + object;
    if (!signedURL.startsWith(prefix + "?")) return null;
    const result = new URL(origin + "/storage/v1" + signedURL);
    if (result.origin === origin && result.pathname === "/storage/v1" + prefix &&
        result.searchParams.get("token")) return result.href;
  } catch { /* The listing remains available without its photo. */ }
  return null;
}

// Optional same-origin fallback for a verified public listing photo. It never accepts a caller URL
// or storage path. The endpoint must revalidate the listing and sign its selected attachment first.
export async function relayPublicListingPhoto(signedURL,fetcher,{acceptWebp=false,maxBytes=6*1024*1024}={}){
 const reject=reason=>new Response(null,{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Pelak-Photo-Result':reason}});
 try{
  const url=new URL(signedURL);
  if(url.origin!==origin||!/^\/storage\/v1\/(?:render\/image\/sign|object\/sign)\/(?:car-images|pelak-category-photos)\//.test(url.pathname)||!url.searchParams.get('token'))return reject('invalid-source');
  const response=await fetcher(url.href,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(6000),...(acceptWebp?{headers:{Accept:'image/webp,image/jpeg,image/png;q=0.8'}}:{})});
  const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),limit=Math.min(6*1024*1024,maxBytes);
  if(!response.ok)return reject(response.status>=300&&response.status<400?'upstream-redirect':response.status>=500?'upstream-5xx':'upstream-4xx');
  if(!['image/jpeg','image/webp','image/png','image/avif'].includes(type))return reject('invalid-media');
  if(Number(response.headers.get('content-length'))>limit)return reject('too-large');
  if(!response.body)return reject('empty');
  const reader=response.body.getReader(),parts=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();return reject('too-large');}parts.push(value);}}finally{reader.releaseLock();}
  if(total===0)return reject('empty');
  const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
  return new Response(bytes,{headers:{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'cross-origin'}});
 }catch(e){return reject(e?.name==='TimeoutError'||e?.name==='AbortError'?'upstream-timeout':'fetch-error');}
}


// Bounded, per-worker memory only. Callers must revalidate exact current publication
// and attachment on EVERY request before consulting this cache. It never contains URLs,
// tokens, private drafts, original images, or persisted public-cache headers.
export function createRevalidatedPreviewCache({maxBytes=4*1024*1024,maxEntries=32,ttl=90000,maxEntryBytes=256*1024}={}){
 const entries=new Map(),pending=new Map();let total=0;
 const remove=key=>{const e=entries.get(key);if(e){entries.delete(key);total-=e.bytes.byteLength;}};
 const response=(e,cacheState)=>new Response(e.bytes.slice(),{headers:{'Content-Type':e.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'cross-origin','X-Pelak-Preview-Cache':cacheState}});
 return Object.freeze({
  async getOrLoad(key,{now=Date.now(),expires=Infinity}={},load){
   for(const [k,e] of entries)if(e.until<=now)remove(k);
   const hit=entries.get(key);if(hit&&hit.until<=expires){entries.delete(key);entries.set(key,hit);return response(hit,'HIT');}if(hit)remove(key);
   // Only join after EACH caller has independently checked current publication/path.
   // Keep in-flight keys bounded, and do not coalesce different expiry boundaries.
   const pendingKey=JSON.stringify([key,String(expires)]),known=pending.get(pendingKey);
   async function loadEntry(){
    const loaded=await load();if(!loaded?.ok)return {failure:loaded?{status:loaded.status,headers:[...loaded.headers]}:null};
    const type=(loaded.headers.get('Content-Type')||'').split(';')[0].toLowerCase();
    if(!['image/jpeg','image/webp','image/png','image/avif'].includes(type))return {failure:{status:503,headers:[['Cache-Control','no-store'],['X-Content-Type-Options','nosniff']]}};
    const bytes=new Uint8Array(await loaded.arrayBuffer()),entry={bytes,type,until:Math.min(now+ttl,expires)};
    if(bytes.byteLength&&bytes.byteLength<=maxEntryBytes&&entry.until>now){remove(key);while(entries.size&&(entries.size>=maxEntries||total+bytes.byteLength>maxBytes))remove(entries.keys().next().value);if(bytes.byteLength<=maxBytes){entries.set(key,entry);total+=bytes.byteLength;}}
    return {entry};
   }
   const task=known||loadEntry();
   if(!known&&pending.size<maxEntries){pending.set(pendingKey,task);const cleanup=()=>{if(pending.get(pendingKey)===task)pending.delete(pendingKey);};task.then(cleanup,cleanup);}
   const result=await task;
   return result.entry?response(result.entry,known?'COALESCED':'MISS'):new Response(null,result.failure||{status:503,headers:{'Cache-Control':'no-store'}});
  }
 });
}
export const publicCardPreviewCache=createRevalidatedPreviewCache();
// Coarse timing of already authorized public previews only. No path, token,
// failure existence details, or private information are emitted. A cache hit
// has no signing/transform timings, since no upstream media was requested.
const previewClock=()=>performance.now();
function publishPreviewTiming(response,measurements){
 if(!response?.ok)return response;
 const headers=new Headers(response.headers);
 const timing=measurements.filter(([,v])=>Number.isFinite(v)&&v>=0).map(([name,v])=>name+';dur='+Math.round(v)).join(', ');
 if(timing)headers.set('Server-Timing',timing);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
export async function strictPublicCardPreview({path,bucket,width,expires,version,acceptWebp=false,cache=publicCardPreviewCache,fetcher,now=Date.now(),publicationMs}){
 const fail=()=>new Response(null,{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Pelak-Photo-Result':'preview-unavailable'}});
 if(!firstPath([path])||!buckets.has(bucket)||![320,400,480,640].includes(width)||!(expires>now))return fail();
 const key=JSON.stringify([bucket,path,width,version??'',acceptWebp]);
 let signMs,mediaMs;const start=previewClock();
 const response=await cache.getOrLoad(key,{now,expires},async()=>{
  const signStart=previewClock();const signed=await publicListingPreview([path],fetcher,{bucket,thumbnail:true,thumbnailWidth:width});signMs=previewClock()-signStart;
  if(!signed)return fail();const mediaStart=previewClock();const result=await relayPublicListingPhoto(signed,fetcher,{acceptWebp,maxBytes:512*1024});mediaMs=previewClock()-mediaStart;return result;
 });
 return publishPreviewTiming(response,[['publication',publicationMs],['sign',signMs],['media',mediaMs],['preview',previewClock()-start]]);
}
