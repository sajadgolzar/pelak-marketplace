/* Public showroom marquee for the shared web / installed PWA shell. */
(function () {
  'use strict';
  const AVATAR_BASE = 'https://wzhnkciopeqdbnbknwun.supabase.co/storage/v1/render/image/public/pelak-showrooms/';
  const AVATAR_PARAMS = '?width=64&height=64&resize=cover&quality=55';
  const MAX_THUMB_BYTES = 8192;
  const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  const avatarPath = new RegExp('^(' + UUID + ')/avatar-(?:[0-9]{13}-[a-z0-9]{4,12}|' + UUID + ')\\.jpg$');
  function thumbnailUrl(row, slug) {
    if (row?.verified !== true || typeof row.avatar_path !== 'string') return '';
    const match = avatarPath.exec(row.avatar_path);
    if (!match || slug !== 'showroom-' + match[1].replace(/-/g, '')) return '';
    return AVATAR_BASE + row.avatar_path + AVATAR_PARAMS;
  }
  async function readThumbnail(url, fetcher, signal) {
    const res = await fetcher(url, { signal, credentials: 'omit', redirect: 'error', priority: 'low' });
    const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    const size = Number(res.headers.get('content-length'));
    if (!res.ok || !['image/jpeg', 'image/webp', 'image/png', 'image/avif'].includes(type) ||
        size > MAX_THUMB_BYTES || !res.body?.getReader) {
      try { await res.body?.cancel(); } catch {}
      return null;
    }
    const parts = [];
    let total = 0;
    const reader = res.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_THUMB_BYTES) { await reader.cancel(); return null; }
        parts.push(value);
      }
    } finally { reader.releaseLock(); }
    return total ? new Blob(parts, { type }) : null;
  }
  function publicEntries(rows) {
    const seen = new Set();
    if (!Array.isArray(rows)) return [];
    return rows.flatMap(row => {
      const slug = typeof row?.slug === 'string' ? row.slug : '';
      const name = typeof row?.name === 'string' ? row.name.trim() : '';
      if (row?.verified !== true || !/^[a-z0-9-]{4,100}$/.test(slug) || !name || seen.has(slug)) return [];
      seen.add(slug);
      const data = { slug, name, city: typeof row.city === 'string' ? row.city.trim() : '' };
      const thumbnail = thumbnailUrl(row, slug);
      if (thumbnail) data.thumbnail = thumbnail;
      return [data];
    });
  }
  function nextScroll(left, width, extent) {
    const end = Math.max(0, extent - width);
    if (end < 2) return null;
    return -left >= end - 2 ? 0 : -Math.min(end, -left + Math.max(60, width * 0.72));
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { publicEntries, nextScroll, thumbnailUrl, readThumbnail };
    return;
  }
  const strip = document.getElementById('pelakShowroomStrip');
  const track = document.getElementById('pelakShowroomTrack');
  if (!strip || !track) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hover = window.matchMedia('(hover: hover)');
  let inView = true, touchUntil = 0, queued = false, phase = 0, animating = false;
  let motionTimer = null, entryCount = 0;
  function canRotate() {
    return entryCount > 0 && !reduced.matches;
  }
  function paused() {
    return !canRotate() || document.hidden || !inView || Date.now() < touchUntil ||
      (hover.matches && track.matches(':hover')) || track.matches(':focus-visible') || !!track.querySelector(':focus-visible') ||
      document.body.classList.contains('pelak-pro-modal-open') || document.body.classList.contains('pelak-detail-open');
  }
  function syncMotion() {
    const canPlay = canRotate();
    if (canPlay && !document.hidden && inView) {
      if (motionTimer === null) motionTimer = window.setInterval(advance, 4500);
    } else if (motionTimer !== null) {
      window.clearInterval(motionTimer);
      motionTimer = null;
    }
  }
  reduced.addEventListener?.('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncMotion).observe(track);
  else window.addEventListener('resize', syncMotion);
  const motions = [null,
    [{ opacity: 0.05 }, { opacity: 1 }],
    [{ opacity: 0.18, transform: 'perspective(240px) rotateX(-45deg)' }, { opacity: 1, transform: 'perspective(240px) rotateX(0deg)' }]
  ];
  async function advance() {
    if (animating || paused()) return;
    const left = nextScroll(track.scrollLeft, track.clientWidth, track.scrollWidth);
    if (entryCount===1 || left===null) {
      const target=track.firstElementChild||track;
      target.animate?.([{opacity:.55,transform:'perspective(240px) rotateX(-25deg)'},{opacity:1,transform:'perspective(240px) rotateX(0deg)'}],{duration:420,easing:'ease-out'});
      return;
    }
    const transition = motions[phase++ % motions.length];
    if (!transition || typeof track.animate !== 'function') {
      track.scrollTo({ left, behavior: 'smooth' });
      return;
    }
    animating = true;
    try {
      const out = track.animate([...transition].reverse(), { duration: 150, easing: 'ease-in', fill: 'forwards' });
      try {
        await out.finished;
        if (paused()) return;
        track.scrollTo({ left, behavior: 'instant' });
      } finally { out.cancel(); }
      await track.animate(transition, { duration: 200, easing: 'ease-out' }).finished;
    } catch { /* A cancelled animation leaves the native scroll controls usable. */ }
    finally { animating = false; }
  }
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; syncMotion(); }).observe(strip);
  }
  const takeOverScroll = () => { touchUntil = Date.now() + 10000; };
  track.addEventListener('pointerdown', takeOverScroll, { passive: true });
  track.addEventListener('touchstart', takeOverScroll, { passive: true });
  track.addEventListener('wheel', takeOverScroll, { passive: true });
  track.addEventListener('keydown', (event) => {
    if (event.target !== track) return;
    const edge = Math.max(0, track.scrollWidth - track.clientWidth);
    const step = Math.max(60, track.clientWidth * 0.72);
    const offsets = {
      ArrowLeft: Math.max(-edge, track.scrollLeft - step),
      ArrowRight: Math.min(0, track.scrollLeft + step),
      Home: 0,
      End: -edge
    };
    if (!Object.prototype.hasOwnProperty.call(offsets, event.key)) return;
    event.preventDefault();
    takeOverScroll();
    track.scrollTo({ left: offsets[event.key], behavior: 'instant' });
  });
  function clearPending() { strip.removeAttribute?.('data-pelak-strip-pending'); }
  let mainReady = typeof pelakPublicLoadState !== 'undefined' && pelakPublicLoadState === 'ready';
  let thumbnailObserver = null;
  const pendingThumbnails = new Map();
  const displayedThumbnailUrls = new Set();
  window.addEventListener('pagehide', event => {
    if (event.persisted) return; // Do not break thumbnails restored from Safari's back/forward cache.
    for (const url of displayedThumbnailUrls) URL.revokeObjectURL(url);
    displayedThumbnailUrls.clear();
  });
  const saveData = () => navigator.connection?.saveData === true;
  async function fillAvatar(slot, src) {
    const stop = new AbortController();
    const timer = window.setTimeout(() => stop.abort(), 5000);
    let objectUrl;
    try {
      const blob = await readThumbnail(src, window.fetch.bind(window), stop.signal);
      if (!blob || !slot.isConnected) return;
      objectUrl = URL.createObjectURL(blob);
      const image = document.createElement('img');
      image.width = 28;
      image.height = 28;
      image.alt = '';
      image.decoding = 'async';
      image.fetchPriority = 'low';
      image.src = objectUrl;
      await image.decode();
      if (!slot.isConnected || !image.naturalWidth || !image.naturalHeight ||
          image.naturalWidth > 64 || image.naturalHeight > 64) return;
      slot.replaceChildren(image);
      slot.classList.add('has-image');
      // Retain the small decoded source while displayed; early revoke can break WebKit repaint.
      displayedThumbnailUrls.add(objectUrl);
      objectUrl = null;
    } catch { /* The fixed storefront mark remains visible. */ }
    finally {
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }
  function watchThumbnails() {
    if (!mainReady || saveData() || !pendingThumbnails.size || typeof IntersectionObserver !== 'function') return;
    if (!thumbnailObserver) thumbnailObserver = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, intersectionRatio } of entries) {
        if (!isIntersecting || intersectionRatio < 0.7 || document.hidden || saveData()) continue;
        const src = pendingThumbnails.get(target);
        if (!src) continue;
        pendingThumbnails.delete(target);
        thumbnailObserver.unobserve(target);
        void fillAvatar(target, src);
      }
    }, { threshold: 0.7 });
    for (const slot of pendingThumbnails.keys()) thumbnailObserver.observe(slot);
  }
  window.addEventListener('pelak:startup-settled', event => {
    mainReady = event.detail?.ok === true;
    watchThumbnails();
  }, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !thumbnailObserver) return;
    for (const slot of pendingThumbnails.keys()) thumbnailObserver.unobserve(slot);
    watchThumbnails();
  });
  async function load() {
    try {
      const { data, error } = await db.rpc('pelak_public_showroom_directory');
      if (error) return;
      const rows = publicEntries(data);
      if (!rows.length) return;
      const links = document.createDocumentFragment();
      for (const { slug, name, city, thumbnail } of rows) {
        const link = document.createElement('a');
        link.href = '/?showroom=' + encodeURIComponent(slug);
        const avatar = document.createElement('span');
        avatar.className = 'pelak-showroom-avatar';
        avatar.setAttribute('aria-hidden', 'true');
        link.append(avatar);
        if (thumbnail) pendingThumbnails.set(avatar, thumbnail);
        const text = document.createElement('bdi');
        text.textContent = name;
        link.append(text);
        if (city) {
          const detail = document.createElement('small');
          detail.textContent = city;
          link.append(detail);
        }
        link.addEventListener('click', (event) => {
          if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
              event.shiftKey || event.altKey || typeof window.pelakShowFreeShowroom !== 'function') return;
          event.preventDefault();
          window.pelakShowFreeShowroom(slug);
        });
        links.append(link);
      }
      track.replaceChildren(links);
      strip.hidden = false;
      watchThumbnails();
      entryCount = rows.length;
      syncMotion();
    } catch { /* Optional strip: do not surface network failures in the main UI. */ }
    finally { clearPending(); }
  }
  function schedule() {
    if (queued || (window.pelakVehicleFeedDeferred && !window.pelakVehicleDirectoryRequested) || typeof db === 'undefined' || !db) return;
    queued = true;
    window.setTimeout(load, 700);
  }
  window.addEventListener('pelak:db-ready', schedule, { once: true });
  window.addEventListener('pelak:vehicle-feed-request', schedule);
  window.addEventListener('pelak:vehicle-directory-request', schedule);
  schedule();
  if (!queued) window.addEventListener('pelak:startup-settled', () => { if (!queued) clearPending(); }, { once: true });
})();

