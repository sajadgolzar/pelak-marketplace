import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateTransfer as calc,TRANSFER_FIELDS as fields} from '../pelak-transfer-cost-core.mjs';
const base=Object.fromEntries(fields.map(k=>[k,{amount:'۰',payer:''}]));
test('zero costs need no payer',()=>assert.equal(calc(base).total,0));
test('allocation and Persian input',()=>{const r=calc({...base,tax:{amount:'۱٬۰۰۰',payer:'seller'},plate:{amount:'۵۰۱',payer:'half'},other:{amount:'۲۰۰',payer:'buyer'}});assert.deepEqual([r.total,r.buyer,r.seller],[1701,450,1251]);});
test('invalid inputs rejected',()=>{for(const item of [{amount:'',payer:'buyer'},{amount:'-1',payer:'seller'},{amount:'1.2',payer:'half'},{amount:'1',payer:''},{amount:'1',payer:'unknown'},{amount:'1000000000001',payer:'buyer'},{amount:'abc',payer:'buyer'},undefined])assert.throws(()=>calc({...base,tax:item}));});
