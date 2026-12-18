import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const src=html.slice(html.indexOf('const pelakGlobalSearch ='),html.indexOf('window.pelakResetPublicFilters='));
function el(tag='div'){
 return {tag,children:[],dataset:{},attrs:{},style:{},classList:{add(){}}, append(...xs){for(const x of xs){x.parentNode=this;this.children.push(x)}},after(x){this.parentNode.append(x)},setAttribute(k,v){this.attrs[k]=v},replaceChildren(...xs){for(const c of this.children)c.parentNode=null;this.children=[];this.append(...xs)}};
}
function fixture(){
 const frame=el(),grid=el();grid.id='carsGrid';frame.append(grid);
 const fields={makeFilter:{value:''},countryFilter:{value:''},statusFilter:{value:''},searchText:{value:''},modelFilter:{value:''}}, loaded=[], calls=[];
 const byId=id=>frame.children.find(x=>x.id===id)||fields[id]||null;
 let cursorCall;
 const fetch=()=>({select(){return this},eq(){return this},or(){return this},order(){return this},range(start,end){calls.push([start,end]);return cursorCall(start)}});
 const db={from:fetch,rpc:fetch}, window={pelakPublicFetchColumns:'id,title',pelakRadarSearchLink:()=>null},document={createElement:el,getElementById:byId};
 const row=id=>({id,title:'نمونه',make:'',country:'',model:'',trim:''});
 const fn=Function('document','$','db','window','card','PELAK_PAGE_SIZE','publicRows',src+';let pelakPublicLoadState="ready"; return {draw:pelakDrawPublicRows,more:pelakFetchMorePublic,search:pelakLoadGlobalSearchPage,searchState:pelakGlobalSearch,invalidate:pelakInvalidateGlobalSearch,setMore:(n)=>{pelakPublicMoreAvailable=n;pelakPublicCursor=publicRows.length},startReload:()=>{pelakPublicGeneration++;pelakPublicLoadingMore=false},readFeed:()=>publicRows};');
 const api=fn(document,byId,db,window,r=>Object.assign(el('article'),{row:r}),3,loaded);
 return {api,row,grid,loaded,calls,button:()=>byId('pelakPublicPager').children[1],setFetch:f=>cursorCall=f};
}
test('load more appends without replacing existing cards, and ignores repeated ids',async()=>{
 const f=fixture();f.loaded.push(f.row('first'),f.row('second'),f.row('third'));f.api.setMore(true);f.api.draw([...f.loaded]);
 const old=f.grid.children.slice(),button=f.button();
 f.setFetch(async()=>({data:[f.row('third'),f.row('fourth'),f.row('fourth')]}));
 await f.api.more();f.api.draw([...f.loaded]);
 assert.deepEqual(f.grid.children.map(x=>x.row.id),['first','second','third','fourth']);
 assert.ok(old.every((node,i)=>node===f.grid.children[i]));
 assert.equal(f.button(),button);assert.equal(button.hidden,true);assert.deepEqual(f.calls,[[3,6]]);
});
test('failed search continuation keeps cards; retry uses the same range',async()=>{
 const f=fixture(),s=f.api.searchState;s.key='{"q":"Honda"}';
 f.setFetch(async offset=>({data:offset?[f.row('d')]:['a','b','c','d'].map(f.row)}));
 await f.api.search(0);const first=f.grid.children[0];
 f.setFetch(async()=>({error:Error('fixture')}));await f.api.search(1);
 assert.equal(f.grid.children[0],first);assert.equal(f.button().textContent,'تلاش دوباره');
 f.setFetch(async()=>({data:[f.row('d')]}));await f.api.search(1);
 assert.equal(f.grid.children[0],first);assert.equal(f.grid.children.length,4);assert.deepEqual(f.calls,[[0,3],[3,6],[3,6]]);
});
test('old search response does not cross into a newly selected filter',async()=>{
 const f=fixture(),s=f.api.searchState;s.key='{"q":"Honda"}';
 let resolve; f.setFetch(()=>new Promise(r=>resolve=r));const old=f.api.search(0);
 f.api.invalidate();s.key='{"q":"Mazda"}';f.setFetch(async()=>({data:[f.row('mazda')]}));await f.api.search(0);
 resolve({data:[f.row('honda')]});await old;
 assert.deepEqual(f.grid.children.map(x=>x.row.id),['mazda']);
});
test('late feed response is ignored after refresh',async()=>{
 const f=fixture();f.loaded.push(f.row('first'));f.api.setMore(true);
 let resolve;f.setFetch(()=>new Promise(r=>resolve=r));const old=f.api.more();f.api.startReload();resolve({data:[f.row('stale')]});await old;
 assert.deepEqual(f.loaded.map(x=>x.id),['first']);
});
