import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';
const pw=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium';const source=readFileSync('pelak-support-chat.js','utf8');
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
const result=[];
async function fixture(width){
 const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'});p.setDefaultTimeout(5000);
 const fixtureURL='https://synthetic.invalid/support-fixture';
 await p.route(/^https?:\/\//,r=>r.request().url()===fixtureURL?r.fulfill({contentType:'text/html',body:'<html lang="fa" dir="rtl"><body><section id="pelakSupport"><h2></h2><div class="pelak-support-info"></div></section><section id="adminPanel"><div class="panel"><div id="adminOwnerTools"></div></div></section></body></html>'}):r.abort());
 await p.goto(fixtureURL);
 await p.evaluate(()=>{
  window.user={id:'synthetic-A'};window.pelakSiteLanguage=()=> 'fa';
  const date='2026-12-29T10:00:00Z';window.f={role:'super_admin',delays:{},releases:{},calls:[],handlers:[],threads:[
   {id:'synthetic-thread-A',user_id:'synthetic-A',subject:'SYNTHETIC ACCOUNT A THREAD',status:'open',tracking_number:10000001,created_at:date,last_message_at:date,hidden_for_user:false,archived_for_staff:false},
   {id:'synthetic-thread-B',user_id:'synthetic-B',subject:'SYNTHETIC ACCOUNT B THREAD',status:'open',tracking_number:10000002,created_at:date,last_message_at:date,hidden_for_user:false,archived_for_staff:false},
  ],messages:[{id:'mA',thread_id:'synthetic-thread-A',sender_id:'synthetic-A',body:'SYNTHETIC ACCOUNT A MESSAGE',created_at:date,attachment_paths:['synthetic-A/synthetic-thread-A/synthetic.jpg']},{id:'mB',thread_id:'synthetic-thread-B',sender_id:'synthetic-B',body:'SYNTHETIC ACCOUNT B MESSAGE',created_at:date,attachment_paths:[]}]};
  const delay=(k,value)=>f.delays[k]?new Promise(resolve=>{f.releases[k]=()=>{delete f.releases[k];resolve(value);};}):Promise.resolve(value);
  window.db={auth:{onAuthStateChange:fn=>{f.handlers.push(fn);return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:user?{user}:null}})},
   from:table=>{let filters=[];const q={select:()=>q,eq:(k,v)=>(filters.push([k,v]),q),order:()=>q,limit:()=>{const source=table==='pelak_support_threads'?f.threads:f.messages;const kind=table==='pelak_support_threads'?(filters.some(x=>x[0]==='user_id')?'personal':'admin'):'message';const rows=structuredClone(source.filter(r=>filters.every(([k,v])=>r[k]===v)));f.calls.push({kind,actor:user?.id});return delay(kind,{data:rows,error:null});},insert:payload=>{f.calls.push({kind:table==='pelak_support_threads'?'newthread':'insert',actor:user?.id,payload});if(table==='pelak_support_threads'){const row={id:'synthetic-new',tracking_number:10000100,user_id:payload.user_id,subject:payload.subject,status:'open',created_at:date,last_message_at:date,hidden_for_user:false,archived_for_staff:false};f.threads.push(row);return {select:()=>({single:()=>delay('newthread',{data:row,error:null})})};}return Promise.resolve({error:null});},update:payload=>({eq:(key,id)=>{f.calls.push({kind:'update',actor:user?.id,payload,id});return Promise.resolve({error:null});}})};return q;},
   storage:{from:()=>({createSignedUrl:path=>{f.calls.push({kind:'signed',actor:user?.id,path});return delay('signed',{data:{signedUrl:'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22/%3E'},error:null});},upload:path=>{f.calls.push({kind:'upload',actor:user?.id,path});return Promise.resolve({error:null});}})},
   rpc:async(name,args)=>{if(name==='pelak_my_admin_role')return {data:f.role};if(name==='pelak_support_admin_thread_emails'){f.calls.push({kind:'contacts',actor:user?.id});return {data:args.p_thread_ids.map(id=>({thread_id:id,user_email:id+'@example.invalid'}))};}return {error:{message:'unneeded'}};}};
  window.qa={switch:(id,role)=>{window.user=id?{id}:null;f.role=role;window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role}}));for(const fn of f.handlers)fn('SIGNED_IN',user?{user}:null);},delay:k=>f.delays[k]=true,release:k=>{f.delays[k]=false;f.releases[k]?.();}};
 });
 await p.addScriptTag({content:source});await p.waitForFunction(()=>window.f.handlers.length>0);
 await p.locator('#s47AdminList').getByText('SYNTHETIC ACCOUNT A THREAD',{exact:true}).waitFor();return p;
}
async function run(width,name,fn){const p=await fixture(width);try{await fn(p);result.push({width,name,pass:true});console.log('PASS',width,name);}catch(e){result.push({width,name,pass:false});console.log('FAIL',width,name,e.message);}finally{await p.close();}}
try{
 for(const width of (process.env.QA_WIDTHS||'320,390').split(',').map(Number)){
 await run(width,'support inbox follows management session',async p=>{await p.evaluate(()=>qa.switch('synthetic-B',null));await p.waitForTimeout(100);assert.doesNotMatch(await p.locator('#s47AdminBox').textContent(),/SYNTHETIC ACCOUNT A THREAD|synthetic-thread-A@example.invalid|SYNTHETIC ACCOUNT A MESSAGE/);});
 await run(width,'conversation list follows account',async p=>{await p.evaluate(()=>qa.switch('synthetic-A',null));await p.locator('#s47MyList').getByText('SYNTHETIC ACCOUNT A THREAD',{exact:true}).waitFor();await p.evaluate(()=>qa.delay('personal'));
  await p.locator('#s47MyList').locator('..').locator('..').getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await p.waitForFunction(()=>!!f.releases.personal);await p.evaluate(()=>{window.oldResponse=f.releases.personal;f.delays.personal=false;qa.switch('synthetic-B',null);});await p.locator('#s47MyList').getByText('SYNTHETIC ACCOUNT B THREAD',{exact:true}).waitFor();await p.evaluate(()=>oldResponse());await p.waitForTimeout(100);
  assert.doesNotMatch(await p.locator('#s47MyList').textContent(),/SYNTHETIC ACCOUNT A THREAD/);
 });
 await run(width,'conversation detail follows account',async p=>{
   await p.evaluate(()=>qa.switch('synthetic-A',null));await p.locator('#s47MyList').getByText('SYNTHETIC ACCOUNT A THREAD',{exact:true}).waitFor();await p.waitForTimeout(100);
   await p.evaluate(()=>qa.delay('message'));await p.locator('#s47MyList').getByText('SYNTHETIC ACCOUNT A THREAD',{exact:true}).click();
   await p.waitForFunction(()=>!!f.releases.message);
   await p.evaluate(()=>{window.oldMessage=f.releases.message;f.delays.message=false;qa.switch('synthetic-B',null);});
   await p.locator('#s47MyDetails').getByText('SYNTHETIC ACCOUNT B MESSAGE',{exact:true}).waitFor();
   await p.evaluate(()=>oldMessage());await p.waitForTimeout(100);
   assert.doesNotMatch(await p.locator('#s47MyDetails').textContent(),/SYNTHETIC ACCOUNT A MESSAGE/);
 });
 await run(width,'management refresh follows role',async p=>{
  await p.waitForTimeout(100);await p.evaluate(()=>qa.delay('admin'));
  await p.locator('#s47AdminBox').getByRole('button',{name:'به‌روزرسانی',exact:true}).click();await p.waitForFunction(()=>!!f.releases.admin);
  const old=await p.evaluate(()=>f.calls.filter(x=>x.kind==='contacts').length);
  await p.evaluate(()=>{qa.switch('synthetic-B',null);qa.release('admin');});await p.waitForTimeout(100);
  assert.equal(await p.evaluate(()=>f.calls.filter(x=>x.kind==='contacts').length),old);
  assert.doesNotMatch(await p.locator('#s47AdminBox').textContent(),/SYNTHETIC ACCOUNT A THREAD/);
 });
 await run(width,'management attachment follows session',async p=>{
  await p.locator('#s47AdminDetails').getByText('SYNTHETIC ACCOUNT A MESSAGE',{exact:true}).waitFor();await p.evaluate(()=>qa.delay('signed'));
  await p.locator('#s47AdminDetails').getByRole('button',{name:'مشاهده تصویر پیوست',exact:true}).click();await p.waitForFunction(()=>!!f.releases.signed);
  await p.evaluate(()=>{qa.switch('synthetic-B',null);qa.release('signed');});await p.waitForTimeout(100);assert.equal(await p.locator('#s47AdminDetails img').count(),0);
 });
 await run(width,'authorized management reply and personal new thread',async p=>{
  await p.locator('#s47AdminDetails textarea').fill('SYNTHETIC STAFF REPLY');await p.locator('#s47AdminDetails button[type=submit]').click();
  await p.waitForFunction(()=>f.calls.some(x=>x.kind==='insert'&&x.payload.body==='SYNTHETIC STAFF REPLY'));
  assert.equal(await p.evaluate(()=>f.calls.find(x=>x.kind==='insert').payload.sender_id),'synthetic-A');
  await p.evaluate(()=>qa.switch('synthetic-B',null));await p.locator('#s47Subject').fill('SYNTHETIC NEW SUBJECT');await p.locator('#s47Body').fill('SYNTHETIC NEW BODY');
  await p.locator('#s47NewForm button[type=submit]').click();await p.waitForFunction(()=>f.calls.some(x=>x.kind==='insert'&&x.payload.body==='SYNTHETIC NEW BODY'));
  assert.equal(await p.evaluate(()=>f.calls.find(x=>x.kind==='insert'&&x.payload.body==='SYNTHETIC NEW BODY').payload.sender_id),'synthetic-B');
 });
 await run(width,'new support attachment follows current account',async p=>{
  await p.evaluate(()=>{qa.switch('synthetic-A',null);qa.delay('newthread');});
  await p.locator('#s47Subject').fill('SYNTHETIC NEW SUBJECT');await p.locator('#s47Body').fill('SYNTHETIC NEW BODY');await p.locator('#s47NewScreenshot').setInputFiles({name:'fixture.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,217])});
  await p.locator('#s47NewForm button[type=submit]').click();await p.waitForFunction(()=>!!f.releases.newthread);
  await p.evaluate(()=>{qa.switch('synthetic-B',null);qa.release('newthread');});await p.waitForTimeout(100);
  assert.deepEqual(await p.evaluate(()=>f.calls.filter(x=>['upload','insert'].includes(x.kind))),[]);assert.equal(await p.locator('#s47Subject').inputValue(),'');
 });
 }
 console.log(JSON.stringify(result));assert.ok(result.every(x=>x.pass),'support session checks');
}finally{await browser.close();}
