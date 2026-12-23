const avatarFlags=new WeakMap();
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function validAvatar(path,id){return typeof path==='string'&&uuid.test(id)&&path.startsWith(id+'/')&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.jpg$/i.test(path);}
export function storefrontAvatarReady(db){const old=avatarFlags.get(db);if(old&&old.retryAt>Date.now())return old.promise;const current={retryAt:Infinity};current.promise=Promise.resolve().then(()=>db.rpc('pelak_storefront_avatar_ready_v1')).then(r=>!r.error&&r.data===true).catch(()=>false).then(ok=>{if(!ok)current.retryAt=Date.now()+15000;return ok;});avatarFlags.set(db,current);return current.promise;}
export async function enrichStorefrontAvatars(db,rows){if(!Array.isArray(rows)||!rows.length)return rows;const ids=[...new Set(rows.filter(r=>!Object.hasOwn(r,'avatar_path')&&uuid.test(String(r.id))).map(r=>r.id))].slice(0,100);if(!ids.length||!await storefrontAvatarReady(db))return rows;try{const {data,error}=await db.from('pelak_public_category_storefronts').select('id,avatar_path').in('id',ids);if(error||!Array.isArray(data))return rows;const found=new Map(data.filter(r=>ids.includes(r.id)&&validAvatar(r.avatar_path,r.id)).map(r=>[r.id,r.avatar_path]));return rows.map(r=>!Object.hasOwn(r,'avatar_path')&&found.has(r.id)?{...r,avatar_path:found.get(r.id)}:r);}catch{return rows;}}

// Admin preview checks actual JPEG framing and bounded declared dimensions before browser decode.
// This limits decompression risk and does not replace the browser's real decoder.
export function avatarJpegDimensions(bytes){
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('invalid JPEG');
 const sof=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
 for(let i=2;i<bytes.length-2;){
  if(bytes[i++]!==255)throw Error('invalid JPEG marker');
  while(i<bytes.length&&bytes[i]===255)i++;
  const marker=bytes[i++];if(marker===0xda||marker===0xd9||marker===0||marker===0xd8||i+1>=bytes.length)throw Error('invalid JPEG frame');
  const len=bytes[i]*256+bytes[i+1];if(len<2||i+len>bytes.length-2)throw Error('invalid JPEG segment');
  if(sof.has(marker)){
   if(len<11||len!==8+3*bytes[i+7])throw Error('invalid JPEG frame');
   const height=bytes[i+3]*256+bytes[i+4],width=bytes[i+5]*256+bytes[i+6];
   if(width<1||height<1||width>720||height>720)throw Error('invalid JPEG dimensions');
   return {width,height};
  }
  i+=len;
 }
 throw Error('invalid JPEG frame');
}
export async function inspectAvatarJpeg(url,fetcher=globalThis.fetch){const r=await fetcher(url,{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('photo unavailable');const len=Number(r.headers?.get?.('content-length'));if(Number.isFinite(len)&&len>1024*1024)throw Error('photo size');const blob=await r.blob();if(!blob.size||blob.size>1024*1024)throw Error('photo size');const bytes=new Uint8Array(await blob.arrayBuffer());avatarJpegDimensions(bytes);return new Blob([bytes],{type:'image/jpeg'});}
