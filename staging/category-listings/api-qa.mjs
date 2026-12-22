import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import {createCategoryDraftAPI} from './pelak-category-drafts.mjs';
import assert from 'node:assert/strict';
const db=new PGlite();
const A='00000000-0000-0000-0000-000000000001', B='00000000-0000-0000-0000-000000000002', M='00000000-0000-0000-0000-000000000003';
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('${A}'),('${B}'),('${M}');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE SQL STABLE AS $$ SELECT nullif(current_setting('app.fixture_actor',true),'')::uuid $$;
CREATE FUNCTION public.pelak_my_admin_role() RETURNS text LANGUAGE SQL STABLE AS $$ SELECT CASE WHEN auth.uid()='${M}'::uuid THEN 'super_admin' END $$; GRANT USAGE ON SCHEMA auth TO authenticated;`);
await db.exec(readFileSync(new URL('./Pelak-Category-Drafts-STAGING.sql',import.meta.url),'utf8'));
// Local test bridge: execute the operations used by the adapter against real PostgreSQL.
// Callers use the same methods as supabase-js; no external endpoint is used.
let actor=null;
async function as(a){actor=a;await db.exec('RESET ROLE');await db.query("SELECT set_config('app.fixture_actor',$1,false)",[a??'']);await db.exec('SET ROLE '+(a?'authenticated':'anon'));}
const wrap=async (sql,params=[])=>{try{return {data:(await db.query(sql,params)).rows,error:null};}catch(error){return {data:null,error};}};
const client={auth:{async getUser(){return {data:{user:actor?{id:actor}:null},error:null};}},from(name){
 let op='select',p={},cols='*',order='',limit='',filter=[];
 assert.equal(name,'pelak_category_listing_drafts');
 const safe=s=>{assert.match(s,/^[a-z_]+$/);return s};
 async function run(){
 const params=[],value=v=>{params.push(v);return '$'+params.length};
 const w=()=>filter.length?' WHERE '+filter.map(([kind,k,v])=>kind==='eq'?safe(k)+'='+value(v):safe(k)+' IN ('+v.map(value).join(',')+')').join(' AND '):'';
 if(op==='insert')return wrap('INSERT INTO public.'+name+'('+Object.keys(p).map(safe).join(',')+') VALUES('+Object.values(p).map(value).join(',')+') RETURNING '+cols,params);
 if(op==='update'){const assignments=Object.entries(p).map(([k,v])=>safe(k)+'='+value(v));return wrap('UPDATE public.'+name+' SET '+assignments.join(',')+w()+' RETURNING '+cols,params);}
 return wrap('SELECT '+cols+' FROM public.'+name+w()+order+limit,params);
 }
 return {select(s){cols=s.split(',').map(safe).join(',');return this;},insert(s){op='insert';p=s;return this;},update(s){op='update';p=s;return this;},eq(k,v){filter.push(['eq',k,v]);return this;},in(k,v){filter.push(['in',k,v]);return this;},order(k,{ascending}){order=' ORDER BY '+safe(k)+(ascending?' ASC':' DESC');return this;},limit(n){limit=' LIMIT '+Number(n);return this;},then(y,n){return run().then(y,n)},async single(){const r=await run();return {...r,data:r.data?.[0]??null};},async maybeSingle(){return this.single();}};
 },async rpc(name,p){const a=Object.values(p??{});return wrap('SELECT * FROM public.'+name+'('+a.map((_,i)=>'$'+(i+1)).join(',')+')',a);}};
const api=createCategoryDraftAPI(client);
await as(null);await assert.rejects(()=>api.mine(),/وارد حساب/);
await as(A);
const motor=await api.save('motor',{title:' موتور ',city:'رشت',details:'{}'});
assert.equal(motor.title,'موتور');
const part=await api.save('parts',{title:'قطعه',city:'فومن',details:'{}'});
const stay=await api.save('stay',{title:'سوئیت ساختگی',city:'رشت',details:'{}'});
await api.submit(motor.id);await api.submit(part.id);assert.equal((await api.mine()).length,3);
await assert.rejects(()=>api.pending('motor'));await assert.rejects(()=>api.save('motor',{title:'نباید',city:'رشت'},motor.id));
await as(B);assert.deepEqual(await api.mine(),[]);await assert.rejects(()=>api.submit(stay.id));
await as(M);assert.deepEqual(await api.counts(),{motor:1,parts:1,property:0,stay:0,newspaper:0,jobs:0,lost_items:0,lost_documents:0,roommates:0});
assert.equal((await api.pending('motor'))[0].id,motor.id);
await api.returnForEdit(motor.id);
assert.deepEqual(await api.counts(),{motor:0,parts:1,property:0,stay:0,newspaper:0,jobs:0,lost_items:0,lost_documents:0,roommates:0});
await as(A);assert.equal((await api.save('motor',{title:'اصلاح',city:'رشت'},motor.id)).title,'اصلاح');
await api.submit(motor.id);await as(M);assert.equal((await api.pending('motor'))[0].title,'اصلاح');
assert.equal((await api.pending('parts'))[0].id,part.id);
console.log('PASS frontend data adapter with local Postgres: create/edit/submit, owner isolation, admin counts and queue return, draft-only stay.');
await db.close();
