(function (root) {
  'use strict';
  const labels = Object.freeze({website: 'سایت', pwa: 'وب‌اپ نصب‌شده', android: 'اندروید'});
  const client = () => typeof db === 'undefined' ? null : db;
  const channel = () => root.navigator?.standalone === true ||
    root.matchMedia?.('(display-mode: standalone)')?.matches ? 'pwa' : 'website';
  root.pelakRecordAccountSignIn = function (api) {
    try {
      void Promise.resolve((api || client())?.rpc('pelak_record_account_sign_in', {p_channel: channel()})).catch(() => {});
    } catch (_) { /* Monitoring never interrupts sign-in. */ }
  };

  let isOwner = false;
  const date = new Intl.DateTimeFormat('fa-IR', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran'});
  root.pelakMountAccountActivity = function (container) {
    if (!container || container.dataset.accountActivityMounted) return;
    container.dataset.accountActivityMounted = 'true';
    const node = (tag, text) => {
      const el = document.createElement(tag);
      if (text) el.textContent = text;
      return el;
    };
    const note = node('p', 'هر حساب یک‌بار دیده می‌شود؛ ترتیب از تازه‌ترین آخرین ورود است. اگر ایمیل ثبت نشده باشد، فقط شمارهٔ تأییدشده نشان داده می‌شود.');
    note.className = 'muted';
    note.style.cssText = 'font-size:13px;line-height:1.75;color:#52637a';
    const search = node('input');
    search.type = 'search'; search.maxLength = 100; search.dir = 'auto';
    search.className = 'pelak-admin-account-search';
    search.placeholder = 'جست‌وجوی ایمیل یا شماره';
    search.setAttribute('aria-label','جست‌وجوی ایمیل یا شماره');
    search.setAttribute('enterkeyhint','search'); search.autocomplete = 'off';
    search.style.cssText = 'box-sizing:border-box;width:100%;margin:4px 0 8px;padding:10px 12px;min-height:44px;border:1px solid #cbd6e3;border-radius:10px;font:inherit;color:#10233f;background:#fff';
    const select = node('select');
    select.setAttribute('aria-label', 'مسیر ورود');
    for (const [value, label] of [['', 'همهٔ مسیرها'], ...Object.entries(labels)]) {
      const opt = node('option', label); opt.value = value; select.append(opt);
    }
    const makeButton = (text) => {
      const el = node('button', text); el.type = 'button'; el.className = 'btn outline mini'; return el;
    };
    const refresh = makeButton('به‌روزرسانی');
    const previous = makeButton('قبلی'), next = makeButton('بعدی');
    const controls = node('div'); controls.className = 'actions'; controls.append(select, refresh);
    const status = node('p'); status.className = 'muted'; status.setAttribute('role','status');
    const list = node('ul');
    list.style.cssText = 'list-style:none;padding:0;display:grid;gap:7px';
    const paging = node('div'); paging.className = 'actions'; paging.append(previous, next);
    container.append(note, search, controls, status, list, paging);
    let offset = 0, generation = 0, opened = false, maybeMore = false, debounce = null;
    function clear() {
      generation++; list.replaceChildren(); status.textContent = ''; paging.hidden = true;
    }
    async function load() {
      clearTimeout(debounce);
      clear();
      if (!opened || !isOwner) return;
      const myRequest = generation, api = client();
      status.textContent = 'در حال بارگذاری…';
      try {
        if (!api) throw Error();
        const {data, error} = await api.rpc('pelak_owner_search_accounts', {p_channel: select.value || null, p_offset: offset, p_search: search.value.trim()});
        if (error || !Array.isArray(data)) throw Error();
        if (myRequest !== generation) return;
        maybeMore = data.length > 50;
        status.textContent = data.length ? '' : (search.value.trim() ? 'حسابی با این جست‌وجو پیدا نشد.' : 'ورودی ثبت نشده است.');
        for (const row of data.slice(0, 50)) {
          const line = node('li');
          const value = row.email || row.phone;
          const identifier = value ? node('bdi', value) : node('strong', 'ایمیل یا شمارهٔ تأییدشده ندارد');
          if (value) identifier.dir = 'ltr';
          identifier.style.overflowWrap = 'anywhere';
          const stamp = (value) => {
            const time = value ? new Date(value) : null;
            return time && Number.isFinite(time.getTime()) ? date.format(time) : 'ثبت نشده';
          };
          const routes = Array.isArray(row.channels) ? row.channels.map(k => labels[k]).filter(Boolean) : [];
          line.style.cssText = 'padding:9px 10px;border:1px solid #e0e7ef;border-radius:10px;background:#f8fafc;display:grid;gap:4px';
          const first = node('small', 'اولین ورود ثبت‌شده: ' + stamp(row.first_sign_in_at));
          const last = node('small', 'آخرین ورود: ' + stamp(row.signed_in_at));
          const detail = node('small', 'مسیرهای ثبت‌شده: ' + (routes.length ? routes.join('، ') : 'نامشخص'));
          line.append(identifier, first, last, detail);
          list.append(line);
        }
        paging.hidden = !offset && !maybeMore;
        previous.disabled = !offset; next.disabled = !maybeMore;
      } catch (_) {
        if (myRequest === generation) status.textContent = 'بارگذاری انجام نشد. دوباره تلاش کن.';
      }
    }
    search.addEventListener('input', () => {
      clearTimeout(debounce); offset = 0; clear();
      if (opened && isOwner) debounce = setTimeout(() => void load(), 280);
    });
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) {event.preventDefault(); offset = 0; void load();}
    });
    select.addEventListener('change', () => {offset = 0; void load();});
    refresh.addEventListener('click', () => void load());
    previous.addEventListener('click', () => {offset = Math.max(0, offset - 50); void load();});
    next.addEventListener('click', () => {if (maybeMore) {offset += 50; void load();}});
    root.addEventListener('pelak:admin-section', (event) => {
      opened = event.detail?.section === 'accounts';
      if (opened) {offset = 0; void load();} else {clearTimeout(debounce); clear();}
    });
    root.addEventListener('pelak:admin-role', () => { if (!isOwner) {clearTimeout(debounce); search.value = ''; clear();} else if (opened) {offset = 0; void load();} });
    clear();
  };
  root.addEventListener('pelak:admin-role', (event) => { isOwner = event.detail?.role === 'super_admin'; });
})(window);
