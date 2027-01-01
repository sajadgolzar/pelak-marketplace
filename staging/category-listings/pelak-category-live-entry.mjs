import {createVehicleTypeFilter} from './pelak-vehicle-browse.mjs';
import {isMarketCategory} from './pelak-market-groups.mjs';
import {mountMarketEntry} from './pelak-market-entry.mjs';
import {mountCategoryCatalog} from './pelak-category-catalog.mjs';
import {mountNewspaper} from './pelak-newspaper.mjs';
import {mountStorefrontDirectory,mountStorefrontReview} from './pelak-storefronts.mjs';
import {createCategoryDraftAPI,mountCategoryReview} from './pelak-category-drafts.mjs';
import {mountCategoryOwnerRoute} from './pelak-category-owner-route.mjs';
import {mountCategoryHeader} from './pelak-category-ticker.mjs';
import {categoryDirectoryLoaders} from './pelak-category-directory-loaders.mjs';

export const publicRoutes=Object.freeze({'/services/':'services','/motorcycles/':'motor','/parts/':'parts','/wanted-cars/':'car_wanted','/newspaper/':'newspaper','/businesses/':'business','/property/':'property'});
export const categoryViews=Object.freeze({
 property:{ads:'آگهی‌های املاک',stores:'مشاوران املاک',adCategory:'property',store:'property'},
 motor:{ads:'آگهی‌های موتورسیکلت',stores:'فروشگاه‌های موتور',adCategory:'motor',store:'motor'},
 parts:{ads:'آگهی‌های لوازم یدکی',stores:'فروشگاه‌های لوازم یدکی',adCategory:'parts',store:'parts'},
 services:{ads:'آگهی‌های خدمات',stores:'ارائه‌دهندگان خدمات',adCategory:'services',store:'business'},
 business:{ads:'آگهی‌های کسب‌وکار',stores:'کسب‌وکارها',adCategory:'services',store:'business'}
});
export function categoryAtPath(path){return typeof path==='string'&&Object.hasOwn(publicRoutes,path)?publicRoutes[path]:null;}
export function mountLiveCategoryEntry(root,db,{path,view='public',capabilities={},params,initialIntent='offer',initialIntake=null,onIntakeApplied,onIntakeBlocked,focusListingId=null,onOpenShowroom,initialFilters={},openLogin,onOpenOwner,geography,onOpenStore,onModeChange,onSectionChange,onMarketSectionChange,onVehicleTypeChange}={}){
 if(!root?.ownerDocument||!db?.auth?.getUser||!db?.from||!db?.rpc)throw TypeError('Existing PELAK client and host required');
 const d=root.ownerDocument,status=d.createElement('p'),content=d.createElement('section');status.setAttribute('role','status');root.replaceChildren(status,content);
 let stop=null,listener=null,generation=0,closed=false;
 const unavailable=()=>{status.textContent='این بخش هنوز فعال نیست.';};
 const clear=()=>{stop?.();stop=null;content.replaceChildren();};
 if(view==='public'){
  const category=categoryAtPath(path);
  if(category==='property'&&capabilities.privateDrafts?.includes('property')&&!capabilities.public?.includes('property')){
   const title=d.createElement('h2');title.textContent='املاک';const text=d.createElement('p');text.textContent='در حال حاضر آگهی منتشرشده‌ای وجود ندارد. می‌توانی مشخصات ملک یا دفتر مشاور املاک را به صورت پیش‌نویس خصوصی ذخیره کنی.';const controls=d.createElement('div');controls.className='pelak-category-registration-options';const btn=(label,fn)=>{const a=d.createElement('button');a.type='button';a.textContent=label;a.onclick=fn;controls.append(a);};btn('ثبت فروش یا اجاره ملک',()=>onOpenOwner?.('property','offer'));btn('درخواست خرید یا اجاره ملک',()=>onOpenOwner?.('property','wanted'));btn('ثبت دفتر مشاور املاک',()=>onOpenStore?.('property'));content.append(title,text,controls);
  }else if(!category||!Array.isArray(capabilities.public)||!capabilities.public.includes(category))unavailable();
  else if(category==='newspaper')stop=mountNewspaper(content,db,{initialId:params?.get?.('ad')??null,initialSection:params?.get?.('section')??null,canSubmit:capabilities.owner===true,openLogin,location:geography,onSectionChange,initialFilters});
  else if(category==='business'&&path==='/businesses/'&&(params?.get?.('ad')||['all','services','goods','parts'].includes(params?.get?.('section'))))stop=mountMarketEntry(content,db,{category:'services',params,capabilities,initialFilters,geography,onOpenOwner,onOpenStore,onMarketSectionChange});
  else if(category==='business'&&path==='/businesses/')stop=mountStorefrontDirectory(content,db,{category:'business',heading:'کسب‌وکارهای ثبت‌شده',initialStoreId:params?.get?.('store')??null,location:geography,initialFilters,unified:true,initialTrade:params?.get?.('kind')==='showroom'?'pelak-showroom':''});
  else if(isMarketCategory(category))stop=mountMarketEntry(content,db,{category,params,capabilities,initialFilters,geography,onOpenOwner,onOpenStore,onMarketSectionChange});
  else if(Object.hasOwn(categoryViews,category)){
   const config=categoryViews[category],nav=d.createElement('nav'),pane=d.createElement('section');nav.className='pelak-category-switch';nav.setAttribute('aria-label','نوع نمایش '+config.ads);if(category==='motor'){const type=d.createElement('div');type.className='pelak-category-catalog-controls';type.append(createVehicleTypeFilter(d,'motor',onVehicleTypeChange));content.append(type);}
   content.append(nav,pane);
   let current=null,activeMode=null,initial=true;
   const choose=mode=>{
    if(activeMode===mode)return;activeMode=mode;current?.();pane.replaceChildren();
    for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    if(mode==='stores')current=mountStorefrontDirectory(pane,db,{category:config.store,heading:config.stores,initialStoreId:initial?params?.get?.('store')??null:null,location:geography,initialFilters});
    else current=mountCategoryCatalog(pane,db,{category:config.adCategory,storefrontOnly:false,initialId:initial?params?.get?.('ad')??null:null,onRegister:capabilities.owner===true?onOpenOwner:undefined,location:geography,initialFilters});
    initial=false;onModeChange?.(mode);
   };
   for(const [mode,label,glyph] of [['ads',config.ads,'M4 5h16v14H4zM7 9h10m-10 4h10m-10 3h7'],['stores',config.stores,'M3 9l2-5h14l2 5v3h-2v8H5v-8H3zm2 3h14m-9 8v-5h4v5']]){
    const b=d.createElement('button');b.type='button';b.dataset.mode=mode;const svg=d.createElementNS('http://www.w3.org/2000/svg','svg'),line=d.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');line.setAttribute('d',glyph);svg.append(line);b.append(svg,d.createTextNode(label));b.onclick=()=>choose(mode);nav.append(b);
   }
   choose(params?.get?.('store')||params?.get?.('stores')==='1'?'stores':params?.get?.('ad')?'ads':params?.get?.('mode')==='stores'?'stores':params?.get?.('mode')==='ads'?'ads':'ads');stop=()=>current?.();
  }
  else stop=mountCategoryCatalog(content,db,{category,initialId:params?.get?.('ad')??null,location:geography,initialFilters,onRegister:capabilities.owner===true?onOpenOwner:undefined});
 }else if(view==='owner'&&capabilities.owner===true){
  stop=mountCategoryOwnerRoute(content,db,{params,mediaEnabled:capabilities.media===true,initialIntent,initialIntake,onIntakeApplied,onIntakeBlocked,focusListingId,onOpenShowroom,onSignIn:openLogin,switchCapabilities:capabilities});
 }else if(view==='admin'&&capabilities.review===true){
  const refresh=async()=>{const seq=++generation;clear();status.textContent='در حال بررسی دسترسی…';
   try{await createCategoryDraftAPI(db,{mediaEnabled:capabilities.media===true}).counts();if(closed||seq!==generation)return;
    const area=d.createElement('section'),stores=d.createElement('section');content.replaceChildren(area,stores);
    const handlers=[];stop=()=>handlers.splice(0).forEach(f=>f());
    handlers.push(mountCategoryReview(area,db,{mediaEnabled:capabilities.media===true}));handlers.push(mountStorefrontReview(stores,db));status.textContent='';
   }catch{if(!closed&&seq===generation){clear();status.textContent='دسترسی مدیریت تأیید نشد.';}}
  };
  listener=db.auth.onAuthStateChange?.((event)=>{if(event==='SIGNED_OUT'||event==='SIGNED_IN')queueMicrotask(()=>{if(!closed)void refresh();})});void refresh();
 }else unavailable();
 return ()=>{closed=true;++generation;listener?.data?.subscription?.unsubscribe?.();clear();root.replaceChildren();};
}

