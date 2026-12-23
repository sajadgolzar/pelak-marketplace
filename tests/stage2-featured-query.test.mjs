import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const source=html.slice(html.indexOf(' let featuredCardNodes=null;'),html.indexOf(" const publicGrid=$('carsGrid');",html.indexOf(' let featuredCardNodes=null;')));
test('featured lookup skips empty and reorder-only mutations, refreshes actual changed cards',async()=>{
 let list=[],requests=0;
 const node=id=>({dataset:{listingId:id},classList:{toggle(){}},querySelector(){return null},append(){}});
 const grid={querySelectorAll:()=>list,appendChild(c){list=list.filter(n=>n!==c);list.push(c)}};
 const c=vm.createContext({$:()=>grid,S:{},rpc:async()=>{requests++;return ['b']},document:{createElement:()=>({})}});
 vm.runInContext(source,c);
 await c.highlightFeatured();assert.equal(requests,0);
 list=[node('a'),node('b')];await c.highlightFeatured();assert.equal(requests,1);assert.equal(list[0].dataset.listingId,'b');
 await c.highlightFeatured();assert.equal(requests,1);
 list.push(node('c'));await c.highlightFeatured();assert.equal(requests,2);
 list=[node('a'),node('b'),node('c')];await c.highlightFeatured();assert.equal(requests,3);
});
