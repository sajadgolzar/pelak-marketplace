/* Owner-only infrastructure snapshot dashboard. Server RPC enforces the role. */
(function(){
 const root=document.getElementById('adminOwnerTools');if(!root)return;
 const section=document.createElement('section');section.id='pelakOwnerHealth';section.dir='rtl';
 const title=document.createElement('h3');title.textContent='سلامت زیرساخت پلاک';
 const hint=document.createElement('p');hint.className='hint';hint.textContent='نمونه‌های ساعتی؛ وضعیت در لحظه نیست. فقط مدیر اصلی.';
 const refresh=document.createElement('button');refresh.type='button';refresh.className='btn outline mini';refresh.textContent='دریافت وضعیت زیرساخت';
 const status=document.createElement('p');status.setAttribute('role','status');
 const output=document.createElement('div');output.className='row';output.style.cssText='flex-wrap:wrap;gap:8px';
 const warnings=document.createElement('div');warnings.setAttribute('role','status');
 const history=document.createElement('details');const summary=document.createElement('summary');summary.textContent='تاریخچه ۲۴ نمونه اخیر';history.append(summary);
 const historyRows=document.createElement('div');history.append(historyRows);
 section.append(title,hint,refresh,status,output,warnings,history);root.append(section);
 let generation=0,allowed=false,ownerId=null;
 const fmt=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('fa-IR'):'نامشخص';
 const mb=n=>typeof n==='number'&&Number.isFinite(n)?(n/1000000).toLocaleString('fa-IR',{maximumFractionDigits:2})+' MB':'نامشخص';
 const current=()=>typeof user!=='undefined'?user?.id:null;
 function clear(){generation++;output.replaceChildren();warnings.replaceChildren();historyRows.replaceChildren();history.open=false;status.textContent='';refresh.disabled=false;}
 function updateRole(role){const id=current();allowed=role==='super_admin'&&!!id;ownerId=allowed?id:null;clear();section.hidden=!allowed;}
 window.pelakSyncOwnerHealth=updateRole;
 // Keep cached older shells compatible during rollout.
 if(window.pelakLazyOwnerHealthV2!==true)window.addEventListener('pelak:admin-role',e=>updateRole(e.detail?.role));
 function node(parent,label,value){const p=document.createElement('p');p.className='badge';p.textContent=label+': '+value;parent.append(p);}
 function paint(data){
  const latest=data?.latest,m=latest?.metrics;if(!m)throw Error('نمونه سلامت در دسترس نیست.');
  const stamp=Date.parse(latest.captured_at);if(!Number.isFinite(stamp))throw Error('زمان نمونه معتبر نیست.');
  status.textContent='آخرین نمونه: '+new Date(stamp).toLocaleString('fa-IR');
  node(output,'دیتابیس',mb(m.database_bytes));node(output,'اتصالات',fmt(m.client_connections)+' / '+fmt(m.max_connections));
  node(output,'فضای فایل',mb(m.storage?.bytes));node(output,'تعداد فایل',fmt(m.storage?.objects));
  node(output,'آگهی جدید ۲۴ ساعت',fmt(m.listings?.new_24h));node(output,'آگهی منتشرشده',fmt(m.listings?.published));
  node(output,'پیش‌نویس',fmt(m.listings?.draft));node(output,'اعلان اندروید در صف',fmt(m.push?.pending));
  node(output,'اعلان دارای خطای فعال',fmt(m.push?.errors));node(output,'در انتظار ثبت دستگاه',fmt(m.push?.waiting_device));node(output,'پایان تلاش‌های ناموفق',fmt(m.push?.exhausted));node(output,'منقضی‌شده',fmt(m.push?.expired));node(output,'ارسال موفق ۷ روز',fmt(m.push?.sent_7d));node(output,'صف انقضا',fmt(m.expiry_pending));node(output,'صف پشتیبانی',fmt(m.support_pending));
  node(output,'گزارش خطای باز',fmt(m.bug_reports_open));node(output,'وظایف فعال',fmt(m.cron_active));node(output,'خطای زمان‌بندی ۲۴ ساعت',fmt(m.cron_failed_24h));
  const alert=[];
  if(Date.now()-stamp>2*3600000)alert.push('نمونه سلامت قدیمی است؛ وظیفه ثبت ساعتی را بررسی کن.');
  if(m.max_connections>0&&m.client_connections/m.max_connections>=.8)alert.push('اتصالات کلاینت به آستانه پیشنهادی ۸۰٪ نزدیک شده‌اند.');
  if(m.push?.errors>0)alert.push('اعلان اندروید دارای خطای ثبت‌شده است.');
  if(m.push?.exhausted>0){const p=document.createElement('p');p.className='hint';p.textContent='اعلان‌های پایان‌یافته در تاریخچه حفظ شده‌اند و دوباره ارسال نمی‌شوند.';warnings.append(p);}
  if(m.cron_failed_24h>0)alert.push('وظایف زمان‌بندی‌شده ناموفق ثبت شده‌اند.');
  if(m.storage?.unknown_size>0)alert.push('حجم برخی فایل‌ها نامشخص است.');
  for(const text of alert){const p=document.createElement('p');p.className='notice error';p.textContent=text;warnings.append(p);}
  if(!alert.length){const p=document.createElement('p');p.className='hint';p.textContent='در شاخص‌های بررسی‌شده هشدار فعالی نیست؛ این به معنی سلامت قطعی همه سرویس‌ها نیست.';warnings.append(p);}
  for(const item of (Array.isArray(data.history)?data.history.slice(-24):[])){const h=item?.metrics;if(!h)continue;node(historyRows,new Date(item.captured_at).toLocaleString('fa-IR'),mb(h.database_bytes)+' — اتصالات '+fmt(h.client_connections)+' — خطای اعلان '+fmt(h.push?.errors));}
 }
 refresh.onclick=async()=>{
  if(!allowed||!ownerId||current()!==ownerId)return;
  clear();const request=generation,id=ownerId;refresh.disabled=true;status.textContent='در حال دریافت…';
  try{const {data,error}=await db.rpc('pelak_owner_health_v1');
   if(request!==generation||!allowed||current()!==id)return;
   if(error)throw error;paint(data);
  }catch(_){if(request===generation&&allowed&&current()===id){output.replaceChildren();warnings.replaceChildren();historyRows.replaceChildren();status.textContent='دریافت وضعیت ممکن نیست. اتصال یا مجوز مدیریت را بررسی کن.';}}
  finally{if(request===generation)refresh.disabled=false;}
 };
 section.hidden=true;
})();
