import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync('pelak-location.js','utf8'),origin='https://pelakauto.ir',key='pelakLocationVisitV1',oldKey='pelakLocationV1';
function storage(seed={}){const m=new Map(Object.entries(seed));return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
function run(s,kind='navigate',referrer='',legacyFilter=storage()){
 const window={sessionStorage:s,localStorage:legacyFilter,performance:{getEntriesByType:()=>[{type:kind}]}};
 const events=[];const document={referrer,readyState:'loading',addEventListener:()=>{},dispatchEvent:e=>{events.push(e.type);return true;}};
 vm.runInNewContext(code,{window,document,location:{origin},URL,Event});
 assert.deepEqual(events,['pelak:searchable-select-ready']);
 assert.equal(typeof window.PelakSearchableSelect,'function');
 return window.PelakLocation;
}
const rasht={province:'گیلان',city:'رشت',radiusKm:5,rangeCities:[['گیلان','رشت']],searchPoint:{latitude:37.281234,longitude:49.581234}};
test('production bundle ignores legacy saved filters on fresh homepage, preserves deliberate visit and excludes precise coordinates from storage',()=>{
 const legacy=storage({[oldKey]:JSON.stringify(rasht)}),s=storage();
 const first=run(s,'navigate','',legacy);
 assert.equal(first.get().province,'');
 assert.equal(first.get().cities.length,0);
 first.set(rasht);
 assert.equal(first.get().city,'رشت');
 assert.equal(first.get().radiusKm,5);
 assert.equal(first.get().searchPoint.latitude,37.28123);
 assert.doesNotMatch(s.getItem(key),/latitude|longitude|searchPoint|accuracy/);
 const query={in:(column,values)=>({column,values})};
 assert.ok(first.applyQuery(query,first.get()).values.includes('رشت'));
 assert.equal(run(s,'navigate',origin+'/businesses/').get().city,'رشت');
 const back=run(s,'back_forward','');
 assert.equal(back.get().city,'رشت');
 assert.equal(back.get().searchPoint,undefined);
 assert.equal(run(s,'reload',origin+'/').get().province,'');
 assert.equal(s.getItem(key),null);
 assert.notEqual(legacy.getItem(oldKey),null,'legacy value is ignored, not migrated or rewritten');
});
test('direct and external entries start nationwide; intentional same-visit city and clear remain functional',()=>{
 const s=storage(),one=run(s);
 one.set({province:'البرز',city:'کرج'});
 assert.equal(one.get().city,'کرج');
 assert.equal(run(s,'navigate','https://example.com/').get().province,'');
 const two=run(s);
 two.set({province:'البرز',city:'کرج'});
 assert.equal(run(s).get().province,'');
 const three=run(s);
 three.set({province:'البرز',city:'کرج'});
 assert.ok(three.get().cities.includes('کرج'));
 three.set({});
 assert.equal(three.get().cities.length,0);
 const query={in:()=>{throw Error('clear filter must not call city predicate')}};
 assert.equal(three.applyQuery(query,three.get()),query);
});
