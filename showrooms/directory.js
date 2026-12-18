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
  let busy = false;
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
        link.append(el('h3', '', name));
        const city = typeof row.city === 'string' ? row.city.trim() : '';
        const count = Number(row.cars);
        const detail = [
          city,
          row.verified === true ? 'تأییدشده' : '',
          Number.isSafeInteger(count) && count > 0 ? fa.format(count) + ' آگهی فعال' : ''
        ].filter(Boolean);
        if (detail.length) link.append(el('p', '', detail.join(' · ')));
        link.append(el('span', 'hint', 'مشاهدهٔ نمایشگاه و آگهی‌ها'));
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
    }
  }
  retry.addEventListener('click', load);
  void load();
})();
