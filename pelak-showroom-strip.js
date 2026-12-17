/* Public showroom marquee for the shared web / installed PWA shell. */
(function () {
  'use strict';
  function publicEntries(rows) {
    const seen = new Set();
    if (!Array.isArray(rows)) return [];
    return rows.flatMap(row => {
      const slug = typeof row?.slug === 'string' ? row.slug : '';
      const name = typeof row?.name === 'string' ? row.name.trim() : '';
      if (row?.verified !== true || !/^[a-z0-9-]{4,100}$/.test(slug) || !name || seen.has(slug)) return [];
      seen.add(slug);
      return [{ slug, name, city: typeof row.city === 'string' ? row.city.trim() : '' }];
    });
  }
  function nextScroll(left, width, extent) {
    const end = Math.max(0, extent - width);
    if (end < 2) return null;
    return -left >= end - 2 ? 0 : -Math.min(end, -left + Math.max(60, width * 0.72));
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { publicEntries, nextScroll };
    return;
  }
  const strip = document.getElementById('pelakShowroomStrip');
  const track = document.getElementById('pelakShowroomTrack');
  const motion = document.getElementById('pelakShowroomMotion');
  if (!strip || !track || !motion) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let stopped = false, inView = true, touchUntil = 0, queued = false, phase = 0, animating = false;
  function paused() {
    return stopped || reduced.matches || document.hidden || !inView || Date.now() < touchUntil ||
      strip.matches(':hover') || track.matches(':focus-within') || document.body.classList.contains('pelak-pro-modal-open') ||
      document.body.classList.contains('pelak-detail-open');
  }
  const motions = [null,
    [{ opacity: 0.05 }, { opacity: 1 }],
    [{ opacity: 0.18, transform: 'perspective(240px) rotateX(-45deg)' }, { opacity: 1, transform: 'perspective(240px) rotateX(0deg)' }]
  ];
  async function advance() {
    if (animating || paused()) return;
    const left = nextScroll(track.scrollLeft, track.clientWidth, track.scrollWidth);
    if (left === null) return;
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
  function paintMotion() {
    motion.hidden = reduced.matches || track.scrollWidth - track.clientWidth < 2;
    motion.textContent = stopped ? '▶' : '⏸';
    const label = stopped ? 'ادامهٔ حرکت خودکار نمایشگاه‌ها' : 'توقف حرکت خودکار نمایشگاه‌ها';
    motion.setAttribute('aria-label', label);
    motion.title = label;
  }
  motion.addEventListener('click', () => { stopped = !stopped; paintMotion(); });
  reduced.addEventListener?.('change', paintMotion);
  if (typeof ResizeObserver === 'function') new ResizeObserver(paintMotion).observe(track);
  else window.addEventListener('resize', paintMotion);
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe(strip);
  }
  const deferScroll = () => { touchUntil = Date.now() + 8000; };
  track.addEventListener('pointerdown', deferScroll, { passive: true });
  track.addEventListener('touchstart', deferScroll, { passive: true });
  track.addEventListener('wheel', deferScroll, { passive: true });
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
    track.scrollTo({ left: offsets[event.key], behavior: 'instant' });
  });
  async function load() {
    try {
      const { data, error } = await db.rpc('pelak_public_showroom_directory');
      if (error) return;
      const rows = publicEntries(data);
      if (!rows.length) return;
      const links = document.createDocumentFragment();
      for (const { slug, name, city } of rows) {
        const link = document.createElement('a');
        link.href = '/?showroom=' + encodeURIComponent(slug);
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
      paintMotion();
      window.setInterval(advance, 4800);
    } catch { /* Optional strip: do not surface network failures in the main UI. */ }
  }
  function schedule() {
    if (queued || typeof db === 'undefined' || !db) return;
    queued = true;
    window.setTimeout(load, 700);
  }
  window.addEventListener('pelak:db-ready', schedule, { once: true });
  schedule();
})();
