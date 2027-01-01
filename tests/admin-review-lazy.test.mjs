import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const html=readFileSync('index.html','utf8');
const src=html.match(/<script id="pelak-admin-review-lazy-entry">([\s\S]*?)<\/script>/)[1];
const core=readFileSync('pelak-admin-review-core.js','utf8');
function fixture(actor=null){
 const events=new Map(),pending=[],calls=[],timers=[];
 const window={pelakLoadScreenScript(url){calls.push(url);return new Promise((resolve,reject)=>pending.push({resolve,reject}))},addEventListener(n,f){events.set(n,f)}};
 const c=vm.createContext({window,user:actor,document:{getElementById(){return {addEventListener(n,f){events.set(n,f)}}}},setTimeout(f){timers.push(f)}});
 vm.runInContext(src,c);
 const flush=()=>{while(timers.length)timers.shift()()};
 return {window,c,events,pending,calls,flush};
}
const tick=()=>new Promise(setImmediate);
test('guest, guest menu and online events fetch no admin script',()=>{const f=fixture();f.flush();f.events.get('click')();f.events.get('online')();assert.equal(f.calls.length,0);});
test('same-document login schedules one exact same-origin static script even with duplicate auth events',async()=>{const f=fixture();f.c.user={id:'fixture'};f.window.pelakMaybeLoadAdmin();f.window.pelakMaybeLoadAdmin();assert.equal(f.calls.length,0);f.flush();f.events.get('click')();assert.deepEqual(f.calls,['/pelak-admin-review-core.js?v=1']);f.window.pelakAdminReviewCoreReady=true;f.pending[0].resolve();await tick();f.events.get('online')();assert.equal(f.calls.length,1);});
test('existing authenticated session starts after synchronous auth callback',()=>{const f=fixture({id:'fixture'});assert.equal(f.calls.length,0);f.flush();assert.equal(f.calls.length,1);});
test('logout before scheduled callback never downloads; failed load retries on menu only while signed in',async()=>{const f=fixture({id:'fixture'});f.c.user=null;f.flush();assert.equal(f.calls.length,0);f.c.user={id:'another'};f.window.pelakMaybeLoadAdmin();f.flush();f.pending[0].reject(Error('offline'));await tick();f.c.user=null;f.events.get('online')();assert.equal(f.calls.length,1);f.c.user={id:'other'};f.events.get('click')();assert.equal(f.calls.length,2);});
test('guest HTML is freed of admin core while role and account guards are intact',()=>{
 assert.doesNotMatch(html,/PELAK admin extension\.|<script[^>]+src=["'][^"']*pelak-admin-review-core/);
 assert.match(html,/function updateAuth\(\).*window\.pelakMaybeLoadAdmin\?\.\(\);}/);
 assert.match(core,/const next=await rpc\('pelak_my_admin_role'\)/);
 assert.match(core,/request!==roleRequest\|\|uid!==user\?\.id/);
 assert.match(core,/roleUserId!==uid.*clearAdminReview\(\)/);
 assert.match(core,/if\(!db\|\|!uid\).*clearAdminReview\(\)/);
 assert.ok(gzipSync(core).length-gzipSync(src).length>6000);
});
