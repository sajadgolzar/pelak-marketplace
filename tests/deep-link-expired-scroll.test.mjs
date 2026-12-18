import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync('index.html','utf8');
const start=html.indexOf('async function checkDeepLink()');
const src=html.slice(start,html.indexOf('// Shared links are not dependent',start));
const id='92e4ab09-b324-4d42-a10c-d3691b4401b0';
const origin='https://pelakauto.ir';
function fixture({cover=false,row=null,grid=true,model=''}={}){
 const timeline=[], nodes=[];
 const location={origin,search:'?listing='+id+(model?'&model='+encodeURIComponent(model):'')};
 let observer;
 const root={classList:{contains:()=>cover}};
 class Observer {
  constructor(callback){observer=this;this.callback=callback;this.active=true;}
  observe(el,filter){assert.equal(el,root);assert.deepEqual(filter.attributeFilter,['class']);}
  disconnect(){this.active=false;}
 }
 const document={documentElement:root,getElementById:name=>$(name),createElement:tag=>({
  tag,children:[],append(...children){this.children.push(...children);},
  scrollIntoView(options){timeline.push(['scroll',options]);}
 })};
 const $=name=>grid&&name==='carsGrid'?{before(node){nodes.push(node);timeline.push(['insert']);}}:null;
 const window={pelakNavigate:(name,options)=>timeline.push(['navigate',name,options]),pelakOpenDetails:(r,options)=>timeline.push(['details',r,options])};
 const navigate=Function('location','document','window','$','isUUID','shareableListing','publicRows','db','MutationObserver',src+';return checkDeepLink;')(location,document,window,$,x=>x===id,r=>r?.listing_status==='published',row?[row]:[],{from(){return this;},select(){return this;},eq(){return this;},or(){return this;},async maybeSingle(){return {data:null,error:null};}},Observer);
 return {timeline,nodes,navigate,toggleCover(next){cover=next;if(observer?.active)observer.callback();}};
}
test('expired link waits for the visible shell and scrolls the notice exactly once',async()=>{
 const f=fixture({cover:true,model:'پژو ۲۰۷'});
 await f.navigate();
 assert.deepEqual(f.timeline,[['navigate','listings',{scroll:false}],['insert']]);
 f.toggleCover(true);assert.equal(f.timeline.length,2);
 f.toggleCover(false);f.toggleCover(false);
 assert.deepEqual(f.timeline[2],['scroll',{block:'center',behavior:'instant'}]);
 assert.equal(f.timeline.length,3);
 assert.equal(new URL(f.nodes[0].children[1].href).searchParams.get('q'),'پژو ۲۰۷');
});
test('already visible shell scrolls once and keeps the existing active-listings fallback',async()=>{
 const f=fixture();
 await f.navigate();
 assert.deepEqual(f.timeline,[['navigate','listings',{scroll:false}],['insert'],['scroll',{block:'center',behavior:'instant'}]]);
 assert.equal(f.nodes[0].children[1].href,origin+'/');
});
test('valid shared ad opens its details without registering any notice scroll',async()=>{
 const row={id,listing_status:'published',expires_at:null};
 const f=fixture({cover:true,row});
 await f.navigate();f.toggleCover(false);
 assert.deepEqual(f.timeline,[['navigate','listings',{scroll:false}],['details',row,{admin:false}]]);
});
test('missing listings container exits without trying to scroll a detached notice',async()=>{
 const f=fixture({grid:false});
 await f.navigate();
 assert.deepEqual(f.timeline,[['navigate','listings',{scroll:false}]]);
});
