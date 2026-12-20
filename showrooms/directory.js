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
  const controls = document.getElementById('showroom-rail-actions');
  const play = document.getElementById('showroom-play');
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
    img.src = new URL('/storage/v1/render/image/public/pelak-showrooms/' + row.avatar_path + '?width=88&height=88&resize=cover&quality=55', api).href;
    avatar.append(img);
    return avatar;
  }
  const compact = matchMedia('(max-width:620px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, inView = false, rotation = 0;
  let busy = false;
  function distance() {
    return compact.matches ? rail.scrollHeight - rail.clientHeight : rail.scrollWidth - rail.clientWidth;
  }
  function stopTimer() { clearTimeout(rotation); rotation = 0; }
  function updateRotation() {
    if (!rail || !controls) return;
    stopTimer();
    const overflow = distance() > 5 && cards.childElementCount > 1;
    controls.hidden = !overflow;
    rail.tabIndex = overflow ? 0 : -1;
    play.textContent = paused ? 'پخش' : 'مکث';
    play.setAttribute('aria-label', paused ? 'پخش خودکار نمایشگاه‌ها' : 'مکث حرکت خودکار نمایشگاه‌ها');
    if (!paused && inView && !document.hidden && overflow) rotation = setTimeout(() => { move(1); updateRotation(); }, 6500);
  }
  function move(direction) {
    const rows = [...cards.children];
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
  function pause() { if (!paused) { paused = true; updateRotation(); } }
  if (rail && controls && play) {
    for (const event of ['pointerdown','wheel','focusin','keydown']) rail.addEventListener(event,pause,{passive:true});
    rail.addEventListener('pointerenter',e => { if(e.pointerType==='mouse')pause(); },{passive:true});
    controls.addEventListener('focusin', e => { if(e.target!==play)pause(); });
    document.getElementById('showroom-prev').addEventListener('click',()=>{pause();move(-1);});
    document.getElementById('showroom-next').addEventListener('click',()=>{pause();move(1);});
    play.addEventListener('click',()=>{paused=!paused;updateRotation();});
    compact.addEventListener?.('change',()=>{rail.scrollTo({top:0,left:0,behavior:'auto'});updateRotation();});
    reduced.addEventListener?.('change',()=>{ if(reduced.matches)pause(); });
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
    status.hidden = false;
    status.textContent = 'در حال دریافت نمایشگاه‌ها…';
    cards.setAttribute('aria-busy', 'true');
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
      if (!Array.isArray(rows)) throw new Error('Unexpected public showroom directory response');
      const nodes = document.createDocumentFragment(), seen = new Set();
      for (const row of rows) {
        const slug = typeof row?.slug === 'string' ? row.slug : '';
        const name = typeof row?.name === 'string' ? row.name.trim() : '';
        if (!/^[a-z0-9-]{4,100}$/.test(slug) || !name || seen.has(slug)) continue;
        seen.add(slug);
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
        if (row.cars != null && Number.isSafeInteger(count) && count >= 0) metadata.append(el('span', '', fa.format(count) + ' آگهی فعال'));
        body.append(title, metadata);
        const chevron = el('span', 'showroom-chevron', '‹');
        chevron.setAttribute('aria-hidden', 'true');
        link.append(addAvatar(row,name,slug), body, chevron);
        card.append(link);
        nodes.append(card);
      }
      cards.replaceChildren(nodes);
      status.textContent = seen.size ? fa.format(seen.size) + ' نمایشگاه آنلاین' : 'فعلاً نمایشگاه عمومی برای نمایش وجود ندارد.';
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
