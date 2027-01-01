/* Progressive analytics report UI, loaded only in the existing homepage analytics asset. */
(function(){
'use strict';
const statusLabel={published:'منتشرشده',approved:'تأییدشده',draft:'پیش‌نویس',archived:'بایگانی',expired:'منقضی',needs_revision:'بازگشت برای اصلاح',rejected:'ردشده',pending:'در انتظار تأیید',sold:'فروخته‌شده'};
const num=n=>Number.isFinite(Number(n))&&n!==null?Number(n).toLocaleString('fa-IR'):'—';
const pct=(i,d)=>Number(i)>0?(100*Number(d||0)/Number(i)).toLocaleString('fa-IR',{maximumFractionDigits:1})+'٪':'—';
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const a=el('button','pm3-button',label);a.type='button';a.onclick=fn;return a;};
const categoryLabels={auto:'وسایل نقلیه',vehicle:'وسایل نقلیه',motorcycle:'موتورسیکلت',motor:'موتورسیکلت',parts:'لوازم یدکی',goods:'کالاها',job:'کاریابی',property:'املاک',services:'خدمات',business:'کسب‌وکار',storefront:'فروشگاه',showroom:'نمایشگاه خودرو',art:'هنر و صنایع دستی',jobs:'کاریابی',newspaper:'روزنامه',other:'سایر'};
function installStyle(){if(document.getElementById('pm3-css'))return;const s=el('style');s.id='pm3-css';s.textContent=`
.pm3{direction:rtl;text-align:right;font:inherit;color:#25332d;line-height:1.55;border:1px solid #dce5df;border-radius:14px;background:#fff;padding:12px;margin:12px 0}.pm3 *{box-sizing:border-box}.pm3 h3{margin:0;color:#173b2d;font-size:17px}.pm3 h4{margin:12px 0 6px;font-size:14px}.pm3-note{font-size:12px;color:#51655a;margin:5px 0}.pm3-badge{display:inline-block;background:#e6f4eb;color:#166440;border-radius:6px;padding:3px 7px;font-size:11px;font-weight:bold}.pm3-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}.pm3 label{display:grid;gap:3px;font-size:12px;min-width:0}.pm3 input,.pm3 select,.pm3-button{font:inherit;font-size:13px;border:1px solid #b8c8be;background:#fff;color:#254437;border-radius:8px;min-height:44px;padding:7px;min-width:0;max-width:100%}.pm3-button{cursor:pointer;background:#edf6ef;font-weight:700}.pm3-button:disabled{opacity:.45;cursor:default}.pm3-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.pm3-tile{background:#f0f7f2;border:1px solid #e0ede4;padding:9px 5px;border-radius:9px;font-size:11px;overflow-wrap:anywhere}.pm3-tile strong{display:block;color:#126942;font-size:clamp(17px,5vw,25px);font-variant-numeric:tabular-nums}.pm3-trend{display:grid;gap:4px}.pm3-band{display:grid;grid-template-columns:64px minmax(0,1fr) 77px;align-items:center;font-size:11px;gap:4px}.pm3-bars{display:grid;gap:2px}.pm3-bars i{height:5px;border-radius:3px;background:#91c7a6}.pm3-bars i+i{background:#167747}.pm3-table{display:grid;gap:5px;margin:8px 0}.pm3-row{border:1px solid #dce5df;border-radius:9px;padding:8px}.pm3-row summary{cursor:pointer;font-size:13px;font-weight:bold;overflow-wrap:anywhere}.pm3-row .pm3-rowstats{display:flex;flex-wrap:wrap;gap:5px 12px;color:#416451;font-size:12px;margin:5px 0 0;font-weight:400}.pm3-row .pm3-note{overflow-wrap:anywhere}.pm3-pager{display:flex;gap:8px;align-items:center;justify-content:center}.pm3-legacy{border-top:1px solid #dce5df;padding-top:8px}.pm3 details{min-width:0}.pm3 .pm3-legacy summary{font-size:12px;cursor:pointer}.pm3 [hidden]{display:none!important}.pm3:focus-within{scroll-margin:10px}
.pm3-detail-panel{padding-top:7px;min-width:0}.pm3-detail-panel .pm3-trend{max-height:340px;overflow:auto;overscroll-behavior:contain}.pm3-detail-panel:empty{display:none}
@media(min-width:650px){.pm3-filters{grid-template-columns:repeat(4,minmax(0,1fr))}}
`;document.head.append(s);}
function mount(host,c,{owner=false,isActive=()=>host.isConnected}={}){
 installStyle();let seq=0,loaded=false,cursors=[null],page=0,nextCursor=null,disposed=false,delay,authSubscription=null,authKnown=false,authActor=null;
 const root=el('section','pm3');root.append(el('span','pm3-badge','آمار جدید · واقعی'),el('h3','',owner?'آمار آگهی‌های من':'عملکرد آگهی‌های پلاک'),el('p','pm3-note','نمایش کارت و ورود به جزئیات جداگانه شمرده می‌شوند. آمار قدیمی به این اعداد اضافه نشده است. ورود مستقیم به جزئیات ممکن است نسبت را از ۱۰۰٪ بیشتر کند.'));
 const filters=el('div','pm3-filters');function field(name,input){const label=el('label','',name);label.append(input);filters.append(label);return input;}
 const select=(pairs)=>{const s=el('select');for(const [v,t] of pairs){const a=el('option','',t);a.value=v;s.append(a);}return s;};
 const days=field('بازه گزارش',select([[7,'۷ روز'],[30,'۳۰ روز'],[90,'۹۰ روز']]));days.value='30';
 const cat=field('دسته',select([['','همه دسته‌ها'],...Object.entries(categoryLabels).filter(([k])=>k!=='vehicle')]));
 const city=field('شهر',el('input'));city.placeholder='همه شهرها';city.maxLength=80;const cityOptions=el('datalist');cityOptions.id=owner?'pm3-owner-cities':'pm3-admin-cities';city.setAttribute('list',cityOptions.id);city.parentNode.append(cityOptions);
 const search=field('جستجوی آگهی',el('input'));search.type='search';search.placeholder='عنوان آگهی';search.maxLength=80;
 const sort=field('مرتب‌سازی',select([['details','پربازدیدترین'],['details_asc','کم‌بازدیدترین'],['impressions','بیشترین نمایش'],['impressions_asc','کمترین نمایش'],['newest','جدیدترین']]));
 if(owner)for(const e of [cat,city,search,sort])e.parentNode.hidden=true;
 const reload=btn('به‌روزرسانی',()=>reset());filters.append(reload);root.append(filters);
 const state=el('p','pm3-note');state.setAttribute('role','status');root.append(state);
 const metrics=el('div','pm3-metrics'),trend=el('details'),breakdowns=el('details'),list=el('div','pm3-table'),pager=el('div','pm3-pager'),legacy=el('p','pm3-note pm3-legacy');
 const trendBody=el('div','pm3-trend'),breakdownBody=el('div','pm3-table');trend.append(el('summary','','روند روزانه (۱۴ روز اخیر)'),trendBody);breakdowns.append(el('summary','','تفکیک دسته و شهر'),breakdownBody);if(owner)breakdowns.hidden=true;
 root.append(metrics,trend,breakdowns,el('h4','','آگهی‌ها'),list,pager,legacy);host.append(root);
 function tile(label,value){const d=el('div','pm3-tile',label);d.append(el('strong','',value));return d;}
 function clear(){metrics.replaceChildren();list.replaceChildren();pager.replaceChildren();trendBody.replaceChildren();breakdownBody.replaceChildren();legacy.textContent='';}
 function reset(){page=0;cursors=[null];nextCursor=null;void load();}
 function active(n){return !disposed&&n===seq&&root.isConnected&&isActive();}
 async function load(){const n=++seq;clear();reload.disabled=true;state.textContent='در حال دریافت آمار…';try{
 if(!window.PelakMetricsV3?.canUseClient?.(c)){state.textContent='آمار جدید هنوز فعال نشده است؛ گزارش‌های قبلی بدون تغییر در دسترس‌اند.';return;}
 const args={p_days:Number(days.value),p_after:cursors[page]||null,p_limit:20};
 if(!owner)Object.assign(args,{p_category:cat.value,p_city:city.value.trim(),p_search:search.value.trim(),p_sort:sort.value});
 const res=await c.rpc(owner?'pelak_metrics_v3_owner_report':'pelak_metrics_v3_admin_report',args);if(!active(n))return;
 if(res.error){const absent=['PGRST202','42883'].includes(res.error.code);state.textContent=absent?'آمار جدید هنوز فعال نشده است؛ گزارش‌های قبلی بدون تغییر در دسترس‌اند.':'آمار دریافت نشد؛ دوباره تلاش کنید.';return;}
 if(!res.data?.summary)throw Error('invalid report');loaded=true;const d=res.data,s=d.summary;
 if(!city.value&&!owner){cityOptions.replaceChildren(...(d.cities||[]).slice(0,50).filter(x=>x.city).map(x=>{const a=el('option');a.value=x.city;return a;}));}
 if(!cat.value&&!owner){for(const x of (d.categories||[]).slice(0,50)){if(x.category&&![...cat.options].some(o=>o.value===x.category)){const o=el('option','',categoryLabels[x.category]||x.category);o.value=x.category;cat.append(o);}}}
 metrics.replaceChildren(tile('نمایش کارت',num(s.impressions)),tile('بازدید جزئیات',num(s.details)),tile('نسبت بازدید به نمایش',pct(s.impressions,s.details)));
 state.textContent='تعداد آگهی‌های مطابق فیلتر: '+num(s.listing_total)+' · محاسبه بر اساس بازه و فیلتر انتخابی';
 if(d.tracking_started_at){const started=new Date(d.tracking_started_at);if(Number.isFinite(started.getTime()))state.textContent+=' · ثبت آمار جدید از '+started.toLocaleDateString('fa-IR',{timeZone:'Asia/Tehran'});}
 for(const x of (d.trend||[]).slice(-14)){const band=el('div','pm3-band'),bars=el('div','pm3-bars'),i=el('i'),j=el('i'),max=Math.max(1,...(d.trend||[]).slice(-14).flatMap(y=>[Number(y.impressions)||0,Number(y.details)||0]));i.style.width=100*Number(x.impressions||0)/max+'%';j.style.width=100*Number(x.details||0)/max+'%';bars.append(i,j);const t=el('span','',num(x.impressions)+' / '+num(x.details));t.setAttribute('aria-label',num(x.impressions)+' نمایش و '+num(x.details)+' بازدید جزئیات');band.append(el('span','',new Date(x.day+'T12:00:00Z').toLocaleDateString('fa-IR',{month:'short',day:'numeric'})),bars,t);trendBody.append(band);}
 if(!(d.trend||[]).length)trendBody.append(el('p','pm3-note','داده‌ای ثبت نشده است.'));
 for(const [caption,rows,key] of [['دسته',d.categories,'category'],['شهر',d.cities,'city']]){breakdownBody.append(el('h4','',caption));for(const x of (rows||[]).slice(0,50)){const b=el('div','pm3-row');b.append(el('strong','',categoryLabels[x[key]]||x[key]||'نامشخص'),el('p','pm3-note',num(x.listing_total)+' آگهی · '+num(x.impressions)+' نمایش · '+num(x.details)+' بازدید'));breakdownBody.append(b);}}
 const rows=Array.isArray(d.rows)?d.rows.slice(0,20):[];for(const x of rows){const a=el('details','pm3-row'),label=el('summary','',x.title||'بدون عنوان'),stats=el('div','pm3-rowstats');stats.append(el('span','',num(x.impressions)+' نمایش'),el('span','',num(x.details)+' بازدید'),el('span','',pct(x.impressions,x.details)));label.append(stats);a.append(label,el('p','pm3-note',[(categoryLabels[x.category]||x.category),x.city,statusLabel[x.listing_status]||x.listing_status].filter(Boolean).join(' · ')),el('p','pm3-note','بازدید قدیمی: '+num(x.legacy_views)));
 const plot=el('div','pm3-detail-panel');plot.setAttribute('aria-live','polite');const detailButton=btn('جزئیات و روند همین آگهی',detailLoad);a.append(detailButton,plot);list.append(a);
 let detailBusy=false,detailLoaded=false;
 async function detailLoad(){
  if(detailBusy||detailLoaded||!active(n)||!a.isConnected)return;
  if(!window.PelakMetricsV3?.canUseClient?.(c)){plot.textContent='آمار دقیق این آگهی فعلاً در دسترس نیست.';return;}
  if(!['vehicle','category','storefront','showroom'].includes(x.kind)||!(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x.listing_id||''))){plot.textContent='شناسه آگهی معتبر نیست.';return;}
  detailBusy=true;detailButton.disabled=true;plot.textContent='در حال دریافت آمار همین آگهی…';
  try{
   const args={p_days:Number(days.value),p_kind:x.kind,p_listing_id:x.listing_id,p_limit:1};
   const rr=await c.rpc(owner?'pelak_metrics_v3_owner_report':'pelak_metrics_v3_admin_report',args);
   if(!active(n)||!a.isConnected)return;
   const data=rr.data,only=data?.rows?.[0];
   if(rr.error||!data?.summary||Number(data.summary.listing_total)!==1||data.rows.length!==1||only.kind!==x.kind||only.listing_id!==x.listing_id||!Array.isArray(data.trend))throw Error('unavailable');
   const result=el('div','pm3-metrics');result.append(tile('نمایش همین کارت',num(data.summary.impressions)),tile('ورود به جزئیات',num(data.summary.details)),tile('بازدید قدیمی، جداگانه',num(only.legacy_views)));
   const cap=el('p','pm3-note','روند روزانه همین آگهی · '+num(data.trend.length)+' روز');
   const chart=el('div','pm3-trend'),history=data.trend.slice(-90),max=Math.max(1,...history.flatMap(y=>[Number(y.impressions)||0,Number(y.details)||0]));
   for(const y of history){const row=el('div','pm3-band'),bars=el('div','pm3-bars'),i=el('i'),j=el('i');i.style.width=100*Number(y.impressions||0)/max+'%';j.style.width=100*Number(y.details||0)/max+'%';bars.append(i,j);const dt=new Date(y.day+'T12:00:00Z');row.append(el('span','',Number.isFinite(dt.getTime())?dt.toLocaleDateString('fa-IR',{month:'short',day:'numeric'}):'—'),bars,el('span','',num(y.impressions)+' / '+num(y.details)));chart.append(row);}
   plot.replaceChildren(result,cap,chart);detailLoaded=true;detailButton.hidden=true;
  }catch{if(active(n)&&a.isConnected)plot.textContent='دریافت آمار دقیق این آگهی ممکن نشد؛ دوباره تلاش کنید.';}
  finally{detailBusy=false;if(active(n)&&a.isConnected)detailButton.disabled=false;}
 }}
 if(!rows.length)list.append(el('p','pm3-note','آگهی‌ای با این فیلتر پیدا نشد.'));
 nextCursor=d.cursor||null;const prev=btn('قبلی',()=>{if(page>0){page--;void load();}}),next=btn('بعدی',()=>{if(nextCursor){cursors[page+1]=nextCursor;page++;void load();}});prev.disabled=page===0;next.disabled=!nextCursor;pager.append(prev,el('span','pm3-note','صفحه '+num(page+1)),next);
 legacy.textContent=owner?'بازدیدهای قبلی حساب شما در این بازه: '+num(d.legacy_owner_views)+' · گزارش قدیمی و سایر تعامل‌ها در پایین صفحه جداگانه باقی می‌ماند.':'آمار قدیمی (جداگانه): '+num(s.legacy_site_views)+' بازدید سایت · '+num(s.legacy_listing_views)+' بازدید آگهی';
 }catch{if(active(n))state.textContent='آمار دریافت نشد؛ دوباره تلاش کنید.';}finally{if(active(n))reload.disabled=false;}}
 for(const f of [days,cat,sort])f.onchange=reset;for(const f of [search,city])f.oninput=()=>{clearTimeout(delay);delay=setTimeout(reset,350);};
 function dispose(){if(disposed)return;disposed=true;seq++;clearTimeout(delay);authSubscription?.unsubscribe?.();root.remove();}
 try{const subscription=c.auth?.onAuthStateChange?.((_,session)=>{const uid=session?.user?.id||null;if(!authKnown){authKnown=true;authActor=uid;return;}if(uid!==authActor)dispose();});authSubscription=subscription?.data?.subscription||null;}catch{}
 void load();return {refresh:reset,dispose,get loaded(){return loaded;}};
}
if(window.PelakMetricsV3)window.PelakMetricsV3.mount=mount;
})();
