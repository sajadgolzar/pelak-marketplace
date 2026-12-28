import test from 'node:test';
import assert from 'node:assert/strict';
import {showroomTrade,matchesShowroomTrade,publicShowrooms,filteredShowrooms,storefrontCategoryFilter} from '../staging/category-listings/pelak-unified-businesses.mjs';
import {storefrontAPI} from '../staging/category-listings/pelak-storefronts.mjs';
const rows=[{slug:'public-a',name:'اتو گالری الف',city:'رشت',verified:true},{slug:'public-b',name:'گالری ب',city:'کرج',verified:false},{slug:'public-a',name:'تکراری',verified:true},{slug:'javascript:bad',name:'invalid',verified:true},{slug:'no-verified',name:'ناشناخته'}];
test('public showroom rows retain existing public visibility, verification and identity without duplicates',()=>{
 assert.deepEqual(publicShowrooms(rows).map(x=>x.slug),['public-a','public-b']);assert.equal(publicShowrooms(rows)[1].verified,false);
});
test('one business filter matches name, city, trade and real location, not the wrong kinds',()=>{
 assert.deepEqual(filteredShowrooms(rows,{query:'رشت'}).map(x=>x.slug),['public-a']);
 assert.deepEqual(filteredShowrooms(rows,{query:'نمایشگاه خودرو'}).map(x=>x.slug),['public-a','public-b']);
 assert.deepEqual(filteredShowrooms(rows,{query:'گالری',location:{city:'کرج'}}).map(x=>x.slug),['public-b']);
 assert.deepEqual(filteredShowrooms(rows,{trade:'craftshop'}),[]);
 assert.deepEqual(filteredShowrooms(rows,{trade:showroomTrade.id,location:{province:'گیلان',cities:['رشت']}}).map(x=>x.slug),['public-a']);
 assert.equal(matchesShowroomTrade('نمایشگاه'),true);assert.equal(matchesShowroomTrade('سیاه قلم'),false);
});
test('directory query preserves public stores from all supported categories; synthetic route options cannot be written',()=>{
 const calls=[];const q={in:(...args)=>{calls.push(['in',...args]);return q;},eq:(...args)=>{calls.push(['eq',...args]);return q;},or:(...args)=>{calls.push(['or',...args]);return q;}};
 storefrontCategoryFilter(q,'');assert.deepEqual(calls.shift(),['in','category',['business','property','motor','parts']]);
 storefrontCategoryFilter(q,'craftshop');assert.deepEqual(calls.splice(0),[['in','category',['business','property','motor','parts']],['eq','trade_key','craftshop']]);
 storefrontCategoryFilter(q,'pelak-category-property');assert.deepEqual(calls.shift(),['or','category.eq.property,and(category.eq.business,trade_key.eq.realestate)']);
});
