// Disabled until explicit approved deployment/config. No public object URLs.
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const maxBytes=w=>w===320?65536:98304;
const allowed=(q)=>q&&Object.keys(q).sort().join(',')==='id,kind,slot,width'&&['car','category'].includes(q.kind)&&UUID.test(q.id)&&Number.isInteger(q.slot)&&q.slot>=1&&q.slot<=8&&[320,400].includes(q.width);
const keyFor=(r,w)=>UUID.test(r?.source_id)&&UUID.test(r?.source_version)?'v1/'+r.source_id+'/'+r.source_version+'/'+w+'.webp':null;
const sourceOk=(r,w)=>r&&['car-images','pelak-category-photos'].includes(r.source_bucket)&&typeof r.source_path==='string'&&r.source_path.length<=512&&r.source_path.split('/').every(p=>!!p&&p!=='.'&&p!=='..')&&UUID.test(r.source_owner)&&Number.isSafeInteger(Number(r.source_bytes))&&Number(r.source_bytes)>0&&keyFor(r,w)===r.thumb_path;
const derivativeOk=(r,w)=>sourceOk(r,w)&&UUID.test(r.thumb_id)&&UUID.test(r.thumb_version)&&Number.isSafeInteger(Number(r.thumb_bytes))&&Number(r.thumb_bytes)>=20&&Number(r.thumb_bytes)<=maxBytes(w);
const sameSource=(a,b)=>a&&b&&['source_bucket','source_path','source_id','source_version','source_owner','source_bytes','thumb_path'].every(k=>String(a[k])===String(b[k]));
const sameThumb=(a,b)=>sameSource(a,b)&&['thumb_id','thumb_version','thumb_bytes'].every(k=>String(a[k])===String(b[k]));
const webp=(bytes)=>bytes instanceof Uint8Array&&bytes.length>=20&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'&&new DataView(bytes.buffer,bytes.byteOffset+4,4).getUint32(0,true)+8===bytes.length;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=status=>new Response(null,{status,headers});
const secureEqual=async(a,b)=>{
 if(typeof a!=='string'||typeof b!=='string'||!a||!b||a.length>256||b.length>256)return false;
 const enc=new TextEncoder(),[x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);
 let d=0;const xx=new Uint8Array(x),yy=new Uint8Array(y);for(let i=0;i<xx.length;i++)d|=xx[i]^yy[i];return d===0;
};
async function boundedBody(req,limit){
 const reader=req.body?.getReader();if(!reader)return null;let parts=[],n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();return null;}parts.push(value)}}finally{reader.releaseLock()}
 const out=new Uint8Array(n);let p=0;for(const b of parts){out.set(b,p);p+=b.length;}return out;
}
export async function readThumb(req,{enabled=false,token,resolve,reserveRead,download}){
 if(!enabled)return reply(503);if(req.method!=='POST'||!(await secureEqual(req.headers.get('x-pelak-card-read-token'),token)))return reply(404);
 try{
  const body=await boundedBody(req,512);if(!body)return reply(404);const q=JSON.parse(new TextDecoder().decode(body));if(!allowed(q))return reply(404);
  const a=await resolve(q);if(!sourceOk(a,q.width))return reply(404);
  if(!derivativeOk(a,q.width)||!(await reserveRead(q.width)))return reply(503);
  const bytes=await download('pelak-card-thumbs',a.thumb_path,maxBytes(q.width));
  if(!webp(bytes)||bytes.length!==Number(a.thumb_bytes)||bytes.length>maxBytes(q.width))return reply(503);
  // Recheck exact live listing attachment AND source/derivative version after the byte read.
  const b=await resolve(q);if(!sourceOk(b,q.width))return reply(404);
  if(!derivativeOk(b,q.width)||!sameThumb(a,b))return reply(503);
  return new Response(bytes,{headers:{...headers,'Content-Type':'image/webp','Cross-Origin-Resource-Policy':'cross-origin'}});
 }catch{return reply(503)}
}
export async function generateOne({enabled=false,candidates,resolve,claim,release,defer,download,encode,transform,upload,deadlineMs=15000,clock=()=>Date.now()}){
 if(!enabled)return {result:'disabled'};
 const until=clock()+Math.min(15000,deadlineMs);let a=null,q=null,token=null,claimed=false;
 try{
  const rows=await candidates(3);if(!Array.isArray(rows))return {result:'unavailable'};
  for(const candidate of rows.slice(0,3)){
   if(clock()>=until)return {result:'deadline'};q={kind:candidate.kind,id:candidate.listing_id,slot:candidate.slot,width:candidate.width};if(!allowed(q))continue;
   a=await resolve(q);if(!sourceOk(a,q.width)||Number(a.source_bytes)>5*1024*1024||derivativeOk(a,q.width))continue;
   token=crypto.randomUUID();
   if(!(await claim(q,a.thumb_path,token)))continue;
   claimed=true;break;
  }
  if(!claimed)return {result:'none'};
  const current=await resolve(q);if(!sameSource(a,current)||derivativeOk(current,q.width)){await release(a.thumb_path,token);claimed=false;return {result:'changed'};}
  let generated;
  if(typeof transform==='function'){generated=await transform(a,q.width,Math.max(1,until-clock()));}
  else{const bytes=await download(a.source_bucket,a.source_path,5*1024*1024);if(!(bytes instanceof Uint8Array)||bytes.length>5*1024*1024||bytes.length!==Number(a.source_bytes)||clock()>=until)throw Error('bounded source');generated=encode(bytes,q.width);}if(!webp(generated)||generated.length>maxBytes(q.width)||clock()>=until)throw Error('bounded derivative');
  // Cannot publish old raw/pre-correction or previous object version.
  const after=await resolve(q);if(!sameSource(a,after)||derivativeOk(after,q.width)){await release(a.thumb_path,token);claimed=false;return {result:'changed'};}
  // Storage API enforces immutable upsert:false. Token lease reserves bytes before transform.
  await upload('pelak-card-thumbs',a.thumb_path,generated,{upsert:false,contentType:'image/webp',cacheControl:'0'});
  const check=await resolve(q);if(!sameSource(a,check)||!derivativeOk(check,q.width)||Number(check.thumb_bytes)!==generated.length)throw Error('unverified upload');
  await release(a.thumb_path,token);claimed=false;return {result:'ready',bytes:generated.length};
 }catch{
  if(claimed)try{await defer(a.thumb_path,token)}catch{}
  return {result:'deferred'};
 }
}
export async function cleanupOld({enabled=false,listStale,remove}){
 if(!enabled)return 0;let removed=0;const entries=await listStale(null,3);
 for(const a of entries.slice(0,3)){
  if(!/^v1\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/(320|400)[.]webp$/.test(a.thumb_path)||!UUID.test(a.thumb_id)||!UUID.test(a.thumb_version))continue;
  const [b]=await listStale(a.thumb_path,1);if(!b||a.thumb_id!==b.thumb_id||a.thumb_version!==b.thumb_version||a.thumb_path!==b.thumb_path)continue;
  await remove('pelak-card-thumbs',[a.thumb_path]);removed++;
 }
 return removed;
}
