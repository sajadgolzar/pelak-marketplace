const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
const { publicEntries, nextScroll, thumbnailUrl, readThumbnail } = require('../pelak-showroom-strip.js');
const code = readFileSync(require.resolve('../pelak-showroom-strip.js'), 'utf8');
test('Only verified public entries render; unsafe, duplicate and non-approved entries are excluded', () => {
  const rows = publicEntries([
    { verified: true, slug: 'good-place', name: ' نمایشگاه ', city: ' انزلی ' },
    { verified: false, slug: 'pending-place', name: 'not yet' },
    { verified: 'true', slug: 'fake-place', name: 'invalid type' },
    { verified: true, slug: 'good-place', name: 'duplicate' },
    { verified: true, slug: '../open', name: 'unsafe' },
    { verified: true, slug: 'empty-title', name: ' ' },
    { verified: true, slug: 'another-showroom', name: 'نمایشگاه دوم' }
  ]);
  assert.deepEqual(rows, [
    { slug: 'good-place', name: 'نمایشگاه', city: 'انزلی' },
    { slug: 'another-showroom', name: 'نمایشگاه دوم', city: '' }
  ]);
  assert.deepEqual(publicEntries({ status: 'error' }), []);
});
test('Autoplay scrolls RTL, wraps at the end, and stays still when the row fits', () => {
  assert.equal(nextScroll(0, 200, 200), null);
  assert.equal(nextScroll(0, 200, 700), -144);
  assert.equal(nextScroll(-470, 200, 700), -500);
  assert.equal(nextScroll(-500, 200, 700), 0);
});
function setup(result, reduced = false, animate = false, saveData = false) {
  function node() {
    return {
      hidden: true, isConnected: true, events: {}, attributes: {}, children: [], classList: { add() {} }, clientWidth: 200, scrollWidth: 500, scrollLeft: 0,
      addEventListener(type, listener) { this.events[type] = listener; },
      setAttribute(key, value) { this.attributes[key] = value; },
      removeAttribute(key) { delete this.attributes[key]; },
      matches: () => false, querySelector: () => null,
      append(child) { this.children.push(child); },
      replaceChildren(fragment) { this.children = fragment.children; },
      scrollTo({ left }) { this.scrollLeft = left; }
    };
  }
  const ids = {
    pelakShowroomStrip: node(),
    pelakShowroomTrack: node()
  };
  ids.pelakShowroomStrip.setAttribute('data-pelak-strip-pending','');
  const timers = [], ticks = [], rpcCalls = [], opened = [], frames = [];
  if (animate) ids.pelakShowroomTrack.animate = keyframes => { frames.push(keyframes); return { finished: Promise.resolve(), cancel() {} }; };
  const windowEvents = {}, observers = [], fetched = [], docEvents = {}, activeTicks = new Set();
  const reducedQuery = { matches: reduced, addEventListener(type, fn) { this[type] = fn; } };
  const document = {
    addEventListener(type, fn) { const before = docEvents[type]; docEvents[type] = () => { before?.(); fn(); }; },
    hidden: false, getElementById: id => ids[id], createElement: node, createDocumentFragment: node,
    body: { classList: { contains: () => false } }
  };
  const ctx = {
    document, navigator: { connection: { saveData } }, AbortController,
    IntersectionObserver: class {
      constructor(callback, opts) { this.callback = callback; this.opts = opts; this.targets = new Set(); observers.push(this); }
      observe(node) { this.targets.add(node); }
      unobserve(node) { this.targets.delete(node); }
    },
    db: { rpc: async name => { rpcCalls.push(name); if (result instanceof Error) throw result; return result; } },
    window: {
      matchMedia: query => query.startsWith('(hover') ? { matches: false } : reducedQuery, addEventListener(type, fn) { windowEvents[type] = fn; },
      clearTimeout() {}, fetch: async (url, options) => { fetched.push({ url, options }); throw Error('simulated network failure'); },
      setTimeout: fn => timers.push(fn),
      setInterval(fn, delay) { assert.equal(delay, 4500); assert.equal(activeTicks.size, 0); ticks.push(fn); activeTicks.add(fn); return fn; },
      clearInterval(fn) { assert.ok(activeTicks.delete(fn)); },
      pelakShowFreeShowroom: slug => opened.push(slug)
    }
  };
  vm.runInNewContext(code, ctx);
  return { ids, timers, ticks, rpcCalls, opened, frames, windowEvents, observers, fetched, document, docEvents, activeTicks, reducedQuery };
}
test('Homepage entry point loads the existing directory once and opens the existing modal', async () => {
  const row = { slug: 'some-verified', verified: true, name: '<button>نام</button>', city: 'رشت' };
  const { ids, timers, ticks, rpcCalls, opened } = setup({ data: [row, {...row, slug: 'other-verified'}], error: null });
  assert.equal(ids.pelakShowroomStrip.hidden, true);
  await timers[0]();
  assert.deepEqual(rpcCalls, ['pelak_public_showroom_directory']);
  assert.equal(ids.pelakShowroomStrip.hidden, false);
  assert.equal('data-pelak-strip-pending' in ids.pelakShowroomStrip.attributes,false);
  const track = ids.pelakShowroomTrack;
  const link = track.children[0];
  assert.equal(link.href, '/?showroom=some-verified');
  assert.equal(link.children[0].className, 'pelak-showroom-avatar');
  assert.equal(link.children[1].textContent, '<button>نام</button>');
  assert.equal(link.children[2].textContent, 'رشت');
  let prevented = false;
  link.events.click({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(opened, ['some-verified']);
  link.events.click({ button: 0, ctrlKey: true, preventDefault: assert.fail });
  assert.deepEqual(opened, ['some-verified']);
  ticks[0]();
  assert.equal(track.scrollLeft, -144);
  track.events.pointerdown();
  ticks[0]();
  assert.equal(track.scrollLeft, -144);
  track.events.keydown({ target: track, key: 'End', preventDefault() {} });
  assert.equal(track.scrollLeft, -300);
});
test('Empty or failed results stay hidden and reduced motion leaves hand scrolling enabled', async () => {
  for (const result of [{ data: [] }, { error: 'RPC failure' }, new Error('network failure')]) {
    const { ids, timers, ticks } = setup(result);
    await timers[0]();
    assert.equal(ids.pelakShowroomStrip.hidden, true);
    assert.equal(ticks.length, 0);
  }
  const { ids, timers, ticks } = setup({ data: [{ verified: true, slug: 'some-showroom', name: 'نام' }, { verified: true, slug: 'other-showroom', name: 'نام دو' }] }, true);
  await timers[0]();
  assert.equal(ticks.length, 0);
  assert.equal(ids.pelakShowroomTrack.scrollLeft, 0);
  ids.pelakShowroomTrack.events.keydown({ target: ids.pelakShowroomTrack, key: 'End', preventDefault() {} });
  assert.equal(ids.pelakShowroomTrack.scrollLeft, -300);
});
test('Shared web/PWA homepage mounts the reserved RTL strip after the header and public categories', () => {
  const index = readFileSync(require.resolve('../index.html'), 'utf8');
  assert.match(index, /<header class="nav pelak-premium-header"[^]*?<\/header>\s*<a id="pelakIntroLink"[^]*?<nav id="pelakInitialCategoryTabs"[^]*?<\/nav>[^]*?<aside id="pelakShowroomStrip" dir="rtl" lang="fa"[^>]* hidden>/);
  assert.match(index, /id="pelakSharedSearchToolbar"[^]*?id="pelakInitialLocationBar"[^]*?id="pelakCompactFilterToggle"/);
  assert.doesNotMatch(index, /id="pelakShowroom(?:Motion|StripTitle)"/);
  assert.match(index, /<script src="\/pelak-showroom-strip\.js\?v=8" defer>/);
  assert.doesNotMatch(index, /id="pelakShowroomPlayback"/);
});

const twoRows = { data: [{ verified: true, slug: 'showroom-one', name: 'نام' }, { verified: true, slug: 'showroom-two', name: 'نام دو' }] };
test('Slide, fade and flip wrap to start and continue the rotation without another directory request', async () => {
  const { ids, timers, ticks, frames, rpcCalls } = setup(twoRows, false, true);
  await timers[0]();
  const track = ids.pelakShowroomTrack;
  const tick = ticks[0];
  const positions = [];
  for (let i = 0; i < 5; i++) { await tick(); positions.push(track.scrollLeft); }
  assert.deepEqual(positions, [-144, -288, -300, 0, -144]);
  assert.equal(frames[1][0].opacity, 0.05);
  assert.match(frames[3][0].transform, /rotateX/);
  assert.equal(ticks.length, 1);
  assert.equal(rpcCalls.length, 1);
});

test('Ticker needs no playback control; single card animates; hidden page and reduced motion stop the loop', async () => {
  const single = setup({ data: twoRows.data.slice(0, 1) },false,true);
  await single.timers[0]();
  assert.equal(single.ticks.length, 1);await single.ticks[0]();assert.equal(single.ids.pelakShowroomTrack.scrollLeft,0);assert.equal(single.frames.length,1);assert.match(single.frames[0][0].transform,/rotateX/);assert.equal(single.rpcCalls.length,1);
  const { ids, timers, ticks, activeTicks, document, docEvents, observers, reducedQuery } = setup(twoRows);
  await timers[0]();
  assert.ok(!ids.pelakShowroomPlayback);
  assert.equal(activeTicks.size, 1);
  await ticks[0]();
  assert.equal(ids.pelakShowroomTrack.scrollLeft, -144);
  document.hidden = true;
  docEvents.visibilitychange();
  assert.equal(activeTicks.size, 0);
  document.hidden = false;
  docEvents.visibilitychange();
  observers[0].callback([{ isIntersecting: false }]);
  assert.equal(activeTicks.size, 0);
  observers[0].callback([{ isIntersecting: true }]);
  assert.equal(activeTicks.size, 1);
  reducedQuery.matches = true;
  reducedQuery.change();
  assert.equal(activeTicks.size, 0);
});

const owner = '76f07044-c02d-4897-874d-d3d5bfa7f851';
const avatarRow = { verified: true, slug: 'showroom-' + owner.replace(/-/g, ''), name: 'نام', avatar_path: owner + '/avatar-1797446698556-ar8q9t.jpg' };
test('Only strict approved, matching public avatar derivatives use the pinned transform host', () => {
  assert.match(thumbnailUrl(avatarRow, avatarRow.slug), /^https:\/\/wzhnkciopeqdbnbknwun\.supabase\.co\/storage\/v1\/render\/image\/public\/pelak-showrooms\/[^?]+\?width=64&height=64&resize=cover&quality=55$/);
  assert.ok(thumbnailUrl({ ...avatarRow, avatar_path: owner + '/avatar-' + owner + '.jpg' }, avatarRow.slug));
  for (const p of ['https://untrusted.test/avatar.jpg', 'obj?x=a.jpg', owner + '/cover-1797446698556-ar8q9t.jpg', owner + '/../file.jpg']) {
    assert.equal(thumbnailUrl({ ...avatarRow, avatar_path: p }, avatarRow.slug), '');
  }
  assert.equal(thumbnailUrl(avatarRow, 'wrong-owner'), '');
  assert.equal(thumbnailUrl({ ...avatarRow, verified: false }, avatarRow.slug), '');
});
test('Only visible, in-bounds thumbnails fetch once after startup; no fetch for Save-Data', async () => {
  for (const saveData of [false, true]) {
    const { ids, timers, windowEvents, observers, fetched } = setup({ data: [avatarRow] }, false, false, saveData);
    await timers[0]();
    assert.equal(observers.length, 1, 'only the motion observer before main content');
    assert.equal(fetched.length, 0);
    const slot = ids.pelakShowroomTrack.children[0].children[0];
    assert.equal(slot.className, 'pelak-showroom-avatar');
    windowEvents['pelak:startup-settled']({ detail: { ok: true } });
    assert.equal(observers.length, saveData ? 1 : 2);
    if (saveData) { assert.equal(fetched.length, 0); continue; }
    const lazy = observers[1];
    assert.equal(lazy.opts.threshold, 0.7);
    lazy.callback([{ target: slot, isIntersecting: true, intersectionRatio: 0.4 }]);
    assert.equal(fetched.length, 0);
    lazy.callback([{ target: slot, isIntersecting: true, intersectionRatio: 1 }]);
    lazy.callback([{ target: slot, isIntersecting: true, intersectionRatio: 1 }]);
    assert.equal(fetched.length, 1);
    assert.equal(fetched[0].options.priority, 'low');
    assert.equal(fetched[0].options.redirect, 'error');
    assert.deepEqual(slot.children, [], 'request failure retains the storefront fallback slot');
  }
});
test('JPEG reader enforces byte limits, media type, and cancels oversized streaming bodies', async () => {
  const read = (size, headers = {}) => readThumbnail('unused', async () => new Response(new Uint8Array(size), { headers: { 'content-type': 'image/jpeg', ...headers } }));
  assert.equal((await read(1442)).size, 1442);
  assert.equal(await read(2, { 'content-length': '40418' }), null);
  assert.equal(await read(8193), null);
  assert.equal(await read(1442, { 'content-type': 'text/html' }), null);
});

