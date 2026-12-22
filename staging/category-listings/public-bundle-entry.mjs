import * as adminQueue from './pelak-category-admin-queue.mjs';
import {attachPelakCategoryHome} from './pelak-category-live-host.mjs';
import {mountLiveCategoryEntry,categoryAtPath} from './pelak-category-live-entry.mjs';
import {mountAllCategorySearch} from './pelak-all-category-search.mjs';
const capabilities=Object.freeze({public:['motor','parts','services','newspaper','business','car_wanted'],owner:true,media:true,review:true});
async function backendReady(db){
 const checks=await Promise.all([db.from('pelak_category_public_listings').select('id').limit(1),db.rpc('pelak_search_storefronts_v1',{p_category:'business',p_limit:1})]);
 return !checks.some(r=>r.error||!Array.isArray(r.data));
}
export async function activateHome(db){if(!db?.auth?.getUser)return null;try{if(!await backendReady(db))return null;return attachPelakCategoryHome({db,capabilities});}catch{return null;}}
export async function activateStandalone(root,db,path){
 if(!root||!db?.auth?.getUser)return;
 const status=root.querySelector('[data-loading]'),params=new URLSearchParams(location.search);let stop=null,owner=false;
 const openLogin=()=>location.assign('/?pelakView=auth');
 const showOwner=(category,intent='offer')=>{
  owner=true;stop?.();root.replaceChildren();const back=document.createElement('a');back.href=path;back.textContent='بازگشت به آگهی‌ها';const pane=document.createElement('section');root.append(back,pane);
  stop=mountLiveCategoryEntry(pane,db,{view:'owner',capabilities,params:new URLSearchParams({category,panel:'listing'}),initialIntent:intent,openLogin});
 };
 const browse=()=>{if(owner)return;stop?.();const geography=window.PelakLocation?.get();
  if(path==='/all/'){stop=mountAllCategorySearch(root,db,{capabilities,location:geography,onOpenCategory:k=>{const dest={auto:'/',motor:'/motorcycles/',parts:'/parts/',services:'/services/',car_wanted:'/wanted-cars/',business:'/businesses/',newspaper:'/newspaper/',jobs:'/newspaper/?section=jobs',lost_items:'/newspaper/?section=lost_items',lost_documents:'/newspaper/?section=lost_documents',roommates:'/newspaper/?section=roommates'}[k];if(dest)location.assign(dest)},onOpenStore:(k,id)=>location.assign((k==='business'?'/businesses/':k==='motor'?'/motorcycles/':'/parts/')+'?store='+encodeURIComponent(id))});return;}
  if(!categoryAtPath(path))throw Error('این دسته در دسترس نیست.');
  stop=mountLiveCategoryEntry(root,db,{path,capabilities,params,openLogin,onOpenOwner:showOwner,geography});
 };
 try{if(!await backendReady(db))throw Error('این بخش هنوز در دسترس نیست.');browse();window.addEventListener('pelak:location-change',browse);}
 catch(e){if(status)status.textContent=e.message;else root.textContent=e.message;}
}
window.PelakCategories=Object.freeze({activateHome,activateStandalone,adminQueue});
window.dispatchEvent(new Event('pelak:category-admin-ready'));
