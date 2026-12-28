import {storefrontTradeLabel,storefrontIcon,storefrontCountLabel} from './pelak-storefront-profile.mjs';
import {mountPublishedPoint} from '../../pelak-public-point.mjs';
import {marketGroupForRow} from './pelak-market-groups.mjs';
import '../../pelak-public-card-core.js';
const PublicCard=globalThis.PelakPublicCard;
import {showCategoryReport} from './pelak-category-reports.mjs';
import {tradeById} from './pelak-trade-taxonomy.mjs';
const coverSources=new WeakMap();
const paths={auto:'/ads/',car_wanted:'/wanted-cars/',motor:'/motorcycles/',parts:'/parts/',services:'/services/',business:'/businesses/',newspaper:'/newspaper/',other:'/all/',jobs:'/newspaper/',lost_items:'/newspaper/',lost_documents:'/newspaper/',roommates:'/newspaper/',property:'/property/'};
const names={auto:'خودرو',car_wanted:'درخواست خرید خودرو',motor:'موتورسیکلت',parts:'لوازم یدکی',services:'خدمات',business:'کسب‌وکار',newspaper:'آگهی روزنامه‌ای',other:'سایر',jobs:'فرصت شغلی',lost_items:'وسیلهٔ گمشده یا پیداشده',lost_documents:'مدرک گمشده یا پیداشده',roommates:'هم‌خانه',property:'املاک',stay:'اقامت'};
const car='M3 16v-4l2-5h14l2 5v4M3 12h18M5 16v3m14-3v3';
const icons={auto:car,car_wanted:car,motor:'M7 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0m15 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0M4 16l6-7h4l5 7',parts:'M14 6 18 2a6 6 0 0 1-7 9l-7 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 8-8l-4 4z',services:'M14 6 18 2a6 6 0 0 1-7 9l-7 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 8-8l-4 4z',business:'M4 10l2-5h12l2 5v3h-2v7H6v-7H4Zm2 3h12m-8 7v-4h4v4',newspaper:'M5 3h14v18H5zM8 7h8v4H8zM8 15h8m-8 3h5',jobs:'M3 7h18v13H3zM8 7V4h8v3M3 12h18',lost_items:'M4 7h16v13H4zM8 7V3h8v4M9 12h6',lost_documents:'M5 3h11l3 3v15H5zM8 10h8m-8 4h8m-8 3h5',roommates:'M3 11l9-8 9 8v10H3zM9 21v-7h6v7',property:'M3 11l9-8 9 8v10H3zM9 21v-7h6v7',stay:'M3 6v14m18-7v7M3 16h18v-3a2 2 0 0 0-2-2h-7v5M3 16v-5h6v5'};
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
function symbol(category){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',icons[category]||icons.newspaper);svg.append(p);return svg;}
export function publicAdURL(row,{store=false}={}){
 const category=store?(row.category==='motor'?'motor':row.category==='parts'?'parts':row.category==='property'?'property':'business'):row.category;
 if(!paths[category]||!idPattern.test(String(row.id)))return null;
 if(category==='auto')return '/ads/'+String(row.id).toLowerCase()+'/';
 if(category==='other')return '/all/?focus=ad:'+String(row.id).toLowerCase();
 const params=new URLSearchParams(store?{store:row.id}:{ad:row.id});
 if(['jobs','lost_items','lost_documents','roommates'].includes(category))params.set('section',category);
 return paths[category]+'?'+params;
}
function amount(row){
 if(row.category==='auto'){if(row.price_negotiable)return 'قیمت توافقی';if(row.price==null||!Number.isFinite(Number(row.price)))return null;return (row.currency==='IRR'?Number(row.price)/10:Number(row.price)).toLocaleString('fa-IR')+' '+(row.currency==='IRR'?'تومان':row.currency||'');}
 if(row.amount_toman==null||!Number.isFinite(Number(row.amount_toman)))return null;
 return (row.intent==='wanted'?'بودجه: ':'')+Number(row.amount_toman).toLocaleString('fa-IR')+' تومان';
}
export function categoryDetailFacts(row){
 let facts={};try{facts=JSON.parse(row.details)||{}}catch{}
 if(!facts||typeof facts!=='object'||Array.isArray(facts))return [];
 return Object.entries(facts).filter(([,v])=>typeof v==='string'&&v.trim()).map(([key,val])=>{
  if(/رسته[\sٔ‌]*[یي]?[\s‌]*شغلی|^trade_key$/u.test(key)){
   return ['رستهٔ شغلی',tradeById[val]?.label||(/[\u0600-\u06ff]/u.test(val)?val:'رسته مشخص نشده')];
  }
  return [key,val];
 });
}
const previewKeys=Object.freeze({
 services:['رستهٔ شغلی','محدودهٔ خدمت'],
 car_wanted:['برند و مدل موردنظر','حدود سال ساخت'],
 motor:['مدل','مدل موردنظر','سال ساخت','حدود سال ساخت','کارکرد (کیلومتر)'],
 parts:['نام قطعه','سازگار با چه خودرویی؟','وضعیت قطعه','وضعیت موردنظر'],
 property:['نوع معامله','نوع درخواست خرید یا اجاره','نوع ملک','محله','متراژ (متر مربع)','متراژ موردنظر','تعداد اتاق','مبلغ رهن یا ودیعه (تومان)','اجاره ماهانه (تومان)','حداکثر ودیعه (تومان)','حداکثر اجاره ماهانه (تومان)'],
 jobs:['رستهٔ شغلی','نوع همکاری','شیوهٔ کار'],
 lost_items:['وضعیت','نوع وسیله','محدودهٔ تقریبی'],
 lost_documents:['نوع مدرک','محدودهٔ تقریبی'],
 roommates:['نوع درخواست','محلهٔ تقریبی','سهم ماهانه (تومان)'],
 stay:['نوع اقامتگاه','ظرفیت','تعداد اتاق','قیمت هر شب']
});
export function categoryPreviewFacts(row,category=row.category){
 const facts=new Map(categoryDetailFacts(row));return (previewKeys[category]??[]).flatMap(key=>facts.has(key)?[[key,facts.get(key)]]:[]);
}
export function createCategoryCard(row,{db,category=row.category,store=false,onOpen,share=true,full=false,prime=false,sourceCard=null,detailMenu=null}={}){
 const goods=category==='services'&&!store&&marketGroupForRow(row)==='goods',categoryName=goods?'کالا و محصولات':names[category],wantedName=category==='services'?(goods?'درخواست خرید کالا':'درخواست خدمات'):'درخواست خرید';
 if(!document.getElementById('pelak-category-card-style')){
 const style=el('style');style.id='pelak-category-card-style';style.textContent=`
.pelak-category-card{direction:rtl;min-width:0;display:flex;flex-direction:column;background:#fff;border:1px solid #dfe6ee;border-radius:17px;overflow:hidden;padding:0!important;color:#10233f;font:inherit;box-shadow:0 6px 18px #10233f0a;text-align:right}
.pelak-category-card [hidden]{display:none!important}
.pelak-category-card-media{position:relative;display:grid;place-items:center;aspect-ratio:16/10;max-height:270px;overflow:hidden;background:#eaf0f6;touch-action:pan-y;isolation:isolate}
.pelak-category-card-media.pelak-gallery-gesture{touch-action:pan-y pinch-zoom;cursor:grab;user-select:none;-webkit-user-select:none}.pelak-category-card-media.pelak-gallery-gesture:focus-visible{outline:2px solid #16836b;outline-offset:-3px}
.pelak-category-card-media img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pelak-category-card--art .pelak-category-card-media img,.pelak-category-card--store .pelak-category-card-media img{object-fit:contain}
.pelak-category-card-fallback{height:100%;display:grid;place-content:center;justify-items:center;gap:7px;color:#49627f;font-weight:700;font-size:13px}
.pelak-category-card-fallback svg{width:44px;height:44px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}
.pelak-category-card-copy{padding:12px 14px}
.pelak-category-card-copy h3{margin:0 0 4px;font-size:17px;line-height:1.55;font-weight:850;overflow-wrap:anywhere}
.pelak-category-card-copy p{margin:3px 0;color:#51657e;font-size:13px;overflow-wrap:anywhere}
.pelak-category-card-copy strong{display:block;color:#10233f;margin-top:8px;font-size:clamp(16px,4vw,20px)}
.pelak-category-card-copy time{display:block;color:#68778a;font-size:12px;margin-top:5px}
.pelak-category-car-chips{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}
.pelak-category-car-chips span{background:#edf2f7;border-radius:8px;padding:3px 6px;font-size:12px;color:#51657e}
.pelak-category-card-actions{display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid #e6edf2;padding:10px 12px;margin-top:auto;grid-column:1/-1;background:#f8fafc}
.pelak-category-card-actions:empty{display:none}
.pelak-category-card-actions>:is(a,button){min-height:44px;min-width:0;background:#edf2f7;color:#193450;text-decoration:none;border:0;border-radius:10px;font:inherit;font-weight:800;font-size:13px;padding:8px;display:grid;place-items:center;flex:1}
.pelak-category-card-actions>input,.pelak-category-detail-menu>input{width:100%;box-sizing:border-box;min-width:0}
.pelak-category-card .pelak-card-count{position:absolute;bottom:9px;left:9px;background:#10233fe6;color:#fff;padding:4px 9px;border-radius:12px;z-index:2;font-size:12px;line-height:1.4}
.pelak-category-photo-status{position:absolute;bottom:9px;right:9px;max-width:70%;border:0;border-radius:10px;padding:5px 9px;background:#10233fee;color:#fff;font:inherit;font-size:12px;z-index:2}
.pelak-category-dialog{direction:rtl;box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(760px,calc(100% - 24px));max-width:calc(100% - 24px);max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain;border:1px solid #dfe6ee;border-radius:17px;background:#fff;color:#10233f;padding:12px;box-shadow:0 20px 70px #10233f55;font:inherit;text-align:right}
.pelak-category-dialog::backdrop{background:#10233f99}
.pelak-category-detail-bar{position:sticky;top:0;display:flex;gap:8px;align-items:center;background:white;padding:2px 0 12px;z-index:5}
.pelak-category-detail-bar h2{flex:1;min-width:0;margin:0;font-size:clamp(17px,4.6vw,22px);font-weight:850;line-height:1.5;overflow-wrap:anywhere}
.pelak-category-detail-bar .pelak-category-detail-close,.pelak-category-detail-more>summary{box-sizing:border-box;display:grid;place-items:center;flex:0 0 44px;width:44px;min-width:44px;height:44px;min-height:44px;border:1px solid #dfe6ee;border-radius:11px;background:#f8fafc;color:#173451;font:inherit;font-size:25px;padding:0;cursor:pointer;line-height:1;list-style:none}
.pelak-category-detail-more{position:relative;flex:0 0 44px}
.pelak-category-detail-more summary::-webkit-details-marker,.pelak-category-contact summary::-webkit-details-marker{display:none}
.pelak-category-detail-menu{display:grid;gap:4px;position:absolute;top:calc(100% + 6px);left:0;min-width:164px;max-width:calc(100vw - 48px);padding:6px;border:1px solid #dfe6ee;border-radius:12px;background:white;box-shadow:0 8px 26px #10233f24}
.pelak-category-detail-menu>button{display:block;width:100%;height:auto;min-height:44px;border:0;border-radius:8px;padding:9px 12px;background:#f4f7fa;color:#10233f;font:inherit;font-size:14px;text-align:right;cursor:pointer}
.pelak-category-card--full{display:block!important;border:0;box-shadow:none;background:white;border-radius:0;overflow:visible}
.pelak-category-card--full .pelak-category-card-media{aspect-ratio:16/10;min-height:205px;max-height:440px;border-radius:15px}
.pelak-category-card--full .pelak-category-card-media img{object-fit:contain}
.pelak-category-card--full .pelak-category-card-copy{padding:12px 3px 9px}
.pelak-category-card--full .pelak-category-card-copy h3{display:none}
.pelak-category-card--full .pelak-category-card-actions{background:transparent;padding:10px 0 4px}
.pelak-category-card--full.pelak-category-card--no-media .pelak-category-card-media{min-height:88px;max-height:100px;aspect-ratio:auto}
.pelak-category-specs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:8px 0}
.pelak-category-specs>div{background:#f7f9fc;border:1px solid #dfe6ee;border-radius:10px;padding:9px;min-width:0}
.pelak-category-specs>div:only-child{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:9px}.pelak-category-specs dt{font-size:12px;color:#68778a}.pelak-category-specs dd{margin:2px 0 0;font-weight:700;overflow-wrap:anywhere}
.pelak-category-description{padding:10px 3px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.85}
.pelak-category-description h3{font-size:15px;margin:8px 0 3px}.pelak-category-description p{margin:4px 0}
.pelak-category-contact{flex:1 0 100%;min-width:0;text-align:center;padding:0}
.pelak-category-contact>summary{box-sizing:border-box;display:flex;justify-content:center;gap:9px;align-items:center;list-style:none;background:#16836b;color:white;padding:11px 12px;border-radius:11px;min-height:46px;font-weight:800;cursor:pointer}
.pelak-category-contact>summary::after{content:'⌄';font-size:18px;line-height:1}.pelak-category-contact[open]>summary::after{transform:rotate(180deg)}
.pelak-category-contact-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}
.pelak-category-contact-choices>a{display:flex;justify-content:center;align-items:center;gap:6px;min-height:46px;box-sizing:border-box;padding:9px 6px;border:1px solid #dce5ed;border-radius:10px;background:#f1f5f9;color:#173451;font-weight:800;font-size:14px;text-decoration:none!important}
.pelak-category-contact-choices svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.pelak-category-card:not(.pelak-category-card--full).pelak-category-card--no-media:not(.pelak-category-card--store){display:grid;grid-template-columns:100px minmax(0,1fr);align-items:start;padding:9px!important}
.pelak-category-card:not(.pelak-category-card--full).pelak-category-card--no-media:not(.pelak-category-card--store) .pelak-category-card-media{width:100px;height:100px;border-radius:10px;aspect-ratio:1}
.pelak-category-card:not(.pelak-category-card--full).pelak-category-card--no-media:not(.pelak-category-card--store) .pelak-category-card-copy{padding:2px 10px}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-category-card--store.pelak-shared-public-card.pelak-compact-card{grid-template-columns:40% minmax(0,1fr)!important;padding:0!important;border-color:#e1e7ee!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-category-card--store.pelak-shared-public-card.pelak-compact-card>.pelak-shared-card-media{border-radius:0!important;background:#eaf0f6!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-category-card--store.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-media>img{inset:7px;width:calc(100% - 14px)!important;height:calc(100% - 14px)!important;border-radius:11px;background:#fff}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-category-card--store.pelak-shared-public-card.pelak-compact-card>.pelak-shared-card-body{padding:10px 10px 6px!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-category-card--store.pelak-shared-public-card.pelak-compact-card>.pelak-shared-card-footer{margin:0!important;padding:5px 7px!important;border-color:#e1e7ee!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-category-card--store.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-actions .pelak-category-open{flex:1 1 0!important;min-width:44px!important;border:0!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-category-card--store.pelak-shared-public-card.pelak-compact-card .pelak-store-share{flex:0 0 44px!important;width:44px!important;min-height:44px!important;background:transparent!important;color:#10233f!important;border:0!important;display:grid;place-items:center}
.pelak-category-card--store .pelak-store-share svg,.pelak-category-card--store .pelak-store-location svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8}
.pelak-category-card--store .pelak-store-location svg{width:15px;height:15px;flex:none}
.pelak-category-card--store .pelak-store-location{display:flex;align-items:center;gap:4px;color:#51657e;font-size:12px}
.pelak-category-card--store .pelak-store-trade{font-size:13px;font-weight:650;color:#36516d}
.pelak-category-card--store .pelak-store-count{color:#10496b;font-weight:750;font-size:13px}.pelak-category-card--store .pelak-store-count:empty{display:none}
.pelak-category-card--store .pelak-category-share-note:not(:empty){flex-basis:100%}
.pelak-paper-grid .pelak-category-card{width:100%}
@media(max-width:720px){.pelak-category-catalog-grid,.pelak-paper-grid{grid-template-columns:minmax(0,1fr)!important}.pelak-category-card:not(.pelak-category-card--full){box-shadow:none}.pelak-category-card-copy h3{font-size:16px}.pelak-category-dialog{width:calc(100% - 16px);max-width:calc(100% - 16px);max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px);padding:10px}.pelak-category-card--full .pelak-category-card-media{min-height:170px}.pelak-category-card--full.pelak-category-card--no-media .pelak-category-card-media{min-height:88px}}
/* Match public vehicle cards without attaching the vehicle-only card handlers.
   Details retain the entire photo; the list uses the shared compact proportions. */
.pelak-category-card--listing{border:1px solid #e1e7ee;border-radius:16px;box-shadow:none;box-sizing:border-box}
.pelak-category-card--listing .pelak-category-card-copy{padding:10px 13px 8px}
.pelak-category-card--listing .pelak-category-card-copy h3{font-weight:850;color:#10233f}
.pelak-category-card--listing .pelak-category-card-copy strong{color:#0d3458;font-size:19px;font-variant-numeric:tabular-nums}
.pelak-category-card--listing .pelak-category-card-media{max-height:280px}
.pelak-category-card .pelak-card-count{left:50%;bottom:8px;transform:translateX(-50%);font-size:11px;padding:3px 7px;white-space:nowrap}
.pelak-category-card--listing .pelak-category-card-actions{padding:5px 10px 8px;background:#f8fafc;gap:6px;border-color:#e1e7ee}
.pelak-category-card--listing .pelak-category-card-actions>.pelak-category-open{flex:1 0 100%;min-height:44px;background:#edf2f7;border-radius:10px;font-size:13px;font-weight:800}
.pelak-category-card--listing .pelak-category-share-bar{display:flex;justify-content:flex-end;align-items:center;min-height:48px;grid-column:1/-1;border-top:1px solid #e8edf3;padding:2px 6px;background:#fff;margin-top:auto}
.pelak-category-social-host:not([hidden]){min-width:0;flex:1;grid-column:1/-1}
.pelak-category-share-bar>.pelak-category-share{display:grid;place-items:center;min-height:44px;min-width:44px;padding:8px;background:transparent;border:0;color:#10233f;cursor:pointer}
.pelak-category-share svg{width:23px;height:23px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
.pelak-category-share-bar input{flex:1;min-width:0;width:100%}.pelak-category-share-note{font-size:11px;color:#51657e;text-align:start}.pelak-category-share-note:empty{display:none}.pelak-category-chips span{max-width:100%;overflow-wrap:anywhere}
.pelak-category-card--listing .pelak-category-chips{display:flex;flex-wrap:wrap;gap:3px;margin:5px 0}
.pelak-category-card--listing .pelak-category-chips span{background:#edf2f7;color:#52647a;padding:3px 6px;border-radius:8px;font-size:11px;line-height:1.4}
.pelak-category-card--full .pelak-category-contact>summary{background:#16836b;border-radius:10px}
.pelak-category-card--full .pelak-category-card-actions{position:sticky;bottom:0;background:#fff;z-index:4;border-top:1px solid #e0e7ef;padding-bottom:8px}
.pelak-category-card--full .pelak-category-contact>summary:hover{background:#116b33}
@media(max-width:760px){
 .pelak-category-card.pelak-category-card--listing{box-sizing:border-box;display:grid;grid-template-columns:minmax(0,40%) minmax(0,1fr);align-items:start;padding:8px!important;gap:0;min-width:0}
 .pelak-category-card--listing .pelak-category-card-media,.pelak-category-card.pelak-category-card--listing.pelak-category-card--no-media .pelak-category-card-media{grid-column:1;grid-row:1;width:100%;height:133px;max-height:none;min-height:0;aspect-ratio:auto;border-radius:11px}
 .pelak-category-card--listing .pelak-category-card-copy{grid-column:2;grid-row:1;padding:0 9px 0 0!important;min-width:0}
 .pelak-category-card--listing .pelak-category-card-copy h3{font-size:15px;line-height:1.55;margin:0 0 2px}
 .pelak-category-card--listing .pelak-category-card-copy p{font-size:12px;line-height:1.45;margin:2px 0}
 .pelak-category-card--listing .pelak-category-card-copy strong{font-size:16px;line-height:1.4;overflow-wrap:anywhere;margin:4px 0}
 .pelak-category-card--listing .pelak-category-card-copy time{font-size:11px;line-height:1.4;margin:3px 0}
 .pelak-category-card--listing .pelak-card-count{bottom:8px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:11px;padding:3px 7px}
 .pelak-category-card--listing .pelak-category-photo-status{bottom:29px;left:2px;right:2px;max-width:none;min-height:28px;padding:4px;line-height:1.2;font-size:10px}
 .pelak-category-card--listing .pelak-category-card-fallback svg{width:35px;height:35px}
 .pelak-category-card--listing .pelak-category-card-fallback span{font-size:11px;text-align:center;padding:0 4px}
 html.pelak-approved-ui.pelak-pwa-mode .pelak-category-card.pelak-category-card--listing{grid-template-columns:minmax(0,40%) minmax(0,1fr)}
 html.pelak-approved-ui.pelak-pwa-mode .pelak-category-card--listing .pelak-category-card-media,html.pelak-approved-ui.pelak-pwa-mode .pelak-category-card.pelak-category-card--listing.pelak-category-card--no-media .pelak-category-card-media{width:100%;height:133px;border-radius:11px}
 html.pelak-approved-ui.pelak-pwa-mode .pelak-category-card--listing .pelak-category-card-copy h3{font-size:15px}
 html.pelak-pwa-mode .pelak-category-dialog{width:100%;max-width:none;height:100dvh;max-height:none;border:0;border-radius:0;padding:calc(10px + env(safe-area-inset-top)) 12px calc(10px + env(safe-area-inset-bottom))}
 .pelak-category-card--listing .pelak-category-card-actions{padding:5px 0 0;background:white}
}
@media(max-width:350px){.pelak-category-card.pelak-category-card--listing,html.pelak-approved-ui.pelak-pwa-mode .pelak-category-card.pelak-category-card--listing{grid-template-columns:minmax(0,40%) minmax(0,1fr)}.pelak-category-card--listing .pelak-category-card-media,.pelak-category-card.pelak-category-card--listing.pelak-category-card--no-media .pelak-category-card-media,html.pelak-approved-ui.pelak-pwa-mode .pelak-category-card--listing .pelak-category-card-media,html.pelak-approved-ui.pelak-pwa-mode .pelak-category-card.pelak-category-card--listing.pelak-category-card--no-media .pelak-category-card-media{width:100%;height:126px}}
`;document.head.append(style);}
 const card=el('article');card.className='pelak-category-card'+(category==='auto'?' pelak-category-card--auto':'')+(full?' pelak-category-card--full':'');
 const media=el('div');media.className='pelak-category-card-media';const makeImage=()=>{const img=el('img');img.alt='عکس آگهی '+(row.title??row.name??'');img.loading='eager';img.decoding='async';img.fetchPriority=full||prime?'high':'auto';img.hidden=true;img.draggable=false;return img;};let image=makeImage();
 const fallback=el('div');fallback.className='pelak-category-card-fallback';fallback.append(symbol(category),el('span',categoryName??'پلاک'));media.append(fallback,image);
 const source=(store?[row.avatar_path]:category==='lost_documents'?[]:category==='auto'?row.image_paths??[]:row.photo_paths??[]).filter(path=>typeof path==='string'&&!path.includes('..')&&(category==='auto'&&!store||path.startsWith(row.id+'/'))).slice(0,8);
 if(store)card.classList.add('pelak-category-card--store');
 if(!full&&!store)card.classList.add('pelak-category-card--listing');
 if(!source.length)card.classList.add('pelak-category-card--no-media');
 if(category==='services'&&categoryDetailFacts(row).some(([k,v])=>k==='رستهٔ شغلی'&&v===tradeById.craftshop.label))card.classList.add('pelak-category-card--art');
 let closed=false,poster=null;
 const signer=PublicCard.createSigner(db,row,{category,store});
 // Display already-painted pixels of exactly the same published first photo
 // while the fresh full-size URL is authorized. No URL/bytes are stored.
 const previous=full&&sourceCard?.isConnected?coverSources.get(sourceCard)?.():null;
 if(previous&&signer.scope()!==null&&previous.id===row.id&&previous.category===category&&previous.path===source[0]&&previous.image.complete&&previous.image.naturalWidth){
  const painted=previous.image,canvas=el('canvas'),scale=Math.min(1,640/Math.max(painted.naturalWidth,painted.naturalHeight));
  canvas.width=Math.max(1,Math.round(painted.naturalWidth*scale));canvas.height=Math.max(1,Math.round(painted.naturalHeight*scale));
  canvas.setAttribute('aria-hidden','true');canvas.className='pelak-category-instant-cover';canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none';
  try{const ctx=canvas.getContext('2d');if(ctx){ctx.drawImage(painted,0,0,canvas.width,canvas.height);media.append(canvas);poster=canvas;fallback.hidden=true;}}catch{}
 }
 const discardPoster=()=>{poster?.remove();poster=null;};
 if(!full&&!store)coverSources.set(card,()=>{const image=!closed&&card.isConnected&&source[0]?PublicCard.coverFor(media,source[0]):null;return image?{id:row.id,category,path:source[0],image}:null;});
 const counter=el('small');counter.className='pelak-card-count';counter.setAttribute('aria-live','polite');
 const status=btn('دوباره تلاش کن',()=>{});status.className='pelak-category-photo-status';status.setAttribute('aria-live','polite');status.hidden=true;media.append(status);
 if(source.length>1){media.append(counter);}
 const gallery=source.length&&db?.storage?.from?PublicCard.mountGallery({media,paths:source,signer,full,prime,primeOriginals:full&&!store,image,makeImage,counter:source.length>1?counter:null,retry:status,onAuthChanged(){discardPoster();fallback.hidden=false;},visible:()=>card.isConnected&&!closed, onPaint(candidate,i){image=candidate;fallback.hidden=true;discardPoster();status.hidden=true;},onLoading(i,shown){if(shown<0&&!poster)fallback.hidden=false;}}):null;

 const copy=el('div');copy.className='pelak-category-card-copy';const title=el('h3',row.title??row.name??'');title.dir='auto';if(category==='auto'&&!full&&idPattern.test(String(row.id))){const a=el('a',title.textContent);a.href='https://pelakauto.ir/ads/'+String(row.id).toLowerCase()+'/';a.style.color='inherit';a.style.textDecoration='none';title.replaceChildren(a);}copy.append(title);if(category!=='auto'){
  if(store){const trade=el('p',storefrontTradeLabel({...row,category})),place=el('p'),count=el('p',storefrontCountLabel(row.activeCount));trade.className='pelak-store-trade';place.className='pelak-store-location';count.className='pelak-store-count';const text=[row.city,row.neighborhood].filter(Boolean).join('، ');if(text)place.append(storefrontIcon(document,'pin'),document.createTextNode(text));else place.hidden=true;copy.append(trade,place,count);}
  else if(full)copy.append(el('p',[row.city,categoryName,row.intent==='wanted'?wantedName:null].filter(Boolean).join(' · ')));
  else{const chips=el('div');chips.className='pelak-category-chips';for(const value of [categoryName,row.city,row.intent==='wanted'?wantedName:null].filter(Boolean))chips.append(el('span',value));copy.append(chips);}
 }
 if(category==='auto'&&!full){const specs=[row.make,row.model,row.year].filter(Boolean);if(specs.length)copy.append(el('p',specs.join(' · ')));const chips=el('div');chips.className='pelak-category-car-chips pelak-category-chips';for(const value of [row.country,row.city,({'ready_delivery':'آماده تحویل','preorder':'پیش‌فروش'}[row.vehicle_status]||(/^[\u0600-\u06ff\s]+$/.test(row.vehicle_status||'')?row.vehicle_status:null)),row.mileage_km==null?null:Number(row.mileage_km).toLocaleString('fa-IR')+' کیلومتر'].filter(Boolean)){const label=el('span',value);chips.append(label);}copy.append(chips);}
 if(!store&&!full&&category!=='auto'){const fields=categoryPreviewFacts(row,category);if(fields.length){const chips=el('div');chips.className='pelak-category-chips';for(const [key,value] of fields){const label=el('span',key+': '+value);label.dir='auto';chips.append(label);}copy.append(chips);}}
 const price=amount(row);if(price)copy.append(el('strong',price));
 if(row.published_at&&Number.isFinite(Date.parse(row.published_at))){const time=el('time',PublicCard.publishLabel(row));time.dateTime=row.published_at;copy.append(time);}
 const actions=el('div');actions.className='pelak-category-card-actions';
 const url=publicAdURL(row,{store});
 // Use canonical .ir links only for sharing new categories; preserve the gallery click paths.
 const shareUrl=url&&row.category!=='auto'?'https://pelakauto.ir/market/'+(store?'shop':'ad')+'/'+String(row.id).toLowerCase()+(store?'/?src=share#share':'/#share'):url;
 if(!full&&onOpen)actions.append(btn(store?'مشاهدهٔ فروشگاه':'مشاهده آگهی کامل ←',()=>onOpen(card)));
 else if(!full&&!store&&category!=='auto')actions.append(btn('مشاهده آگهی کامل ←',()=>openCategoryDetail(row,{db,sourceCard:card})));
 else if(!full&&url){const a=el('a',store?'مشاهدهٔ فروشگاه':'مشاهده آگهی کامل ←');a.href=url;actions.append(a);}
 if(full&&/^\+98[0-9]{10}$/.test(row.contact_phone??'')){
  const group=el('details'),summary=el('summary','تماس با آگهی‌دهنده'),choices=el('div'),a=el('a','تماس تلفنی'),sms=el('a','ارسال پیامک');
  group.className='pelak-category-contact';choices.className='pelak-category-contact-choices';a.href='tel:'+row.contact_phone;sms.href='sms:'+row.contact_phone;
  PublicCard.phoneButton?.(a,'تماس تلفنی');a.addEventListener('click',()=>{group.open=false;});
  for(const [link,d] of [[sms,'M4 4h16v13H9l-5 4zM8 9h8m-8 4h6']]){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d',d);svg.append(path);link.prepend(svg);link.addEventListener('click',()=>{group.open=false;});}
  choices.append(a,sms);group.append(summary,choices);actions.append(group);
 }
 const preview=!full&&!store;
 if(preview)for(const action of actions.children){action.classList.add('pelak-category-open','pelak-short-open');action.textContent='مشاهده آگهی';action.setAttribute('aria-label','مشاهده آگهی کامل ←');}
 const shareBar=!store?el('div'):null;if(shareBar)shareBar.className=full?'pelak-category-share-bar pelak-shared-card-social pelak-detail-socialbar':'pelak-category-share-bar';if(full&&!store)PublicCard.installStyle(card.ownerDocument);
 const menuActions=full&&detailMenu?detailMenu:shareBar||actions;
 if(share&&shareUrl){let field=null;const feedback=el('span');feedback.className='pelak-category-share-note';feedback.setAttribute('role','status');
  const b=btn('اشتراک‌گذاری',async()=>{const link=new URL(shareUrl,category==='auto'?'https://pelakauto.ir':location.origin).href;
   try{if(navigator.share){await navigator.share({title:row.title??row.name,url:link});return;}}catch(e){if(e?.name==='AbortError')return;}
   try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(link);feedback.textContent='لینک کپی شد';return;}}catch{}
   if(!field){field=el('input');field.readOnly=true;field.setAttribute('aria-label','لینک آگهی');(shareBar||menuActions).append(field);}field.value=link;field.focus();field.select();feedback.textContent='لینک آمادهٔ کپی است.';
  });
  if(store){b.className='pelak-store-share pelak-category-share';b.setAttribute('aria-label','اشتراک‌گذاری');b.title='اشتراک‌گذاری';b.replaceChildren(storefrontIcon(document,'share'));}else if(shareBar){b.className='pelak-category-share';b.setAttribute('aria-label','اشتراک‌گذاری');b.title='اشتراک‌گذاری';const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d','M22 2 7 11l-5-2 20-7ZM22 2l-7 20-4-10M11 12l11-10');svg.append(p);b.replaceChildren(svg);}
  (shareBar||menuActions).append(feedback,b);
 }
 let reportButton=null;const enableReport=()=>{if(closed||reportButton||!full||store||category==='auto'||!idPattern.test(String(row.id))||!window.PelakCategorySafetyReady)return;reportButton=btn('گزارش',()=>void showCategoryReport(db,row.id));reportButton.setAttribute('aria-label','گزارش تخلف آگهی');menuActions.append(reportButton);};
 enableReport();if(full&&!store&&category!=='auto'&&!reportButton)window.addEventListener('pelak:category-safety-ready',enableReport,{once:true});
 card.append(media,copy);
 if(full){const specs=el('dl'),desc=el('div');specs.className='pelak-category-specs';desc.className='pelak-category-description';for(const [key,val] of categoryDetailFacts(row)){if(/توضیحات|شرح|متن آگهی/.test(key)){desc.append(el('h3',key),el('p',val));}else{const item=el('div');item.append(el('dt',key),el('dd',val));specs.append(item);}}if(specs.children.length)card.append(specs);if(desc.children.length)card.append(desc);if(category==='property')card.append(el('p','مالکیت ملک توسط پلاک استعلام نشده است.'));}
 card.append(actions);if(shareBar?.children.length)card.append(shareBar);
 let pointCleanup=null;if(full&&!store&&category!=='auto'&&db&&row.id){const pointRoot=el('div');card.insertBefore(pointRoot,actions);queueMicrotask(()=>{if(!closed)void mountPublishedPoint(pointRoot,{db,table:'pelak_category_public_listings',id:row.id,read:()=>({city:row.city})}).then(done=>{if(closed)done?.();else pointCleanup=done;});});}
 if(preview||!full&&store){if(store)actions.firstElementChild?.classList.add('pelak-category-open');PublicCard.assemble({card,media,body:copy,actions,social:shareBar});}
 let social=null;
 if(!store){
  const host=el('div');host.className='pelak-category-social-host';host.hidden=true;
  shareBar.prepend(host);if(full)card.insertBefore(shareBar,actions);else if(!shareBar.parentNode)card.append(shareBar);
  const bindSocial=()=>{const bind=category==='auto'?window.PelakCategorySocial?.bindVehicle:window.PelakCategorySocial?.bind;if(!closed&&card.isConnected&&!social&&bind)social=bind({db,listing:row,host,compact:!full});};
  queueMicrotask(bindSocial);window.addEventListener('pelak:category-social-ready',bindSocial);
  card.__pelakReleaseCategorySocial=()=>{window.removeEventListener('pelak:category-social-ready',bindSocial);social?.dispose?.();};
 }

 return {node:card,dispose(){closed=true;pointCleanup?.();card.__pelakReleaseCategorySocial?.();gallery?.dispose();coverSources.delete(card);discardPoster();window.removeEventListener('pelak:category-safety-ready',enableReport);}};
}

let opened=null;
export function closeCategoryDetail(){opened?.close();}
export function openCategoryDetail(row,{db,sourceCard=null}={}){
 closeCategoryDetail();
 const prior=document.activeElement,dialog=el('dialog'),head=el('div'),title=el('h2',row.title??row.name??'آگهی'),close=btn('×',()=>dialog.close());
 dialog.className='pelak-category-dialog';title.id='pelak-category-detail-title';dialog.setAttribute('aria-labelledby',title.id);close.setAttribute('aria-label','بستن جزئیات آگهی');head.className='pelak-category-detail-bar';close.className='pelak-category-detail-close';
 const more=el('details'),summary=el('summary','⋯'),menu=el('div');more.className='pelak-category-detail-more';menu.className='pelak-category-detail-menu';summary.setAttribute('aria-label','گزینه‌های آگهی');more.append(summary,menu);head.append(title,more,close);
 const card=createCategoryCard(row,{db,full:true,sourceCard,detailMenu:menu});
 dialog.addEventListener('click',e=>{if(more.open&&!more.contains(e.target))more.open=false;});
 dialog.append(head,card.node);document.body.append(dialog);opened=dialog;
 dialog.addEventListener('close',()=>{card.dispose();dialog.remove();if(opened===dialog)opened=null;if(prior?.isConnected)prior.focus();},{once:true});
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 dialog.showModal();close.focus();
 return ()=>{if(dialog.open)dialog.close();};
}
