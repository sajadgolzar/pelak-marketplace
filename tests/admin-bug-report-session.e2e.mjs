import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const pw=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium';
const html=readFileSync('index.html','utf8');
const code=html.slice(html.indexOf(' // Report a site error, optionally with a screenshot.'),html.indexOf(' // Convenient support button beneath the listings'));
assert.ok(code.includes('pelakAdminBugReports')&&code.includes('pelakBugForm'),'fixture uses actual shipped report code');
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
const results=[];
async function fixture(width){
 const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'});await p.route(/^https?:\/\//,r=>r.abort());
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.dismiss());
 await p.setContent('<html lang="fa" dir="rtl"><body><div id="pelakBugReportBody"></div><section id="adminPanel"><div class="wrap"></div></section></body></html>');
 await p.evaluate(()=>{
  window.user={id:'synthetic-admin-A'};window.$=id=>document.getElementById(id);
  window.fixture={calls:[],opened:[],alerts:[],delays:{},releases:{},rows:[{id:'synthetic-r1',user_id:'synthetic-r-user',description:'SYNTHETIC REPORT FIXTURE A',screenshot_path:'synthetic/screen.jpg',created_at:'2026-12-29T10:00:00Z',status:'open'}]};
  const delay=async(kind,result)=>fixture.delays[kind]?new Promise(resolve=>{fixture.releases[kind]=()=>{delete fixture.releases[kind];resolve(result);};}):result;
  window.jpegOf=()=>delay('jpeg',new Blob(['synthetic'],{type:'image/jpeg'}));
  window.alert=s=>fixture.alerts.push(String(s));window.open=(...args)=>{fixture.opened.push(args);return null;};
  window.db={
   from:table=>{if(table!=='pelak_bug_reports')throw Error('wrong table');const q={select:()=>q,order:()=>q,limit:()=>{fixture.calls.push({kind:'fetch',actor:user?.id});return delay('fetch',{data:fixture.rows,error:null});},update:payload=>({eq:(key,id)=>{fixture.calls.push({kind:'resolve',actor:user?.id,id,payload});return delay('resolve',{error:null});}}),insert:payload=>{fixture.calls.push({kind:'insert',actor:user?.id,payload});return delay('insert',{error:null});}};return q;},
   storage:{from:bucket=>{if(bucket!=='pelak-bug-screenshots')throw Error('wrong bucket');return {createSignedUrl:path=>{fixture.calls.push({kind:'signed',actor:user?.id,path});return delay('signed',{data:{signedUrl:'https://synthetic.invalid/never-requested'},error:null});},upload:path=>{fixture.calls.push({kind:'upload',actor:user?.id,path});return delay('upload',{data:{path},error:null});}};}}
  };
  window.qa={role:(id,role)=>{window.user=id?{id}:null;window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role}}));},delay:k=>fixture.delays[k]=true,release:k=>{fixture.delays[k]=false;fixture.releases[k]?.();}};
 });
 await p.addScriptTag({content:'(function(){'+code+'})();'});
 await p.evaluate(()=>qa.role('synthetic-admin-A','super_admin'));
 return {p,errors};
}
const waitPaused=(p,k)=>p.waitForFunction(k=>!!fixture.releases[k],k);
const reportText=p=>p.locator('#pelakBugReportRows').textContent();
const loaded=async p=>{await p.locator('#pelakRefreshBugReports').click();await p.getByText('SYNTHETIC REPORT FIXTURE A',{exact:true}).waitFor();};
const run=async(width,name,fn)=>{
 const {p,errors}=await fixture(width);try{await fn(p);assert.deepEqual(errors,[]);results.push({width,name,passed:true});console.log('PASS',width,name);}
 catch(e){results.push({width,name,passed:false,message:e.message});console.log('FAIL',width,name,e.message);}finally{await p.close();}
};
try{
 for(const width of (process.env.QA_WIDTHS||'320,390').split(',').map(Number)){
  await run(width,'report view follows account changes',async p=>{await loaded(p);await p.evaluate(()=>qa.role('synthetic-B',null));assert.doesNotMatch(await reportText(p),/SYNTHETIC REPORT FIXTURE A/);});
  await run(width,'report response follows current session',async p=>{await p.evaluate(()=>qa.delay('fetch'));await p.locator('#pelakRefreshBugReports').click();await waitPaused(p,'fetch');await p.evaluate(()=>{qa.role('synthetic-B',null);qa.release('fetch');});await p.waitForTimeout(100);assert.doesNotMatch(await reportText(p),/SYNTHETIC REPORT FIXTURE A/);});
  await run(width,'attachment view follows current session',async p=>{await loaded(p);await p.evaluate(()=>qa.delay('signed'));await p.getByText('🖼 مشاهده اسکرین‌شات',{exact:true}).click();await waitPaused(p,'signed');await p.evaluate(()=>{qa.role('synthetic-B',null);qa.release('signed');});await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>fixture.opened.length),0);});
  await run(width,'report actions follow current view',async p=>{await loaded(p);await p.evaluate(()=>{window.oldButton=[...document.querySelectorAll('#pelakBugReportRows button')][0];qa.role('synthetic-B',null);oldButton.click();document.getElementById('pelakRefreshBugReports').click();});await p.waitForTimeout(100);assert.deepEqual(await p.evaluate(()=>fixture.calls.map(x=>x.kind)),['fetch']);});
  await run(width,'authorized session refresh',async p=>{await loaded(p);await p.evaluate(()=>{qa.role('synthetic-B','moderator');fixture.rows[0].description='SYNTHETIC FRESH SESSION';});await p.locator('#pelakRefreshBugReports').click();await p.getByText('SYNTHETIC FRESH SESSION',{exact:true}).waitFor();assert.doesNotMatch(await reportText(p),/SYNTHETIC REPORT FIXTURE A/);});
  await run(width,'attachment preparation follows current account',async p=>{
   await p.evaluate(()=>{qa.role('synthetic-A',null);qa.delay('jpeg');});await p.locator('#pelakBugDescription').fill('SYNTHETIC BUG FIXTURE A');
   await p.locator('#pelakBugScreenshot').setInputFiles({name:'synthetic.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,217])});
   await p.locator('#pelakBugSubmit').click();await waitPaused(p,'jpeg');await p.evaluate(()=>{qa.role('synthetic-B',null);qa.release('jpeg');});await p.waitForTimeout(100);
   assert.deepEqual(await p.evaluate(()=>fixture.calls.filter(x=>['upload','insert'].includes(x.kind))),[]);
   assert.equal(await p.locator('#pelakBugDescription').inputValue(),'');
   assert.equal(await p.locator('#pelakBugScreenshot').evaluate(n=>n.files.length),0);
   assert.equal(await p.locator('#pelakBugSubmit').isDisabled(),false);
  });
  await run(width,'upload completion follows current account',async p=>{
   await p.evaluate(()=>{qa.role('synthetic-A',null);qa.delay('upload');});await p.locator('#pelakBugDescription').fill('SYNTHETIC BUG FIXTURE A');
   await p.locator('#pelakBugScreenshot').setInputFiles({name:'synthetic.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,217])});
   await p.locator('#pelakBugSubmit').click();await waitPaused(p,'upload');
   await p.evaluate(()=>{qa.role('synthetic-B',null);qa.release('upload');});await p.waitForTimeout(100);
   const writes=await p.evaluate(()=>fixture.calls.filter(x=>['upload','insert'].includes(x.kind)));
   assert.equal(writes.length,1);assert.equal(writes[0].actor,'synthetic-A');assert.match(writes[0].path,/^synthetic-A\//);
   assert.equal(await p.locator('#pelakBugDescription').inputValue(),'');
  });
  await run(width,'same-account role updates',async p=>{
   await loaded(p);await p.evaluate(()=>qa.role('synthetic-admin-A','super_admin'));assert.match(await reportText(p),/SYNTHETIC REPORT FIXTURE A/);
   await p.evaluate(()=>qa.role('synthetic-admin-A',null));assert.doesNotMatch(await reportText(p),/SYNTHETIC REPORT FIXTURE A/);
   await p.evaluate(()=>document.getElementById('pelakRefreshBugReports').click());assert.deepEqual(await p.evaluate(()=>fixture.calls.map(x=>x.kind)),['fetch']);
  });
  await run(width,'authorized update and report submission',async p=>{
   await loaded(p);await p.getByText('✓ رسیدگی شد',{exact:true}).click();
   await p.waitForFunction(()=>fixture.calls.some(x=>x.kind==='resolve')&&fixture.calls.filter(x=>x.kind==='fetch').length===2);
   await p.evaluate(()=>qa.role('synthetic-A',null));await p.locator('#pelakBugDescription').fill('SYNTHETIC VALID BUG DESCRIPTION');await p.locator('#pelakBugSubmit').click();
   await p.waitForFunction(()=>fixture.calls.some(x=>x.kind==='insert'));assert.equal(await p.evaluate(()=>fixture.calls.find(x=>x.kind==='insert').payload.user_id),'synthetic-A');
  });
 }
 console.log(JSON.stringify(results));assert.ok(results.every(x=>x.passed),'one or more admin/bug-report isolation regressions');
}finally{await browser.close();}
