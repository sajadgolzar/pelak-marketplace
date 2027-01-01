import {categoryLabels} from './pelak-category-drafts.mjs';

const table='pelak_category_listing_drafts',pageSize=12;
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
const statuses={draft:'پیش‌نویس',pending:'در انتظار بررسی',returned:'منتشر نشده / نیازمند اصلاح',approved:'تأییدشده',sold:'فروخته‌شده / تکمیل‌شده',rejected:'حذف توسط مدیریت'};
const filters={all:null,draft:'draft',pending:'pending',needs_revision:'returned',published:'approved',archived:['sold','rejected']};

export function mountOwnerCategoryList(root,db,{onManage,onChanged,ownerSection,unifiedRoot,onUnifiedReload,win=root.ownerDocument.defaultView}={}){
 const doc=root.ownerDocument,make=(tag,txt)=>{const a=doc.createElement(tag);if(txt!==undefined)a.textContent=txt;return a;};
 const button=(txt,fn,cls='btn outline mini')=>{const b=make('button',txt);b.type='button';b.className=cls;b.onclick=fn;return b;};
 const heading=make('h3','آگهی‌های سایر دسته‌ها'),notice=make('p'),grid=make('div'),paging=make('nav');
 grid.className='pelak-owner-other-grid';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');paging.setAttribute('aria-label','صفحه‌بندی سایر آگهی‌های من');paging.className='row';
 root.replaceChildren(heading,notice,grid,paging);root.hidden=true;
 let actor=null,filter='all',page=0,generation=0,closed=false,loading=null,busy=false;
 const visible=()=>root.isConnected&&(!ownerSection||!ownerSection.classList.contains('hidden'));
 function clear(){++generation;actor=null;page=0;loading=null;busy=false;root.hidden=true;grid.replaceChildren();paging.replaceChildren();notice.textContent='';for(const old of unifiedRoot?.querySelectorAll('[data-owner-category-listing]')||[])old.remove();}
 const current=(epoch,uid)=>!closed&&visible()&&epoch===generation&&actor===uid;
 const unifiedNotice=ownerSection?.querySelector('#pelakMineActionStatus');
 function feedback(text){(unifiedRoot&&unifiedNotice?unifiedNotice:notice).textContent=text;}
 function disableActions(flag){for(const b of (unifiedRoot||root).querySelectorAll('[data-owner-category-listing] button'))b.disabled=flag;}
 async function withdraw(row){
  if(busy||!actor||row.owner_id!==actor||row.status!=='approved'||!validId(row.id)||!visible())return;
  if(!win.confirm('آگهی «'+row.title+'» از نمایش عمومی حذف شود؟ اطلاعات آگهی برای ویرایش یا ثبت دوباره در حساب تو محفوظ می‌ماند.'))return;
  const uid=actor,epoch=generation;busy=true;disableActions(true);feedback('در حال حذف آگهی…');
  let committed=false;
  try{
   const user=await db.auth.getUser();if(!current(epoch,uid)||user.error||user.data?.user?.id!==uid)throw Error('account changed');
   const result=await db.rpc('pelak_category_withdraw',{p_id:row.id});if(result.error)throw Error('withdraw failed');committed=true;
   // Invalidate any parked public feed even if the owner leaves before the follow-up read.
   onChanged?.();
   if(!current(epoch,uid))return;
   const reply=await db.from(table).select('id,owner_id,status').eq('id',row.id).eq('owner_id',uid).maybeSingle();
   if(!current(epoch,uid))return;
   if(reply.error||reply.data?.id!==row.id||reply.data?.owner_id!==uid||reply.data?.status!=='returned')throw Error('state not confirmed');
   busy=false;
   if(unifiedRoot&&onUnifiedReload){feedback('آگهی از نمایش عمومی حذف شد.');await onUnifiedReload();}
   else await load(uid,filter,{force:true,success:'آگهی از نمایش عمومی حذف شد.'});
  }catch{
   if(current(epoch,uid)){feedback(committed?'درخواست ارسال شد، ولی تأیید وضعیت دریافت نشد؛ فهرست را به‌روزرسانی کن.':'حذف آگهی انجام نشد؛ اتصال اینترنت را بررسی و دوباره تلاش کن.');disableActions(false);}
  }finally{if(current(epoch,uid)){busy=false;disableActions(false);}}
 }
 function cardForRow(row){
   const card=make('article');card.className='pelak-owner-other-card';card.dataset.ownerCategoryListing=row.id;
   const title=make('strong',row.title);title.dir='auto';const info=make('p',[categoryLabels[row.category]||'سایر',row.city,statuses[row.status]||'وضعیت نامشخص'].filter(Boolean).join(' · '));
   const actions=make('div');actions.className='row';
   if(actor===row.owner_id&&row.status==='approved'){
    const del=button('حذف آگهی',()=>void withdraw(row),'btn outline mini pelak-owner-delete');del.setAttribute('aria-label','حذف آگهی '+row.title);actions.append(del);
    // Keep the existing sold/completed and editing workflow accessible without a second account entry.
    actions.append(button('مدیریت آگهی',()=>{if(!busy&&actor===row.owner_id&&visible())onManage?.(row.category,null);}));
    if(row.category!=='stay')actions.prepend(button('ویرایش آگهی',()=>{if(!busy&&actor===row.owner_id&&visible())onManage?.(row.category,row.id);},'btn outline mini pelak-owner-edit'));
   }else if(actor===row.owner_id&&row.category!=='stay'&&['draft','returned'].includes(row.status))actions.append(button('ویرایش آگهی',()=>{if(!busy&&actor===row.owner_id&&visible())onManage?.(row.category,row.id);},'btn outline mini pelak-owner-edit'));
   else if(row.status==='pending')actions.append(make('p','ویرایش پس از پایان بررسی امکان‌پذیر است.'));
   card.append(title,info);if(['returned','rejected'].includes(row.status)&&typeof row.moderation_note==='string'&&row.moderation_note.trim()){const reason=make('p','دلیل مدیریت: '+row.moderation_note);reason.className='notice';card.append(reason);}card.append(actions);return card;
 }
 function render(rows,more,success){
  grid.replaceChildren();paging.replaceChildren();
  if(!rows.length)grid.append(make('p','در سایر دسته‌ها آگهی مطابق این وضعیت وجود ندارد.'));
  for(const row of rows)grid.append(cardForRow(row));
  if(page>0)paging.append(button('آگهی‌های قبلی',()=>{if(busy)return;page--;void load(actor,filter,{force:true});}));
  if(more)paging.append(button('آگهی‌های بیشتر',()=>{if(busy)return;page++;void load(actor,filter,{force:true});}));
  notice.textContent=success||'';
 }
 // The combined screen owns its page and ordering. The category provider only returns
 // rows for the verified owner and renders the existing management actions.
 async function fetchUnifiedPage(uid,nextFilter='all',cursor=null,limit=12){
  if(closed||!visible()||!uid)throw Error('owner screen unavailable');
  if(!Object.hasOwn(filters,nextFilter))nextFilter='all';
  if(actor!==uid||filter!==nextFilter){clear();actor=uid;filter=nextFilter;}
  if(busy)throw Error('listing action in progress');
  const epoch=++generation;
  const auth=await db.auth.getUser();
  if(!current(epoch,uid)||auth.error||auth.data?.user?.id!==uid)throw Error('account verification failed');
  let q=db.from(table).select('id,owner_id,category,title,city,status,created_at,moderation_note').eq('owner_id',uid);
  if(filters[nextFilter])q=Array.isArray(filters[nextFilter])?q.in('status',filters[nextFilter]):q.eq('status',filters[nextFilter]);
  if(cursor){
   if(!validId(cursor.id)||typeof cursor.created_at!=='string'||!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/i.test(cursor.created_at)||!Number.isFinite(Date.parse(cursor.created_at)))throw Error('invalid category cursor');
   const ts='"'+cursor.created_at+'"';
   q=q.or('created_at.lt.'+ts+',and(created_at.eq.'+ts+',id.lt.'+cursor.id+')');
  }
  const response=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(0,limit);
  if(!current(epoch,uid)||response.error||!Array.isArray(response.data))throw Error('category page not available');
  // Do not mistake foreign, invalid or unexpected rows for a truly empty result.
  const own=response.data.filter(r=>r?.owner_id===uid&&validId(r.id)&&Object.hasOwn(categoryLabels,r.category)&&Object.hasOwn(statuses,r.status)&&Number.isFinite(Date.parse(r.created_at))&&(!filters[nextFilter]||(Array.isArray(filters[nextFilter])?filters[nextFilter].includes(r.status):r.status===filters[nextFilter])));
  if(own.length!==response.data.length||new Set(own.map(r=>r.id)).size!==own.length)throw Error('invalid category page');
  return own;
 }
 async function load(uid,nextFilter='all',{force=false,success=''}={}){
  if(closed||!visible()||!uid){clear();return;}
  if(!Object.hasOwn(filters,nextFilter))nextFilter='all';
  if(actor!==uid||filter!==nextFilter){clear();actor=uid;filter=nextFilter;}
  if(busy)return;
  if(loading&&!force)return loading;
  const epoch=++generation;root.hidden=false;notice.textContent='در حال دریافت آگهی‌ها…';grid.replaceChildren();paging.replaceChildren();
  const work=(async()=>{
   try{
    const auth=await db.auth.getUser();if(!current(epoch,uid))return;
    if(auth.error||auth.data?.user?.id!==uid){clear();return;}
    let q=db.from(table).select('id,owner_id,category,title,city,status,created_at,moderation_note').eq('owner_id',uid);
    if(filters[filter])q=Array.isArray(filters[filter])?q.in('status',filters[filter]):q.eq('status',filters[filter]);
    const response=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*pageSize,page*pageSize+pageSize);
    if(!current(epoch,uid))return;
    if(response.error||!Array.isArray(response.data))throw Error('load failed');
    const own=response.data.filter(r=>r?.owner_id===uid&&validId(r.id)&&Object.hasOwn(categoryLabels,r.category)&&Object.hasOwn(statuses,r.status));
    if(!own.length&&page>0){page--;void load(uid,filter,{force:true,success});return;}
    render(own.slice(0,pageSize),own.length>pageSize,success);
   }catch{if(current(epoch,uid)){notice.textContent='دریافت آگهی‌های سایر دسته‌ها ناموفق بود.';paging.append(button('تلاش دوباره',()=>void load(uid,filter,{force:true})));}}
   finally{if(epoch===generation)loading=null;}
  })();
  loading=work;return work;
 }
 return {load,fetchUnifiedPage,cardForRow,clear,dispose(){closed=true;clear();root.replaceChildren();}};
}
