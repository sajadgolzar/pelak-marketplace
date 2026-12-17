import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const grid = html.match(/<section id="pelakApprovedTools"[^>]*>(.*?)<\/section>/s)?.[1];
test('six homepage tools do not replace search or the free seller action', () => {
  assert.equal([...grid.matchAll(/data-label-index="/g)].length, 6);
  assert.match(grid, /<button[^>]+data-pelak-view="mine"[^>]*>.*?آگهی‌های من<\/span><\/button>/);
  assert.match(grid, /<a[^>]+href="\/showrooms\/"[^>]*>.*?نمایشگاه مجازی<\/span><\/a>/);
  assert.equal([...grid.matchAll(/href="\/car-price"/g)].length, 1);
  assert.match(html, /id="pelakHomeFreeListing"[^>]*data-pelak-view="sell"/);
  assert.match(html, /id="pelakQuickQuery"/);
});
test('retired homepage duplicates retain their existing non-home entrypoints', () => {
  const prices = read('pelak-price-entry.js'), discover = read('pelak-discovery-entry.js');
  assert.match(prices, /if\(shortcuts&&!document.querySelector\('\[data-pelak-home-grid="six"\]'\)/);
  assert.match(prices, /menu\.append\(a\)/);
  assert.match(discover, /querySelector\('\[data-pelak-home-grid="six"\]'\)\?null:\(tools\|\|fallback\)/);
  assert.match(discover, /if\(menu\)\{let a=menu\.querySelector/);
  assert.match(html, /\['listings','discover','sell','favorites','account'\]/);
});
