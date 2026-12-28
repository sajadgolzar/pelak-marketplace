import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
test('PWA Account, My Listings and web drawer all point to the existing free showroom form',()=>{
 const account=html.slice(html.indexOf('function renderAccount()'),html.indexOf('async function showInsights('));
 assert.match(account,/makeButton\(showroomLabel,\(\)=>navigate\('dealer'\)\)/);
 assert.match(html,/id="pelakMyShowroomEntry"/);
 assert.match(html,/'pelakMyShowroomEntry'\)\?\.addEventListener\('click',\(\)=>show\('dealer'\)/);
 assert.match(html,/\['ثبت کسب‌وکار مجازی','business-register'\],\['مدیریت کسب‌وکار من','business-manage'\]/);
 assert.match(html,/pelak_free_showroom_save/);
});
test('guest entering showroom can resume that route after signing in',()=>{
 const fn=html.slice(html.indexOf('let pelakAfterLoginDealer'),html.indexOf('function pelakFinishLogin'));
 const routes=[];const window={pelakNavigate:name=>routes.push(name),scrollTo(){}};
 Function('window',fn+';pelakReturnHomeAfterLogin();pelakRememberDealerLogin("dealer-manage");pelakReturnHomeAfterLogin();pelakReturnHomeAfterLogin();')(window);
 assert.deepEqual(routes,['listings','dealer-manage','listings']);
 assert.match(html,/pelakRememberDealerLogin\(pelakDealerIntent==='manage'\?'dealer-manage':'dealer-register'\)/);
});

test('one owner draft edit starts at step one, restores saved form and clears unsaved photos and prior text',()=>{
 const src=html.slice(html.indexOf('function editListing(id)'),html.indexOf('function openQuickSaleEditor(id)'));
 const fields={},steps=[],photos=[],advanced=[],points=[];
 const $=id=>fields[id]||=( {value:'',textContent:'',scrollIntoView(){}} );
 const rows=[{id:'one',user_id:'owner',listing_status:'draft',description:'توضیحات قبلی\nخط دوم',title:'عنوان اول',city:'رشت',year:2024,engine_cc:1500,image_paths:['owner/one/a.jpg']}, {id:'two',user_id:'owner',listing_status:'draft',description:null,title:'عنوان دوم',city:'شیراز',image_paths:[]},{id:'foreign',user_id:'other',listing_status:'draft',description:'خصوصی'},{id:'public',user_id:'owner',listing_status:'published',description:'عمومی'}];
 const win={pelakShowListingStep:n=>steps.push(n),pelakRefreshSavedPhotos:()=>photos.push($('editingId').value),pelakSellerLoadListing:r=>advanced.push(r.engine_cc),pelakResetEarlyPhotos:()=>{}};
 const edit=Function('myRows','user','window','$','pelakUploadedPhotoKeys','smartGallery','pelakAutoPointOpen','let smartShots=[1],pelakRevisionOpenSeq=0,pelakPublishedRevision=null;'+src+';return id=>{editListing(id);return smartShots.length;};')(rows,{id:'owner'},win,$,new Map(),()=>{},r=>points.push(r.id));
 edit('foreign');edit('public');assert.equal($('description').value,'');
 assert.equal(edit('one'),0);assert.equal($('description').value,'توضیحات قبلی\nخط دوم');assert.equal($('city').value,'رشت');assert.equal($('year').value,2024);
 edit('two');assert.equal($('description').value,'');assert.equal($('city').value,'شیراز');assert.equal($('year').value,'');assert.deepEqual(steps,[1,1]);assert.deepEqual(photos,['one','two']);assert.deepEqual(advanced,[1500,undefined]);assert.deepEqual(points,['one','two']);
 assert.match(html,/description:\$\('description'\)\.value\.trim\(\)\|\|null/);
 assert.match(html,/engineSize\.value=r\.engine_cc\?\?'';enginePower\.value=r\.engine_power_hp\?\?''/);
 assert.match(html,/for\(const key of \['body_condition','technical_condition','comprehensive_insurance','third_party_insurance'\]\)\$\('pelak_'\+key\)\.value=r\[key\]\?\?''/);
});
