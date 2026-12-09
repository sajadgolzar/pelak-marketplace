import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const code=readFileSync('pelak-photo-first.js','utf8');
class Element {
 constructor(){this.dataset={};this.style={};this.children=[];this.handlers={};this.files=[];this.value='';}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(name,fn){this.handlers[name]=fn}
 setAttribute(){}
 click(){this.clicked=true}
}
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(){
 const ids=Object.fromEntries(['listingForm','photos','pelakPhotoStatus','pelakEarlyPhotoGrid','pelakEarlyPhotoRetry','editingId'].map(id=>[id,new Element()]));
 const objects=new Map(),uploads=[],copies=[],removed=[];const keys=new Map();const callbacks={};let active=0,peak=0,saveCalls=0;
 const bucket={async upload(p,f){active++;peak=Math.max(peak,active);uploads.push(p);await tick();objects.set(p,f);active--;return {error:null}},async copy(p,q){copies.push([p,q]);if(!objects.has(p))return {error:Error('missing')};objects.set(q,objects.get(p));return {error:null}},async remove(ps){removed.push(...ps);ps.forEach(p=>objects.delete(p));return {error:null}}};
 const context={window:{addEventListener:(n,f)=>callbacks[n]=f},document:{readyState:'complete',documentElement:{lang:'fa'},getElementById:id=>ids[id],createElement:()=>new Element()},navigator:{onLine:true},user:{id:'account-a'},myRows:[],smartShots:[],db:{auth:{onAuthStateChange:fn=>callbacks.auth=fn},storage:{from:()=>bucket}},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},crypto:webcrypto,Uint8Array,setTimeout,pelakPrepareDraftImage:async f=>f,pelakPhotoStored:async(b,p,s)=>objects.get(p)?.size===s,pelakTransientUploadError:()=>true,pelakDuplicatePhotoError:()=>false,pelakUploadedPhotoKeys:keys,uploadFiles:async(files,id)=>{saveCalls++;return [...keys.values()].map(x=>x.path)}};
 vm.createContext(context);vm.runInContext(code,context);
 const file=(i)=>({name:i+'.jpg',type:'image/jpeg',lastModified:i,size:1,arrayBuffer:async()=>new Uint8Array([i]).buffer});
 return {context,ids,uploads,copies,removed,objects,keys,file,choose(fs){ids.photos.files=fs;ids.photos.handlers.change()},peak:()=>peak,saveCalls:()=>saveCalls};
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
