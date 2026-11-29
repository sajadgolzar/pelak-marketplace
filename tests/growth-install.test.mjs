import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const script=readFileSync('pelak-ios-guide-analytics.js','utf8');
test('iOS guide records a persistent anonymous id; successful requests deduplicate',async()=>{
 const calls=[],storage=new Map(),window={}; const visitor='12345678-1234-1234-1234-123456789abc';
 vm.runInNewContext(script,{window,navigator:{userAgent:'iPhone'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},crypto:{randomUUID:()=>visitor},document:{getElementById:()=>null},fetch:async(url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:true};}});
 await window.pelakTrackStandaloneIosGuide();await window.pelakTrackStandaloneIosGuide();
 assert.deepEqual(calls,[{p_event:'ios_guide',p_visitor:visitor}]);
});
test('non-iOS guide does not record',()=>{const window={};vm.runInNewContext(script,{window,navigator:{userAgent:'Android'}});assert.equal(window.pelakTrackStandaloneIosGuide,undefined);});
test('owner dashboard uses separate launch counters and does not infer a conversion',()=>{const s=readFileSync('pelak-analytics.js','utf8');for(const id of ['paAndroidLaunch','paIosGuide','paIosLaunch'])assert.ok(s.includes(id));assert.ok(s.includes('نرخ تبدیل قطعی نیستند'));assert.ok(s.includes("role==='super_admin'"));});
