import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const specs=[
 ['analytics',read('pelak-analytics.js').match(/void \(async\(\)=>\{const epoch=roleEpoch,c=await client\(\);if\(!c\)return;[^\n]+?\}\)\(\);/g)?.at(-1),'setRole'],
 ['reports',read('pelak-listing-reports.js').match(/void \(async\(\)=>\{try\{const c=await getDb\(\);const session=await c\.auth\.getSession\(\);[^\n]+?\}\)\(\);/g)?.at(-1),'roleChange'],
];
for(const [kind,source,receiver] of specs){
 test(kind+' only initializes admin role for a currently signed-in account',async()=>{
  assert.ok(source,'initial role task must be present');
  const code=source.replace(/^void /,'').replace(/;$/,'');
  for(const [initial,after,want] of [[null,null,[]],['a','a',['super_admin']],['a','b',[]],['a',null,[]]]){
   let uid=initial,requests=0;const roles=[];
   const c={auth:{getSession:async()=>({data:{session:uid?{user:{id:uid}}:null},error:null})},rpc:async()=>{requests++;uid=after;return {data:'super_admin',error:null};}};
   const ctx={roleEpoch:0,window:{PelakMetricsV3:{attachClient(){}}},client:async()=>c,getDb:async()=>c,call:async()=>{const r=await c.rpc();return r.data;},[receiver]:r=>roles.push(r)};
   await vm.runInNewContext(code,ctx);
   assert.equal(requests,initial?1:0);assert.deepEqual(roles,want);
  }
  assert.match(read(kind==='analytics'?'pelak-analytics.js':'pelak-listing-reports.js'),/addEventListener\('pelak:admin-role'/,'normal auth role changes must still be observed');
 });
}
test('support initial role is guarded by current session and normal role listener remains',()=>{
 const html=read('pelak-support-chat.js');
 assert.match(html,/const uid=data\?\.session\?\.user\?\.id;if\(error\|\|!uid\|\|!personalCurrent\(uid,epoch\)\|\|staffEpoch!==scope\)return;const reply=await c\.rpc\('pelak_my_admin_role'\);if\(reply\.error\|\|!personalCurrent\(uid,epoch\)\|\|staffEpoch!==scope\)return;applyStaffRole\(reply\.data\)/);
 assert.match(html,/window\.addEventListener\('pelak:admin-role',e=>applyStaffRole\(e\.detail\?\.role\)\)/);
});

test('analytics initial admin role result is discarded after same-account role revocation',async()=>{
 const code=specs[0][1].replace(/^void /,'').replace(/;$/,'');const roles=[];
 const c={auth:{getSession:async()=>({data:{session:{user:{id:'a'}}}})},rpc:async()=>{ctx.roleEpoch++;return {data:'super_admin',error:null};}};
 const ctx={roleEpoch:0,client:async()=>c,window:{PelakMetricsV3:{attachClient(){}}},setRole:r=>roles.push(r)};
 await vm.runInNewContext(code,ctx);assert.deepEqual(roles,[]);
 assert.match(read('pelak-analytics.js'),/addEventListener\('pelak:admin-role',e=>\{roleEpoch\+\+;setRole/);
});
