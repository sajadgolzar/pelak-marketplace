import {openCategoryDetail} from './pelak-category-card.mjs';
import {mountStorefrontDirectory} from './pelak-storefronts.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ads=new Set(['services','motor','property','parts','car_wanted','newspaper','jobs','lost_items','lost_documents','roommates']);
const shops=new Set(['business','motor','parts','property']);
const routes={services:'/services/',motor:'/motorcycles/',property:'/property/',parts:'/parts/',car_wanted:'/wanted-cars/',business:'/businesses/',newspaper:'/newspaper/',jobs:'/newspaper/?section=jobs',lost_items:'/newspaper/?section=lost_items',lost_documents:'/newspaper/?section=lost_documents',roommates:'/newspaper/?section=roommates'};
const fields='id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id';
const publicTime=(row,now)=>Number.isFinite(Date.parse(row?.published_at))&&Date.parse(row.published_at)<=now;
const match=(row,id,category)=>row?.id===id&&row?.category===category;

export async function fetchSharedCategoryAd(db,id,category,now=Date.now()){
 if(!UUID.test(id)||!ads.has(category))return null;
 const result=await db.from('pelak_category_public_listings').select(fields).eq('id',id).eq('category',category).maybeSingle();
 if(result.error)throw Error('دریافت آگهی انجام نشد.');
 const row=result.data;
 if(!match(row,id,category)||!publicTime(row,now)||!['offer','wanted'].includes(row.intent))return null;
 if(row.expires_at!==null)return Number.isFinite(Date.parse(row.expires_at))&&Date.parse(row.expires_at)>now?row:null;
 if(row.intent!=='offer'||!UUID.test(String(row.storefront_id)))return null;
 const store=await db.from('pelak_public_category_storefronts').select('id,category,published_at').eq('id',row.storefront_id).maybeSingle();
 if(store.error)throw Error('دریافت آگهی انجام نشد.');
 const shop=store.data;
 return shop?.id===row.storefront_id&&shops.has(shop.category)&&publicTime(shop,now)&&(shop.category===category||category==='services'&&shop.category==='business')?row:null;
}

export async function activateSharedCategory(root,db,{kind,id,category,ready,fail}={}){
 const unavailable=()=>fail?.('این آگهی یا فروشگاه دیگر در دسترس نیست.');
 try{
  if(!root||!UUID.test(id)||!Object.hasOwn(routes,category))return unavailable();
  if(kind==='ad'&&ads.has(category)){
   const row=await fetchSharedCategoryAd(db,id,category);
   if(!row)return unavailable();
   openCategoryDetail(row,{db});
   const dialog=root.ownerDocument.querySelector('dialog.pelak-category-dialog[open]');
   if(!dialog)throw Error('کارت باز نشد.');
   dialog.addEventListener('close',()=>location.assign(routes[category]),{once:true});
   ready?.('ad');return;
  }
  if(kind==='shop'&&shops.has(category)){
   // The existing storefront renderer opens the requested profile and inventory.
   // Keep the new shell out of sight until that exact public profile is retrieved.
   mountStorefrontDirectory(root,db,{category,initialStoreId:id,onInitialStoreResult:ok=>ok?ready?.('shop'):unavailable()});
   return;
  }
  unavailable();
 }catch{fail?.('باز کردن لینک ناموفق بود. دوباره تلاش کنید.');}
}
