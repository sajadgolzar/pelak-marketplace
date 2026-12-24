import {tradeById,normalizeTrade} from './pelak-trade-taxonomy.mjs';
export const marketSubgroups=Object.freeze({
 all:'همه آگهی‌های این دسته',
 services:'ارائه و درخواست خدمات',
 goods:'فروش کالا و محصولات',
 business:'معرفی کسب‌وکارها و فروشگاه‌های مجازی',
 parts:'لوازم یدکی خودرو'
});
export const isMarketCategory=k=>['services','business','parts'].includes(k);
const goodsKeys=new Set(['bakery','localfood','butcher','fruit','homefood','homecraft']);
function details(row){try{return typeof row.details==='string'?JSON.parse(row.details):row.details??{};}catch{return {};}}
export function marketGroupForRow(row){
 if(row.category!=='services')return row.category;
 const key=details(row)['رستهٔ شغلی'],trade=tradeById[key];
 return trade&&(['retail','crafts'].includes(trade.group)||goodsKeys.has(key))?'goods':'services';
}
export function marketGroupFromRoute(category,params){
 const section=params?.get?.('section');
 if(Object.hasOwn(marketSubgroups,section))return section;
 if(category==='parts')return 'parts';
 if(params?.get?.('store')||params?.get?.('stores')==='1'||params?.get?.('mode')==='stores')return 'business';
 return category==='business'?'business':'all';
}
export function matchesPartsCompatibility(row,brand='',model=''){
 const match=normalizeTrade(details(row)['سازگار با چه خودرویی؟']);
 return [brand,model].every(v=>!normalizeTrade(v)||match.includes(normalizeTrade(v)));
}
