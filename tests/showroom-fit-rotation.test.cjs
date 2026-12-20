const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../showrooms/directory.js','utf8');
async function fixture(count,{width=500,reduce=false,mobile=false}={}) {
 let timers=new Map, seq=0, fetched=0;
 class Node {
  constructor(tag='') { this.children=[]; this.events={}; this.tag=tag;this.hidden=false;this.value='';this.scrollLeft=0;this.scrollTop=0;this.clientWidth=width;this.clientHeight=450; }
  append(...nodes) { for(const n of nodes){ if(n.parent) n.parent.children=n.parent.children.filter(x=>x!==n); if(n.tag==='fragment') this.append(...n.children); else {n.parent=this;this.children.push(n);} } }
  replaceChildren(...nodes) { this.children=[];this.append(...nodes); }
  setAttribute(){}
  animate(){this.animated=true;}
  get scrollWidth(){return Math.max(this.clientWidth,100*cards.children.length);}
  get scrollHeight(){return Math.max(this.clientHeight,100*cards.children.length);}
  getBoundingClientRect(){const i=this.parent.children.indexOf(this);return {right:-(i*100),top:i*100};}
  scrollTo(o){ if(o.left!==undefined)this.scrollLeft=o.left; if(o.top!==undefined)this.scrollTop=o.top; }
  contains(n){return this===n||this.children.some(c=>c.contains(n))}
  addEventListener(n,f){(this.events[n]??=[]).push(f)}
  fire(n,e={}){for(const f of this.events[n]||[]) f(e)}
 }
 const cards=new Node, rail=new Node, search=new Node, status=new Node,retry=new Node,wrap=new Node;
 rail.append(cards);const doc=new Node;
 const ids={'showroom-rail':rail,'showroom-search':search,'showroom-cards':cards,'showroom-status':status,'showroom-retry':retry,'showroom-search-wrap':wrap};
 Object.assign(doc,{getElementById:id=>ids[id],createElement:t=>new Node(t),createDocumentFragment:()=>new Node('fragment'),activeElement:null});
 vm.runInNewContext(src,{window:new Node,document:doc,navigator:{},AbortController, URL, Intl, Date, matchMedia:q=>({matches:q.includes('max-width')?mobile:reduce}),fetch:async()=>{fetched++;return {ok:true,json:async()=>Array.from({length:count},(_,i)=>({slug:'name-'+i,name:'Vehicle '+i}))}},clearTimeout:i=>timers.delete(i),setTimeout:(fn,delay)=>{timers.set(++seq,{fn,delay});return seq}});
 await new Promise(setImmediate);
 return {cards,rail,search,doc,timers,get fetched(){return fetched}, advance(){const e=[...timers].find(([,x])=>x.delay===6500);assert.ok(e,'rotation scheduled');timers.delete(e[0]);e[1].fn();},order:()=>cards.children.map(c=>c.children[0].href)}
}
(async()=>{
 const f=await fixture(5);const first=f.cards.children[0], original=f.order();f.advance();assert.deepEqual(f.order(),[...original.slice(1),original[0]]);assert.equal(f.cards.children[4],first);assert.equal(f.rail.scrollLeft,0); assert.equal(f.rail.tabIndex,-1);assert.equal(f.fetched,1);
 f.search.value='Vehicle 2';f.search.fire('input');assert.equal(f.timers.size,0);assert.equal(f.cards.children.filter(c=>!c.hidden).length,1);f.search.value='';f.search.fire('input');assert.equal(f.cards.children.filter(c=>!c.hidden).length,5);
 f.rail.fire('pointerenter',{pointerType:'mouse'});assert.equal(f.timers.size,0);f.rail.fire('pointerleave',{pointerType:'mouse'});assert.ok([...f.timers.values()].some(t=>t.delay>6500));
 const o=await fixture(10);const ten=o.order();o.advance();assert.deepEqual(o.order(),ten);assert.equal(o.rail.scrollLeft,-100);assert.equal(o.rail.tabIndex,0);
 const m=await fixture(10,{mobile:true});m.advance();assert.equal(m.rail.scrollTop,100);
 const r=await fixture(5,{reduce:true});assert.equal(r.timers.size,0);assert.equal(r.cards.children.length,5);
 console.log('PASS five-fit, 10-overflow desktop/mobile, search, hover/manual cooldown, reduced motion, no additional fetch');
})().catch(e=>{console.error(e);process.exitCode=1});
