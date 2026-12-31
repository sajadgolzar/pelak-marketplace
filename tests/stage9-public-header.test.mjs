import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const header=index.match(/<header class="nav pelak-premium-header" id="pelakStage9Shell">([\s\S]*?)<\/header>/)?.[1];
const code=header?.match(/<script id="pelak-stage9-public">([\s\S]*?)<\/script>/)?.[1];
test('approved compact shell preserves existing header controls and four service buttons',()=>{
 assert.ok(header&&code);assert.match(header,/id="pelakMenuTrigger"/);assert.match(header,/class="pelak-header-account"/);
 assert.deepEqual([...header.matchAll(/data-service="(market|taxi|food|map)"/g)].map(m=>m[1]),['market','taxi','food','map']);
 assert.match(header,/data-service="market" aria-pressed="true" aria-current="page"/);
 for(const key of ['taxi','food'])assert.match(header,new RegExp('data-service="'+key+'"[^]*?class="pelak-stage9-experimental"[^]*?</button>'));
 assert.doesNotMatch(header.match(/data-service="map"[^]*?<\/button>/)[0],/آزمایشی|experimental/);
 assert.doesNotMatch(header,/private-stage9|href="\/(taxi|food|map)\/?"/);
 assert.match(header,/در حال حاضر درخواست سفر و پرداخت در دسترس نیست/);
 assert.match(header,/در حال حاضر ثبت سفارش و پرداخت در دسترس نیست/);
 assert.match(header,/مسیر خیابانی و زمان تقریبی سفر/);
 assert.match(header,/<a id="pelakStage9MapOpen"[^>]*href="\/pelak-map\/"[^>]*>ورود به پلاک‌مپ<\/a>/);
 assert.doesNotMatch(code,/pelakLocationDialog|pelak-location-trigger|pelak-map-launch|mapUnavailable/);
 assert.doesNotMatch(header,/live traffic|real.time traffic|legal speed|ترافیک زنده|سرعت مجاز/);
 assert.doesNotMatch(index,/<link[^>]*rel="(?:preload|prefetch|modulepreload)"[^>]*href="\/pelak-map\//);
 assert.doesNotMatch(code,/fetch\(|XMLHttpRequest|sendBeacon|location\.assign|\.submit\(|localStorage|sessionStorage/);
});
function fixture(){
 const make=(key)=>({dataset:{service:key,stage9Copy:key},attributes:{},hidden:true,textContent:'',disabled:false,events:{},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},addEventListener(k,f){this.events[k]=f}});
 const tabs=['market','taxi','food','map'].map(make),panels=['taxi','food','map'].map(make),mapLink=make('mapOpen'),mapInfo=make('mapInfo');
 const copies=[...tabs,mapLink,mapInfo];const nav=make('nav');nav.querySelectorAll=()=>tabs;nav.contains=n=>tabs.includes(n);const shell=make('shell');shell.querySelectorAll=()=>copies;
 let navigations=0;
 const elements={pelakStage9Shell:shell,pelakStage9Tabs:nav,pelakServicePanel_taxi:panels[0],pelakServicePanel_food:panels[1],pelakServicePanel_map:panels[2],pelakStage9MapOpen:mapLink};
 const doc={documentElement:{lang:'fa'},getElementById(id){assert.notEqual(id,'pelakLocationDialog');return elements[id.replaceAll('-','_')]||null},querySelector(){throw new Error('MAP header must not touch the listing location picker')}};
 const events={},window={pelakNavigate(v){assert.equal(v,'listings');navigations++},addEventListener(k,f){events[k]=f}};
 vm.runInNewContext(code,{document:doc,window});
 return {tabs,panels,doc,events,mapLink,mapInfo,click(i){nav.events.click({target:{closest:()=>tabs[i]}})},counts:()=>({navigations})};
}
test('select only requested service without API traffic or mutating current listing feed',()=>{
 const f=fixture();f.click(1);assert.equal(f.tabs[1].attributes['aria-current'],'page');assert.deepEqual(f.panels.map(p=>p.hidden),[false,true,true]);f.click(2);assert.deepEqual(f.panels.map(p=>p.hidden),[true,false,true]);f.click(3);assert.deepEqual(f.panels.map(p=>p.hidden),[true,true,false]);assert.deepEqual(f.counts(),{navigations:0});f.click(0);assert.deepEqual(f.panels.map(p=>p.hidden),[true,true,true]);assert.equal(f.counts().navigations,1);
});
test('MAP panel exposes a native independent route only; listing location remains separate',()=>{
 const f=fixture();f.click(3);assert.equal(f.panels[2].hidden,false);assert.equal(f.mapLink.events.click,undefined);assert.equal(f.mapLink.textContent,'ورود به پلاک‌مپ');
 assert.match(header,/<a id="pelakStage9MapOpen"[^>]*href="\/pelak-map\/"/);
 assert.equal(f.counts().navigations,0);assert.doesNotMatch(code,/pelakLocationDialog|pelak-location-trigger|pelak-map-launch/);
});
test('navigation and localization do not strand a service panel',()=>{const f=fixture();f.click(2);f.events['pelak:browse-leaving']();assert.deepEqual(f.panels.map(p=>p.hidden),[true,true,true]);f.click(1);f.events['pelak:pwa-route']();assert.equal(f.tabs[0].attributes['aria-current'],'page');for(const lang of ['en','ar','ka','fa']){f.doc.documentElement.lang=lang;f.events['pelak:language-changed']();assert.ok(f.tabs.every(t=>t.textContent));assert.ok(f.mapLink.textContent);assert.ok(f.mapInfo.textContent);assert.equal(f.mapLink.events.click,undefined);}});
