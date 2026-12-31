import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const header=index.match(/<header class="nav pelak-premium-header" id="pelakStage9Shell">([\s\S]*?)<\/header>/)?.[1];
const code=header?.match(/<script id="pelak-stage9-public">([\s\S]*?)<\/script>/)?.[1];
test('approved compact shell preserves header controls and four service entry points',()=>{
 assert.ok(header&&code);assert.match(header,/id="pelakMenuTrigger"/);assert.match(header,/class="pelak-header-account"/);
 assert.deepEqual([...header.matchAll(/data-service="(market|taxi|food|map)"/g)].map(m=>m[1]),['market','taxi','food','map']);
 assert.match(header,/data-service="market" aria-pressed="true" aria-current="page"/);
 for(const key of ['taxi','food'])assert.match(header,new RegExp('data-service="'+key+'"[^]*?class="pelak-stage9-experimental"[^]*?</button>'));
 assert.doesNotMatch(header.match(/data-service="map"[^]*?<\/a>/)[0],/آزمایشی|experimental/);
 assert.doesNotMatch(header,/private-stage9|href="\/(taxi|food|map)\/?"/);
 assert.match(header,/در حال حاضر درخواست سفر و پرداخت در دسترس نیست/);
 assert.match(header,/در حال حاضر ثبت سفارش و پرداخت در دسترس نیست/);
 assert.match(header,/<a id="pelakStage9MapOpen" class="pelak-stage9-tab" data-service="map" href="\/pelak-map\/"/);
 assert.doesNotMatch(header,/pelakServicePanel-map|ورود به پلاک‌مپ/);
 assert.doesNotMatch(code,/pelakLocationDialog|pelak-location-trigger|pelak-map-launch|mapUnavailable/);
 assert.doesNotMatch(header,/live traffic|real.time traffic|legal speed|ترافیک زنده|سرعت مجاز/);
 assert.doesNotMatch(index,/<link[^>]*rel="(?:preload|prefetch|modulepreload)"[^>]*href="\/pelak-map\//);
 assert.doesNotMatch(code,/fetch\(|XMLHttpRequest|sendBeacon|location\.assign|\.submit\(|localStorage|sessionStorage/);
});
function fixture(){
 const make=(key)=>({dataset:{service:key,stage9Copy:key},attributes:{},hidden:true,textContent:'',disabled:false,events:{},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},addEventListener(k,f){this.events[k]=f}});
 const tabs=['market','taxi','food'].map(make),panels=['taxi','food'].map(make),mapLink=make('map');
 const copies=[...tabs,mapLink];const nav=make('nav');nav.querySelectorAll=selector=>{assert.equal(selector,'button[data-service]');return tabs};nav.contains=n=>tabs.includes(n)||n===mapLink;const shell=make('shell');shell.querySelectorAll=()=>copies;
 let navigations=0;
 const elements={pelakStage9Shell:shell,pelakStage9Tabs:nav,pelakServicePanel_taxi:panels[0],pelakServicePanel_food:panels[1],pelakStage9MapOpen:mapLink};
 const doc={documentElement:{lang:'fa'},getElementById(id){assert.notEqual(id,'pelakLocationDialog');return elements[id.replaceAll('-','_')]||null},querySelector(){throw new Error('MAP header must not touch the listing location picker')}};
 const events={},window={pelakNavigate(v){assert.equal(v,'listings');navigations++},addEventListener(k,f){events[k]=f}};
 vm.runInNewContext(code,{document:doc,window});
 return {tabs,panels,doc,events,mapLink,click(i){nav.events.click({target:{closest:()=>tabs[i]}})},clickMap(){nav.events.click({target:{closest:selector=>{assert.equal(selector,'button[data-service]');return null}},preventDefault(){throw new Error('MAP native navigation must not be prevented')}})},counts:()=>({navigations})};
}
test('taxi and food stay informative, and market remains available',()=>{
 const f=fixture();f.click(1);assert.equal(f.tabs[1].attributes['aria-current'],'page');assert.deepEqual(f.panels.map(p=>p.hidden),[false,true]);f.click(2);assert.deepEqual(f.panels.map(p=>p.hidden),[true,false]);assert.deepEqual(f.counts(),{navigations:0});f.click(0);assert.deepEqual(f.panels.map(p=>p.hidden),[true,true]);assert.equal(f.counts().navigations,1);
});
test('whole MAP tab is a native independent route, not a panel or listing location picker',()=>{
 const f=fixture();f.clickMap();assert.equal(f.mapLink.events.click,undefined);assert.equal(f.mapLink.textContent,'پلاک‌مپ');assert.deepEqual(f.panels.map(p=>p.hidden),[true,true]);assert.equal(f.counts().navigations,0);
 assert.match(header,/<a id="pelakStage9MapOpen"[^>]*href="\/pelak-map\/"[^>]*>[\s\S]*?data-stage9-copy="map">پلاک‌مپ<\/strong>[\s\S]*?<\/a>/);
 assert.doesNotMatch(code,/pelakLocationDialog|pelak-location-trigger|pelak-map-launch/);
});
test('navigation and localization do not strand a service panel',()=>{const f=fixture();f.click(2);f.events['pelak:browse-leaving']();assert.deepEqual(f.panels.map(p=>p.hidden),[true,true]);f.click(1);f.events['pelak:pwa-route']();assert.equal(f.tabs[0].attributes['aria-current'],'page');for(const lang of ['en','ar','ka','fa']){f.doc.documentElement.lang=lang;f.events['pelak:language-changed']();assert.ok(f.tabs.every(t=>t.textContent));assert.ok(f.mapLink.textContent);assert.equal(f.mapLink.events.click,undefined);}});
