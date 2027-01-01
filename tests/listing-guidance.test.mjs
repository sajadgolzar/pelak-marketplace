import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const dictionary=JSON.parse(readFileSync('pelak-site-language-dictionary.json','utf8'));
const normalized=v=>String(v||'').replace(/[\u200c\u200d\u200e\u200f]/g,' ').replace(/\s+/g,' ').trim();
const form=html.slice(html.indexOf('id="listingForm"'),html.indexOf('</form>',html.indexOf('id="listingForm"')));
const rows=[["pelakSellerBrandOpen","سازنده خودرو را از فهرست انتخاب کنید.","Select your car’s manufacturer.","اختر الشركة المصنّعة لسيارتك.","აირჩიეთ ავტომობილის მწარმოებელი."],["pelakSellerModelSelect","مدل دقیق خودرو را مشخص کنید.","Select the exact model.","حدّد طراز السيارة بدقة.","მიუთითეთ ავტომობილის ზუსტი მოდელი."],["pelakSellerTrimSelect","نسخه و سطح تجهیزات خودرو را مشخص کنید.","Specify the trim and equipment level.","حدّد الفئة ومستوى التجهيز.","მიუთითეთ კომპლექტაცია და აღჭურვილობის დონე."],["year","سال تولید خودرو را مشخص کنید.","Specify the production year.","حدّد سنة إنتاج السيارة.","მიუთითეთ გამოშვების წელი."],["mileage","کارکرد واقعی خودرو را به کیلومتر وارد کنید.","Enter the actual mileage in kilometres.","أدخل المسافة الفعلية المقطوعة بالكيلومتر.","მიუთითეთ რეალური გარბენი კილომეტრებში."],["title","کوتاه، دقیق و متمایز بنویسید.","Write a concise, accurate and distinctive title.","اكتب عنواناً موجزاً ودقيقاً ومميزاً.","დაწერეთ მოკლე, ზუსტი და გამორჩეული სათაური."],["engineSize","حجم موتور را مطابق مشخصات خودرو وارد کنید.","Enter the engine displacement as specified.","أدخل سعة المحرك وفق المواصفات.","მიუთითეთ ძრავის მოცულობა სპეციფიკაციის მიხედვით."],["enginePower","قدرت موتور را به اسب بخار وارد کنید.","Enter engine power in horsepower.","أدخل قوة المحرك بالحصان.","მიუთითეთ ძრავის სიმძლავრე ცხენის ძალებში."],["price","قیمت متناسب با شرایط خودرو را وارد کنید.","Enter a price that reflects the car’s condition.","أدخل سعراً يناسب حالة السيارة.","მიუთითეთ ავტომობილის მდგომარეობის შესაბამისი ფასი."],["currency","واحد پول موردنظر برای فروش را انتخاب کنید.","Choose the currency for the sale.","اختر عملة البيع.","აირჩიეთ გაყიდვის ვალუტა."],["country","کشور محل فعلی خودرو را مشخص کنید.","Specify the country where the car is located.","حدّد الدولة التي توجد فيها السيارة حالياً.","მიუთითეთ ქვეყანა, სადაც ავტომობილი იმყოფება."],["city","شهر محل فعلی خودرو را وارد کنید.","Enter the city where the car is located.","أدخل المدينة التي توجد فيها السيارة حالياً.","მიუთითეთ ქალაქი, სადაც ავტომობილი იმყოფება."],["vehicleStatus","وضعیت فعلی خودرو برای تحویل را مشخص کنید.","Specify the car’s current delivery status.","حدّد حالة السيارة الحالية للتسليم.","მიუთითეთ ავტომობილის მიმდინარე მიწოდების სტატუსი."],["photos","تصاویر واضح و واقعی، اعتماد بیشتری ایجاد می‌کنند.","Clear, genuine photos build trust.","الصور الواضحة والحقيقية تعزز الثقة.","მკაფიო და რეალური ფოტოები ნდობას ზრდის."],["description","از ویژگی‌ها و شرایط واقعی خودرو بنویسید.","Describe the car’s real condition and features.","صف حالة السيارة الفعلية ومميزاتها.","აღწერეთ ავტომობილის რეალური მდგომარეობა და მახასიათებლები."]];
test('all 15 guidance texts are attached to existing fields and translated',()=>{for(const [id,fa,...translations] of rows){assert.ok(form.includes('id="guide-'+id+'">'+fa+'</small>'),id);assert.ok(form.includes('aria-describedby="guide-'+id+'"'),id);assert.equal(form.split('id="guide-'+id+'"').length,2);assert.deepEqual(dictionary.d[normalized(fa)],translations,id);}});
test('five step badges consistently use Latin digits',()=>{for(let n=1;n<=5;n++)assert.match(form,new RegExp('data-step-indicator="'+n+'"[^>]*><b>'+n+'</b>'));});
test('existing validation and privacy notices retained',()=>{assert.match(form,/required/);assert.match(form,/پس از انتشار برای همه نمایش داده می‌شود/);assert.match(form,/به‌صورت خصوصی ارسال و پس از ثبت به پیش‌نویس متصل می‌شوند/);assert.match(html,/function firstInvalid\(s\)/);});

test('optional verification belongs only to saved owner cards, not the form or save path',()=>{
 const guard="if(own&&['draft','published','needs_revision'].includes(row.listing_status)&&row.user_id===user?.id) item.append(pelakVerificationSuggestions());";
 assert.ok(html.includes(guard));
 assert.ok(!form.includes('pelakVerificationSuggestions'));
 const save=html.slice(html.indexOf('async function saveListing(e)'),html.indexOf('function pelakNormalizeSalePhone'));
 assert.ok(!save.includes('pelakVerificationSuggestions'));
 assert.ok(!save.includes('verificationService'));
 assert.match(save,/window\.pelakVehicleShowConfirmation\?\.\(/);
 assert.match(html,/pelakVehicleConfirmationMine'\)\?\.addEventListener\('click',\(\)=>\{window\.pelakVehicleExitConfirmation\(\);window\.pelakNavigate\?\.\('mine'\)/);
});
test('verification suggestions have three safe external links and a working optional dismissal',()=>{
 const source=html.slice(html.indexOf('function pelakVerificationSuggestions(){'),html.indexOf('const PELAK_PAGE_SIZE=9;'));
 assert.ok(source.startsWith('function pelakVerificationSuggestions(){'));
 const document={createElement(tag){return {tag,children:[],dataset:{},style:{},listeners:{},append(...nodes){this.children.push(...nodes)},setAttribute(key,value){this[key]=value},addEventListener(key,fn){this.listeners[key]=fn}}}};
 const panel=Function('document',source+';return pelakVerificationSuggestions();')(document);
 assert.equal(panel.dataset.verificationMode,'optional');
 const links=panel.children.filter(x=>x.tag==='a');
 assert.deepEqual(links.map(x=>x.dataset.verificationService),['identity','phone','vehicle']);
 assert.deepEqual(links.map(x=>x.href),['https://my.gov.ir/','https://my.gov.ir/','https://sakha.epolice.ir/']);
 for(const link of links){assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');assert.ok(link.children[0].children[1].textContent);}
 const dismiss=panel.children.find(x=>x.tag==='button');
 assert.equal(dismiss.type,'button');
 let stopped=false;dismiss.listeners.click({stopPropagation(){stopped=true}});
 assert.equal(stopped,true);assert.equal(panel.hidden,true);assert.equal(panel.style.display,'none');
 assert.equal(panel.children.some(x=>x.tag==='input'),false);
});

test('photo selection is first and early uploader is linked without replacing final save',()=>{const first=form.indexOf('data-pelak-step="0"');const specs=form.indexOf('data-pelak-step="1"');assert.ok(first>=0&&first<form.indexOf('id="photos"')&&form.indexOf('id="photos"')<specs);assert.match(html,/<script id="pelak-photo-first-inline">/);assert.match(html,/window\.pelakGalleryFiles\?\.\(\)/);const js=readFileSync('pelak-photo-first.js','utf8');assert.match(js,/running<2/);assert.match(js,/input\.addEventListener\('change'/);assert.match(js,/pelakTransferVehiclePhoto\(bucket\(\),e,e\.owner,options,2\)/);assert.match(html,/pelakVehicleStorageCall\(bucket,'upload',\[item\.path,item\.safe,\{contentType:'image\/jpeg',upsert:false\}/);assert.match(js,/original\.call\(this,files,id,oldPaths,sourceKeys\)/);});

test('seller contact is read-only and explicit review follows a notice',()=>{
 assert.doesNotMatch(form, /id="pelakContactPhone"/);
 assert.doesNotMatch(html, /id="pelakQuickPhone"/);
 assert.doesNotMatch(form, /pelakSellerConsent|pelakOwnerPhoneNumber|pelakOwnerPhoneCode/);
 assert.match(form, /id="pelakSubmitReview" type="submit" aria-describedby="pelakSellerPhoneNotice pelakSellerAccountContact"/);
 assert.ok(html.indexOf('id="pelakOwnerPhoneNumber"')<html.indexOf('id="listingForm"'));
 assert.match(html,/seller_phone:verified,seller_contact_consent:true/);
});
test('Iranian years use Solar Persian digits while foreign years use Latin without modifying the stored values',()=>{
 const script=html.match(/<script[^>]*>((?:(?!<\/script>)[\s\S])*window\.pelakIsDomesticMake=function(?:(?!<\/script>)[\s\S])*)<\/script>/)[1];
 const window={};const options=[{value:''},{value:'2026'}], year={options,setAttribute(){}};
 const searchYear=()=>({options:[{value:''},{value:'2027'}],setAttribute(){}});
 const makeFilter={value:'Audi',addEventListener(_,fn){this.change=fn;}};
 const ids={year,makeFilter,yearMinFilter:searchYear(),yearMaxFilter:searchYear()};
 Function('window','document',script)(window,{getElementById:id=>ids[id],querySelector:()=>null});
 assert.equal(window.pelakModelYearText(2026,'Audi'),'2026');
 assert.equal(window.pelakModelYearText(2026,'ایران‌خودرو'),'۱۴۰۵');
 assert.equal(window.pelakModelYearText(2026,'Kerman Motor'),'۱۴۰۵');
 window.pelakSyncModelYearPicker('سایپا');
 assert.equal(options[1].value,'2026');assert.equal(options[1].textContent,'۱۴۰۵');
 window.pelakSyncModelYearPicker('Audi');assert.equal(options[1].textContent,'2026');
 assert.equal(ids.yearMinFilter.options[1].textContent,'2027');
 makeFilter.value='Iran Khodro';makeFilter.change();
 assert.equal(ids.yearMaxFilter.options[1].textContent,'۱۴۰۶');
 assert.equal(ids.yearMaxFilter.options[1].value,'2027');
 makeFilter.value='Audi';makeFilter.change();
 assert.equal(ids.yearMaxFilter.options[1].textContent,'2027');
 assert.equal(window.pelakValidListingYear(2027),true);
 assert.equal(window.pelakValidListingYear(2028),false);
 assert.equal(window.pelakValidListingYear(2030),false);
 for(const id of ['year','yearMinFilter','yearMaxFilter']){
  const fragment=html.match(new RegExp('<select[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)</select>'))[1];
  const options=[...fragment.matchAll(/<option[^>]*value="(\d{4})"[^>]*>([^<]+)<\/option>/g)];
  assert.equal(Math.max(...options.map(m=>Number(m[1]))),2027);
  assert.ok(options.every(m=>m[1]===m[2]),'initial options must never be double dates');
 }
});

test('saved-photo attachment replaces just one of eight in order, and does not overwrite a stale slot',async()=>{
 const source=html.slice(html.indexOf('async function pelakAttachDraftPhoto'),html.indexOf('async function uploadFiles'));
 let paths=['a','b','c','d','e','f','g','h'];let writes=0;
 const read=async()=>({image_paths:paths.slice(),updated_at:'snapshot'});
 const db={from(){return {update(payload){writes++; const q={eq(){return q},select(){return q},maybeSingle(){paths=payload.image_paths;return {data:{image_paths:paths}}}};return q}}}};
 const attach=Function('pelakReadDraftPhotos','db','PELAK_MAX_LISTING_PHOTOS',source+';return pelakAttachDraftPhoto;')(read,db,8);
 assert.deepEqual(await attach('listing','owner','new','d'),['a','b','c','new','e','f','g','h']);
 assert.deepEqual(await attach('listing','owner','new','d'),paths);
 await assert.rejects(attach('listing','owner','other','d'));
 await assert.rejects(attach('listing','owner','other'));
 assert.equal(writes,1);
});

test('gated OTP enrolls the same owner without a new sign-in, and validates the confirmed account phone',async()=>{
 const source=html.slice(html.indexOf('function pelakOwnerPhoneEnrollment(auth'),html.indexOf('function pelakRefreshOwnerPhoneControls()'));
 let uid='owner',current={id:uid}, calls=[],expected='+989121234567';
 const auth={
  async getUser(){return {data:{user:current}};},
  async updateUser(data){calls.push(['updateUser',data]);return {};},
  async verifyOtp(data){calls.push(['verifyOtp',data]);return {};}
 };
 const enrollment=Function(source+';return pelakOwnerPhoneEnrollment;')()(auth,uid,()=>uid);
 await enrollment.send(expected);
 assert.deepEqual(calls[0],['updateUser',{phone:expected}]);
 await assert.rejects(enrollment.verify('123456'),/number-unconfirmed/);
 assert.deepEqual(calls[1],['verifyOtp',{phone:expected,token:'123456',type:'phone_change'}]);
 current={id:'owner',phone:'989121234567',phone_confirmed_at:'confirmed'};
 assert.equal((await enrollment.verify('123456')).id,'owner');
 uid='other';
 await assert.rejects(enrollment.send(expected),/account-changed/);
 assert.match(html,/const PELAK_ACCOUNT_PHONE_ENROLLMENT=false;/);
 assert.match(html,/const PHONE_AUTH_READY=true;/);
 assert.doesNotMatch(html,/qa-web-verified-contact\.pelak-ir\.pages\.dev/);
});

test('contact writes require exact shown number and a fresh verified lookup on the draft owner',async()=>{
 const source=html.slice(html.indexOf('function pelakConfirmedSellerPhone('),html.indexOf('function pelakNormalizeSalePhone('));
 const write=Function(source+';return pelakVerifiedListingContact;')();
 let calls=0,account={id:'owner',phone:'989121234567',phone_confirmed_at:'confirmed'};
 const auth={async getUser(){calls++;return {data:{user:account}};}};
 const empty=null;
 assert.deepEqual(await write(auth,'owner',null),empty);
 assert.equal(calls,0);
 assert.deepEqual(await write(auth,'owner','+989121234567'),{seller_phone:'+989121234567',seller_contact_consent:true});
 assert.deepEqual(await write(auth,'owner','+989129999999'),empty);
 assert.deepEqual(await write(auth,'other','+989121234567'),empty);
 delete account.phone_confirmed_at;
 assert.deepEqual(await write(auth,'owner','+989121234567'),empty);
 assert.deepEqual(await write({async getUser(){throw Error('offline');}},'owner','+989121234567'),empty);
});

test('only explicit review submit writes phone and invokes review; routine draft saves carry no contact data',()=>{
 const source=html.slice(html.indexOf('async function saveListing(e)'),html.indexOf('function pelakOwnerPhoneEnrollment'));
 assert.match(source,/e\.submitter\?\.id==='pelakSubmitReview'/);
 const plainPayload=source.slice(source.indexOf('const payload='),source.indexOf('if\u0028submitReview\u0029{'));
 assert.doesNotMatch(plainPayload,/seller_phone|seller_contact_consent|pelakVerifiedListingContact/);
 const submit=source.slice(source.indexOf('if\u0028submitReview\u0029{'),source.lastIndexOf('clearForm();'));
 assert.ok(submit.indexOf('await pelakVerifiedListingContact(db.auth,owner,shownPhone,PELAK_ALLOW_EMAIL_ONLY_REVIEW)')>=0);
 assert.ok(submit.indexOf('await pelakVerifiedListingContact')<submit.indexOf("db.rpc('pelak_submit_draft_for_review'"));
 assert.match(submit,/\.update\(contact\)\.eq\('id',savedId\)\.eq\('user_id',owner\)\.eq\('listing_status','draft'\)/);
});

test('temporary verified-email review asserts no phone, clears legacy contact and never publishes email',async()=>{
 const source=html.slice(html.indexOf('function pelakConfirmedSellerPhone('),html.indexOf('function pelakNormalizeSalePhone('));
 const write=Function(source+';return pelakVerifiedListingContact;')();
 let account={id:'owner',email:'private@example.test',email_confirmed_at:'confirmed'};
 const auth={async getUser(){return {data:{user:account}};}};
 const noContact={seller_phone:null,seller_contact_consent:false,seller_whatsapp:false};
 assert.deepEqual(await write(auth,'owner','',true),noContact);
 assert.equal(await write(auth,'other','',true),null);
 assert.equal(await write(auth,'owner','',false),null);
 assert.equal(await write(auth,'owner','+989121234567',true),null);
 account.phone='989121234567';account.phone_confirmed_at='confirmed';
 assert.deepEqual(await write(auth,'owner','',true),noContact);
 assert.deepEqual(await write(auth,'owner','+989121234567',true),{seller_phone:'+989121234567',seller_contact_consent:true});
 delete account.email_confirmed_at;
 assert.equal(await write(auth,'owner','',true),null);
 assert.match(html,/ایمیلت نمایش داده نمی‌شود/);
});


test('website opens on SMS, keeps email selectable, and restores pending email OTP',()=>{
 assert.match(html,/aria-pressed="true"[^>]+id="phoneTab"/);
 assert.match(html,/<div id="phoneAuth">/);
 assert.match(html,/<div id="emailAuth" class="hidden">/);
 assert.ok(html.includes("\$('emailTab').onclick=()=>setAuthTab('email')"));
 assert.ok(html.includes("setAuthTab(PHONE_AUTH_READY?'phone':'email');pelakEmailRestorePending();"));
 assert.doesNotMatch(html,/<p[^>]+id="phoneSetupNote"[^>]*>[^<]*آزمایش/);
});

test('vehicle wizard final preview and confirmation are real, separate UI states',()=>{
 const source=html.match(/<script id="pelak-v528-form-wizard-and-reset">([\s\S]*?)<\/script>/)[1];
 const snippet=source.slice(0,source.indexOf(' const shade='));
 const makeClass=()=>{const set=new Set();return{add:k=>set.add(k),remove:k=>set.delete(k),contains:k=>set.has(k),toggle(k,v){if(v===undefined)v=!set.has(k);v?set.add(k):set.delete(k);return v;}};};
 const ids={},parts=[],badges=[],events=[],notes=[];
 const el=(id,value='')=>ids[id]||=( {id,value,checked:false,hidden:false,textContent:'',classList:makeClass(),dataset:{},addEventListener(n,f){this[n]=f},focus(){this.focused=true},scrollIntoView(){},setAttribute(){},removeAttribute(){},selectedOptions:[]} );
 const form=el('listingForm');form.querySelectorAll=s=>s==='[data-pelak-step]'?parts:badges;form.querySelector=()=>({scrollIntoView(){}});
 for(let i=0;i<5;i++){const p=el('part'+i);p.dataset.pelakStep=String(i);parts.push(p);badges.push(el('badge'+i));}
 for(const [id,value] of Object.entries({make:'ایران خودرو',model:'۲۰۷',trim:'',year:'2024',title:'تست خودرو',price:'900000000',currency:'IRR',country:'ایران',city:'کرج',mileage:'1200',description:'توضیح آزمایشی',vehicleStatus:'ready'}))el(id,value);
 for(const id of ['pelakStepNext','pelakStepBack','pelakStepChangeCategory','pelakStepError','pelakVehicleConfirmation','sellerPanel','pelakVehicleConfirmationMessage','pelakVehicleConfirmationTitle','pelakVehicleConfirmationMine','pelakVehicleConfirmationNew','sellerMessage','pelakSellerBrandOpen','pelakSellerModelSelect','pelakSellerTrimSelect','pelakStepIntro','pelakTomanNote','pelakListingSummary','resetForm','photos','editingId','priceNegotiable'])el(id);
 ids.pelakStepError.parentElement={before:n=>events.push(n.id)};ids.currency.options=[];
 const win={pelakValidListingYear:()=>true,pelakModelYearText:()=>2024,PelakLocation:{legacyInvalid:()=>null},pelakNavigate:v=>events.push(v),pelakVehiclePaintReviewPhotos:()=>events.push('preview')};
 const doc={getElementById:id=>ids[id]};Function('window','document','pelakShowSellerContact','msg',snippet+'})();')(win,doc,()=>events.push('contact'),(...msg)=>notes.push(msg));
 assert.equal(parts[0].hidden,false);assert.equal(ids.pelakStepBack.hidden,true);assert.equal(ids.pelakStepChangeCategory.hidden,true);
 for(let i=0;i<4;i++)ids.pelakStepNext.click();
 assert.equal(parts[4].hidden,false);assert.equal(ids.pelakStepNext.hidden,true);assert.equal(ids.resetForm.hidden,true);
 assert.match(ids.pelakListingSummary.textContent,/تست خودرو[\s\S]*کرج[\s\S]*توضیح آزمایشی/);
 assert.ok(events.includes('preview'));assert.ok(events.includes('contact'));assert.ok(events.includes('sellerMessage'));
 win.pelakVehicleShowConfirmation('آگهی برای بررسی ارسال شد. هنوز عمومی نشده است.');
 assert.equal(ids.pelakVehicleConfirmation.hidden,false);assert.ok(ids.sellerPanel.classList.contains('pelak-vehicle-confirmed'));
 assert.match(ids.pelakVehicleConfirmationMessage.textContent,/هنوز عمومی نشده/);
 assert.equal(notes.at(-1)[2],'success');
 ids.pelakVehicleConfirmationMine.click();
 assert.equal(ids.pelakVehicleConfirmation.hidden,true);assert.equal(ids.sellerMessage.textContent,'');assert.ok(ids.sellerMessage.classList.contains('hidden'));assert.ok(!ids.sellerPanel.classList.contains('pelak-vehicle-confirmed'));assert.equal(events.at(-1),'mine');
});
