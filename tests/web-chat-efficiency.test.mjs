import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const html=readFileSync('index.html','utf8');
test('thread filters participants before latest 200 limit and blocks overlapping/background requests',async()=>{
 const code=html.slice(html.indexOf('async function fetchThread(silent=false)'),html.indexOf('window.pelakOpenChat=async function'));
 const uid='11111111-1111-1111-1111-111111111111',peer='22222222-2222-2222-2222-222222222222';let calls=0,filter='',orders=[],release;
 const q={select(){return this},eq(){return this},or(x){filter=x;return this},order(x,o){orders.push([x,o.ascending]);return this},limit(n){assert.equal(n,200);calls++;return new Promise(r=>{release=r;});}};
 const ctx={db:{from:()=>q},user:{id:uid},active:{listingId:'x',otherId:peer},seq:0,document:{hidden:true,createElement:()=>({})},status:{},msgBox:{scrollHeight:0,scrollTop:0,clientHeight:0,replaceChildren(){},append(){}},makeMessage:x=>x};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 await ctx.fetchThread(true);assert.equal(calls,0);
 ctx.document.hidden=false;const pending=ctx.fetchThread(true);await ctx.fetchThread(true);assert.equal(calls,1);
 assert.ok(filter.includes('sender_id.eq.'+uid+',recipient_id.eq.'+peer));assert.ok(filter.includes('sender_id.eq.'+peer+',recipient_id.eq.'+uid));
 assert.deepEqual(orders,[['created_at',false],['id',false]]);release({data:[{id:'new'},{id:'old'}]});await pending;
 assert.equal(ctx.active.lastSignature,'old|new');
});
