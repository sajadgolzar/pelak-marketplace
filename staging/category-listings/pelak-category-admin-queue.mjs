import {categoryLabels} from './pelak-category-drafts.mjs';
import {createCategoryMediaAPI} from './pelak-category-media.mjs';

export const queueLabels=Object.freeze({...categoryLabels});
const statuses=Object.freeze({pending:['pending'],draft:['draft','returned'],published:['approved'],archived:['approved','sold','rejected'],all:['draft','returned','pending','approved','sold','rejected']});
const canPublish=new Set(['services','car_wanted','motor','parts','property','newspaper','other','jobs','lost_items','lost_documents','roommates']);
const table='pelak_category_listing_drafts';
// The existing FK and public RLS are authoritative: expired publications are invisible.
function publicationColumns(status){return ['published','archived'].includes(status)?',publication:pelak_category_public_listings(id)':'';}
function applyScope(query,status,category){
 const valid=statuses[status];
 if(!valid||(category!=='all'&&!Object.hasOwn(queueLabels,category)))throw new TypeError('فیلتر بررسی معتبر نیست.');
 query=query.in('status',valid);
 if(status==='published')query=query.not('publication','is',null);
 if(status==='archived')query=query.or('status.in.(sold,rejected),and(status.eq.approved,publication.is.null)');
 return category==='all'?query:query.eq('category',category);
}
export function partitionReviewPage({offset,limit,carCount,carRows,includeCars,includeCategories}){
 const used=includeCars?carRows:0;
 return {offset:includeCars?Math.max(0,offset-carCount):offset,limit:includeCategories?Math.max(0,limit-used):0};
}
export async function categoryReviewCount(db,{status,category='all'}){
 const {error,count}=await applyScope(db.from(table).select('id'+publicationColumns(status),{head:true,count:'exact'}),status,category);
 if(error||!Number.isSafeInteger(count)||count<0)throw new Error('شمار دسته‌های تازه در دسترس نیست.');
 return count;
}
export async function categoryReviewRows(db,{status,category='all',offset,limit}){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>30)throw new TypeError('صفحهٔ بررسی معتبر نیست.');
 const {data,error}=await applyScope(db.from(table).select('id,category,title,city,status,details,photo_paths,intent,amount_toman,created_at,moderation_note'+(globalThis.PelakCategorySafetyReady?',resubmitted_after_return':'')+publicationColumns(status)),status,category).order('created_at',{ascending:status==='pending'}).order('id',{ascending:status==='pending'}).range(offset,offset+limit-1);
 if(error||!Array.isArray(data)||data.length>limit)throw new Error('فهرست دسته‌های تازه در دسترس نیست.');
 return data.map(item=>({...item,_pelakCategoryReview:true,_reviewStatus:status}));
}
export function categoryReviewCard(doc,db,item,{active,refresh,notice}){
 const node=(tag,text)=>{const a=doc.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
 const card=node('article');card.className='car-card';card.dataset.queueCategory=item.category;
 const badge=node('span',queueLabels[item.category]??'آگهی');badge.className='badge';
 const label={pending:'منتظر بررسی',draft:'پیش‌نویس',returned:'برگشت برای اصلاح',approved:item._reviewStatus==='archived'?'منقضی یا غیرفعال':'منتشرشده',sold:'فروخته‌شده / خاتمه‌یافته',rejected:'حذف توسط مدیریت'}[item.status]??'';
 card.append(badge);if(item.resubmitted_after_return===true){const changed=node('span','ویرایش‌شده');changed.className='badge';card.append(changed);}card.append(node('h3',item.title),node('p',[item.city,label,item.intent==='wanted'?'درخواست خرید / خدمات':''].filter(Boolean).join(' · ')));
 if(['returned','rejected'].includes(item.status)&&typeof item.moderation_note==='string'&&item.moderation_note.trim())card.append(node('p','دلیل مدیریت: '+item.moderation_note));
 if(item.amount_toman!==null&&item.amount_toman!==undefined&&Number.isFinite(Number(item.amount_toman)))card.append(node('p',Number(item.amount_toman).toLocaleString('fa-IR')+' تومان'));
 const details=node('details');details.append(node('summary','مشاهدهٔ جزئیات'));
 let parsed;try{parsed=JSON.parse(item.details);}catch{}
 for(const [k,v] of Object.entries(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{})){if(typeof v==='string'&&v.trim())details.append(node('p',k+': '+v));}
 if(!parsed&&item.details)details.append(node('p',item.details));
 card.append(details);
 if(item.status==='pending'&&globalThis.PelakCategorySafetyReady)details.addEventListener('toggle',async function hint(){if(!details.open||!active()||!card.isConnected)return;details.removeEventListener('toggle',hint);try{const r=await db.rpc('pelak_category_duplicate_hint',{p_id:item.id});if(!active()||!card.isConnected||r.error||!Number.isSafeInteger(r.data)||r.data<=0)return;const x=node('p','آگهی مشابه همین حساب: '+(r.data>20?'۲۰+':r.data.toLocaleString('fa-IR'))+' · صرفاً برای بررسی');x.className='badge';details.append(x);}catch{}});
 const media=createCategoryMediaAPI(db),buttons=[];
 const act=(label,action,success,confirmation='')=>{
  const button=node('button',label);button.type='button';button.className='btn outline mini';buttons.push(button);
  button.onclick=async()=>{if(!active()||!card.isConnected||confirmation&&!globalThis.confirm(confirmation))return;buttons.forEach(b=>b.disabled=true);
   try{await action();if(!active())return;notice(success);void refresh();}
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
 if(item.status==='approved'&&item._reviewStatus==='published'){
  act('غیرفعال‌سازی',()=>media.withdraw(item.id),'آگهی از نمایش عمومی خارج شد.','این آگهی از نمایش عمومی خارج و برای اصلاح برگشت داده شود؟');
  return card;
 }
 if(item.status!=='pending')return card;
 act('برگرداندن برای اصلاح',async()=>{const {error}=await db.rpc('pelak_category_draft_return',{p_id:item.id});if(error)throw error;},'آگهی برای اصلاح برگشت داده شد.');
 if(canPublish.has(item.category))act('تأیید و انتشار',()=>media.approve(item.id),'آگهی تأیید و منتشر شد.');
 return card;
}
