import test from 'node:test';
import assert from 'node:assert/strict';
import {marketGroupForRow,marketGroupFromRoute,matchesPartsCompatibility,marketSubgroups} from '../staging/category-listings/pelak-market-groups.mjs';
import {categoryShellDescriptors} from '../staging/category-listings/pelak-category-shell.mjs';
import {tradeById} from '../staging/category-listings/pelak-trade-taxonomy.mjs';
test('all existing trades map to one disjoint service or goods group; painting is product not service',()=>{
 for(const key of Object.keys(tradeById))assert.ok(['services','goods'].includes(marketGroupForRow({category:'services',details:JSON.stringify({'رستهٔ شغلی':key})})));
 assert.equal(marketGroupForRow({category:'services',details:{'رستهٔ شغلی':'craftshop'}}),'goods');
 assert.equal(marketGroupForRow({category:'services',details:{'رستهٔ شغلی':'decor'}}),'services');
 assert.equal(marketGroupForRow({category:'services',details:'old description'}),'services');
 assert.equal(marketGroupForRow({category:'parts',details:{}}),'parts');
});
test('all old category routes stay reachable, with four subgroups and seven main tabs',()=>{
 assert.deepEqual(Object.keys(categoryShellDescriptors),['all','auto','property','motor','services','newspaper','payments']);
 assert.deepEqual(Object.keys(marketSubgroups),['services','goods','business','parts']);
 assert.equal(marketGroupFromRoute('services',new URLSearchParams()),'services');
 assert.equal(marketGroupFromRoute('business',new URLSearchParams()),'business');
 assert.equal(marketGroupFromRoute('parts',new URLSearchParams()),'parts');
 assert.equal(marketGroupFromRoute('business',new URLSearchParams('section=goods')),'goods');
 assert.equal(marketGroupFromRoute('services',new URLSearchParams('mode=stores')),'business');
});
test('parts compatibility filters use existing explicit compatibility field only',()=>{
 const row={title:'تویوتا',details:JSON.stringify({'سازگار با چه خودرویی؟':'پژو ۲۰۶ / Peugeot 206'})};
 assert.ok(matchesPartsCompatibility(row,'پژو','۲۰۶'));
 assert.ok(matchesPartsCompatibility(row,'peugeot','206'));
 assert.ok(!matchesPartsCompatibility(row,'تویوتا',''));
 assert.ok(!matchesPartsCompatibility({details:{}},'پژو',''));
 assert.ok(matchesPartsCompatibility({details:{}},'',''));
});
