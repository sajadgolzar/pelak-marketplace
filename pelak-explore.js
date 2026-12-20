(() => {
  'use strict';
  const API = 'https://pelakauto.ir/api/public-feed';
  const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const PAGESIZE=9, TTL=60000;
  const labels = {
    fa:['کشف خودرو','تازه‌ترین‌ها','کمترین کارکرد','کمترین قیمت تومانی','از میان حداکثر ۹ آگهی تازه؛ فقط موارد دارای اطلاعات قابل مقایسه.','در حال دریافت آگهی‌ها…','فعلاً آگهی فعالی برای نمایش نیست.','در این نمونه آگهی با این مشخصات نیست.','دریافت آگهی‌ها ممکن نشد.','تلاش دوباره','همهٔ آگهی‌ها','تومان','کیلومتر','قیمت توافقی'],
    en:['Discover cars','Newest','Lowest mileage','Lowest toman prices','From up to nine recent listings; only comparable details are ranked.','Loading listings…','No active listings to show.','No listings with these details in this selection.','Could not load listings.','Try again','All listings','toman','km','Negotiable'],
    ar:['اكتشف السيارات','الأحدث','أقل مسافة مقطوعة','أقل سعر بالتومان','من أحدث تسعة إعلانات كحد أقصى؛ تُرتب البيانات القابلة للمقارنة فقط.','جارٍ تحميل الإعلانات…','لا توجد إعلانات نشطة للعرض.','لا توجد إعلانات بهذه البيانات في هذه المجموعة.','تعذّر تحميل الإعلانات.','إعادة المحاولة','كل الإعلانات','تومان','كم','قابل للتفاوض'],
    ka:['აღმოაჩინე ავტომობილები','უახლესი','ყველაზე დაბალი გარბენი','ყველაზე დაბალი ფასი თუმანში','მაქსიმუმ ცხრა უახლესი განცხადებიდან; დალაგებულია მხოლოდ შესადარებელი მონაცემები.','განცხადებები იტვირთება…','აქტიური განცხადებები არ არის.','ამ არჩევანში ასეთი მონაცემები არ არის.','განცხადებები ვერ ჩაიტვირთა.','ხელახლა ცდა','ყველა განცხადება','თუმანი','კმ','შეთანხმებით']
  };
  const clean = (data, now=Date.now()) => {
    if(data?.v!==1 || !Array.isArray(data.rows) || data.rows.length>PAGESIZE) throw Error('feed');
    const seen=new Set(), output=[];
    for (const r of data.rows) {
      if(!r || !ID.test(r.id) || r.listing_status!=='published' || seen.has(r.id.toLowerCase()) ||
          (r.expires_at!=null && !(Date.parse(r.expires_at)>now))) continue;
      const title=typeof r.title==='string' ? r.title.trim().slice(0,160) : '';
      if(!title) continue;
      seen.add(r.id.toLowerCase());
      const number=(x,low)=> x!==null && x!==undefined && (typeof x==='number'||(typeof x==='string'&&x.trim()!=='')) && Number.isFinite(Number(x)) && Number(x)>=low ? Number(x) : null;
      output.push({id:r.id.toLowerCase(), title, city:typeof r.city==='string'?r.city.trim().slice(0,70):'',
        milestone:Date.parse(r.published_at)||Date.parse(r.created_at)||0, expiry:r.expires_at==null?Infinity:Date.parse(r.expires_at), mileage:number(r.mileage_km,0),
        price:r.currency==='IRR' && !r.price_negotiable ? number(r.price,1):null, negotiable:r.price_negotiable===true});
    }
    return output;
  };
  const category=(rows,k)=>k===1 ? rows.filter(r=>r.mileage!==null).sort((a,b)=>a.mileage-b.mileage || b.milestone-a.milestone) :
    k===2 ? rows.filter(r=>r.price!==null).sort((a,b)=>a.price-b.price || b.milestone-a.milestone) :
    [...rows].sort((a,b)=>b.milestone-a.milestone);
  if(typeof module!=='undefined' && module.exports){module.exports={clean,category};return;}
  let cached=null, fetchedAt=0, pending=null;
  function feed(force) {
    if(!force && cached && Date.now()-fetchedAt < TTL) return Promise.resolve(cached);
    if(pending) return pending;
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),6000);
    pending=fetch(API,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal})
      .then(r=>{if(!r.ok)throw Error('http');return r.json();})
      .then(result=>{cached=clean(result);fetchedAt=Date.now();return cached;})
      .finally(()=>{clearTimeout(timer);pending=null;});
    return pending;
  }
  const views=new WeakMap();
  function mount(root, options={}) {
    if(!root) return;
    const lang=Object.hasOwn(labels,options.lang)?options.lang:'fa', w=labels[lang], old=views.get(root);
    if(old?.lang===lang) {if(!old.loading && !old.error && Date.now()-fetchedAt>=TTL)old.refresh(false);return;}
    const v={lang,k:old?.k??0,loading:false,error:false};views.set(root,v);
    function el(tag,css,txt){
      const n=document.createElement(tag);if(css)n.className=css;if(txt)n.textContent=txt;return n;
    }
    const group=el('div','pelak-explore-filters');
    group.setAttribute('role','group');group.setAttribute('aria-label',w[0]);
    const status=el('p','pelak-explore-status');status.setAttribute('role','status');
    const list=el('ul','pelak-explore-list');list.setAttribute('aria-label',w[0]);
    const note=el('p','pelak-explore-note',w[4]);
    const all=el('a','pelak-explore-all',w[10]);all.href=options.listingsHref||'/';
    const retry=el('button','pelak-explore-retry',w[9]);retry.type='button';retry.hidden=true;
    const format=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
    const tabs=[0,1,2].map(k=>{
      const b=el('button','',w[k+1]);b.type='button';b.addEventListener('click',()=>{v.k=k;paint();});group.append(b);return b;
    });
    function paint() {
      tabs.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===v.k)));
      retry.hidden=!v.error;list.replaceChildren();
      if(v.loading){status.textContent=w[5];return;}
      if(v.error){status.textContent=w[8];return;}
      const active=(v.rows||[]).filter(r=>r.expiry>Date.now());
      const rows=category(active,v.k);
      status.textContent=rows.length?'':active.length?w[7]:w[6];
      for(const row of rows){
        const li=el('li','pelak-explore-card'), a=el('a'), title=el('strong','',row.title);
        a.href='https://pelakauto.ir/ads/'+row.id+'/';title.dir='auto';a.append(title);
        const facts=[row.city,row.mileage!==null?format.format(row.mileage)+' '+w[12]:'',row.price!==null?format.format(row.price/10)+' '+w[11]:row.negotiable?w[13]:''].filter(Boolean);
        if(facts.length){const metadata=el('span','',facts.join(' · '));metadata.dir='auto';a.append(metadata);}
        li.append(a);list.append(li);
      }
    }
    v.refresh=async force=>{
      if(v.loading) return;
      v.loading=true;v.error=false;paint();
      try{v.rows=await feed(force);}catch{v.error=true;}
      finally{v.loading=false;if(views.get(root)===v)paint();}
    };
    retry.addEventListener('click',()=>void v.refresh(true));
    root.classList.add('pelak-explore');root.lang=lang;root.dir=lang==='fa'||lang==='ar'?'rtl':'ltr';
    root.replaceChildren(el(options.inline?'h2':'h1','pelak-explore-title',w[0]),note,group,status,retry,list,all);
    void v.refresh(false);
  }
  window.pelakMountExplore=mount;
  for(const node of document.querySelectorAll('[data-pelak-explore-auto]')) mount(node,{lang:new URLSearchParams(location.search).get('lang')||document.documentElement.lang});
})();
