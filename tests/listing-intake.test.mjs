import test from 'node:test';
import assert from 'node:assert/strict';
import {availableIntakeChoices,suggestIntakeChoices,mergeIntakeFiles} from '../pelak-listing-intake.mjs';
test('Persian partial titles suggest real categories without silently selecting one',()=>{
 for(const [title,expected] of [
  ['فروش پژو ۲۰۷ کم کار','auto'],['خریدار پژو ٢٠٧','car_wanted'],['چراغ جلو پژو ۲۰۷','parts'],
  ['اجاره آپارتمان در رشت','property'],['هوندا ۱۲۵','motor'],['تابلو نقاشی سیاه قلم','goods'],
  ['نقاشی ساختمان و تعمیر کولر','services'],['استخدام فروشنده','jobs'],['گمشده کارت ملی','lost_items'],['هم‌خانه در رشت','roommates']]){
   assert.equal(suggestIntakeChoices(title)[0]?.id,expected,title);
 }
 assert.deepEqual(suggestIntakeChoices('چیز نامشخص'),[]);
});
test('only live capabilities become choices, preserve separate newspaper subtype routes',()=>{
 const choices=availableIntakeChoices({public:['services','newspaper','car_wanted'],privateDrafts:['property']});
 assert.ok(choices.some(c=>c.id==='property'));assert.ok(choices.some(c=>c.id==='jobs'));assert.ok(choices.some(c=>c.id==='goods'));assert.ok(!choices.some(c=>c.id==='motor'));assert.deepEqual(suggestIntakeChoices('هوندا ۱۲۵',choices),[]);
});
test('photos are limited, deduplicated and invalid files rejected without changing originals',()=>{
 const mk=(i,type='image/jpeg',size=1000)=>({name:i+'.jpg',size,type,lastModified:i});
 const stored=[mk(1),mk(2)],more=[mk(2),mk(3),mk(4),mk(5),mk(6),mk(7),mk(8),mk(9),mk(10,'text/html'),mk(11,'image/png',13*1024*1024)];
 const r=mergeIntakeFiles(stored,more);assert.equal(r.files.length,8);assert.equal(r.invalid,2);assert.equal(r.overflow,1);assert.equal(stored.length,2);
});
