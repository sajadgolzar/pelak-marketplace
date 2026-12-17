import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('async function saveListing(e)'),html.indexOf('function pelakOwnerPhoneEnrollment'));
for(const draft of [null,{id:'draft',listing_status:'draft',image_paths:[]}]){
 test('review with no photo opens the photo step without writing: '+(draft?'existing draft':'new listing'),async()=>{
  const results=[],fields={editingId:{value:draft?.id??''},photos:{files:[],focus:()=>results.push('focus')},pelakSellerAccountContact:{dataset:{shownPhone:'verified'}}};
  const ctx=vm.createContext({
   window:{pelakGalleryFiles:()=>[],pelakShowListingStep:s=>results.push('step:'+s)}, smartShots:[], user:{id:'seller'},
   pelakPublishedRevision:null, PELAK_MAX_LISTING_PHOTOS:8, myRows:draft?[draft]:[],
   $:id=>fields[id],msg:(id,value,severity)=>results.push(severity+':'+value),
   db:{from(){assert.fail('DB write attempted before choosing a photo');}}
  });
  const saveListing=vm.runInContext(source+'\nsaveListing',ctx);
  await saveListing({preventDefault(){},submitter:{id:'pelakSubmitReview'}});
  assert.equal(results[0],'step:1');
  assert.match(results[1],/^error:.*عکس/);
  assert.equal(results[2],'focus');
 });
}
