import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
test('condition filters have inputs, reset and pagination keys and a change listener',()=>{
 for(const key of ['body_condition','technical_condition','comprehensive_insurance','third_party_insurance']){
  assert.equal(html.split('id="filter_'+key+'"').length,2);
  assert.equal(html.split("'filter_"+key+"'").length,4);
 }
 const predicate=html.match(/\['body_condition','technical_condition','comprehensive_insurance','third_party_insurance'\]\.every\(key=>\{[^}]+\}\)/)[0];
 const matches=(row,selected)=>vm.runInNewContext(predicate,{r:row,el:id=>({value:selected[id.slice(7)]||''})});
 assert.equal(matches({},{}),true);
 assert.equal(matches({}, {body_condition:'unknown'}),true);
 assert.equal(matches({body_condition:'clean'}, {body_condition:'unknown'}),false);
 assert.equal(matches({body_condition:'clean',third_party_insurance:'valid'}, {body_condition:'clean',third_party_insurance:'valid'}),true);
 assert.equal(matches({body_condition:'clean'}, {third_party_insurance:'valid'}),false);
});
