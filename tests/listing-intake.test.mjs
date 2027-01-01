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

import {expandIntakeChoices,searchIntakeChoices,suggestSearchableIntakeChoices} from '../pelak-listing-intake.mjs';
import {tradeById} from '../staging/category-listings/pelak-trade-taxonomy.mjs';
test('every configured trade has canonical service/goods and job destinations, never fake categories or store registration',()=>{
 const choices=availableIntakeChoices({public:['services','newspaper','property','motor','parts','other','car_wanted']});
 const expanded=expandIntakeChoices(choices),ids=new Set(expanded.map(c=>c.id));
 assert.equal(ids.size,expanded.length);
 for(const id of Object.keys(tradeById)){
  const trade=expanded.find(c=>c.id==='trade:'+id),job=expanded.find(c=>c.id==='job:'+id);
  assert.equal(trade?.category,'services');assert.equal(trade?.trade,id);assert.ok(['services','goods'].includes(trade.marketGroup));
  assert.equal(job?.category,'jobs');assert.equal(job?.trade,id);
 }
 assert.ok(expanded.every(c=>choices.some(b=>b.category===c.category)));
 assert.ok(!expanded.some(c=>c.category==='business'||c.id==='showroom'));
 assert.ok(expandIntakeChoices(availableIntakeChoices({public:['property']})).every(c=>!c.trade));
});
test('single search matches occupation aliases, Arabic forms, Persian digits, half-space and existing category routes',()=>{
 for(const [text,expected] of [
  ['برق‌كار','trade:electrician'],['نقاشی ساختمان','trade:decor'],['تابلو نقاشی سیاه قلم','trade:craftshop'],
  ['استخدام برقکار','job:electrician'],['فروش پژو ۲۰۷','auto'],['پژو ٢٠٧','auto'],['وسایل نقلیه','motor'],['فروش لباس','trade:clothes']
 ])assert.ok(searchIntakeChoices(text).some(c=>c.id===expected),text);
 assert.deepEqual(searchIntakeChoices('موضوع نامرتبط آزمایشی'),[]);
 assert.ok(searchIntakeChoices('برقکار',availableIntakeChoices({public:['newspaper']})).every(c=>c.category==='jobs'));
});
test('specific occupational suggestions use text available before category choice and preserve actionable broader suggestions',()=>{
 for(const [input,expected] of [
  ['تابلو نقاشی سیاه قلم','trade:craftshop'],['نقاشی ساختمان و تعمیر کولر','trade:decor'],['استخدام برقکار','job:electrician'],
  ['کارشناس بیمه','trade:insurance'],['فروش پژو ۲۰۷','auto'],['چراغ جلو پژو 207','parts'],
  [{title:'مهارت تخصصی',description:'تعمیرگاه خودرو و مکانیک ماهر'},'trade:autocare'],
 ])assert.equal(suggestSearchableIntakeChoices(input)[0]?.id,expected,JSON.stringify(input));
 assert.deepEqual(suggestSearchableIntakeChoices('چیز نامشخص'),[]);
});

test('title guidance is generic placeholder and helpful example below the input, in source and shipped bundle', async()=>{
 class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.textContent='';this.dataset={};}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(){}
  addEventListener(){}
  focus(){}
  showModal(){}
 }
 for(const module of ['../pelak-listing-intake.mjs','../pelak-listing-intake.bundle.mjs']){
  const {openListingIntake}=await import(module);
  const doc={createElement:tag=>new Element(tag),getElementById:()=>null,head:new Element('head'),body:new Element('body')};
  const {dialog,snapshot}=openListingIntake({doc,state:{step:1,title:'عنوان نمونه'}});
  const body=dialog.children[2];
  assert.deepEqual(body.children.map(element=>element.tagName),['h2','label','p']);
  const field=body.children[1].children[0];
  assert.equal(field.placeholder,'عنوان آگهی خود را وارد کنید');
  assert.equal(body.children[2].textContent,'موضوع اصلی آگهی را کوتاه و دقیق بنویسید. مثلاً: فروش پژو ۲۰۷ مدل ۹۹، کم‌کارکرد.');
  assert.equal(field.value,'عنوان نمونه');
  field.value='عنوان تازه';field.oninput();
  assert.equal(snapshot().title,'عنوان تازه');
 }
});


import {isFinalIntakeChoice} from '../pelak-listing-intake.mjs';
test('occupation categories require a leaf in the one picker rather than a later trade question',()=>{
 const rows=expandIntakeChoices().filter(isFinalIntakeChoice);
 assert(!rows.some(c=>['services','goods','jobs'].includes(c.id)));
 assert(rows.some(c=>c.id==='trade:homegoods'));
 assert(rows.some(c=>c.id==='trade:other'));
 assert(rows.some(c=>c.id==='job:other'));
 assert(rows.some(c=>c.id==='property:apartment'));assert(!rows.some(c=>c.id==='property'));
 assert.equal(suggestSearchableIntakeChoices('تخت خواب').filter(isFinalIntakeChoice)[0]?.id,'trade:furniture');
});
