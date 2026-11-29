import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateBodyLoss as loss} from '../pelak-body-loss-core.mjs';
const base={price:'۱٬۰۰۰٬۰۰۰٬۰۰۰',paint:2,replaced:1,structural:false};
test('Persian input and policy scenario',()=>assert.deepEqual(loss(base),{price:1e9,percent:11,loss:110e6,remaining:890e6}));
test('healthy body has no loss',()=>assert.equal(loss({...base,paint:0,replaced:0}).loss,0));
test('Arabic digits and maximum valid count',()=>assert.equal(loss({...base,price:'١٠٠٠',paint:0,replaced:10}).remaining,500));
test('reject structural or unknown damage and invalid amounts or counts',()=>{for(const patch of [{structural:true},{structural:undefined},{price:'0'},{price:'-5'},{price:'abc'},{price:'1.2'},{price:'1000000000001'},{paint:8,replaced:4},{paint:1.5},{paint:-1},{replaced:''}])assert.throws(()=>loss({...base,...patch}));});
