/* PELAK analytics UI. Requires supabase/pelak-analytics-views-20261104.sql.
   A random tab session is counted once per Tehran day; no IP/email/phone is stored. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const el=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value??'');return n;};
  const num=x=>Number(x||0).toLocaleString('fa-IR');
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  let sid=null;
  try{sid=sessionStorage.getItem('pelak_analytics_session_v1');
    if(!sid||!/^[a-f\d-]{36}$/i.test(sid)){sid=crypto.randomUUID();sessionStorage.setItem('pelak_analytics_session_v1',sid);}
  }catch(_){try{sid=crypto.randomUUID();}catch(_){}}
  async function client(){for(let i=0;i<48;i++){if(typeof db!=='undefined'&&db)return db;await sleep(250);}return null;}
  async function record(listingId=null){
    try{
      const c=await client();if(!c||!sid)return;
      const result=await c.auth.getSession();if(result.error)return;
      const me=result.data?.session?.user||null;
      if(me){const role=await c.rpc('pelak_my_admin_role');if(role.error||role.data)return;}
      await c.rpc('pelak_analytics_record',{p_visitor_key:sid,p_listing_id:listingId});
    }catch(_){/* Never block the site due to analytics. */}
  }
  const source = new URLSearchParams(location.search);
  let growthId;
  async function growth(event) {
    try {
      const c = await client();
      if (!c || !growthId) return false;
      const { error } = await c.rpc('pelak_growth_record', { p_event:event, p_visitor:growthId });
      return !error;
    } catch (_) { return false; }
  }
  try {
    const key = 'pelak_growth_browser_v1';
    growthId = localStorage.getItem(key) || crypto.randomUUID();
    localStorage.setItem(key, growthId);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Tehran' }).format(new Date());
    const sharedDay = localStorage.getItem('pelak_growth_share_day');
    if (sharedDay && sharedDay !== today) void growth('share_return');
    const ios = /iPhone|iPod|iPad/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && (navigator.standalone || matchMedia('(display-mode: standalone)').matches) &&
        !localStorage.getItem('pelak_growth_ios_seen')) {
      void growth('ios_launch').then(ok => { if (ok) localStorage.setItem('pelak_growth_ios_seen','1'); }).catch(() => {});
    }
    window.pelakTrackIosGuide = () => { if (ios) void growth('ios_guide'); };
    // Called by the native Android shell after the home page is ready.
    window.pelakTrackAndroidLaunch = () => {
      const androidApp = /Android/i.test(navigator.userAgent) &&
        (/; wv\)/i.test(navigator.userAgent) || /PelakNative/i.test(navigator.userAgent));
      if (!androidApp || localStorage.getItem('pelak_growth_android_seen')) return;
      void growth('android_launch').then(ok => {
        if (ok) localStorage.setItem('pelak_growth_android_seen','1');
      }).catch(() => {});
    };
    window.pelakTrackSharedOpen = row => {
      if (source.get('src') !== 'share' || source.get('listing') !== String(row.id)) return;
      void growth('share_open').then(ok => {
        if (ok && !localStorage.getItem('pelak_growth_share_day')) localStorage.setItem('pelak_growth_share_day', today);
      }).catch(() => {});
    };
  } catch (_) { /* Analytics remains optional when browser storage is unavailable. */ }
  void record();
  // A random browser ID is retained per origin, never an IP or personal identifier.
  let viewerKey=null;
  try {
    viewerKey=localStorage.getItem('pelak_listing_viewer_v2');
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(viewerKey||'')){
      viewerKey=crypto.randomUUID();localStorage.setItem('pelak_listing_viewer_v2',viewerKey);
    }
  } catch (_) { viewerKey=sid; }
  function listingSource(){
    const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    return standalone?(ios?'ios_pwa':'other_pwa'):(location.hostname.endsWith('.com')?'web_com':'web_ir');
  }
  async function recordOwnerMetric(listingId){
    try{
      const c=await client();if(!c)return;
      const session=await c.auth.getSession();if(session.error)return;
      await c.rpc('pelak_record_listing_view',{p_listing:listingId,p_visitor:viewerKey,p_source:listingSource()});
    }catch(_){/* Optional analytics never blocks listing display. */}
  }
  window.pelakTrackListingView=function(row){
    if(!row?.id||row.listing_status!=='published')return;
    void recordOwnerMetric(row.id);
    if(typeof user!=='undefined'&&user?.id===row.user_id)return;
    window.pelakTrackSharedOpen?.(row);
    void record(row.id);
  };
  const grid=$('adminListings');if(!grid?.parentNode)return;
  const panel=el('section','pelak-analytics-panel');panel.id='pelakAnalyticsPanel';panel.hidden=true;
  panel.dataset.adminPaneReady='1';
  panel.innerHTML=[
    '<div class="pa-head"><h3>📊 آمار پلاک</h3><p>آمار بازدید و دریافت برنامه؛ فقط برای مدیر اصلی</p></div>',
    '<div class="pa-actions"><label>بازه آماری <select id="paDays"><option value="7">۷ روز</option><option value="30" selected>۳۰ روز</option><option value="90">۹۰ روز</option><option value="365">یک سال</option><option value="730">دو سال</option><option value="1825">پنج سال</option><option value="3650">ده سال</option></select></label>',
    '<button type="button" id="paReload" class="btn outline mini">به‌روزرسانی آمار</button></div>',
    '<p id="paMsg" role="status" class="pa-note"></p>',
    '<div class="pa-metrics"><div>بازدید سایت<strong id="paSite">—</strong></div><div>بازدید آگهی‌ها<strong id="paListing">—</strong></div><div>کلیک دانلود اندروید<strong id="paAndroidClicks">—</strong></div></div>',
    '<details class="pa-section"><summary>روند روزانه</summary><p class="pa-note">۱۴ روز آخر بازه · به وقت ایران</p><p class="pa-legend"><span>بازدید سایت</span><span>بازدید آگهی‌ها</span></p><div id="paDaily" class="pa-daily"></div></details>',
    '<details class="pa-section"><summary>بازدید هر آگهی</summary><div class="pa-search"><input id="paSearch" type="search" aria-label="جست‌وجوی آگهی" placeholder="برند، مدل یا عنوان آگهی" maxlength="80"></div>',
    '<div class="pa-overflow"><table><thead><tr><th scope="col">آگهی</th><th scope="col">وضعیت</th><th scope="col">بازدید</th></tr></thead><tbody id="paRows"></tbody></table></div><div id="paPager" class="pa-pager"></div></details>',
    '<details class="pa-section"><summary>رشد وب‌اپ و اشتراک‌گذاری · ۳۰ روز</summary><div id="paGrowth" class="pa-growth"></div></details>',
    '<details class="pa-section"><summary>مسیر ثبت آگهی از گوگل</summary><p class="pa-note">فقط نشست‌های وب با ارجاع قابل تشخیص از گوگل، در همان تب و همان روز؛ شمار افراد یکتا یا کل کلیک‌های سرچ کنسول نیست. دادهٔ گذشته بازسازی نمی‌شود.</p><div id="paSaleFunnel" class="pa-growth" aria-live="polite"></div></details>',
    '<details class="pa-section" id="paHistoryDetails"><summary>وضعیت تاریخچه و شاخص بازار خودرو</summary><div id="paHistory" class="pa-growth"></div></details>',
    '<details class="pa-section" id="paToolsDetails"><summary>آمار و تنظیمات مرکز ابزارهای رایگان</summary><div id="paTools" class="pa-growth"></div></details>',
    '<details class="pa-section pa-method"><summary>آمار چطور شمرده می‌شود؟</summary><ul class="pa-note"><li>بازدید هر نشست مرورگر روزی یک‌بار برای سایت و یک‌بار برای هر آگهی ثبت می‌شود. این آمار شمار افراد یکتا نیست و بازدید ربات هم ممکن است.</li><li>کلیک روی لینک دانلود اندروید ثبت می‌شود؛ این رویداد به معنی تکمیل دانلود نیست.</li><li>اولین اجرای اپ بومی اندروید پس از آماده‌شدن صفحه اصلی، جداگانه ثبت می‌شود و نشانهٔ نصب و اجرای موفق است؛ نصب بدون اجرای اول قابل مشاهده نیست.</li></ul></details>'
  ].join('');
  const toggle=el('button','btn outline','📊 نمایش آمار');
  toggle.type='button';toggle.id='pelakAnalyticsToggle';toggle.hidden=true;
  toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',panel.id);
  toggle.style.cssText='margin:14px 0 8px;max-width:100%;width:fit-content;';
  grid.parentNode.insertBefore(toggle,grid);
  grid.parentNode.insertBefore(panel,grid);
  panel.classList.add('pa-collapsed');
  const style=el('style');style.id='pelakAnalyticsStyle';
  style.textContent='#pelakAnalyticsToggle[hidden],.pelak-analytics-panel[hidden],.pelak-analytics-panel.pa-collapsed{display:none!important}.pelak-analytics-panel{border:1px solid #d7e1ed;border-radius:16px;background:white;padding:15px;margin:18px 0;direction:rtl}.pa-head h3{margin:0;color:#142b4d}.pa-head p,.pa-note{font-size:12px;color:#617186;line-height:1.9}.pa-actions,.pa-search,.pa-pager{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:12px 0}.pa-actions select{min-width:80px;margin:0 6px}.pa-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.pa-metrics>div{background:#f2f6fa;border:1px solid #dbe4ed;padding:14px;border-radius:12px;color:#56697e;font-size:13px}.pa-metrics strong{display:block;font-size:26px;color:#132b4c}.pa-daily{border:1px solid #e0e7ef;border-radius:12px;padding:9px;display:grid;gap:6px}.pa-day{display:grid;grid-template-columns:60px minmax(0,1fr) 88px;gap:7px;align-items:center;font-size:11px}.pa-bars{display:flex;gap:2px;height:13px}.pa-bars i{display:block;border-radius:2px;min-width:0}.pa-bars .site{background:#31567e}.pa-bars .listing{background:#d0a25a}.pa-day output{text-align:left;color:#62738a}.pa-search h4{margin:8px 0}.pa-search input{flex:1;min-width:155px;padding:9px;border:1px solid #bdccdb;border-radius:9px}.pa-overflow{overflow:auto;border:1px solid #e2e8f0;border-radius:11px}.pa-overflow table{width:100%;border-collapse:collapse;min-width:290px}.pa-overflow th,.pa-overflow td{text-align:right;border-bottom:1px solid #e9eef3;padding:10px;font-size:12px}.pa-pager{justify-content:center}.pa-pager button{padding:7px 12px;border:1px solid #cad5e2;border-radius:8px;background:#f1f4f8;color:#10233f}.pa-pager button:disabled{opacity:.4}@media(max-width:520px){.pa-day{grid-template-columns:50px minmax(0,1fr) 70px;font-size:10px}}';
  style.textContent+=".pa-metrics{grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 0}.pa-metrics>div{padding:9px 7px;font-size:11.5px;line-height:1.5;overflow-wrap:anywhere}.pa-metrics strong{font-size:clamp(17px,5vw,25px);line-height:1.3;margin-top:3px}.pa-section{border:1px solid #e0e7ef;border-radius:11px;padding:9px 10px;margin:8px 0}.pa-section summary{cursor:pointer;font-weight:700;line-height:1.6;font-size:13px}.pa-section[open]>summary{margin-bottom:8px}.pa-legend{display:flex;flex-wrap:wrap;gap:12px;color:#42566e;font-size:12px}.pa-legend span:before{content:\"\";display:inline-block;width:8px;height:8px;border-radius:50%;margin-inline-end:5px;background:#31567e}.pa-legend span+span:before{background:#d0a25a}.pa-overflow table{min-width:0;table-layout:fixed}.pa-overflow th:first-child{width:50%}.pa-overflow th:last-child{width:18%}.pa-overflow th,.pa-overflow td{padding:8px 5px;overflow-wrap:anywhere}.pa-growth{display:grid;gap:5px;padding:6px 0}.pa-growth p{margin:0;display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12px}.pa-note:empty{display:none}.pa-method summary{font-weight:550;color:#42566e}";
  document.head.append(style);
  let page=1,token=0,debounce=null,owner=false,open=false;
  const days=$('paDays'),search=$('paSearch');
  const toolsDetails=$('paToolsDetails');let toolsToken=0;
  async function loadToolStats(){const seq=++toolsToken;const permitted=()=>owner&&open&&!panel.hidden&&toolsDetails.open&&seq===toolsToken;if(!permitted())return;const c=await client();if(!c||!permitted())return;try{const m=await import('/tools/admin.mjs?v=1');if(permitted())await m.mountToolsAdmin($('paTools'),c,Number(days.value)===7?7:30,permitted);}catch{if(permitted())$('paTools').textContent='دریافت آمار ابزارها ناموفق بود.';}}
  toolsDetails.addEventListener('toggle',()=>{if(toolsDetails.open)void loadToolStats();else{toolsToken++;$('paTools').replaceChildren();}});
  const historyDetails=$('paHistoryDetails');let historyToken=0;
  async function loadHistoryStats(){const seq=++historyToken;const permitted=()=>owner&&open&&!panel.hidden&&historyDetails.open&&seq===historyToken;if(!permitted())return;const c=await client();if(!c||!permitted())return;try{const m=await import('/prices/history/admin.mjs?v=1');if(permitted())await m.mountHistoryAdmin($('paHistory'),c,permitted);}catch{if(permitted())$('paHistory').textContent='دریافت تاریخچه ناموفق بود.';}}
  historyDetails.addEventListener('toggle',()=>{if(historyDetails.open)void loadHistoryStats();else{historyToken++;$('paHistory').replaceChildren();}});


  const labels={draft:'پیش‌نویس',published:'منتشرشده',archived:'بایگانی',sold:'فروخته‌شده'};
  function shortDate(d){try{return new Date(String(d)+'T12:00:00Z').toLocaleDateString('fa-IR',{month:'short',day:'numeric',timeZone:'Asia/Tehran'});}catch(_){return d;}}
  async function refresh(){
    if(panel.hidden||panel.classList.contains('pa-collapsed'))return;
    const id=++token,period=Number(days.value);if(toolsDetails.open)void loadToolStats();if(historyDetails.open)void loadHistoryStats();
    $('paMsg').textContent='در حال دریافت آمار…';
    for(const key of ['paSite','paListing','paAndroidClicks'])$(key).textContent='—';
    for(const key of ['paDaily','paRows','paPager','paGrowth','paSaleFunnel'])$(key).replaceChildren();
    try{
      const c=await client();if(!c)throw Error('اتصال Supabase برقرار نیست.');
      if(id!==token||!owner||!open)return;
      const funnel=$('paSaleFunnel'),funnelDays=period===7?7:30;
      funnel.textContent='در حال دریافت مسیر ثبت از گوگل…';
      void c.rpc('pelak_google_sale_funnel_report',{p_days:funnelDays}).then(({data:f,error})=>{
        if(id!==token||!owner||!open||panel.hidden)return;
        if(error||!f){funnel.textContent='این بخش از آمار دریافت نشد؛ دوباره تلاش کن.';return;}
        const heading=el('div','pa-note','بازه: '+num(funnelDays)+' روز اخیر · داده از '+shortDate(f.since));
        if(!Number(f.arrived)){funnel.replaceChildren(heading,el('div','pa-note','هنوز نشست قابل شمردنی از گوگل در این بازه ثبت نشده.'));return;}
        const metrics=[
          ['ورود از گوگل',f.arrived],['شروع ثبت',f.started],['ارسال موفق برای بررسی',f.submitted],
          ['تا عکس خودرو، بدون ارسال',f.at_photos],['تا مشخصات، بدون ارسال',f.at_details],
          ['تا قیمت و موقعیت، بدون ارسال',f.at_price],['تا مرور یا ارسال، بدون ارسال موفق',f.at_review]
        ].map(([label,value])=>{const row=el('p');row.append(el('span','',label),el('strong','',num(value)));return row;});
        const note=el('div','pa-note','«بدون ارسال» یعنی تا زمان مشاهدهٔ گزارش ارسال نشده؛ ممکن است کاربر هنوز مشغول ثبت باشد.');
        funnel.replaceChildren(heading,...metrics,note);
      }).catch(()=>{if(id===token&&owner&&open&&!panel.hidden)funnel.textContent='این بخش از آمار دریافت نشد؛ دوباره تلاش کن.';});
      void c.rpc('pelak_growth_counts').then(({data:g,error}) => {
        if(error || !g || id!==token || panel.hidden) return;
        const rate = g.share_cohort ? num(Math.round(100*g.share_returned/g.share_cohort))+'٪' : 'داده کافی نیست';
        const rows=[
          ['بازکردن راهنمای نصب آیفون',num(g.ios_guide)],
          ['اولین اجرای وب‌اپ آیفون',num(g.ios_launch)],
          ['اولین اجرای اپ اندروید',num(g.android_launch)],
          ['بازدید از لینک اشتراک',num(g.share_open)],
          ['بازگشت هفت‌روزه',rate]
        ];
        $('paGrowth').replaceChildren(...rows.map(([label,value])=>{
          const row=el('p');row.append(el('span','',label),el('strong','',value));return row;
        }));
      }).catch(() => {});

      void (async () => {
        try {
          const result = await c.rpc('pelak_android_download_click_count', {p_days:period});
          if (id === token && !panel.hidden && !result.error) $('paAndroidClicks').textContent=num(result.data);
        } catch (_) {
          // Download analytics can fail independently of visit analytics.
        }
      })();
      const r=await c.rpc('pelak_analytics_report',{p_days:period,p_page:page,p_search:search.value.trim()});
      if(r.error)throw r.error;if(id!==token||panel.hidden)return;
      const data=r.data||{};
      $('paSite').textContent=num(data.site_views);$('paListing').textContent=num(data.listing_views);
      const holder=$('paDaily');holder.replaceChildren();
      const sample=Array.isArray(data.daily)?data.daily.slice(-14):[];
      if(!sample.length)holder.append(el('p','pa-note','داده‌ای برای روند روزانهٔ این بازه ثبت نشده.'));
      const max=Math.max(1,...sample.map(x=>Number(x.site_views||0)+Number(x.listing_views||0)));
      for(const d of sample){
        const row=el('div','pa-day'),bars=el('div','pa-bars');
        const a=el('i','site'),b=el('i','listing');
        a.style.width=(100*Number(d.site_views||0)/max)+'%';
        b.style.width=(100*Number(d.listing_views||0)/max)+'%';
        bars.append(a,b);
        bars.setAttribute('aria-hidden','true');
        const count=el('output','',num(d.site_views)+' / '+num(d.listing_views));
        count.setAttribute('aria-label',num(d.site_views)+' بازدید سایت، '+num(d.listing_views)+' بازدید آگهی‌ها');
        row.append(el('span','',shortDate(d.day)),bars,count);
        holder.append(row);
      }
      const tbody=$('paRows');tbody.replaceChildren();
      const list=Array.isArray(data.listings)?data.listings:[];
      for(const x of list){const tr=el('tr');tr.append(el('td','',x.title||'بدون عنوان'),el('td','',labels[x.listing_status]||x.listing_status||'—'),el('td','',num(x.views)));tbody.append(tr);}
      if(!list.length){const tr=el('tr'),td=el('td','','آگهی‌ای پیدا نشد.');td.colSpan=3;tr.append(td);tbody.append(tr);}
      const pages=$('paPager'),last=Math.max(1,Math.ceil(Number(data.listings_total||0)/20));pages.replaceChildren();
      const prev=el('button','','قبلی'),next=el('button','','بعدی');prev.type=next.type='button';
      prev.disabled=page<=1;next.disabled=page>=last;
      prev.onclick=()=>{page=Math.max(1,page-1);void refresh();};next.onclick=()=>{page=Math.min(last,page+1);void refresh();};
      pages.append(prev,el('span','', 'صفحه '+num(page)+' از '+num(last)),next);
      $('paMsg').textContent='';
    }catch(e){if(id!==token)return;$('paMsg').textContent='آمار دریافت نشد. دوباره تلاش کنید.';}
  }
  function setOpen(value){
    const next=owner&&value;
    if(next===open)return;
    open=next;
    panel.classList.toggle('pa-collapsed',!open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?'📊 بستن آمار':'📊 نمایش آمار';
    if(open)void refresh();
    else{token++;clearTimeout(debounce);}
  }
  function setRole(role){
    owner=role==='super_admin';toggle.hidden=!owner;panel.hidden=!owner;
    if(!owner){
      setOpen(false);
      for(const key of ['paDaily','paRows','paPager','paGrowth','paSaleFunnel','paTools','paHistory'])$(key).replaceChildren();
      for(const key of ['paSite','paListing','paAndroidClicks'])$(key).textContent='—';
    }else if(panel.dataset.adminIntegrated&&panel.closest('.pelak-admin-pane:not([hidden])'))setOpen(true);
  }
  toggle.onclick=()=>setOpen(!open);
  window.addEventListener('pelak:admin-section',e=>{
    if(panel.dataset.adminIntegrated)setOpen(e.detail?.section==='stats');
  });
  window.addEventListener('pelak:admin-role',e=>setRole(e.detail?.role));
  $('paReload').onclick=()=>void refresh();
  days.onchange=()=>{page=1;void refresh();};
  search.addEventListener('input',()=>{clearTimeout(debounce);debounce=setTimeout(()=>{page=1;void refresh();},400);});
  void (async()=>{const c=await client();if(!c)return;try{const session=await c.auth.getSession();const uid=session.data?.session?.user?.id;if(session.error||!uid)return;const r=await c.rpc('pelak_my_admin_role');const current=await c.auth.getSession();if(!r.error&&!current.error&&current.data?.session?.user?.id===uid)setRole(r.data);}catch(_){}})();
})();
