/* Public preview avatars. No caller-supplied media URLs; only a verified exact profile may select an object. */
import {validAvatar} from './staging/category-listings/pelak-storefront-avatar.mjs';
const API='https://wzhnkciopeqdbnbknwun.supabase.co';
const SITE='https://pelakauto.ir';
const KEY='sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d';
const UUID='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const showroomAvatarPattern=new RegExp('^('+UUID+')/avatar-(?:[0-9]{13}-[a-z0-9]{4,12}|'+UUID+')\\.jpg$');
const defaultFetch=(...args)=>globalThis.fetch(...args);
const reply=(status)=>new Response(null,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim().slice(0,120):'';
export const validShowroomSlug=slug=>typeof slug==='string'&&/^[a-z0-9-]{4,100}$/i.test(slug);
export function validShowroomAvatar(path,slug){
 const match=typeof path==='string'&&showroomAvatarPattern.exec(path);
 return !!match&&slug==='showroom-'+match[1].replace(/-/g,'');
}
export function storefrontPreviewImage(row){return validAvatar(row?.avatar_path,row?.id)?SITE+'/market/shop/'+row.id.toLowerCase()+'/avatar':null;}
export function showroomPreviewImage(row){return row?.verified===true&&validShowroomAvatar(row.avatar_path,row.slug)?SITE+'/market/showroom/'+encodeURIComponent(row.slug)+'/avatar':null;}
export async function publicShowroomPreview(slug,fetcher=defaultFetch){
 if(!validShowroomSlug(slug))return null;
 const response=await fetcher(API+'/rest/v1/rpc/pelak_free_showroom_public',{method:'POST',headers:{apikey:KEY,Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({p_slug:slug}),redirect:'manual',signal:AbortSignal.timeout(3500)});
 if(!response.ok)throw Error('Showroom source unavailable');
 const row=await response.json();
 if(!row||row.slug!==slug||row.verified!==true||!clean(row.name)||!clean(row.city))return null;
 // Never return phone, address, owner fields, inventory or arbitrary logo URLs.
 return {slug:row.slug,name:clean(row.name),city:clean(row.city),verified:true,avatar_path:validShowroomAvatar(row.avatar_path,slug)?row.avatar_path:null};
}
async function relayJpeg(url,fetcher,maxBytes){
 const res=await fetcher(url,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(6000),headers:{Accept:'image/jpeg'}});
 if(!res.ok||(res.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()!=='image/jpeg'||Number(res.headers.get('Content-Length'))>maxBytes||!res.body)return reply(503);
 const reader=res.body.getReader(),parts=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();return reply(503);}parts.push(value);}}
 finally{reader.releaseLock();}
 if(total<4)return reply(503);
 const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return reply(503);
 return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Content-Length':String(total),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'cross-origin'}});
}
export async function relayStorefrontAvatar(row,fetcher=defaultFetch){
 if(!validAvatar(row?.avatar_path,row?.id))return reply(404);
 const object=row.avatar_path.split('/').map(encodeURIComponent).join('/'),route='/object/sign/pelak-storefront-avatars/'+object;
 try{
  const res=await fetcher(API+'/storage/v1'+route,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:120}),redirect:'manual',signal:AbortSignal.timeout(2500)});
  if(!res.ok)return reply(503);
  const {signedURL}=await res.json();
  if(typeof signedURL!=='string'||!signedURL.startsWith(route+'?'))return reply(503);
  const url=new URL(API+'/storage/v1'+signedURL);
  if(url.origin!==API||url.pathname!=='/storage/v1'+route||!url.searchParams.get('token'))return reply(503);
  return await relayJpeg(url.href,fetcher,1024*1024);
 }catch{return reply(503);}
}
export async function showroomShareAvatar(slug,fetcher=defaultFetch){
 if(!validShowroomSlug(slug))return reply(404);
 try{
  const row=await publicShowroomPreview(slug,fetcher);if(!row?.avatar_path)return reply(404);
  const object=row.avatar_path.split('/').map(encodeURIComponent).join('/');
  return await relayJpeg(API+'/storage/v1/object/public/pelak-showrooms/'+object,fetcher,5*1024*1024);
 }catch{return reply(503);}
}
