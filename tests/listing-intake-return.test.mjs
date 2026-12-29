import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const html=fs.readFileSync('index.html','utf8');
const code=html.slice(html.indexOf('let vehicleCategoryReturn=null;'),html.indexOf('function updateDraftUi(){'));
function fixture({special=false,durable=true}={}){
 const fields={title:{value:'فروش پژو'},editingId:{value:''},pelakVehicleConfirmation:{hidden:true}};
 const src=new File(['a'],'one.jpg',{type:'image/jpeg',lastModified:1});let files=[src],cleared=0,flushed=0,replaced=0;
 const owner='test-owner',ctx={window:{pelakGalleryFiles:()=>files.slice(),pelakReplaceVehicleIntakeFiles:f=>{files=f;replaced++;return true;}},user:{id:owner},uid:owner,smartShots:[],pelakGarageSaleIntent:null,pelakNewDraftAttempt:null,loading:false,recovery:{},saveTimer:null,$:k=>fields[k],hasLocalDraft:v=>!!v.title,readForm:()=>({title:fields.title.value,make:special?'پژو':''}),saveLocal:async()=>{flushed++;return durable;},authCheck:async()=>{},clearForm:()=>{cleared++;},clearTimeout,crypto,File,Uint8Array,atob};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {ctx,fields,src,capture:()=>ctx.window.pelakCaptureVehicleIntake(),resume:s=>ctx.window.pelakResumeVehicleIntake(s),finish:(token,actor=owner)=>ctx.window.pelakFinishVehicleCategorySwitch(token,actor),log:()=>({cleared,flushed,replaced}),owner};
}
test('return snapshot is owner-bound and durable, same-category continuation does not replace unchanged photos',async()=>{
 const f=fixture(),s=await f.capture();assert.equal(s.step,2);assert.equal(s.selected,'auto');assert.equal(s.title,'فروش پژو');assert.equal(s.files[0],f.src);assert.equal(f.log().flushed,1);
 const result=await f.resume({...s,title:'عنوان تازه'});assert.equal(result.durable,true);assert.equal(f.fields.title.value,'عنوان تازه');assert.equal(f.log().replaced,0);assert.equal(f.log().cleared,0);
});
test('existing edits, cross-account returns and uncertain submissions cannot migrate a vehicle',async()=>{
 for(const kind of ['edit','attempt','account']){const f=fixture();const s=await f.capture();if(kind==='edit')f.fields.editingId.value='existing';if(kind==='attempt')f.ctx.pelakNewDraftAttempt={attempted:true};if(kind==='account')f.ctx.user={id:'someone-else'};await assert.rejects(f.resume(s));assert.equal(f.finish(s.token),false);assert.equal(f.log().cleared,0);}
});
test('unconfirmed recovery blocks category switch; specialized data kept after a successful destination transfer',async()=>{
 const failed=fixture({durable:false});await assert.rejects(failed.capture());assert.equal(failed.log().cleared,0);
 const special=fixture({special:true}),s=await special.capture();assert.equal(special.finish(s.token),false);assert.equal(special.log().cleared,0);
 const plain=fixture(),p=await plain.capture();assert.equal(plain.log().cleared,0);assert.equal(plain.finish(p.token),true);assert.equal(plain.log().cleared,1);
});
