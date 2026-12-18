import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const code=html.slice(html.indexOf('const pelakGlobalSearch ='),html.indexOf('let pelakPublicMoreAvailable='));
test('filter normalization, numeric ranges and separate server pagination',()=>{
 const fields={filter_body_condition:'clean',engineMinFilter:'1.6',engineMaxFilter:'3'};
 const window={pelakEngineSearchCC:id=>Number(fields[id])*1000};
 const ctx={window,document:{getElementById:id=>({value:fields[id]||''})}};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 assert.equal(JSON.stringify(ctx.pelakGlobalSearchFilters()),'{"body_condition":"clean","min_cc":1600,"max_cc":3000}');
 fields.engineMaxFilter='1';assert.throws(()=>ctx.pelakGlobalSearchFilters());
 fields.engineMaxFilter='3';fields.priceMinFilter='1000';assert.throws(()=>ctx.pelakGlobalSearchFilters());
 assert.ok(code.includes(".rpc('pelak_search_public_v1'"));
 assert.ok(code.includes('offset+PELAK_PAGE_SIZE'));
 assert.ok(code.includes('gen!==state.generation'));
 assert.ok(!code.includes('publicRows.push'));
});

test('details and card actions resolve visible server results rather than home feed',()=>{
 assert.equal(html.split("(card.closest('#carsGrid')?(window.pelakVisiblePublicRows||publicRows):myRows).find").length,4);
 assert.ok(!html.includes("(card.closest('#carsGrid')?publicRows:myRows).find"));
});
