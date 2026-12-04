import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync('pelak-owner-health.js','utf8');
function fixture(rpc){
 const listeners={};const element=()=>({children:[],style:{},hidden:false,append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},setAttribute(){}});
 const root=element();const ctx=vm.createContext({document:{getElementById:()=>root,createElement:element},window:{addEventListener:(k,fn)=>(listeners[k]??=[]).push(fn)},user:{id:'owner'},db:{rpc}});
 vm.runInContext(code,ctx);
 const [section]=root.children;const [title,hint,refresh,status,output,warnings,history]=section.children;
 return {ctx,section,refresh,status,output,warnings,role:r=>listeners['pelak:admin-role'].forEach(fn=>fn({detail:{role:r}}))};
}
const sample={latest:{captured_at:new Date().toISOString(),metrics:{database_bytes:1000000,max_connections:60,client_connections:55,push:{errors:2},storage:{bytes:1000}}},history:[]};
test('non-owner cannot request health',async()=>{let calls=0;const f=fixture(async()=>{calls++;return {data:sample}});f.role('admin');await f.refresh.onclick();assert.equal(calls,0);assert.equal(f.section.hidden,true)});
test('owner sees snapshot and queue alerts',async()=>{const f=fixture(async()=>({data:sample}));f.role('super_admin');await f.refresh.onclick();assert.equal(f.section.hidden,false);assert.ok(f.output.children.length>5);assert.equal(f.warnings.children.length,2)});
test('account change discards private response',async()=>{let resolve;const f=fixture(()=>new Promise(r=>resolve=r));f.role('super_admin');const p=f.refresh.onclick();f.ctx.user={id:'other'};f.role(null);resolve({data:sample});await p;assert.equal(f.output.children.length,0);assert.equal(f.section.hidden,true)});
test('missing snapshot does not report healthy',async()=>{const f=fixture(async()=>({data:{latest:null}}));f.role('super_admin');await f.refresh.onclick();assert.equal(f.output.children.length,0);assert.match(f.status.textContent,/دریافت وضعیت ممکن نیست/)});
