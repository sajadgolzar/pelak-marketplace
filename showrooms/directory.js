/* Public-only directory. This is the same publishable key already used by the public homepage. */
(() => {
  'use strict';
  const api = "https://wzhnkciopeqdbnbknwun.supabase.co/rest/v1/rpc/pelak_public_showroom_directory";
  const publicKey = "sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d";
  const status = document.getElementById('showroom-status');
  const cards = document.getElementById('showroom-cards');
  const retry = document.getElementById('showroom-retry');
  if (!status || !cards || !retry) return;
  const fa = new Intl.NumberFormat('fa-IR');
  const el = (tag, cls, label) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (label !== undefined) node.textContent = label;
    return node;
  };
  const rail = document.getElementById('showroom-rail');
  const search = document.getElementById('showroom-search');
  const searchWrap = document.getElementById('showroom-search-wrap');
  const normalize = value => String(value).normalize('NFKC').toLocaleLowerCase()
    .replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u064b-\u065f\u0670\u0640]/g,'')
    .replace(/[\s\u200c\u200d]+/g,' ').trim();
  let entries = [];
  const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  const avatarPath = new RegExp('^(' + UUID + ')/avatar-(?:[0-9]{13}-[a-z0-9]{4,12}|' + UUID + ')\\.jpg$');
  function addAvatar(row, name, slug) {
    const avatar = el('span', 'showroom-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    const initials = name.split(/\s+/).slice(0, 2).map(s => Array.from(s)[0] || '').join('');
    avatar.textContent = initials.toLocaleUpperCase();
    const match = row.verified === true && typeof row.avatar_path === 'string' && avatarPath.exec(row.avatar_path);
    if (!match || slug !== 'showroom-' + match[1].replace(/-/g, '') || navigator.connection?.saveData) return avatar;
    const img = document.createElement('img');
    img.loading = 'lazy'; img.decoding = 'async'; img.width = 44; img.height = 44; img.alt = '';
    img.addEventListener('load', () => img.classList.add('ready'), {once:true});
    img.addEventListener('error', () => img.remove(), {once:true});
    img.src = new URL('/storage/v1/render/image/public/pelak-showrooms/' + row.avatar_path + '?width=280&height=280&resize=contain&quality=60', api).href;
    avatar.append(img);
    return avatar;
  }
  const compact = matchMedia('(max-width:620px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let inView = !('IntersectionObserver' in window), rotation = 0;
  let busy = false, hovering = false, touching = false, resumeAt = 0;
  function distance() {
    return compact.matches ? rail.scrollHeight - rail.clientHeight : rail.scrollWidth - rail.clientWidth;
  }
  function stopTimer() { clearTimeout(rotation); rotation = 0; }
  function updateRotation() {
    if (!rail) return;
    stopTimer();
    const several = entries.filter(e => !e.card.hidden).length > 1;
    const overflow = several && distance() > 5;
    rail.tabIndex = overflow ? 0 : -1;
    if (busy || reduced.matches || hovering || touching || rail.contains(document.activeElement) ||
        document.activeElement === search || normalize(search?.value || '') ||
        !inView || document.hidden || !several) return;
    rotation = setTimeout(() => {
      if (distance() > 5) move(1);
      else rotateFittingCards();
      updateRotation();
    }, Math.max(6500, resumeAt - Date.now()));
  }
  function rotateFittingCards() {
    // All cards fit: advance the actual first card to the end without cloning
    // it, refetching images, or introducing a scroll rail where none exists.
    const first = entries.shift();
    if (!first) return;
    entries.push(first);
    cards.append(first.card);
    first.card.animate?.([{opacity: .45}, {opacity: 1}], {duration: 380, easing: 'ease-out'});
  }
  function move(direction) {
    const rows = entries.filter(e => !e.card.hidden).map(e => e.card);
    if (rows.length < 2 || distance() <= 5) return;
    const y = compact.matches;
    const position = y ? rail.scrollTop : Math.abs(rail.scrollLeft);
    const first = rows[0].getBoundingClientRect();
    const stops = rows.map(row => {
      const box = row.getBoundingClientRect();
      return y ? box.top - first.top : first.right - box.right;
    });
    const limit = distance();
    const target = direction > 0
      ? (position >= limit - 5 ? 0 : Math.min(limit, stops.find(p => p > position + 5) ?? limit))
      : (position <= 5 ? limit : ([...stops].reverse().find(p => p < position - 5) ?? 0));
    rail.scrollTo(y ? {top:target,behavior:reduced.matches?'auto':'smooth'} : {left:-target,behavior:reduced.matches?'auto':'smooth'});
  }
  function deferMotion() { resumeAt = Date.now() + 12000; updateRotation(); }
  function filter() {
    const q = normalize(search?.value || '');
    const terms = q.split(' ').filter(Boolean);
    let count = 0;
    for (const entry of entries) {
      entry.card.hidden = !terms.every(term => entry.key.includes(term) || entry.compactKey.includes(term));
      if (!entry.card.hidden) count++;
    }
    status.textContent = q
      ? (count ? fa.format(count) + ' نمایشگاه پیدا شد' : 'نمایشگاهی با این نام یا شهر پیدا نشد.')
      : (entries.length ? fa.format(entries.length) + ' نمایشگاه آنلاین' : 'فعلاً نمایشگاه عمومی برای نمایش وجود ندارد.');
    rail.scrollTo({top:0,left:0,behavior:'auto'});
    updateRotation();
  }
  if (rail && search) {
    search.addEventListener('input', filter);
    search.addEventListener('focus', deferMotion);
    search.addEventListener('blur', deferMotion);
    rail.addEventListener('pointerdown',()=>{touching=true;deferMotion();},{passive:true});
    for (const event of ['pointerup','pointercancel']) window.addEventListener(event,()=>{if(touching){touching=false;deferMotion();}},{passive:true});
    rail.addEventListener('wheel',deferMotion,{passive:true});
    rail.addEventListener('keydown',deferMotion);
    rail.addEventListener('focusin',deferMotion);
    rail.addEventListener('focusout',()=>setTimeout(updateRotation,0));
    rail.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hovering=true;updateRotation();}},{passive:true});
    rail.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hovering=false;deferMotion();}},{passive:true});
    compact.addEventListener?.('change',()=>{rail.scrollTo({top:0,left:0,behavior:'auto'});updateRotation();});
    reduced.addEventListener?.('change',updateRotation);
    document.addEventListener('visibilitychange',updateRotation);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;updateRotation();},{threshold:.2}).observe(rail);
    }
    if ('ResizeObserver' in window) new ResizeObserver(updateRotation).observe(rail);
    else window.addEventListener('resize',updateRotation,{passive:true});
  }
  async function load() {
    if (busy) return;
    busy = true;
    retry.hidden = true;
    if (searchWrap) searchWrap.hidden = true;
    status.hidden = false;
    status.textContent = 'در حال دریافت نمایشگاه‌ها…';
    cards.setAttribute('aria-busy', 'true');
    let designTimer;const design=Promise.race([import('/pelak-showroom-profile.js?v=1').catch(()=>null),new Promise(resolve=>{designTimer=setTimeout(()=>resolve(null),1800);})]).finally(()=>clearTimeout(designTimer));
    const stop = new AbortController();
    const timeout = setTimeout(() => stop.abort(), 9000);
    try {
      const result = await fetch(api, {
        method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: stop.signal, headers: { apikey: publicKey, 'Content-Type': 'application/json' },
        body: '{}'
      });
      if (!result.ok) throw new Error('Public showroom directory unavailable');
      const rows = await result.json();
      const designAPI=await design;
      if (!Array.isArray(rows)) throw new Error('Unexpected public showroom directory response');
      const nodes = document.createDocumentFragment(), seen = new Set(), nextEntries = [];
      for (const row of rows) {
        const slug = typeof row?.slug === 'string' ? row.slug : '';
        const name = typeof row?.name === 'string' ? row.name.trim() : '';
        if (!/^[a-z0-9-]{4,100}$/.test(slug) || !name || seen.has(slug)) continue;
        seen.add(slug);
        const redesigned=designAPI?.createVehicleStoreCard(row,{avatarNode:addAvatar(row,name,slug)});
        if(redesigned){nodes.append(redesigned);const key=normalize(name+' '+String(row.city||''));nextEntries.push({card:redesigned,key,compactKey:key.replace(/ /g,'')});continue;}
        const card = el('article', 'card');
        const link = el('a', 'showroom-card-link');
        link.href = '/?showroom=' + encodeURIComponent(slug);
        const body = el('div', 'showroom-card-body');
        const title = el('h3', '', name); title.dir = 'auto';
        const metadata = el('p', 'showroom-card-meta');
        const city = typeof row.city === 'string' ? row.city.trim() : '';
        const count = Number(row.cars);
        if (city) metadata.append(el('span', '', city));
        if (row.verified === true) metadata.append(el('span', 'is-verified', '✓ تأییدشده'));
        if (row.cars != null && Number.isSafeInteger(count) && count >= 0) metadata.append(el('span', '', fa.format(count) + ' آگهی منتشرشده'));
        body.append(title, metadata);
        const chevron = el('span', 'showroom-chevron', '‹');
        chevron.setAttribute('aria-hidden', 'true');
        link.append(addAvatar(row,name,slug), body, chevron);
        card.append(link);
        nodes.append(card);
        const key = normalize(name + ' ' + city);
        nextEntries.push({card, key, compactKey:key.replace(/ /g,'')});
      }
      cards.replaceChildren(nodes);
      entries = nextEntries;
      void designAPI?.refreshVehicleStoreCounts(cards.querySelectorAll('.pelak-vehicle-store-card'),async(name,args)=>{
        const signal=AbortSignal.timeout?.(4000);const r=await fetch(new URL('/rest/v1/rpc/'+name,api),{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal,headers:{apikey:publicKey,'Content-Type':'application/json'},body:JSON.stringify(args)});
        return r.ok?{data:await r.json()}:{error:true};
      });
      if (searchWrap) searchWrap.hidden = entries.length === 0;
      filter();
    } catch {
      status.textContent = 'دریافت نمایشگاه‌ها ممکن نشد. دوباره تلاش کنید.';
      retry.hidden = false;
    } finally {
      clearTimeout(timeout);
      cards.setAttribute('aria-busy', 'false');
      busy = false;
      updateRotation();
    }
  }
  retry.addEventListener('click', load);
  void load();
})();

