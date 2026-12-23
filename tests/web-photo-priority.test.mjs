import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const source=html.slice(html.indexOf(' const photoPriorityTargets=new Map()'),html.indexOf(' function lookupRow(card)'));
function fixture(observerSupported=true){
 let observer;
 const context={setTimeout,clearTimeout,matchMedia:()=>({matches:true}),window:{innerWidth:390,innerHeight:844},...(observerSupported?{IntersectionObserver:class{constructor(cb,opts){observer=this;this.cb=cb;this.opts=opts;this.targets=new Set();}observe(x){this.targets.add(x);}unobserve(x){this.targets.delete(x);}}}:{})};vm.createContext(context);vm.runInContext(source,context);return {context,observer};
}
const entry=(top,bottom)=>({boundingClientRect:{top,bottom,left:0,right:360}});
test('priority follows the actual viewport, not the prefetch margin',()=>{
 const {context,observer}=fixture(),photo={isConnected:true},img={};
 context.startPhotoPriority(photo,img,entry(700,920),true);assert.equal(img.fetchPriority,'high');assert.equal(observer.targets.size,0);context.releaseVisiblePhoto(photo);
 context.startPhotoPriority(photo,img,entry(850,1070),true);assert.equal(img.fetchPriority,'low');assert.equal(observer.targets.size,1);
 observer.cb([{isIntersecting:false,target:photo}]);assert.equal(img.fetchPriority,'low');
 observer.cb([{isIntersecting:true,target:photo}]);assert.equal(img.fetchPriority,'high');assert.equal(observer.targets.size,0);
});
test('disposed or detached previews cannot receive late promotion; no-observer fallback retained',()=>{
 const {context,observer}=fixture(),photo={isConnected:true},img={};context.startPhotoPriority(photo,img,entry(900,1100),true);context.stopPhotoPriority(photo);observer.cb([{isIntersecting:true,target:photo}]);assert.equal(img.fetchPriority,'low');
 context.startPhotoPriority(photo,img,entry(900,1100),true);photo.isConnected=false;observer.cb([{isIntersecting:true,target:photo}]);assert.equal(img.fetchPriority,'low');assert.equal(observer.targets.size,0);
 const fallback=fixture(false),priority={},other={};fallback.context.startPhotoPriority({},priority,undefined,true);fallback.context.startPhotoPriority({},other,undefined,false);assert.equal(priority.fetchPriority,'high');assert.equal(other.fetchPriority,undefined);
});
test('existing origin preconnect is anonymous, near-end margin stays 450px, signed images retain original fallback',()=>{
 assert.match(html,/<link rel="preconnect" href="https:\/\/wzhnkciopeqdbnbknwun\.supabase\.co" crossorigin>/);
 assert.match(html,/rootMargin:'450px 0px',threshold:0/);
 assert.match(html,/catch\(_\)\{await original\(\);\}/);
 assert.match(html,/if\(!same\|\|\(img\.complete&&!img\.naturalWidth\)\)img\.src=url/);
});

test('nearby transfer wait resolves on visible load, promotion, disposal or maximum timeout',async()=>{
 const {context,observer}=fixture(),front={isConnected:true},back={isConnected:true},first={},next={};
 context.startPhotoPriority(front,first,entry(700,920),true);context.startPhotoPriority(back,next,entry(900,1100),true);
 let waiting=true;const done=context.waitForVisibleCover(back,next).then(()=>{waiting=false;});await Promise.resolve();assert.equal(waiting,true);
 context.releaseVisiblePhoto(front);await done;assert.equal(waiting,false);
 context.startPhotoPriority(front,first,entry(700,920),true);context.startPhotoPriority(back,next,entry(900,1100),true);
 const promoted=context.waitForVisibleCover(back,next);observer.cb([{isIntersecting:true,target:back}]);await promoted;assert.equal(next.fetchPriority,'high');
 context.startPhotoPriority(back,next,entry(900,1100),true);const timed=context.waitForVisibleCover(back,next);await timed;context.releaseVisiblePhoto(front);
 assert.equal(context.waitForVisibleCover(back,next),undefined);
});
