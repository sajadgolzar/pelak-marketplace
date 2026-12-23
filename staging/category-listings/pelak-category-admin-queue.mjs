import {categoryLabels} from './pelak-category-drafts.mjs';
import {createCategoryMediaAPI} from './pelak-category-media.mjs';

export const queueLabels=Object.freeze({...categoryLabels});
const statuses=Object.freeze({pending:['pending'],draft:['draft','returned']});
const canPublish=new Set(['services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates']);
const table='pelak_category_listing_drafts',publicTable='pelak_category_public_listings';
const reviewTable=status=>status==='published'?publicTable:table;
function applyScope(query,status,category){
 const valid=statuses[status];
 if((!valid&&status!=='published')||(category!=='all'&&!Object.hasOwn(queueLabels,category)))throw new TypeError('فیلتر بررسی معتبر نیست.');
 if(status!=='published')query=query.in('status',valid);
 return category==='all'?query:query.eq('category',category);
}
export function partitionReviewPage({offset,limit,carCount,carRows,includeCars,includeCategories}){
 const used=includeCars?carRows:0;
 return {offset:includeCars?Math.max(0,offset-carCount):offset,limit:includeCategories?Math.max(0,limit-used):0};
}
export async function adminControlsReady(db){
 try{const r=await db.rpc('pelak_category_admin_controls_ready_v1');return !r.error&&r.data===true;}catch{return false;}
}
const managedStatuses=['pending','draft','published','archived'];
const archivedStatuses=['admin_removed','sold','expired','unpublished'];
export async function categoryInventoryCounts(db){
 const {data,error}=await db.rpc('pelak_category_admin_inventory_counts_v1');
 if(error||!Array.isArray(data))throw Error('شمارش کامل در دسترس نیست.');
 const counts=Object.fromEntries(managedStatuses.map(status=>[status,Object.fromEntries(Object.keys(queueLabels).map(k=>[k,0]))]));
 const seen=new Set();
 for(const r of data){
  const key=r.status+':'+r.category;
  if(!managedStatuses.includes(r.status)||!Object.hasOwn(queueLabels,r.category)||!Number.isSafeInteger(r.total)||r.total<0||seen.has(key))throw Error('شمارش معتبر نیست.');
  seen.add(key);counts[r.status][r.category]=r.total;
 }
 return counts;
}
export function inventoryCount(counts,status,category='all'){
 const rows=counts[status];if(!rows||category!=='all'&&!Object.hasOwn(rows,category))throw TypeError('فیلتر معتبر نیست.');
 const n=category==='all'?Object.values(rows).reduce((a,b)=>a+b,0):rows[category];
 if(!Number.isSafeInteger(n)||n<0)throw Error('شمارش معتبر نیست.');return n;
}
export async function categoryAdminAction(db,item,action){
 if(!Object.hasOwn(queueLabels,item.category)||!['remove','restore'].includes(action)||!['pending','draft','returned','published',...archivedStatuses].includes(item.status))throw TypeError('آگهی معتبر نیست.');
 if((action==='restore')!==(item.status==='admin_removed'))throw TypeError('عملیات معتبر نیست.');
 const {data,error}=await db.rpc('pelak_category_admin_listing_action_v1',{p_id:item.id,p_category:item.category,p_action:action,p_expected:item.status});
 if(error||data!==true)throw Error('عملیات تأیید نشد.');
}
export async function categoryReviewCount(db,{status,category='all'}){
 if(status==='archived')return inventoryCount(await categoryInventoryCounts(db),status,category);
 const {error,count}=await applyScope(db.from(reviewTable(status)).select('id',{head:true,count:'exact'}),status,category);
 if(error||!Number.isSafeInteger(count)||count<0)throw new Error('شمار دسته‌های تازه در دسترس نیست.');
 return count;
}
export async function categoryReviewRows(db,{status,category='all',offset,limit}){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>30)throw new TypeError('صفحهٔ بررسی معتبر نیست.');
 if(status==='archived'){
  if(category!=='all'&&!Object.hasOwn(queueLabels,category))throw TypeError('دسته معتبر نیست.');
  const {data,error}=await db.rpc('pelak_category_admin_archived_page_v1',{p_category:category,p_offset:offset,p_limit:limit});
  if(error||!Array.isArray(data)||data.length>limit||data.some(x=>!archivedStatuses.includes(x.status)||!Object.hasOwn(queueLabels,x.category)||(category!=='all'&&x.category!==category)))throw Error('بایگانی در دسترس نیست.');
  return data.map(item=>({...item,_pelakCategoryReview:true}));
 }
 const published=status==='published';
 const fields=published?'id,category,title,city,details,photo_paths,intent,amount_toman,published_at,expires_at':'id,category,title,city,status,details,photo_paths,intent,amount_toman,created_at'+(globalThis.PelakCategorySafetyReady?',resubmitted_after_return':'');
 const {data,error}=await applyScope(db.from(reviewTable(status)).select(fields),status,category).order(published?'published_at':'created_at',{ascending:!published}).order('id',{ascending:!published}).range(offset,offset+limit-1);
 if(error||!Array.isArray(data)||data.length>limit)throw new Error('فهرست دسته‌های تازه در دسترس نیست.');
 return data.map(item=>({...item,...(published?{status:'published'}:{}),_pelakCategoryReview:true}));
}
export function categoryReviewCard(doc,db,item,{active,refresh,notice}){
 const node=(tag,text)=>{const a=doc.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
 const card=node('article');card.className='car-card pelak-admin-category-card';card.dataset.queueCategory=item.category;
 const badge=node('span',queueLabels[item.category]??'آگهی');badge.className='badge';
 const label={pending:'منتظر بررسی',draft:'پیش‌نویس',returned:'برگشت برای اصلاح',published:'منتشرشده',admin_removed:'حذف‌شده (قابل بازیابی)',sold:'فروخته‌شده / تکمیل‌شده',expired:'منقضی‌شده',unpublished:'غیرفعال'}[item.status]??'';
 card.append(badge);if(item.resubmitted_after_return===true){const changed=node('span','ویرایش‌شده');changed.className='badge';card.append(changed);}card.append(node('h3',item.title),node('p',[item.city,label,item.intent==='wanted'?'درخواست خرید / خدمات':''].filter(Boolean).join(' · ')));
 if(item.amount_toman!==null&&item.amount_toman!==undefined&&Number.isFinite(Number(item.amount_toman)))card.append(node('p',Number(item.amount_toman).toLocaleString('fa-IR')+' تومان'));
 const details=node('details');details.append(node('summary','مشاهدهٔ جزئیات'));
 let parsed;try{parsed=JSON.parse(item.details);}catch{}
 for(const [k,v] of Object.entries(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{})){if(typeof v==='string'&&v.trim())details.append(node('p',k+': '+v));}
 if(!parsed&&item.details)details.append(node('p',item.details));
 card.append(details);
 if(item.status==='pending'&&globalThis.PelakCategorySafetyReady)details.addEventListener('toggle',async function hint(){if(!details.open||!active()||!card.isConnected)return;details.removeEventListener('toggle',hint);try{const r=await db.rpc('pelak_category_duplicate_hint',{p_id:item.id});if(!active()||!card.isConnected||r.error||!Number.isSafeInteger(r.data)||r.data<=0)return;const x=node('p','آگهی مشابه همین حساب: '+(r.data>20?'۲۰+':r.data.toLocaleString('fa-IR'))+' · صرفاً برای بررسی');x.className='badge';details.append(x);}catch{}});
 const media=createCategoryMediaAPI(db),buttons=[];
 const act=(label,action,success)=>{
  const button=node('button',label);button.type='button';button.className='btn outline mini';buttons.push(button);
  button.onclick=async()=>{if(!active()||!card.isConnected)return;buttons.forEach(b=>b.disabled=true);
   try{const result=await action();if(!active())return;if(result===false){buttons.forEach(b=>b.disabled=false);return;}notice(success);void refresh();}
   catch{if(active()){notice('انجام نشد؛ وضعیت و شرایط آگهی را بررسی و دوباره تلاش کن.',true);buttons.forEach(b=>b.disabled=false);}}};
  card.append(button);
 };
 const photos=Array.isArray(item.photo_paths)?item.photo_paths.slice(0,8):[];
 if(photos.length)details.addEventListener('toggle',async function loadPhotos(){
  if(!details.open||!active()||!card.isConnected)return;
  details.removeEventListener('toggle',loadPhotos);
  for(const path of photos){
   if(!active()||!card.isConnected)return;
   try{const url=await media.preview(path,item.id);if(!active()||!card.isConnected)return;const img=node('img');img.src=url;img.alt='عکس آگهی';img.width=120;img.loading='lazy';details.append(img);}catch{}
  }
 });
 if(globalThis.PelakCategoryAdminControlsReady===true){
  const restore=item.status==='admin_removed';
  const action=restore?'restore':'remove';
  act(restore?'بازیابی به پیش‌نویس':'حذف از فهرست (بایگانی)',async()=>{
   const prompt=restore?'به پیش‌نویس برگردد؟ انتشار مجدد نیاز به تأیید دارد.':'این آگهی از فهرست فعال خارج شود؟ عکس‌ها و اطلاعات برای بازیابی حفظ می‌شوند.';
   if(!doc.defaultView.confirm(item.title+'\n'+prompt))return false;
   if(!active()||!card.isConnected)throw Error('دسترسی تغییر کرده است.');
   await categoryAdminAction(db,item,action);
  },restore?'آگهی به پیش‌نویس برگشت.':'آگهی از فهرست فعال حذف و بایگانی شد.');
 }
 if(item.status!=='pending')return card;
 act('برگرداندن برای اصلاح',async()=>{const {error}=await db.rpc('pelak_category_draft_return',{p_id:item.id});if(error)throw error;},'آگهی برای اصلاح برگشت داده شد.');
 if(canPublish.has(item.category))act('تأیید و انتشار',()=>media.approve(item.id),'آگهی تأیید و منتشر شد.');
 return card;
}
