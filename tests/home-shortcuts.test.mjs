import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const grid = html.match(/<section id="pelakApprovedTools"[^>]*>(.*?)<\/section>/s)?.[1];
test('five homepage tools with one business hub do not replace search or the free seller action', () => {
  assert.equal([...grid.matchAll(/data-label-index="/g)].length, 5);
  assert.match(grid, /<button[^>]+data-pelak-view="search"[^>]*>.*?فیلتر خودرو<\/span><\/button>/);
  assert.match(grid, /<a[^>]+href="\/businesses\/\?register=1"[^>]*id="pelakHomeBusinessRegister"[^>]*>.*?کسب‌وکار مجازی<\/span><\/a>/);
  assert.doesNotMatch(grid, /href="\/showrooms\/"/);
  assert.equal([...grid.matchAll(/href="\/car-price"/g)].length, 1);
  assert.match(html, /id="pelakHomeFreeListing"[^>]*data-pelak-view="sell"/);
  assert.match(html, /id="pelakQuickQuery"/);
});
test('retired homepage duplicates retain their existing non-home entrypoints', () => {
  const prices = read('pelak-price-entry.js'), discover = read('pelak-discovery-entry.js');
  assert.match(prices, /if\(shortcuts&&!document.querySelector\('\[data-pelak-home-grid="six"\]'\)/);
  assert.match(prices, /menu\.append\(a\)/);
  assert.match(discover, /let a=menu\.querySelector\('\[data-pelak-explore-link\]'\)/);
  assert.match(discover, /else menu\.append\(a\)/);
  assert.match(html, /const pwaNavRoutes=\[\['listings',0\],\['discover',-1\],\['sell',2\],\['favorites',1\],\['account',4\]\]/);
});
