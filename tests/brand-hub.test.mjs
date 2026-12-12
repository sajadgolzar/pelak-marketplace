import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const page=read('brands/index.html'),home=read('index.html'),map=read('sitemap.xml');
const url='https://pelakauto.ir/brands/';
test('brand hub is linked, canonical and present once in the sitemap',()=>{
 assert(page.includes('<link rel="canonical" href="'+url+'">'));
 assert(page.includes('<h1>تاریخچه برندهای خودرو</h1>'));
 assert.doesNotMatch(page,/noindex/i);
 assert.match(home,/<footer[\s\S]*?<a href="\/brands\/">تاریخچه برندهای خودرو<\/a>/);
 assert.equal(map.split('<loc>'+url+'</loc>').length,2);
});
test('all brand histories are readable in static HTML and official targets match existing brand cards',()=>{
 const cards=[...page.matchAll(/<article class="card" id="([^"]+)" data-brand-card>([\s\S]*?)<\/article>/g)];
 assert.equal(cards.length,73);
 assert.equal(new Set(cards.map(row=>row[1])).size,73);
 for(const [,key,card] of cards){
  assert.match(card,/<h2>[^<]+<\/h2>/);assert.match(card,/<p class="history">[^<]+<\/p>/);
  const a=card.match(/<a class="official" href="([^"]+)"/);
  const original=home.match(new RegExp('data-brand-official="'+key+'" href="([^"]+)"'))?.[1];
  assert.equal(a?.[1],original,key);
 }
 assert.doesNotMatch(page,/<(?:iframe|embed)\b|<script[^>]+src="https:/i);
});
