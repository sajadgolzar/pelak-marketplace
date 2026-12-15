import test from 'node:test';
import assert from 'node:assert/strict';
import {statusAt} from '../registration/calendar.mjs';
const ms=Date.parse;
const start='2026-12-14T12:00:00+03:30',end='2026-12-17T12:00:00+03:30';
test('exact Tehran start/deadline and no unverified capacity claim',()=>{
 const i={start,end,capacity:'true'};
 assert.equal(statusAt(i,ms(start)-1),'scheduled');
 assert.equal(statusAt(i,ms(start)),'capacity');
 assert.equal(statusAt(i,ms(end)-1),'capacity');
 assert.equal(statusAt(i,ms(end)),'closed');
 assert.equal(statusAt({...i,end:''},ms(end)),'unknown');
 assert.equal(statusAt({...i,capacity:'false'},ms(start)),'window');
});
test('confirmed early closure and invalid schedule fail safe',()=>{
 const closed='2026-12-15T20:00:00+03:30';
 assert.equal(statusAt({start,end,closed,capacity:'true'},ms(closed)),'closed');
 assert.equal(statusAt({start,end:'bad'},ms(start)),'unknown');
 assert.equal(statusAt({start,end:'2026-12-13T12:00:00+03:30'},ms(start)),'unknown');
});
