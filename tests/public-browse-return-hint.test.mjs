import test from 'node:test';
import assert from 'node:assert/strict';
import {makePublicResumeHint,decodePublicResumeHint,validPublicResumeAnchor} from '../staging/category-listings/pelak-browse-return-hint.mjs';
const id='11111111-2222-4333-8444-555555555555',now=1700000000000;
const anchor={key:'car:'+id,kind:'auto',offset:-21};
test('only explicit browser history back-forward restores a valid fresh public anchor',()=>{
 const hint=makePublicResumeHint({...anchor,phone:'private',token:'secret',row:{}},now);assert.deepEqual(hint,{v:1,t:now,...anchor});
 for(const type of ['navigate','reload','prerender',undefined,''])assert.equal(decodePublicResumeHint(JSON.stringify(hint),type,now+1),null);
 assert.deepEqual(decodePublicResumeHint(JSON.stringify(hint),'back_forward',now+120000),hint);
 assert.equal(decodePublicResumeHint(JSON.stringify(hint),'back_forward',now+120001),null);
 assert.equal(decodePublicResumeHint(JSON.stringify(hint),'back_forward',now-1),null);
 assert.equal(decodePublicResumeHint('{"bad":1}','back_forward',now),null);
});
test('sensitive category, mismatched type, unapproved UUID format and unsafe offset fail closed',()=>{
 for(const bad of [{...anchor,kind:'lost_documents'},{...anchor,key:'catalog:'+id,kind:'roommates'},{...anchor,key:'catalog:'+id},{...anchor,offset:2001},{...anchor,offset:1.2},{...anchor,key:'car:abc'}]){assert.equal(validPublicResumeAnchor(bad),false);assert.equal(makePublicResumeHint(bad,now),null);}
 assert.equal(validPublicResumeAnchor({key:'catalog:'+id,kind:'services',offset:0}),true);
});
