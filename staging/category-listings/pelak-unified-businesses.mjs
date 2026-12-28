import {geoName,geographicMatch} from '../../pelak-geography-core.mjs';
import {normalizeTrade} from './pelak-trade-taxonomy.mjs';

// A virtual showroom is an existing, separately approved public entity. Never
// write a synthetic showroom trade key or combine ownership tables.
export const showroomTrade=Object.freeze({id:'pelak-showroom',label:'نمایشگاه خودرو',group:'vehicle'});
export function matchesShowroomTrade(query){return ['نمایشگاه خودرو','نمایشگاه','اتوگالری','گالری خودرو','فروش خودرو','ماشین','خودرو'].some(s=>normalizeTrade(s).includes(normalizeTrade(query)));}
export function publicShowrooms(rows){const seen=new Set();return(Array.isArray(rows)?rows:[]).filter(r=>typeof r?.verified==='boolean'&&typeof r.name==='string'&&r.name.trim()&&typeof r.slug==='string'&&/^[a-z0-9-]{4,100}$/.test(r.slug)&&!seen.has(r.slug)&&(seen.add(r.slug),true));}
export function filteredShowrooms(rows,{query='',trade='',city='',location}={}){
 if(trade&&trade!==showroomTrade.id)return [];
 const words=String(query??'').trim().split(/\s+/).map(normalizeTrade).filter(Boolean);
 const places=[location?.city,...(Array.isArray(location?.cities)?location.cities:[])].map(geoName).filter(Boolean);
 return publicShowrooms(rows).filter(r=>{
  const place=geoName(r.city),text=normalizeTrade([r.name,r.city,showroomTrade.label].join(' '));
  if(places.length&&!places.includes(place)||location?.province&&!places.length)return false;
  if(city&&!place.includes(geoName(city)))return false;
  return geographicMatch(r,location)!=='outside'&&words.every(w=>text.includes(w)||matchesShowroomTrade(w));
 });
}
export function storefrontCategoryFilter(query,trade){
 // All approved public businesses (including real estate and specialist stores).
 const kinds={ 'pelak-category-property':'property','pelak-category-motor':'motor','pelak-category-parts':'parts'};
 if(Object.hasOwn(kinds,trade)){const kind=kinds[trade];return kind==='property'?query.or('category.eq.property,and(category.eq.business,trade_key.eq.realestate)'):query.eq('category',kind);}
 query=query.in('category',['business','property','motor','parts']);
 return trade?query.eq('trade_key',trade):query;
}
