
self.addEventListener('install', () => self.skipWaiting());

// Only cache public site assets. Never cache Supabase API, private photos or auth.
const PELAK_CACHE = 'pelak-public-shell-v53';
const PELAK_CACHE_PREFIX = 'pelak-public-shell-';
const PELAK_STATIC = new Set([
  '/pelak-simple.css', '/pelak-simple.js', '/pelak-android-bridge.js',
  '/pelak-approved-ui.css', '/pelak-approved-ui.js', '/pelak-showroom-profile.js', '/pelak-showroom-inventory.js', '/pelak-visual-polish.css', '/pelak-visual-polish.js', '/pelak-listing-social.js', '/pelak-discovery-entry.js', '/pelak-platform-downloads.js',
  '/pelak-logo.jpg', '/pelak-wordmark-original-turquoise-20261231.png', '/pelak-sclass-hero.webp',
  '/pelak-icon-192.png', '/pelak-icon-512.png',
  '/pelak-app-icon-v6-192.png', '/pelak-app-icon-v6-512.png',
  '/pelak-app-icon-v6-180.png', '/pelak-app-icon-v6-maskable.png',
  '/apple-touch-icon.png', '/apple-touch-icon-180x180.png', '/apple-touch-icon-precomposed.png',
  '/pelak-category-live.js', '/pelak-category-home.js', '/pelak-share-entry.js', '/pelak-public-card-core.js', '/pelak-category-shell.css', '/pelak-location.js', '/pelak-location.css', '/pelak-geography-core.mjs', '/pelak-geography-map.mjs', '/pelak-geography-data.json', '/pelak-public-point.mjs', '/pelak-street-point-map.mjs', '/pelak-leaflet-1.9.4.mjs', '/pelak-leaflet-1.9.4.css',
  '/pelak-support-chat.js', '/pelak-local-draft-recovery.mjs', '/pelak-listing-image.mjs', '/pelak-listing-intake.mjs', '/pelak-listing-intake.bundle.mjs', '/pelak-heic-worker.mjs',
  '/pelak-font.css', '/fonts/Vazirmatn-variable.woff2', '/discovery.css', '/pelak-car-price.css'
]);

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith(PELAK_CACHE_PREFIX) && n !== PELAK_CACHE)
      .map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Network-first: online always gets the latest code; offline gets the last known-good shell.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isHome = url.pathname === '/' || url.pathname === '/index.html';
  const pinnedSdk = url.pathname === '/vendor/supabase.js' && url.search === '?v=2.120.0';
  const pinnedDecoder = url.pathname === '/vendor/libheif-1.23.7.mjs' && !url.search;
  // Reject arbitrary queries rather than allowing unlimited cache keys on public asset paths.
  // Normal versioned static URLs and exact pinned vendor libraries remain eligible.
  const staticQuery = !url.search || /^\?v=[a-zA-Z0-9._-]{1,64}$/.test(url.search);
  const isStatic = (PELAK_STATIC.has(url.pathname) && staticQuery) || pinnedSdk || pinnedDecoder;
  if (!(isStatic || (isHome && request.mode === 'navigate'))) return;
  if (request.headers.has('authorization') || request.headers.has('range')) return;

  // Return the network stream to the browser immediately: waiting for cache.put() here
  // would delay the HTML parser and script downloads until the entire body was saved.
  // Register waitUntil synchronously to keep background writes alive during navigation.
  let cacheWrite;
  const responseTask = (async () => {
    const key = isHome ? new URL('/', self.registration.scope).href : request;
    try {
      // A pinned public library is immutable. The existing retry URL deliberately bypasses this cache.
      if(pinnedSdk || pinnedDecoder){
        try{const saved=await (await caches.open(PELAK_CACHE)).match(key);if(saved)return saved;}catch(_){}
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      let response;
      // A fresh home document is always fetched (never stale-while-revalidate).
      // Mutable scripts/styles use HTTP revalidation instead of bypassing valid ETags.
      // Keep other assets on their standard HTTP caching policy.
      const cacheMode = isHome ? 'no-store' : /\.(?:css|js|mjs)$/.test(url.pathname) ? 'no-cache' : undefined;
      try { response = await fetch(request, {signal: controller.signal, ...(cacheMode ? {cache:cacheMode} : {})}); }
      finally { clearTimeout(timeout); }
      if (!response.ok && response.status >= 500) throw new Error('Public origin unavailable');
      const cacheControl = response.headers.get('cache-control') || '';
      if (response.status === 200 && response.type === 'basic' && !response.redirected &&
          !/\b(?:private|no-store)\b/i.test(cacheControl) && (!isHome || /text\/html/i.test(response.headers.get('content-type') || ''))) {
        // Cache only public HTML/assets, never cookies or personalized API responses.
        // Clone before returning, but write in the background so network streaming is preserved.
        try {
          const copy = response.clone();
          cacheWrite = caches.open(PELAK_CACHE).then(cache => cache.put(key, copy)).catch(() => {});
        } catch (_) { /* A cache failure must not replace a working network response. */ }
      }
      return response;
    } catch (_) {
      try {
        const cache = await caches.open(PELAK_CACHE);
        const cached = await cache.match(key);
        if (cached) return cached;
      } catch (_) { /* Fall through to the offline page if cache access fails. */ }
      if (!isHome) return new Response('', {status:503,headers:{'cache-control':'no-store','content-type':'text/plain'}});
      return new Response('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>پلاک | بدون اینترنت</title><main style="font-family:sans-serif;max-width:430px;margin:20vh auto;padding:24px;text-align:center"><h1>پلاک</h1><p>اتصال اینترنت برقرار نیست. دوباره امتحان کن.</p><a href="/" style="display:inline-block;padding:14px;background:#087b91;color:white;border-radius:12px">تلاش مجدد</a></main></html>', {
        status: 503, headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store' }
      });
    }
  })();
  event.respondWith(responseTask);
  event.waitUntil(responseTask.then(() => cacheWrite).catch(() => {}));
});

self.addEventListener('push', event => {
  let data = {};

  try {
    data = event.data?.json() || {};
  } catch (_) {}

  if (data.kind === 'listing_message') return;

  const kind = [
    'new_draft', 'new_showroom_review', 'new_storefront_review', 'listing_revision_request', 'listing_report',
    'support_message', 'radar_new_listing', 'radar_price_drop'
  ].includes(data.kind) ? data.kind : 'message';

  const radar = kind === 'radar_new_listing' || kind === 'radar_price_drop';
  const title =
    kind === 'radar_new_listing' ? 'پلاک | خودروی موردنظر پیدا شد' :
    kind === 'radar_price_drop' ? 'پلاک | کاهش قیمت خودرو' :
    kind === 'new_showroom_review' ? 'پلاک | نمایشگاه جدید' :
    kind === 'new_storefront_review' ? 'پلاک | کسب‌وکار جدید' :
    kind === 'listing_revision_request' ? 'پلاک | درخواست ویرایش آگهی' :
    kind === 'listing_report' ? 'پلاک | گزارش جدید آگهی' :
    kind === 'new_draft'
      ? 'پلاک | آگهی جدید'
      : 'پلاک | پیام پشتیبانی';

  const body =
    radar ? 'برای مشاهده جزئیات به رادار من مراجعه کنید.' :
    kind === 'new_showroom_review' ? 'یک نمایشگاه جدید در انتظار بررسی است.' :
    kind === 'new_storefront_review' ? 'یک درخواست جدید ثبت کسب‌وکار در انتظار بررسی شماست.' :
    kind === 'listing_revision_request' ? 'یک آگهی منتشرشده درخواست ویرایش داده و در انتظار بررسی شماست.' :
    kind === 'listing_report' ? 'یک گزارش جدید برای بررسی در پنل مدیریت پلاک ثبت شد.' :
    kind === 'new_draft'
      ? 'یک آگهی جدید در انتظار بررسی است.'
      : 'پیام تازه‌ای دریافت کرده‌اید.';

  const target =
    radar ? 'radar' :
    (kind === 'new_draft' || kind === 'new_showroom_review' || kind === 'new_storefront_review' || kind === 'listing_report' || kind === 'listing_revision_request')
      ? 'admin'
      : kind === 'support_message'
        ? 'support'
        : 'listings';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: data.id || kind,
      renotify: false,
      icon: './pelak-icon-192.png',
      badge: './pelak-icon-192.png',
      data: { target }
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();

  const savedTarget = event.notification.data?.target;
  const target = savedTarget && savedTarget !== 'messages' ? savedTarget : 'listings';

  const url = new URL(target === 'radar' ? './radar.html' : './', self.registration.scope);
  if (target !== 'radar') url.searchParams.set('pelakView', target);

  event.waitUntil((async () => {
    const windows = await clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of windows) {
      if (new URL(client.url).origin === url.origin) {
        await client.navigate(url.href);
        return client.focus();
      }
    }

    return clients.openWindow(url.href);
  })());
});
