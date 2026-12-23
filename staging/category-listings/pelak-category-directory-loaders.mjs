import {geographicMatch} from '../../pelak-geography-core.mjs';
import {storefrontAPI} from './pelak-storefronts.mjs';
// Keep the existing verified car directory, use approved public snapshots for motor/parts.
export function categoryDirectoryLoaders(db){
 const stores=storefrontAPI(db),shop=k=>async(location)=> (await stores.directory(k,location)).filter(r=>geographicMatch(r,location)!=='outside').map(r=>({category:k,approved:true,id:r.id,name:r.name,city:r.city}));
 return {
  auto:async()=>{
   const r=await db.rpc('pelak_public_showroom_directory');
   if(r.error)throw new Error('Public showroom directory unavailable.');
   return (Array.isArray(r.data)?r.data:[]).filter(x=>x?.verified===true&&typeof x.slug==='string'&&/^showroom-[a-z0-9-]{4,90}$/.test(x.slug))
    .map(x=>({category:'auto',approved:true,id:x.slug,name:x.name,city:x.city}));
  },
  motor:shop('motor'),parts:shop('parts'),business:shop('business'),property:shop('property')
 };
}
