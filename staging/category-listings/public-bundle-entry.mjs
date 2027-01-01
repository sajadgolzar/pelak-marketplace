import '../../pelak-metrics-v3-tracker.js';
import {mountCompactCategory} from './pelak-compact-browse.mjs';
import {mountStorefrontStrip} from './pelak-storefront-strip.mjs';
import {hookCategorySocialModeration} from "./pelak-category-social.mjs";
import {captureBrowseFilters} from './pelak-browse-filters.mjs';
import {mountStandaloneCategoryShell} from './pelak-category-shell.mjs';
import {mountCategoryReports} from './pelak-category-reports.mjs';
import {validAvatar,inspectAvatarJpeg} from './pelak-storefront-avatar.mjs';
import * as adminQueue from './pelak-category-admin-queue.mjs';
import {attachPelakCategoryHome} from './pelak-category-live-host.mjs';
import {mountLiveCategoryEntry,categoryAtPath} from './pelak-category-live-entry.mjs';
import {mountAllCategorySearch,beginAllFirstPage} from './pelak-all-category-search.mjs';
let safetyRequested=false;
function checkSafety(db){if(safetyRequested)return;safetyRequested=true;Promise.resolve(db.rpc('pelak_category_safety_ready_v1')).then(r=>{if(!r?.error&&r?.data===true){window.PelakCategorySafetyReady=true;window.dispatchEvent(new Event('pelak:category-safety-ready'));}}).catch(()=>{});}
function hookReportQueue(db){let role=null,section='',cleanup=null,root=null;const sync=()=>{if(!window.PelakCategorySafetyReady||role!=='super_admin'||section!=='reports'){cleanup?.();cleanup=null;root?.remove();root=null;return;}const target=document.getElementById('pelakAdminTab-reports');if(target&&!root){root=document.createElement('section');root.className='pelak-category-reports-panel';target.append(root);cleanup=mountCategoryReports(root,db,{canReview:()=>role==='super_admin'&&section==='reports'});}};window.addEventListener('pelak:admin-role',e=>{role=e.detail?.role;sync();});window.addEventListener('pelak:admin-section',e=>{section=e.detail?.section;sync();});window.addEventListener('pelak:category-safety-ready',sync);}
const baseCapabilities=Object.freeze({public:['motor','parts','services','newspaper','other','business','car_wanted'],owner:true,media:true,review:true,privateDrafts:['property']});
async function propertyCapabilities(db,verified=null,prechecked=null){try{if(verified&&await verified)return Object.freeze({...baseCapabilities,public:[...baseCapabilities.public,'property']});const r=prechecked?await prechecked:await db.rpc('pelak_property_market_ready_v1');if(!r.error&&r.data===true)return Object.freeze({...baseCapabilities,public:[...baseCapabilities.public,'property']});}catch{}return baseCapabilities;}
async function backendReady(db,previewPage=null,{requireStorefront=true}={}){
 const catalog=previewPage?.catalog?previewPage.catalog.then(r=>!r?.error&&Array.isArray(r?.data)?r:db.from('pelak_category_public_listings').select('id').limit(1)):db.from('pelak_category_public_listings').select('id').limit(1);
 const checks=await Promise.all(requireStorefront?[catalog,db.rpc('pelak_search_storefronts_v1',{p_category:'business',p_limit:1})]:[catalog]);
 return !checks.some(r=>r.error||!Array.isArray(r.data));
}
export async function activateHome(db){if(!db?.auth?.getUser)return null;window.PelakMetricsV3?.attachClient(db);checkSafety(db);hookReportQueue(db);hookCategorySocialModeration(db);try{
 const early=window.pelakStartedAllFeed;window.pelakStartedAllFeed=null;
 const initialPage=document.documentElement.classList.contains('pelak-home-all-pending')&&new URLSearchParams(location.search).get('pelakCategory')!=='vehicles'?beginAllFirstPage(db,{capabilities:{...baseCapabilities,public:[...baseCapabilities.public,'property']},location:window.PelakLocation?.get()??{},early}):null;
 if(!initialPage)early?.cancel?.();
 const [ready,capabilities]=await Promise.all([backendReady(db,initialPage,{requireStorefront:!initialPage}),propertyCapabilities(db,initialPage?.verified,initialPage?.property)]);if(!ready)return null;return attachPelakCategoryHome({db,capabilities,initialPage});
}catch{return null;}}
export async function activateStandalone(root,db,path){
 if(!root||!db?.auth?.getUser)return;window.PelakMetricsV3?.attachClient(db);mountStandaloneCategoryShell(root.ownerDocument,path);checkSafety(db);
 const status=root.querySelector('[data-loading]'),params=new URLSearchParams(location.search);let sharedFocus=path==='/all/'?params.get('focus'):null;let stop=null,compactStop=null,stripStop=null,owner=false,capabilities=baseCapabilities;
 const strip=root.ownerDocument.createElement('section');strip.className='pelak-real-category-banner';root.before(strip);
 const showStrip=(kind,location)=>{stripStop?.();stripStop=mountStorefrontStrip(strip,db,{kind,location,onOpen:(k,id)=>{params.set('store',id);params.set('mode','stores');if(path==='/services/'||path==='/businesses/'||path==='/parts/')params.set('section',k);browse();}});};
 const openLogin=intent=>{if(intent?.route==='category'){try{sessionStorage.setItem('pelak_after_login_view',JSON.stringify({...intent,t:Date.now()}));}catch{}}location.assign('/?pelakView=auth');};
 const showOwner=(category,intent='offer',panel='listing',marketGroup='')=>{
  owner=true;stripStop?.();stripStop=null;compactStop?.();compactStop=null;stop?.();root.replaceChildren();if(category==='business'&&panel==='store'&&path==='/businesses/'){document.documentElement.classList.add('pelak-direct-store-registration');window.scrollTo(0,0);}const back=document.createElement('a');back.href=category==='business'&&panel==='store'?'/all/':path;back.textContent=category==='business'&&panel==='store'?'بازگشت به همه آگهی‌ها':'بازگشت به آگهی‌ها';const pane=document.createElement('section');root.append(back,pane);
  stop=mountLiveCategoryEntry(pane,db,{view:'owner',capabilities,params:new URLSearchParams({category,panel,mode:'register',marketGroup}),initialIntent:intent,openLogin:()=>openLogin({route:'category',category,panel,initialIntent:intent,marketGroup})});
 };
 const browse=()=>{if(owner)return;stripStop?.();stripStop=null;const initialTerm=path==='/all/'?root.querySelector('.pelak-all-search-input')?.value??'':'',initialFilters=captureBrowseFilters(root);compactStop?.();compactStop=null;stop?.();const geography=window.PelakLocation?.get();
  if(path==='/all/'){stop=mountAllCategorySearch(root,db,{capabilities,location:sharedFocus?{}:geography,initialTerm:sharedFocus?'':initialTerm,initialBrowseFilter:sharedFocus?{}:initialFilters.allBrowse,focusRef:sharedFocus,onOpenCategory:k=>{const dest={auto:'/?pelakCategory=auto',motor:'/motorcycles/',parts:'/parts/',property:'/property/',services:'/services/',car_wanted:'/wanted-cars/',business:'/businesses/',newspaper:'/newspaper/',other:'/all/',jobs:'/newspaper/?section=jobs',lost_items:'/newspaper/?section=lost_items',lost_documents:'/newspaper/?section=lost_documents',roommates:'/newspaper/?section=roommates'}[k];if(dest)location.assign(dest)},onOpenStore:(k,id)=>location.assign((k==='business'?'/businesses/':k==='motor'?'/motorcycles/':k==='property'?'/property/':'/parts/')+'?store='+encodeURIComponent(id))});compactStop=mountCompactCategory(root);return;}
  if(!categoryAtPath(path))throw Error('این دسته در دسترس نیست.');
  stop=mountLiveCategoryEntry(root,db,{path,capabilities,params,initialFilters,openLogin,onOpenOwner:(c,i,g)=>showOwner(c,i,'listing',g),onOpenStore:c=>showOwner(c,'offer','store'),geography,onMarketSectionChange:(section,mode)=>{showStrip(section==='parts'?'parts':'business',geography);params.set('section',section);params.set('mode',mode);params.delete('store');params.delete('stores');params.delete('ad');},onSectionChange:section=>{params.set('section',section);params.delete('ad');},onModeChange:mode=>{params.set('mode',mode);params.delete('store');params.delete('stores');params.delete('ad');}});compactStop=mountCompactCategory(root);const kind=categoryAtPath(path);if(['property','motor','business'].includes(kind))showStrip(kind,geography);
 };
 try{const [ready,caps]=await Promise.all([backendReady(db),propertyCapabilities(db)]);if(!ready)throw Error('این بخش هنوز در دسترس نیست.');capabilities=caps;if(path==='/businesses/'&&['1','choose'].includes(params.get('register'))&&capabilities.owner){showOwner('business','offer','store');}else browse();window.addEventListener('pelak:location-change',()=>{sharedFocus=null;browse();});}
 catch(e){if(status)status.textContent=e.message;else root.textContent=e.message;}
}
window.PelakCategories=Object.freeze({activateHome,activateStandalone,adminQueue,avatarReview:Object.freeze({validAvatar,inspectAvatarJpeg})});
window.dispatchEvent(new Event('pelak:category-admin-ready'));
