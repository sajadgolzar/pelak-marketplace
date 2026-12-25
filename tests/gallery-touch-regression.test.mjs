import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../pelak-public-card-core.js';
function mediaFixture(){
 const handlers=new Map(),steps=[],media={classList:{add(){}},setAttribute(){},contains(){return false;},setPointerCapture(){},focus(){},addEventListener(n,f){handlers.set(n,f);}};
 globalThis.PelakPublicCard.bindGesture(media,d=>steps.push(d));
 const target={closest(){return null;},tagName:'IMG'};
 function emit(name,props={}){const e={target,isPrimary:true,button:0,pointerType:'touch',pointerId:5,clientX:120,clientY:100,cancelable:true,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},stopPropagation(){},...props};handlers.get(name)?.(e);return e;}
 const point=(x,y=100,id=1)=>({identifier:id,clientX:x,clientY:y});
 const start=()=>{emit('pointerdown');const t=point(120);emit('touchstart',{touches:[t],changedTouches:[t]});};
 const move=(x,y=100)=>{const t=point(x,y);return emit('touchmove',{touches:[t],changedTouches:[t]});};
 const end=(x,y=100)=>emit('touchend',{touches:[],changedTouches:[point(x,y)]});
 return {emit,steps,point,start,move,end,media};
}
test('iOS-style cancelled pointer still changes photo exactly once using actual touch events',()=>{const f=mediaFixture();f.start();f.emit('pointercancel');assert.equal(f.move(70).prevented,true);assert.equal(f.end(40).prevented,true);assert.deepEqual(f.steps,[-1]);assert.equal(f.emit('click').stopped,true);});
test('pointerup then touchend does not double-advance; physical right swipe advances to the left dot',()=>{const f=mediaFixture();f.start();f.move(60);f.emit('pointerup',{clientX:40});f.end(40);assert.deepEqual(f.steps,[-1]);f.start();f.move(180);f.emit('pointerup',{clientX:195});f.end(195);assert.deepEqual(f.steps,[-1,1]);});
test('vertical scroll, taps, multitouch and cancelled touches do not change images',()=>{const f=mediaFixture();f.start();assert.notEqual(f.move(124,155).prevented,true);f.end(120,180);f.start();f.end(119);f.start();const a=f.point(120),b=f.point(190,100,2);f.emit('touchstart',{touches:[a,b],changedTouches:[b]});f.end(40);f.start();f.emit('touchcancel');f.end(40);assert.deepEqual(f.steps,[]);});
test('pointer-only and mouse, keyboard, and nested image within external link still work',()=>{const f=mediaFixture();f.emit('pointerdown');f.emit('pointerup',{clientX:40});f.emit('pointerdown',{pointerType:'mouse'});f.emit('pointerup',{pointerType:'mouse',clientX:190});f.emit('keydown',{target:f.media,key:'ArrowLeft'});assert.deepEqual(f.steps,[-1,1,1]);});
test('detail thumbnail canvas fills its own box with contain, separate Persian number badge',()=>{const html=fs.readFileSync('index.html','utf8');assert.match(html,/\.pelak-gallery-thumb :is\(img,canvas\)\{position:absolute;inset:0;height:100%;width:100%;object-fit:contain/);assert.match(html,/label\.className='pelak-thumb-number';label\.textContent=\(i\+1\)\.toLocaleString\('fa-IR'\)/);const core=fs.readFileSync('pelak-public-card-core.js','utf8');assert.ok(html.includes('<script id="pelak-public-card-core">\n'+core+'</script>'));});
