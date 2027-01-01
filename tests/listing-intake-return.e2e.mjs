import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),root=process.cwd(),engine=process.env.PELAK_ENGINE||'chromium';
const html=await fs.readFile('index.html','utf8'),host=await fs.readFile('staging/category-listings/pelak-category-live-host.mjs','utf8');
const form=html.slice(html.indexOf('<form class="form-grid" id="listingForm">'),html.indexOf('</form><div class="notice hidden" id="sellerMessage"')+7);
const wizard=html.slice(html.indexOf('<script id="pelak-v528-form-wizard-and-reset">')+'<script id="pelak-v528-form-wizard-and-reset">'.length,html.indexOf(" const shade=$('pelakResetShade')"))+'})();';
const exchange=html.slice(html.indexOf('let vehicleCategoryReturn=null;'),html.indexOf('function updateDraftUi(){'));
const intake=host.slice(host.indexOf(' let intakeDialog=null'),host.indexOf(' const resumeIntake=async()=>'));
const harness=`
import {createLocalDraftRecovery} from '/pelak-local-draft-recovery.mjs';
const actor='11111111-1111-4111-8111-111111111111',user={id:actor};let uid=actor,smartShots=[],files=[],saveTimer=null,loading=false,pelakGarageSaleIntent=null,pelakNewDraftAttempt=null,closed=false,recovery=createLocalDraftRecovery({owner:actor,kind:'vehicle'});const win=window,doc=document,$=id=>doc.getElementById(id);
window.pelakValidListingYear=()=>true;window.pelakModelYearText=v=>v;window.pelakGalleryFiles=()=>files.slice();window.pelakReplaceVehicleIntakeFiles=f=>{files=f.slice();return true;};
function readForm(){return Object.fromEntries(['make','model','trim','year','mileage','title','price','description','city','priceNegotiable'].map(k=>[k,$(k)?.type==='checkbox'?$(k).checked:$(k)?.value||'']));}
function hasLocalDraft(v){return !!(v.title||v.model||v.price||v.description);}
async function saveLocal(){await recovery.save({values:readForm(),photos:files});return true;}
async function authCheck(){}
function clearForm(){window.redundantCleared=(window.redundantCleared||0)+1;files=[];$('listingForm').reset();}
const db={auth:{getUser:async()=>({data:{user}})}},capabilities={owner:true,public:['property','motor','services','newspaper','other','car_wanted']};
function nav(view){window.currentView=view;$('listingForm').hidden=view!=='sell';}function close(){}
window.pelakApplyListingIntake=async s=>{$('title').value=s.title;files=s.files.slice();return {durable:await saveLocal()};};
function modal(view,category,intent,panel,registrationOnly,group,options){window.destination={view,category,intent,panel,registrationOnly,group,title:options.initialIntake.title,files:options.initialIntake.files.map(f=>f.name)};window.completeTransfer=options.onIntakeApplied;}
${exchange}
${wizard}
${intake}
window.begin=chooseRegistration;
window.readVehicleRecovery=()=>recovery.load();window.readOtherRecovery=()=>createLocalDraftRecovery({owner:'22222222-2222-4222-8222-222222222222',kind:'vehicle'}).load();window.currentView='listings';$('listingForm').hidden=true;
`;
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/fixture'){res.setHeader('content-type','text/html;charset=utf-8');return res.end('<!doctype html><html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width, initial-scale=1"><body><button id="begin" onclick="begin()">ثبت آگهی</button>'+form+'<div id="sellerMessage"></div><button id="resetForm"></button><section id="pelakVehicleConfirmation" hidden><button id="pelakVehicleConfirmationMine"></button><button id="pelakVehicleConfirmationNew"></button></section><script type="module" src="/harness.mjs"></script></body></html>');}if(u.pathname==='/harness.mjs'){res.setHeader('content-type','application/javascript');return res.end(harness);}const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',f.endsWith('.mjs')?'application/javascript':'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
try{for(const width of (process.env.QA_WIDTHS||'320,390,1365').split(',').map(Number)){
 const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.stack)});p.setDefaultTimeout(10000);await p.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await p.goto(origin+'/fixture');await p.waitForFunction(()=>typeof window.begin==='function');await p.locator('#begin').click();
 const dlg=p.locator('.pelak-intake-dialog'),combo=dlg.getByRole('combobox',{name:'جست‌وجوی دسته یا رستهٔ شغلی'}),options=dlg.getByRole('listbox',{name:'نتایج جست‌وجوی دسته‌ها'});const choose=async(id)=>{if(await combo.getAttribute('aria-expanded')==='false')await combo.click();await dlg.locator('[data-choice='+JSON.stringify(id)+']').click();assert.equal(await combo.getAttribute('aria-expanded'),'false');assert.equal(await options.isVisible(),false);};await dlg.locator('input[type=file]').setInputFiles({name:'one.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,217])});await dlg.getByRole('button',{name:'ادامه',exact:true}).click();
 await dlg.getByRole('textbox',{name:'عنوان آگهی',exact:true}).fill('فروش پژو ۲۰۷ مدل ۹۹');await dlg.getByRole('button',{name:'ادامه',exact:true}).click();assert.equal(await combo.getAttribute('aria-expanded'),'false');assert.equal(await options.isVisible(),false);if(process.env.PELAK_PREVIEW_DIR)await dlg.screenshot({path:path.join(process.env.PELAK_PREVIEW_DIR,'intake-closed-'+width+'.png')});await combo.click();await options.waitFor();if(process.env.PELAK_PREVIEW_DIR)await dlg.screenshot({path:path.join(process.env.PELAK_PREVIEW_DIR,'intake-open-'+width+'.png')});await combo.fill('خودرو');await dlg.locator('[data-choice=auto]').waitFor();await choose('auto');assert.equal(await combo.inputValue(),'فروش خودرو');await dlg.getByRole('button',{name:'ادامه ثبت آگهی'}).click();await dlg.waitFor({state:'detached'}).catch(async e=>{throw Error('Intake did not continue: '+await dlg.locator('.pelak-intake-status').textContent(),{cause:e});});
 assert.equal(await p.evaluate(()=>currentView),'sell');assert.equal(await p.locator('#title').inputValue(),'فروش پژو ۲۰۷ مدل ۹۹');await p.locator('#pelakStepChangeCategory').waitFor();
 // Browser-visible backward path goes from vehicle specifications to vehicle photos, then category.
 await p.locator('#pelakStepBack').click();await p.locator('#pelakStepBack').click();await combo.waitFor();
 assert.equal(await combo.inputValue(),'فروش خودرو');assert.equal(await options.isVisible(),false);await combo.click();await dlg.locator('[data-choice=auto][aria-selected=true]').waitFor();await choose('auto');
 // The previous button also permits real title/photo changes; same-category continuation must not overwrite specific fields.
 await dlg.getByRole('button',{name:'قبلی',exact:true}).click();
 await dlg.getByRole('textbox',{name:'عنوان آگهی',exact:true}).fill('فروش پژو ۲۰۷ مدل ۹۹ کم‌کارکرد');
 await dlg.getByRole('button',{name:'قبلی',exact:true}).click();
 await dlg.locator('input[type=file]').setInputFiles({name:'two.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,217])});
 await dlg.getByRole('button',{name:'ادامه',exact:true}).click();await dlg.getByRole('button',{name:'ادامه',exact:true}).click();
 await combo.click();await combo.fill('املاک');await choose('property:apartment');assert.equal(await combo.inputValue(),'آپارتمان');await combo.click();await combo.fill('خودرو');await choose('auto');await dlg.getByRole('button',{name:'ادامه ثبت آگهی'}).click();await dlg.waitFor({state:'detached'}).catch(async e=>{throw Error('Intake did not continue: '+await dlg.locator('.pelak-intake-status').textContent(),{cause:e});});
 assert.equal(await p.evaluate(()=>pelakGalleryFiles().map(f=>f.name).join()),'one.jpg,two.jpg');assert.equal(await p.locator('#title').inputValue(),'فروش پژو ۲۰۷ مدل ۹۹ کم‌کارکرد');const recovery=await p.evaluate(async()=>{const r=await readVehicleRecovery();return {title:r.values.title,files:await Promise.all(r.photos.map(async f=>({name:f.name,type:f.type,size:f.size,bytes:[...new Uint8Array(await f.arrayBuffer())]}))),other:await readOtherRecovery()};});assert.equal(recovery.title,'فروش پژو ۲۰۷ مدل ۹۹ کم‌کارکرد');assert.deepEqual(recovery.files.map(f=>f.name),['one.jpg','two.jpg']);assert.ok(recovery.files.every(f=>f.type==='image/jpeg'&&f.size===4&&f.bytes.join(',')==='255,216,255,217'));assert.equal(recovery.other,null);
 await p.evaluate(()=>{document.getElementById('make').value='پژو';document.getElementById('description').value='اطلاعات تخصصی خودرو'});
 await p.locator('#pelakStepChangeCategory').click();await combo.waitFor();assert.equal(await combo.inputValue(),'فروش خودرو');await combo.click();await combo.fill('نقاشی');await dlg.locator('[data-choice="trade:decor"]').waitFor();await combo.fill('املاک');await choose('property:apartment');await dlg.getByRole('button',{name:'ادامه ثبت آگهی'}).click();await dlg.waitFor({state:'detached'}).catch(async e=>{throw Error('Intake did not continue: '+await dlg.locator('.pelak-intake-status').textContent(),{cause:e});});
 assert.deepEqual(await p.evaluate(()=>destination),{view:'owner',category:'property',intent:'offer',panel:'listing',registrationOnly:true,group:'',title:'فروش پژو ۲۰۷ مدل ۹۹ کم‌کارکرد',files:['one.jpg','two.jpg']});assert.equal(await p.evaluate(()=>pelakGalleryFiles().map(f=>f.name).join()),'one.jpg,two.jpg');
 // Until the target confirms durable transfer, nothing from the caller is discarded.
 await p.evaluate(()=>completeTransfer());assert.equal(await p.locator('#description').inputValue(),'اطلاعات تخصصی خودرو');assert.equal(await p.evaluate(()=>window.redundantCleared||0),0);
 await p.evaluate(()=>{document.getElementById('editingId').value='existing';pelakRefreshVehicleCategoryBack();});assert.equal(await p.locator('#pelakStepChangeCategory').isVisible(),false);
 assert.deepEqual(errors,[]);await p.close();console.log(engine,width,'vehicle -> prior category -> same category -> property, title & photo retained PASS');
 }}finally{await browser.close();server.close();}
