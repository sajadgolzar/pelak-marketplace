import assert from 'node:assert/strict';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {setTimeout as delay} from 'node:timers/promises';
const source = await readFile(new URL('../functions/api/native-photo-upload.js',import.meta.url),'utf8');
const {handle} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
// Offline only. Synthetic bodies and tokens; every invocation injects fake upstream.
const SIZE = 512*1024;
const body = new Uint8Array(SIZE); body.set([255,216,255]);
const fakeId = n => '10000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const auth = owner => 'Bearer e30.'+Buffer.from(JSON.stringify({role:'authenticated',sub:owner})).toString('base64url')+'.fake';
const percentile = (values,p) => [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
const results=[];
for (const users of [1,10,50,100,500]) {
  const objects=new Map(), times=[];
  let active=0, peak=0, requests=0, failures=0, recoveries=0, duplicates=0;
  const upstream=async (url,options)=>{
    assert.equal(new URL(url).hostname,'wzhnkciopeqdbnbknwun.supabase.co');
    assert.equal(options.redirect,'error');
    requests++; active++; peak=Math.max(peak,active);
    try {
      await delay(12);
      if(url.endsWith('/object/list/car-images')){
        const q=JSON.parse(options.body), key=q.prefix+'/'+q.search;
        return Response.json(objects.has(key)?[{name:q.search,metadata:{size:objects.get(key)}}]:[]);
      }
      const key=url.split('/car-images/')[1], [owner,name]=key.split('/');
      assert.equal(options.headers.Authorization,auth(owner));
      assert.equal(options.headers['x-upsert'],'false');
      assert.equal(options.body.byteLength,SIZE);
      if(objects.has(key)){duplicates++; return Response.json({message:'already exists'},{status:409});}
      objects.set(key,options.body.byteLength);
      // Simulated committed upload with a lost reply.
      if(parseInt(name.split('-').at(-1),16)%17===0) throw new Error('simulated disconnect after commit');
      return Response.json({ok:true});
    } finally {active--;}
  };
  const started=performance.now();
  await Promise.all(Array.from({length:users},(_,u)=>(async()=>{
    const owner=fakeId(u+1), token=auth(owner);
    for(let i=0;i<8;i++){
      const photo=fakeId(10000+u*8+i),url='https://example.invalid/api/native-photo-upload?owner='+owner+'&photo='+photo;
      const start=performance.now();
      const res=await handle(new Request(url,{method:'POST',headers:{Authorization:token,'Content-Type':'image/jpeg'},body}),upstream);
      if(res.status===502){
        const check=await handle(new Request(url+'&size='+SIZE,{headers:{Authorization:token}}),upstream);
        if(check.status===200) recoveries++;else failures++;
      } else if(res.status!==200) failures++;
      times.push(performance.now()-start);
    }
  })()));
  assert.equal(failures,0);
  assert.equal(objects.size,users*8);
  assert.equal(duplicates,0);
  assert.equal(peak<=users,true);
  results.push({simulatedUsers:users,photos:objects.size,bytes:objects.size*SIZE,requests,recoveries,failures,duplicates,peak,p50Ms:Math.round(percentile(times,.5)),p95Ms:Math.round(percentile(times,.95)),elapsedMs:Math.round(performance.now()-started)});
  console.log(JSON.stringify(results.at(-1)));
}
await mkdir('capacity-results',{recursive:true});
await writeFile('capacity-results/relay-offline.json',JSON.stringify({scope:'Local relay simulation only; fake upstream, no live Supabase, Cloudflare or Android device capacity proof',results},null,2));
