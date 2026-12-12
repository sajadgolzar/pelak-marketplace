import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const brands=html.match(/<section class="section brand-section hidden" id="brands">([\s\S]*?)<\/section>/)?.[1];
const cards=[...brands.matchAll(/<article class="brand-history-card">([\s\S]*?)<\/article>/g)];
const links=new Map(cards.map(([,card])=>{
 const key=card.match(/data-brand-logo="([^"]+)"/)?.[1];
 const anchors=[...card.matchAll(/<a class="brand-official-link" data-brand-official="([^"]+)" href="([^"]+)" target="_blank" rel="noopener noreferrer">([\s\S]*?)<\/a>/g)];
 assert.equal(anchors.length,1,key);
 assert.equal(anchors[0][1],key);
 return [key,{href:new URL(anchors[0][2]),label:anchors[0][3]}];
}));
test('73 brand cards have accessible HTTPS text links, separate from search and history',()=>{
 assert.equal(cards.length,73);assert.equal(links.size,cards.length);
 for(const [,card] of cards){
  assert.match(card,/<button[^>]+class="brand-tile"/);assert.match(card,/<summary>تاریخچه برند<\/summary>/);
  assert.match(card,/<\/button>[\s\S]*<a class="brand-official-link"/);
 }
 for(const [key,{href,label}] of links){
  assert.equal(href.protocol,'https:');assert.equal(href.username,'');assert.equal(href.password,'');assert.equal(href.search,'');
  assert.match(label,/<span>وب‌سایت رسمی<\/span> <bdi dir="ltr">[^<]+<\/bdi>/);
  assert.doesNotMatch(label,/<(?:img|iframe|script|link)\b/i);
  assert.doesNotMatch(href.hostname,/wiki|dealership|urlshortener/i,key);
 }
 assert.doesNotMatch(brands,/<(?:iframe|embed)\b/i);
});
test('manufacturer links match renamed and shared brands',()=>{
 assert.equal(links.get('bmw').href.hostname,'www.bmw.com');
 assert.equal(links.get('ssangyong').href.hostname,'en.kg-mobility.com');
 assert.match(links.get('ssangyong').label,/KGM \(SsangYong\)/);
 assert.match(links.get('lifan').label,/Afari \(Lifan\)/);
 assert.equal(links.get('omoda').href.href,links.get('jaecoo').href.href);
 assert.equal(links.get('tata').href.hostname,'cars.tatamotors.com');
});
