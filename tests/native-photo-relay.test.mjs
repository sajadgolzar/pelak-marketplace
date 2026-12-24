import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source = await readFile(new URL('../functions/api/native-photo-upload.js',import.meta.url),'utf8');
const {handle} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const owner='11111111-1111-4111-8111-111111111111', photo='22222222-2222-4222-8222-222222222222';
const base='https://pelakauto.ir/api/native-photo-upload?owner='+owner+'&photo='+photo;
const jwt='Bearer e30.'+Buffer.from(JSON.stringify({role:'authenticated',sub:owner})).toString('base64url')+'.test';
const bytes=new Uint8Array(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCAAgAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5UooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP/9k=','base64'));
const authResponse=()=>Response.json({id:owner});
const req=(url=base,auth=jwt,body=bytes)=>new Request(url,{method:'POST',headers:{Authorization:auth,'Content-Type':'image/jpeg'},body});
test('rejects unauthenticated, mismatched owner and invalid body before Storage',async()=>{
  const fail=()=>{throw Error('must not fetch')};
  assert.equal((await handle(req(base,''),fail)).status,401);
  assert.equal((await handle(req(base.replace(owner,photo)),fail)).status,401);
  assert.equal((await handle(req(base,jwt,new Uint8Array([1,2,3])),async url=>{assert.ok(url.endsWith('/auth/v1/user'));return authResponse()})).status,400);
});
test('forwards only fixed path with user authorization and no redirects',async()=>{
  let called=false;
  const r=await handle(req(),async (url,options)=>{
    if(url.endsWith('/auth/v1/user'))return authResponse();
    called=true; assert.equal(url,'https://wzhnkciopeqdbnbknwun.supabase.co/storage/v1/object/car-images/'+owner+'/'+photo+'.jpg');
    assert.equal(options.headers.Authorization,jwt); assert.equal(options.headers['x-upsert'],'false');
    assert.equal(options.redirect,'error'); assert.deepEqual(options.body,bytes);
    return new Response('{}',{status:200});
  });
  assert.equal(called,true); assert.equal(r.status,200); assert.equal(r.headers.get('Cache-Control'),'private, no-store');
});
test('recovery requires exact filename and byte count',async()=>{
  const q=new Request(base+'&size='+bytes.length,{headers:{Authorization:jwt}});
  const found=await handle(q,async()=>Response.json([{name:photo+'.jpg',metadata:{size:bytes.length}}]));
  const wrong=await handle(q,async()=>Response.json([{name:photo+'.jpg',metadata:{size:bytes.length-1}}]));
  assert.equal(found.status,200);assert.equal(wrong.status,404);
});
test('upstream auth rejection is not treated as success',async()=>{
  const r=await handle(req(),async url=>url.endsWith('/auth/v1/user')?authResponse():new Response('{}',{status:403}));assert.equal(r.status,403);
});

test('unauthorized token cannot cause a Storage write even with a well-formed declared JWT',async()=>{
 let calls=[];const r=await handle(req(),async (url,options)=>{calls.push(url);assert.ok(url.endsWith('/auth/v1/user'));return new Response('{}',{status:401})});assert.equal(r.status,401);assert.equal(calls.length,1);
});
test('authenticated user identity must match requested owner, independent of unverified JWT claims',async()=>{
 let calls=[];const r=await handle(req(),async url=>{calls.push(url);assert.ok(url.endsWith('/auth/v1/user'));return Response.json({id:photo})});assert.equal(r.status,401);assert.equal(calls.length,1);
});
test('rejects spoofed JPEG magic, trailing payload, missing EOI, and inflated frame dimensions',async()=>{
 const oversized=bytes.slice();let i=0;while(i+1<oversized.length&&(oversized[i]!==255||oversized[i+1]!==192))i++;assert.ok(i+8<oversized.length);oversized[i+5]=255;oversized[i+6]=255;
 for(const body of [new Uint8Array([255,216,255,1,2,3]),new Uint8Array([...bytes,60,115,118,103,62]),bytes.slice(0,-2),oversized]){let calls=[];const r=await handle(req(base,jwt,body),async url=>{calls.push(url);assert.ok(url.endsWith('/auth/v1/user'));return authResponse()});assert.equal(r.status,400);assert.equal(calls.length,1)}
});
