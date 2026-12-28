import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('index.html','utf8');
const ownerModule=readFileSync('staging/category-listings/pelak-owner-category-list.mjs','utf8');
const region=html.slice(html.indexOf('const PELAK_MINE_CATEGORIES='),html.indexOf('let pelakVehicleFormOwner='));
class Element{
 constructor(){this.children=[];this.hidden=false;this.style={};this.attributes={};this.dataset={};this.nodeText='';this.classes=new Set();this.classList={contains:name=>this.classes.has(name)};this.isConnected=true;}
 replaceChildren(...children){this.nodeText='';this.children=children;}
 append(...children){this.children.push(...children);}
 set textContent(value){this.replaceChildren();this.nodeText=String(value);}
 get textContent(){return this.nodeText+this.children.map(x=>x.textContent).join(' ');}
 setAttribute(key,value){this.attributes[key]=value;}
 querySelector(){return null;}
 querySelectorAll(){return [];}
 insertAdjacentElement(){}
 remove(){}
}
const A='00000000-0000-4000-8000-000000000101',B='00000000-0000-4000-8000-000000000102';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const timestamp=n=>new Date(Date.UTC(2026,1,n)).toISOString();
const car=(n,u=A)=>({listing:{id:id(n),user_id:u,title:'car '+n,created_at:timestamp(n)},category:'published'});
const category=(n,u=A)=>({id:id(n),owner_id:u,title:'category '+n,category:'services',status:'approved',created_at:timestamp(n)});
function fixture(){
 const elements=Object.fromEntries(['myGrid','pelakMineSection','pelakMineCategories','pelakMineLoadStatus','pelakMineActionStatus','pelakMinePager','editingId'].map(k=>[k,new Element()]));
 const el=k=>elements[k]||null,node=text=>{const e=new Element();e.textContent=text;return e;};
 let failCar=false,failCategory=false,failRender=false,delayed=null;
 const cars=[car(20),car(18),car(16),car(14),car(12),car(10),car(8),car(6),car(4),car(2)];
 const categories=[category(19),category(17),category(15),category(13),category(11),category(9),category(7),category(5),category(3),category(1)];
 const before=(r,c)=>!c||r.created_at<c.created_at||r.created_at===c.created_at&&r.id<c.id;
 let ctx;
 ctx=vm.createContext({window:{pelakFetchOwnerCategoryMine:async(uid,filter,cursor,limit)=>{
  if(failCategory)throw Error('offline category');
  return uid===A&&(filter==='all'||filter==='published')?categories.filter(r=>before(r,cursor)).slice(0,limit+1):[];
 },pelakRenderOwnerCategoryMine:r=>{if(failRender)throw Error('card error');return node(r.title);}},$:el,document:{createElement:()=>new Element()},user:{id:A},myRows:[],db:{rpc:async(name,p)=>{
  if(name!=='pelak_my_listing_management_page')return {data:[]};
  const u=ctx.user?.id,rows=u===A&&(p.p_category==='all'||p.p_category==='published')?cars.filter(x=>before(x.listing,p.p_before_at?{created_at:p.p_before_at,id:p.p_before_id}:null)).slice(0,p.p_page_size+1):[];
  if(delayed){const delay=delayed;delayed=null;await delay;}
  if(failCar)return {error:{message:'network error'}};
  return {data:rows};
 }},card:r=>node(r.title),pelakLifeNotices:()=>{},loadMineLegacy:()=>{throw Error('unexpected legacy');}});
 vm.runInContext(region+';globalThis.runMine=loadMine;globalThis.state=pelakMineManagement;globalThis.merge=pelakCombinedMinePage;',ctx);
 return {ctx,elements,run:()=>ctx.runMine(),fail:(c,d)=>{failCar=c;failCategory=d;},delay:p=>{delayed=p;},renderFail:v=>{failRender=v;},rows:()=>elements.myGrid.children.map(x=>x.textContent)};
}
test('real loadMine merges pages and shared filter, with no gaps or duplicate records',async()=>{
 const f=fixture();await f.run();
 assert.deepEqual(f.rows(),Array.from({length:12},(_,i)=>(i%2?'category ':'car ')+(20-i)));
 const next=f.elements.pelakMinePager.children[2];assert.equal(next.disabled,false);next.onclick();await new Promise(r=>setImmediate(r));
 assert.deepEqual(f.rows(),Array.from({length:8},(_,i)=>(i%2?'category ':'car ')+(8-i)));
 assert.equal(f.elements.pelakMinePager.children[2].disabled,true);
 const drafts=f.elements.pelakMineCategories.children[1];drafts.onclick();await new Promise(r=>setImmediate(r));
 assert.equal(f.rows().length,0);assert.equal(f.elements.pelakMineLoadStatus.textContent,'در این وضعیت آگهی‌ای نداری.');
});
test('successful rows remain visible when either source fails; retry rather than false empty',async()=>{
 const f=fixture();f.fail(true,false);await f.run();assert.equal(f.rows().length,10);assert.ok(f.rows().every(x=>x.startsWith('category ')));
 assert.match(f.elements.pelakMineLoadStatus.textContent,/دریافت نشدند/);assert.doesNotMatch(f.elements.pelakMineLoadStatus.textContent,/نداری/);
 f.fail(false,true);await f.run();assert.equal(f.rows().length,10);assert.ok(f.rows().every(x=>x.startsWith('car ')));
 f.fail(true,true);await f.run();assert.equal(f.rows().length,0);assert.match(f.elements.pelakMineLoadStatus.textContent,/دریافت نشدند/);
 f.fail(false,false);await f.run();assert.equal(f.rows().length,12);assert.equal(f.elements.pelakMineLoadStatus.textContent,'');
});
test('microsecond differences retain server chronology without skipping a source cursor',()=>{
 const f=fixture(),a=car(20),b=category(19);
 a.listing.created_at='2026-02-20T00:00:00.123400+00:00';b.created_at='2026-02-20T00:00:00.123900+00:00';
 const result=f.ctx.merge([a],[b],1);assert.equal(result.selected[0].kind,'category');assert.equal(result.lastCar,null);assert.equal(result.lastCategory.id,b.id);assert.equal(result.more,true);
});
test('a malformed card does not hide other valid ads or advance the incomplete page',async()=>{
 const f=fixture();f.renderFail(true);await f.run();
 assert.equal(f.rows().length,6);assert.ok(f.rows().every(x=>x.startsWith('car ')));
 assert.match(f.elements.pelakMineLoadStatus.textContent,/نمایش بخشی/);assert.equal(f.elements.pelakMinePager.hidden,true);
 f.renderFail(false);await f.run();assert.equal(f.rows().length,12);
});
test('changing account clears prior rows and rejects delayed callbacks',async()=>{
 const f=fixture();await f.run();let release;f.delay(new Promise(r=>{release=r;}));const old=f.run();f.ctx.user={id:B};await f.run();release();await old;
 assert.equal(f.rows().length,0);assert.equal(f.elements.pelakMineLoadStatus.textContent,'در این وضعیت آگهی‌ای نداری.');
});
test('category provider is owner verified and sends exact independent keyset filters',async()=>{
 let actor=A,rows=[category(20),category(19)],calls=[];
 const moduleCode=ownerModule.replace(/^import .*?;\s*/,'').replace('export function','function');
 const e=new Element(),doc={createElement:()=>new Element()};e.ownerDocument=doc;
 const q={select:()=>q,eq:(...v)=>(calls.push(v),q),order:()=>q,or:v=>(calls.push(v),q),range:()=>q,then:yes=>yes({data:rows})};
 const db={auth:{getUser:async()=>({data:{user:{id:actor}}})},from:()=>q};
 const mount=new Function('categoryLabels',moduleCode+';return mountOwnerCategoryList;')({services:'خدمات'});
 const api=mount(e,db,{win:{},ownerSection:new Element()});
 const result=await api.fetchUnifiedPage(A,'published',{id:id(21),created_at:timestamp(21)},12);
 assert.equal(result.length,2);assert.ok(calls.some(x=>Array.isArray(x)&&x[0]==='owner_id'&&x[1]===A));
 assert.ok(calls.some(x=>Array.isArray(x)&&x[0]==='status'&&x[1]==='approved'));assert.ok(calls.some(x=>typeof x==='string'&&x.includes('created_at.lt.')));
 rows=[category(20,B)];await assert.rejects(api.fetchUnifiedPage(A,'all'),/invalid category page/);
 actor=B;await assert.rejects(api.fetchUnifiedPage(A,'all'),/account verification failed/);
});
