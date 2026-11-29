import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatePlateCost as calc} from '../pelak-plate-cost-core.mjs';
const base={plate:'۱۰۰٬۰۰۰',address:'۲۰٬۰۰۰',service:'0',proxy:'0',other:'۵۰۰'};
test('manual costs add in toman',()=>assert.equal(calc(base).total,120500));
test('Arabic digits',()=>assert.equal(calc({...base,other:'٥٠٠'}).total,120500));
test('all explicitly zero',()=>assert.equal(calc({plate:0,address:0,service:0,proxy:0,other:0}).total,0));
test('reject missing, negative, decimal and huge input',()=>{for(const v of ['',undefined,'-1','1.2','abc','1000000000001'])assert.throws(()=>calc({...base,plate:v}));});
