import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const code=readFileSync('pelak-photo-first.js','utf8');
const html=readFileSync('index.html','utf8');
const digest=html.slice(html.indexOf('const pelakDraftPhotoDigests='),html.indexOf('\n',html.indexOf('\n}',html.indexOf('function pelakDraftPhotoDigest'))+1));
class Element {
 constructor(){this.dataset={};this.style={};this.children=[];this.handlers={};this.files=[];this.value='';this.isConnected=true;}
 closest(){return {hidden:false};}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(name,fn){this.handlers[name]=fn}
 setAttribute(){}
 click(){this.clicked=true}
}
const tick=()=>new Promise(r=>setImmediate(r));
function fixture({uploadError,saveError,transient=true,owner=true,noBlob=false,review=false,prepare}={}){
 const ids=Object.fromEntries(['listingForm','photos','pelakPhotoStatus','pelakEarlyPhotoGrid','pelakEarlyPhotoRetry','pelakGallerySkipRejected','editingId'].map(id=>[id,new Element()]));
 if(review)ids.pelakVehicleReviewPhotos=new Element();
 const objects=new Map(),uploads=[],copies=[],removed=[],revoked=[];const keys=new Map();const callbacks={};let active=0,peak=0,saveCalls=0,reads=0,urls=0;
 const bucket={async list(folder,{search}){const f=objects.get(folder+'/'+search);return {data:f?[{name:search,metadata:{size:f.size}}]:[]};},async download(p){return {data:objects.get(p)};},async upload(p,f){active++;peak=Math.max(peak,active);uploads.push(p);await tick();const error=uploadError?.(p,f);if(!error)objects.set(p,f);active--;return {error:error||null}},async copy(p,q){copies.push([p,q]);if(!objects.has(p))return {error:Error('missing')};objects.set(q,objects.get(p));return {error:null}},async remove(ps){removed.push(...ps);ps.forEach(p=>objects.delete(p));return {error:null}}};
 const context={window:{addEventListener:(n,f)=>callbacks[n]=f},document:{readyState:'complete',documentElement:{lang:'fa'},getElementById:id=>ids[id],createElement:()=>new Element()},navigator:{onLine:true},user:owner?{id:'account-a'}:null,myRows:[],smartShots:[],db:{auth:{onAuthStateChange:fn=>callbacks.auth=fn},storage:{from:()=>bucket}},URL:{createObjectURL:()=>{if(noBlob)throw Error('preview unavailable');return 'blob:test'+(++urls)},revokeObjectURL(value){revoked.push(value)}},crypto:webcrypto,Uint8Array,AbortController,clearTimeout,setTimeout:(fn,ms)=>setTimeout(fn,ms>=5000?ms:1),errText:e=>e?.message||String(e),pelakPrepareDraftImage:prepare|| (async f=>f),pelakPhotoStored:async(b,p,s)=>objects.get(p)?.size===s,pelakTransientUploadError:()=>transient,pelakDuplicatePhotoError:()=>false,pelakUploadedPhotoKeys:keys,uploadFiles:async(files,id)=>{saveCalls++;if(saveError)throw saveError;return [...keys.values()].map(x=>x.path)}};
 vm.createContext(context);vm.runInContext(digest,context);vm.runInContext(html.slice(html.indexOf('function pelakVehiclePhotoTimeout'),html.indexOf('async function pelakPrepareDraftImage')),context);vm.runInContext(code,context);
 const file=(i)=>({name:i+'.jpg',type:'image/jpeg',lastModified:i,size:1,arrayBuffer:async()=>{reads++;return new Uint8Array([i]).buffer}});
 return {context,ids,uploads,copies,removed,revoked,objects,keys,file,choose(fs){ids.photos.files=fs;ids.photos.handlers.change()},peak:()=>peak,saveCalls:()=>saveCalls,reads:()=>reads};
}
test('gallery upload starts immediately, bounded to two, canonical copy reused at save',async()=>{
 const f=fixture();f.choose([f.file(1),f.file(2),f.file(3)]);await tick();assert.ok(f.uploads.length>0);assert.equal(f.saveCalls(),0);
 const result=await f.context.uploadFiles(f.context.window.pelakGalleryFiles(),'draft',[],[]);
 assert.equal(result.length,3);assert.equal(f.peak(),2);assert.equal(f.copies.length,3);assert.equal(f.uploads.length,3);assert.ok(result.every(p=>p.startsWith('account-a/draft/')));assert.equal(f.saveCalls(),1);
});
test('selection accumulates, deduplicates, caps at eight and removes individual photos',async()=>{
 const f=fixture();f.choose([f.file(1),f.file(2)]);f.choose([f.file(1),...Array.from({length:9},(_,i)=>f.file(i+3))]);assert.equal(f.context.window.pelakGalleryFiles().length,8);
 f.ids.pelakEarlyPhotoGrid.children[0].children[2].children[0].handlers.click();assert.equal(f.context.window.pelakGalleryFiles().length,7);
 f.context.window.pelakResetEarlyPhotos();assert.equal(f.context.window.pelakGalleryFiles().length,0);
 await tick();await tick();
});
test('offline queues selection and resumes after connectivity returns',async()=>{const f=fixture();f.context.navigator.onLine=false;f.choose([f.file(1)]);await tick();assert.equal(f.uploads.length,0);f.context.navigator.onLine=true;await f.context.window.pelakGalleryFiles();f.context.window.pelakSavingListing=true;await f.context.uploadFiles(f.context.window.pelakGalleryFiles(),'draft',[],[]);assert.equal(f.uploads.length,1);});

test('replace a single gallery photo without changing order or count',async()=>{const f=fixture();f.choose([f.file(1),f.file(2)]);const tile=f.ids.pelakEarlyPhotoGrid.children[0];tile.children[2].children[1].handlers.click();assert.equal(tile.children[3].clicked,true);tile.children[3].files=[f.file(3)];tile.children[3].handlers.change();assert.equal(f.context.window.pelakGalleryFiles().map(x=>x.name).join(','),'3.jpg,2.jpg');await tick();await tick();});

const retryAt=(f,i)=>f.ids.pelakEarlyPhotoGrid.children[i].children[2].children[2];
async function until(fn){for(let i=0;i<60&&!fn();i++)await new Promise(r=>setTimeout(r,3));assert.ok(fn());}
test('retry stays hidden during automatic recovery and appears only on the failed photo',async()=>{
 let fail=true,attempts=0;
 const f=fixture({uploadError:(p,file)=>{if(file.name==='1.jpg'){attempts++;return fail?{status:500,message:'server'}:null;}}});
 f.choose([f.file(1),f.file(2)]);
 assert.equal(retryAt(f,0).hidden,true);assert.equal(retryAt(f,1).hidden,true);
 await until(()=>!retryAt(f,0).hidden);
 assert.equal(attempts,2);assert.equal(retryAt(f,1).hidden,true);
 fail=false;retryAt(f,0).handlers.click();
 assert.equal(retryAt(f,0).hidden,true);
 await until(()=>f.objects.size===2);
 assert.equal(f.uploads.length,4);assert.equal(new Set(f.uploads).size,2);
});
test('offline selection does not show retry before any attempt',async()=>{
 const f=fixture();f.context.navigator.onLine=false;f.choose([f.file(1)]);
 assert.equal(retryAt(f,0).hidden,true);assert.equal(f.uploads.length,0);
 f.context.navigator.onLine=true;
 // Connectivity listener restarts the queued upload on the first online event.
 await f.context.uploadFiles(f.context.window.pelakGalleryFiles(),'draft');
 assert.equal(f.uploads.length,1);assert.equal(retryAt(f,0).hidden,true);
});
test('failed save restores per-photo retry; shared hash reads original once even at save',async()=>{
 const f=fixture({uploadError:()=>Error('rejected'),saveError:Error('db unavailable'),transient:false});
 const file=f.file(1);f.choose([file]);await until(()=>!retryAt(f,0).hidden);
 await assert.rejects(f.context.uploadFiles([file],'draft'),/db unavailable/);
 assert.equal(retryAt(f,0).hidden,false);assert.equal(f.reads(),1);
});
test('author button styling cannot override the hidden retry state',()=>{
 assert.match(html,/\.pelak-photo-retry\[hidden\][^{}]*\{display:none!important\}/);
 assert.doesNotMatch(html,/id="pelakEarlyPhotoRetry"/);
});
test('heavy photos use a smaller rendition; ordinary photos stay at normal quality',async()=>{
 const code=html.slice(html.indexOf('async function pelakPrepareDraftImage'),html.indexOf('// Reconcile only the seller'));
 const encodes=[],sizes=[850,410,395,450,470];let released=0;
 const canvas={getContext:()=>({drawImage(){}}),toBlob(cb,type,q){
  encodes.push([q,this.width,this.height]);cb(new Blob([new Uint8Array(sizes.shift()*1024)],{type}));
 }};
 const c={document:{createElement:()=>canvas},createImageBitmap:async()=>({width:2000,height:1000,close(){released++;}}),File};
 vm.createContext(c);vm.runInContext(code,c);
 const image={name:'car.png',type:'image/png'};
 const heavy=await c.pelakPrepareDraftImage(image);
 assert.equal(heavy.size,410*1024);assert.deepEqual(encodes,[[.82,1600,800],[.76,1280,640]]);
 const ordinary=await c.pelakPrepareDraftImage(image);
 assert.equal(ordinary.size,395*1024);assert.deepEqual(encodes.at(-1),[.82,1600,800]);
 const noSaving=await c.pelakPrepareDraftImage(image);
 assert.equal(noSaving.size,450*1024);assert.equal(encodes.length,5);assert.equal(released,3);assert.equal(canvas.width,0);
});

test('the real page ships the tested controller inline, independent of cached scripts',()=>{
 assert.ok(html.includes('<script id="pelak-photo-first-inline">\n'+code.trimEnd()+'\n</script>'));
 assert.doesNotMatch(html,/src="[^"]*pelak-photo-first\.js/);
 assert.match(html,/<label class="pelak-gallery-picker" for="photos">[^<]*<input[^>]*id="photos"/);
 assert.match(html,/#listingForm #photos\{position:absolute;inset:0;width:100%!important;height:100%!important/);
});
test('input then change preserves a local preview once without resetting the picker',async()=>{
 const f=fixture();f.ids.photos.files=[f.file(1)];f.ids.photos.value='native selection';
 f.ids.photos.handlers.input();f.ids.photos.handlers.change();
 assert.equal(f.ids.pelakEarlyPhotoGrid.children.length,1);
 assert.equal(f.ids.photos.value,'native selection');
 await until(()=>f.objects.size===1);
 assert.equal(f.uploads.length,1);
});
test('a selected photo remains visible before account initialization; never transfers anonymously',async()=>{
 const f=fixture({owner:false,noBlob:true});f.choose([f.file(1)]);
 const tile=f.ids.pelakEarlyPhotoGrid.children[0];
 assert.equal(tile.children[4].textContent,'1.jpg');assert.equal(tile.children[4].hidden,false);
 await tick();assert.equal(f.uploads.length,0);
});
test('oversized selection cannot disappear without a warning and explicit skip',()=>{
 const f=fixture();f.choose([{...f.file(1),size:11*1024*1024}]);
 assert.match(f.context.window.pelakGallerySelectionWarning(),/۱۰ مگابایت/);
 assert.equal(f.ids.pelakGallerySkipRejected.hidden,false);
 f.ids.pelakGallerySkipRejected.handlers.click();
 assert.equal(f.context.window.pelakGallerySelectionWarning(),'');
 assert.equal(f.ids.pelakGallerySkipRejected.hidden,true);
});

test('vehicle review and picker switch to prepared JPEG without revoking a live HEIC preview',async()=>{
 let finish;const conversion=new Promise(r=>finish=r);
 const f=fixture({review:true,prepare:()=>conversion});
 const file={...f.file(1),name:'phone.heic',type:'image/heic'};
 f.choose([file]);
 const picker=f.ids.pelakEarlyPhotoGrid.children[0],raw=picker.children[0].src;
 assert.equal(f.ids.pelakVehicleReviewPhotos.children[0].children[0].src,raw);
 picker.children[0].handlers.error();
 assert.equal(picker.children[0].hidden,true);
 assert.equal(picker.children[4].hidden,false);
 finish({...file,type:'image/jpeg',name:'phone-draft.jpg'});
 await until(()=>f.objects.size===1);
 assert.notEqual(picker.children[0].src,raw);
 assert.equal(picker.children[0].hidden,true);
 picker.children[0].handlers.load();
 assert.equal(picker.children[0].hidden,false);
 assert.equal(picker.children[4].hidden,true);
 const reviewed=f.ids.pelakVehicleReviewPhotos.children[0].children[0];
 assert.equal(reviewed.src,picker.children[0].src);assert.equal(reviewed.hidden,true);reviewed.handlers.load();assert.equal(reviewed.hidden,false);
 assert.deepEqual(f.revoked,[]);
 f.context.window.pelakResetEarlyPhotos();
 assert.deepEqual(new Set(f.revoked),new Set([raw,picker.children[0].src]));
});
test('failed preview shows a readable status without a broken-image icon',async()=>{
 const f=fixture({review:true,noBlob:true,uploadError:()=>Error('rejected'),transient:false});
 f.choose([f.file(1)]);await until(()=>!retryAt(f,0).hidden);
 const tile=f.ids.pelakVehicleReviewPhotos.children[0];
 assert.equal(tile.children[0].hidden,true);
 assert.equal(tile.children[1].hidden,false);
 assert.match(tile.children[2].textContent,/ارسال ناموفق/);
 assert.equal(f.context.window.pelakGalleryFiles().length,1);
});

test('returning from category picker atomically replaces only valid local photos; existing edited ads are protected',async()=>{
 const f=fixture();f.context.File=File;f.context.smartGallery=()=>{};f.context.navigator.onLine=false;
 const a=new File(['a'],'one.jpg',{type:'image/jpeg',lastModified:1}),b=new File(['b'],'two.jpg',{type:'image/jpeg',lastModified:2});
 f.choose([a]);assert.equal(f.context.window.pelakReplaceVehicleIntakeFiles([a,a]),false);assert.equal(f.context.window.pelakGalleryFiles().map(x=>x.name).join(),'one.jpg');
 assert.equal(f.context.window.pelakReplaceVehicleIntakeFiles([b,a]),true);assert.equal(f.context.window.pelakGalleryFiles().map(x=>x.name).join(),'two.jpg,one.jpg');
 f.ids.editingId.value='existing-ad';assert.equal(f.context.window.pelakReplaceVehicleIntakeFiles([]),false);assert.equal(f.context.window.pelakGalleryFiles().length,2);assert.equal(f.removed.length,0);
});
