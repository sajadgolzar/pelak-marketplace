const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
const { publicEntries, nextScroll } = require('../pelak-showroom-strip.js');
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
function setup(result, reduced = false, animate = false) {
  function node() {
    return {
      hidden: true, events: {}, attributes: {}, children: [], clientWidth: 200, scrollWidth: 500, scrollLeft: 0,
      addEventListener(type, listener) { this.events[type] = listener; },
      setAttribute(key, value) { this.attributes[key] = value; },
      matches: () => false,
      append(child) { this.children.push(child); },
      replaceChildren(fragment) { this.children = fragment.children; },
      scrollTo({ left }) { this.scrollLeft = left; }
    };
  }
  const ids = {
    pelakShowroomStrip: node(),
    pelakShowroomTrack: node(),
    pelakShowroomMotion: node()
  };
  const timers = [], ticks = [], rpcCalls = [], opened = [], frames = [];
  if (animate) ids.pelakShowroomTrack.animate = keyframes => { frames.push(keyframes); return { finished: Promise.resolve(), cancel() {} }; };
  const document = {
    hidden: false, getElementById: id => ids[id], createElement: node, createDocumentFragment: node,
    body: { classList: { contains: () => false } }
  };
  const ctx = {
    document,
    db: { rpc: async name => { rpcCalls.push(name); if (result instanceof Error) throw result; return result; } },
    window: {
      matchMedia: () => ({ matches: reduced }), addEventListener() {},
      setTimeout: fn => timers.push(fn), setInterval: fn => ticks.push(fn),
      pelakShowFreeShowroom: slug => opened.push(slug)
    }
  };
  vm.runInNewContext(code, ctx);
  return { ids, timers, ticks, rpcCalls, opened, frames };
}
test('Homepage entry point loads the existing directory once and opens the existing modal', async () => {
  const row = { slug: 'some-verified', verified: true, name: '<button>نام</button>', city: 'رشت' };
  const { ids, timers, ticks, rpcCalls, opened } = setup({ data: [row], error: null });
  assert.equal(ids.pelakShowroomStrip.hidden, true);
  await timers[0]();
  assert.deepEqual(rpcCalls, ['pelak_public_showroom_directory']);
  assert.equal(ids.pelakShowroomStrip.hidden, false);
  const track = ids.pelakShowroomTrack, motion = ids.pelakShowroomMotion;
  const link = track.children[0];
  assert.equal(link.href, '/?showroom=some-verified');
  assert.equal(link.children[0].textContent, '<button>نام</button>');
  assert.equal(link.children[1].textContent, 'رشت');
  let prevented = false;
  link.events.click({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(opened, ['some-verified']);
  link.events.click({ button: 0, ctrlKey: true, preventDefault: assert.fail });
  assert.deepEqual(opened, ['some-verified']);
  ticks[0]();
  assert.equal(track.scrollLeft, -144);
  motion.events.click();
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
  const { ids, timers, ticks } = setup({ data: [{ verified: true, slug: 'some-showroom', name: 'نام' }] }, true);
  await timers[0]();
  ticks[0]();
  assert.equal(ids.pelakShowroomMotion.hidden, true);
  assert.equal(ids.pelakShowroomTrack.scrollLeft, 0);
  ids.pelakShowroomTrack.events.keydown({ target: ids.pelakShowroomTrack, key: 'End', preventDefault() {} });
  assert.equal(ids.pelakShowroomTrack.scrollLeft, -300);
});
test('Shared web/PWA homepage mounts the initially hidden RTL strip immediately after the main header', () => {
  const index = readFileSync(require.resolve('../index.html'), 'utf8');
  assert.match(index, /<header class="nav pelak-premium-header"[^]*?<\/header>\s*<aside id="pelakShowroomStrip" dir="rtl" lang="fa"[^>]* hidden>/);
  assert.match(index, /<script src="\/pelak-showroom-strip\.js\?v=1" defer>/);
});

test('Automatic pass cycles slide, fade, then card flip; stopping disables all motion', async () => {
  const { ids, timers, ticks, frames } = setup({ data: [{ verified: true, slug: 'showroom-one', name: 'نام' }] }, false, true);
  await timers[0]();
  await ticks[0]();
  assert.equal(frames.length, 0);
  await ticks[0]();
  assert.equal(frames.length, 2);
  assert.equal(frames[1][0].opacity, 0.05);
  assert.equal(frames[1][0].transform, undefined);
  await ticks[0]();
  assert.equal(frames.length, 4);
  assert.match(frames[3][0].transform, /rotateX/);
  const track = ids.pelakShowroomTrack, before = track.scrollLeft;
  ids.pelakShowroomMotion.events.click();
  await ticks[0]();
  assert.equal(track.scrollLeft, before);
  assert.equal(frames.length, 4);
});
