import {categoryLabels} from './pelak-category-drafts.mjs';
import {createCategoryMediaAPI} from './pelak-category-media.mjs';
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const el=(d,tag,text)=>{const a=d.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
export async function showCategoryReport(db,id,{doc=document,onLogin=()=>location.assign('/?pelakView=auth')}={}){
 if(!idPattern.test(String(id)))return;const dialog=el(doc,'dialog'),title=el(doc,'h2','گزارش آگهی'),status=el(doc,'p','در حال بررسی ورود…'),close=el(doc,'button','بستن');close.type='button';close.onclick=()=>dialog.close();dialog.className='pelak-real-category-dialog';status.setAttribute('role','status');dialog.append(title,close,status);doc.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 let auth;try{auth=await db.auth.getUser();}catch{}if(!dialog.open)return;
 if(!auth?.data?.user?.id||auth.error){status.textContent='برای ثبت گزارش ابتدا وارد پلاک شو.';const sign=el(doc,'button','ورود به پلاک');sign.type='button';sign.onclick=()=>{dialog.close();onLogin();};dialog.append(sign);return;}
 const label=el(doc,'label','دلیل گزارش'),reason=el(doc,'textarea'),send=el(doc,'button','ثبت گزارش');reason.rows=4;reason.minLength=8;reason.maxLength=500;reason.required=true;label.append(reason);send.type='button';status.textContent='فقط دلیل مرتبط با آگهی را بنویس؛ شماره یا اطلاعات خصوصی دیگران را وارد نکن.';dialog.append(label,send);
 send.onclick=async()=>{const text=reason.value.trim();if(text.length<8||text.length>500){status.textContent='دلیل باید بین ۸ تا ۵۰۰ نویسه باشد.';return;}send.disabled=true;reason.disabled=true;try{const r=await db.rpc('pelak_category_report_listing',{p_listing:id,p_reason:text});if(!dialog.open)return;if(r.error||typeof r.data!=='boolean')throw Error();status.textContent=r.data?'گزارش ثبت شد.':'قبلاً این آگهی را گزارش کرده‌ای.';label.hidden=true;send.hidden=true;}catch{if(dialog.open){status.textContent='ثبت گزارش انجام نشد. دوباره تلاش کن.';send.disabled=false;reason.disabled=false;}}};
}
export function mountCategoryReports(root,db,{canReview}={}){
 const d=root.ownerDocument,win=d.defaultView,status=el(d,'p'),list=el(d,'div'),more=el(d,'button','گزارش‌های بیشتر');
 more.type='button';more.className='btn outline mini';status.setAttribute('role','status');
 const button=(label,fn,cls='btn outline mini')=>{const b=el(d,'button',label);b.type='button';b.className=cls;b.onclick=fn;return b;};
 const refresh=button('به‌روزرسانی گزارش‌ها',()=>{if(!busy){++generation;cursor=null;list.replaceChildren();void load();}});
 root.replaceChildren(el(d,'h3','گزارش دسته‌های دیگر'),refresh,status,list,more);
 let cursor=null,busy=false,closed=false,generation=0;const dialogs=new Set();
 const allowed=epoch=>!closed&&canReview?.()===true&&epoch===generation&&root.isConnected;
 const reviewState={draft:'پیش‌نویس',pending:'در انتظار بررسی',approved:'منتشرشده',returned:'برگشت برای اصلاح',sold:'خاتمه‌یافته',rejected:'حذف توسط مدیریت'};
 function reportCard(row,epoch){
  const card=el(d,'article');card.className='report-row car-card';card.dataset.reportId=row.id;card.style.cssText='border:1px solid #dce6ef;border-radius:12px;padding:12px;margin:10px 0;overflow-wrap:anywhere';
  const date=new Date(row.created_at);card.append(el(d,'h4',row.title||'آگهی'),el(d,'p',(categoryLabels[row.category]||'آگهی')+(Number.isFinite(date.getTime())?' · '+date.toLocaleDateString('fa-IR'):'')),el(d,'p','دلیل گزارش: '+row.reason));
  const actions=el(d,'div');actions.className='row report-actions';actions.style.cssText='flex-wrap:wrap;gap:8px';
  const active=()=>allowed(epoch)&&card.isConnected;
  const setBusy=flag=>{for(const control of actions.querySelectorAll('button'))control.disabled=flag;};
  const finish=()=>{card.remove();status.textContent=list.children.length?'':'گزارش باز وجود ندارد.';};
  const decide=async decision=>{
   if(!active())return;setBusy(true);
   try{const r=await db.rpc('pelak_category_report_moderate',{p_id:row.id,p_decision:decision});if(!active())return;if(r.error||r.data!==true)throw Error();finish();}
   catch{if(active()){status.textContent='ثبت نتیجه ناموفق بود. دوباره تلاش کن.';setBusy(false);}}
  };
  const show=async()=>{
   if(!active()||!idPattern.test(String(row.listing_id)))return;
   const box=el(d,'dialog');box.className='pelak-real-category-dialog';box.style.cssText='max-width:min(550px,94vw);max-height:88dvh;overflow:auto;direction:rtl;border:1px solid #dae2eb;border-radius:16px;padding:16px;color:#0b6174';
   const head=el(d,'div');head.className='row';head.style.cssText='justify-content:space-between;align-items:center';const heading=el(d,'h3','بررسی کامل آگهی'),close=button('بستن',()=>box.close());head.append(heading,close);
   const detail=el(d,'section'),message=el(d,'p','در حال دریافت آگهی…');message.setAttribute('role','status');
   box.append(head,message,detail);d.body.append(box);dialogs.add(box);box.addEventListener('close',()=>{dialogs.delete(box);box.remove()},{once:true});box.showModal();
   const live=()=>active()&&box.open&&box.isConnected;
   try{
    const reply=await db.from('pelak_category_listing_drafts').select('id,category,title,city,status,details,photo_paths,intent,amount_toman,created_at,moderation_note').eq('id',row.listing_id).maybeSingle();
    if(!live())return;const item=reply.data;if(reply.error||!item||item.id!==row.listing_id||item.category!==row.category)throw Error();
    heading.textContent=item.title;message.textContent='';detail.append(el(d,'p',[categoryLabels[item.category],item.city,reviewState[item.status]||'وضعیت نامشخص'].filter(Boolean).join(' · ')));
    if(item.amount_toman!==null&&item.amount_toman!==undefined&&Number.isFinite(Number(item.amount_toman)))detail.append(el(d,'p',Number(item.amount_toman).toLocaleString('fa-IR')+' تومان'));
    let fields;try{fields=JSON.parse(item.details)}catch{}
    if(fields&&typeof fields==='object'&&!Array.isArray(fields)){for(const [key,val] of Object.entries(fields)){if(typeof val==='string'||typeof val==='number')detail.append(el(d,'p',key+': '+val));}}
    else if(item.details)detail.append(el(d,'p',item.details));
    detail.append(el(d,'h4','تصاویر آگهی'));
    const gallery=el(d,'div');gallery.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';detail.append(gallery);
    const paths=Array.isArray(item.photo_paths)?item.photo_paths.slice(0,8):[];
    if(!paths.length)detail.append(el(d,'p','این آگهی عکس ندارد.'));
    else{
     const media=createCategoryMediaAPI(db);
     for(const path of paths){
      const cell=el(d,'div','در حال دریافت عکس…');gallery.append(cell);
      void media.preview(path,item.id).then(url=>{if(!live()||!cell.isConnected)return;const img=el(d,'img');img.src=url;img.alt='عکس آگهی';img.loading='lazy';img.style.cssText='width:100%;height:auto;max-height:260px;object-fit:contain;background:#f2f5f7;border-radius:8px';img.onerror=()=>{if(live())cell.textContent='عکس قابل نمایش نیست.';};cell.replaceChildren(img);}).catch(()=>{if(live())cell.textContent='عکس قابل نمایش نیست.';});
     }
    }
    const reasonHeading=el(d,'h4','دلیل گزارش');detail.append(reasonHeading,el(d,'p',row.reason));
    if(item.status!=='approved'){detail.append(el(d,'p','این آگهی دیگر در وضعیت انتشار نیست؛ فقط نتیجه گزارش قابل ثبت است.'));return;}
    const field=el(d,'label','دلیل تصمیم مدیریت (برای صاحب آگهی)');field.style.display='block';const reason=el(d,'textarea');reason.rows=3;reason.minLength=5;reason.maxLength=500;reason.placeholder='دلیل برگشت برای اصلاح یا حذف از نمایش عمومی را بنویس';reason.style.cssText='width:100%;padding:10px;border:1px solid #ccd8e3;border-radius:10px;font:inherit;box-sizing:border-box';field.append(reason);detail.append(field);
    const decisions=el(d,'div');decisions.className='row';decisions.style.cssText='flex-wrap:wrap;gap:8px';detail.append(decisions);
    let acting=false;
    const take=async decision=>{
     if(!live()||acting)return;const why=reason.value.trim();if(why.length<5||why.length>500){message.textContent='دلیل باید بین ۵ تا ۵۰۰ نویسه باشد.';reason.focus();return;}
     const expected=decision==='return'?'returned':'rejected';
     if(!win.confirm(decision==='return'?'آگهی از سایت خارج و برای اصلاح به صاحب آگهی برگشت داده شود؟':'آگهی از سایت حذف و بایگانی شود؟ صاحب آگهی نمی‌تواند همین آگهی را دوباره منتشر کند. تصاویر و گزارش محفوظ می‌مانند.'))return;
     acting=true;reason.disabled=true;for(const b of decisions.querySelectorAll('button'))b.disabled=true;close.disabled=true;message.textContent='در حال ثبت تصمیم…';
     try{
      const answer=await db.rpc('pelak_category_report_action_v1',{p_report_id:row.id,p_decision:decision,p_reason:why});
      if(!live())return;const result=answer.data;if(answer.error||result?.success!==true||result.report_id!==row.id||result.listing_id!==row.listing_id||result.listing_status!==expected)throw Error();
      win.dispatchEvent(new Event('pelak:listing-withdrawn'));finish();box.close();status.textContent=decision==='return'?'آگهی برای اصلاح برگشت داده شد.':'آگهی از سایت حذف و بایگانی شد.';
     }catch{if(live()){message.textContent='نتیجه تأیید نشد؛ وضعیت گزارش را به‌روزرسانی کن و دوباره بررسی کن.';reason.disabled=false;for(const b of decisions.querySelectorAll('button'))b.disabled=false;close.disabled=false;}}
     finally{acting=false;}
    };
    decisions.append(button('برگشت برای اصلاح',()=>void take('return'),'btn primary mini'),button('حذف آگهی از سایت',()=>void take('reject'),'btn outline mini'));
   }catch{if(live())message.textContent='دریافت جزئیات آگهی انجام نشد. دوباره تلاش کن.';}
  };
  actions.append(button('مشاهده و رسیدگی آگهی',()=>void show(),'btn primary mini'),button('بررسی شد',()=>void decide('reviewed')),button('رد گزارش',()=>void decide('dismissed')));card.append(actions);return card;
 }
 const load=async()=>{if(busy||closed||!canReview?.())return;const epoch=generation;busy=true;more.disabled=true;refresh.disabled=true;
  try{const r=await db.rpc('pelak_category_report_queue',cursor?{p_before_at:cursor.created_at,p_before_id:cursor.id}:{});if(!allowed(epoch))return;if(r.error||!Array.isArray(r.data))throw Error();const rows=r.data.slice(0,50);for(const row of rows){if(!idPattern.test(String(row.id))||!idPattern.test(String(row.listing_id)))throw Error();list.append(reportCard(row,epoch));}if(rows.length)cursor=rows.at(-1);more.hidden=r.data.length<=50;status.textContent=list.children.length?'':'گزارش باز وجود ندارد.';}
  catch{if(allowed(epoch)){status.textContent='دریافت گزارش‌ها انجام نشد.';more.hidden=false;more.textContent='تلاش دوباره';}}
  finally{busy=false;more.disabled=false;refresh.disabled=false;}
 };
 more.onclick=()=>void load();void load();return ()=>{closed=true;++generation;for(const box of dialogs){try{box.close()}catch{}box.remove();}dialogs.clear();root.replaceChildren();};
}
