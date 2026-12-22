import {mountCategoryCatalog} from './pelak-category-catalog.mjs';
import {mountNewspaper} from './pelak-newspaper.mjs';
import {mountStorefrontDirectory,mountStorefrontReview} from './pelak-storefronts.mjs';
import {createCategoryDraftAPI,mountCategoryReview} from './pelak-category-drafts.mjs';
import {mountCategoryOwnerRoute} from './pelak-category-owner-route.mjs';
import {mountCategoryHeader} from './pelak-category-ticker.mjs';
import {categoryDirectoryLoaders} from './pelak-category-directory-loaders.mjs';

export const publicRoutes=Object.freeze({'/services/':'services','/motorcycles/':'motor','/parts/':'parts','/wanted-cars/':'car_wanted','/newspaper/':'newspaper','/businesses/':'business'});
export function categoryAtPath(path){return typeof path==='string'&&Object.hasOwn(publicRoutes,path)?publicRoutes[path]:null;}
export function mountLiveCategoryEntry(root,db,{path,view='public',capabilities={},params,initialIntent='offer',openLogin,onOpenOwner,geography}={}){
 if(!root?.ownerDocument||!db?.auth?.getUser||!db?.from||!db?.rpc)throw TypeError('Existing PELAK client and host required');
 const d=root.ownerDocument,status=d.createElement('p'),content=d.createElement('section');status.setAttribute('role','status');root.replaceChildren(status,content);
 let stop=null,listener=null,generation=0,closed=false;
 const unavailable=()=>{status.textContent='این بخش هنوز فعال نیست.';};
 const clear=()=>{stop?.();stop=null;content.replaceChildren();};
 if(view==='public'){
  const category=categoryAtPath(path);
  if(!category||!Array.isArray(capabilities.public)||!capabilities.public.includes(category))unavailable();
  else if(category==='newspaper')stop=mountNewspaper(content,db,{initialId:params?.get?.('ad')??null,initialSection:params?.get?.('section')??null,canSubmit:capabilities.owner===true,openLogin,location:geography});
  else if(category==='business'||(['motor','parts'].includes(category)&&params?.get?.('store')))stop=mountStorefrontDirectory(content,db,{category,initialStoreId:params?.get?.('store')??null,location:geography});
  else stop=mountCategoryCatalog(content,db,{category,initialId:params?.get?.('ad')??null,location:geography,onRegister:capabilities.owner===true?onOpenOwner:undefined});
 }else if(view==='owner'&&capabilities.owner===true){
  stop=mountCategoryOwnerRoute(content,db,{params,mediaEnabled:capabilities.media===true,initialIntent,onSignIn:openLogin});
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
