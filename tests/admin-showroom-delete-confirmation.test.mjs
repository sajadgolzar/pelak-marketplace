import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const admin=readFileSync('pelak-admin-sections.js','utf8');
test('showroom management still loads the actual admin module',()=>assert.match(html,/pelakLoadScreenScript\('\/pelak-admin-sections\.js\?v=\d+'\)/));
test('showroom delete requires inline explicit confirmation and never reports toggle success as deletion',()=>{
 const source=admin.slice(admin.indexOf("const deleteBtn=makeButton('🗑 حذف دائمی نمایشگاه'"),admin.indexOf("deleteBtn.classList.add('pelak-admin-showroom-danger')"));
 assert.match(source,/const accepted=await requestShowroomDelete\(r.business_name\)/);
 assert.match(source,/if\(!accepted\).*حذف لغو شد/);
 assert.match(source,/p_confirmation:'DELETE:'\+r.user_id/);
 assert.match(source,/if\(data!==true\)throw/);
 assert.match(source,/showroomNotice\.textContent=report\.textContent/);
 assert.match(source,/user\?\.id!==actor/);
 assert.doesNotMatch(source,/\b(?:confirm|prompt)\s*\(/);
});
test('blocked deletion explains uploaded media, owner listings, and dependent history without bypassing server',()=>{
 const src=admin.slice(admin.indexOf('function showroomDeleteBlocker('),admin.indexOf('function requestShowroomDelete('));
 const message=Function(src+';return showroomDeleteBlocker;')();
 assert.match(message({message:'Profile has uploaded photos; remove media safely before permanent deletion'}),/عکس آپلودشده/);
 assert.match(message({message:'Showroom owner has listings: permanent deletion blocked to protect ads'}),/سابقهٔ آگهی/);
 assert.match(message({message:'Showroom has linked records in internal_table; deletion blocked'}),/سابقهٔ وابسته/);
 assert.doesNotMatch(message({message:'Showroom has dependent records in internal_sensitive_table'}),/internal_sensitive_table/);
 assert.match(admin,/const matches=\(\)=>\['حذف','DELETE'\]\.includes\(field.value.trim\(\)\)/);
});

test('confirmation and warning promise the showroom-only operation; old server guard remains visible',()=>{
 const intro='فقط پروفایل نمایشگاه حذف می‌شود؛ آگهی‌های حساب حذف نمی‌شوند.';
 assert.equal(admin.split(intro).length-1,2);
 assert.doesNotMatch(admin,/حذف دائمی فقط زمانی ممکن است که نمایشگاه هیچ آگهی/);
 const src=admin.slice(admin.indexOf('function showroomDeleteBlocker('),admin.indexOf('function requestShowroomDelete('));
 const message=Function(src+';return showroomDeleteBlocker;')();
 assert.match(message({message:'Showroom owner has listings: permanent deletion blocked to protect ads'}),/هیچ آگهی‌ای حذف نشده است/);
});
