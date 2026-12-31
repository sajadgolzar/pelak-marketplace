(function(){'use strict';
const $=id=>document.getElementById(id);
const LANG={
fa:{intro:'برای گفت‌وگو با تیم پلاک وارد حساب خود شوید. این قسمت مستقل از «گزارش مشکل» است.',login:'ورود / ثبت‌نام',newTitle:'گفت‌وگوی جدید با پشتیبانی',subject:'موضوع پیام',subjectPh:'مثلاً سؤال درباره ثبت آگهی',body:'پیام شما',bodyPh:'موضوع خود را برای پشتیبانی بنویسید…',send:'ارسال به پشتیبانی',myThreads:'گفت‌وگوهای من',refresh:'به‌روزرسانی',empty:'هنوز گفت‌وگویی ثبت نکرده‌اید.',read:'پیام‌های گفتگو',reply:'ارسال پاسخ',replyPh:'پیام بعدی را بنویسید…',pick:'برای دیدن پیام‌ها یک گفتگو انتخاب کنید.',admin:'صندوق پشتیبانی مدیران',adminHint:'پیام‌های کاربران و پاسخ پشتیبانی؛ فقط مدیران مجاز به این صندوق دسترسی دارند.',open:'در انتظار پاسخ',answered:'پاسخ داده‌شده',closed:'بسته‌شده',all:'همه',close:'بستن گفتگو',reopen:'بازکردن گفتگو',sendWait:'در حال ارسال…',success:'پیام شما با موفقیت ذخیره شد.',needLogin:'برای ارسال پیام پشتیبانی ابتدا وارد حسابتان شوید.',sql:'جدول‌های پشتیبانی هنوز در Supabase آماده نیستند؛ فایل SQL همراه نسخه را اجرا کنید.',error:'خطای ارتباط با پشتیبانی: ',noAdmin:'هنوز پیامی از کاربران ثبت نشده است.',pending:'در انتظار پاسخ',working:'در حال دریافت پیام‌ها…',you:'شما',support:'پشتیبانی',date:'زمان',status:'وضعیت',owner:'کاربر',closedHint:'این گفتگو بسته شده است.'},
en:{intro:'Sign in to message the PELAK support team. This is separate from “Report a problem”.',login:'Log in / Sign up',newTitle:'New support conversation',subject:'Subject',subjectPh:'e.g. Question about a listing',body:'Your message',bodyPh:'Describe how we can help…',send:'Send to support',myThreads:'My conversations',refresh:'Refresh',empty:'No conversations yet.',read:'Conversation messages',reply:'Send reply',replyPh:'Write a follow-up message…',pick:'Select a conversation to see messages.',admin:'Support inbox — staff',adminHint:'Customer messages and staff replies, visible only to authorized staff.',open:'Awaiting reply',answered:'Answered',closed:'Closed',all:'All',close:'Close conversation',reopen:'Reopen conversation',sendWait:'Sending…',success:'Message saved successfully.',needLogin:'Please sign in to contact support.',sql:'Support tables are not installed yet. Run the included Supabase SQL first.',error:'Support error: ',noAdmin:'No customer messages yet.',pending:'Awaiting reply',working:'Loading messages…',you:'You',support:'Support',date:'Date',status:'Status',owner:'Customer',closedHint:'This conversation is closed.'},
ar:{intro:'سجّل الدخول للتواصل مع فريق دعم بلاك. هذه الخدمة مستقلة عن «الإبلاغ عن مشكلة».',login:'دخول / تسجيل',newTitle:'محادثة جديدة مع الدعم',subject:'الموضوع',subjectPh:'مثلاً سؤال عن إعلان سيارة',body:'رسالتك',bodyPh:'اكتب رسالتك إلى الدعم…',send:'إرسال إلى الدعم',myThreads:'محادثاتي',refresh:'تحديث',empty:'لا توجد محادثات بعد.',read:'رسائل المحادثة',reply:'إرسال رد',replyPh:'اكتب رسالة أخرى…',pick:'اختر محادثة لعرض الرسائل.',admin:'صندوق دعم الإدارة',adminHint:'رسائل العملاء وردود الفريق، للمشرفين المخوّلين فقط.',open:'بانتظار الرد',answered:'تم الرد',closed:'مغلقة',all:'الكل',close:'إغلاق المحادثة',reopen:'إعادة فتح المحادثة',sendWait:'جارٍ الإرسال…',success:'تم حفظ رسالتك بنجاح.',needLogin:'يرجى تسجيل الدخول لمراسلة الدعم.',sql:'جداول الدعم غير مجهزة في Supabase؛ نفّذ ملف SQL المرفق.',error:'خطأ في الدعم: ',noAdmin:'لم تصل رسائل بعد.',pending:'بانتظار الرد',working:'جارٍ تحميل الرسائل…',you:'أنت',support:'الدعم',date:'التاريخ',status:'الحالة',owner:'المستخدم',closedHint:'هذه المحادثة مغلقة.'},
ka:{intro:'PELAK-ის მხარდაჭერისთვის გაიარეთ ავტორიზაცია. ეს განყოფილება განსხვავდება პრობლემის შეტყობინებისგან.',login:'შესვლა / რეგისტრაცია',newTitle:'ახალი საუბარი მხარდაჭერასთან',subject:'თემა',subjectPh:'მაგ. შეკითხვა განცხადებაზე',body:'თქვენი შეტყობინება',bodyPh:'დაწერეთ შეტყობინება…',send:'მხარდაჭერასთან გაგზავნა',myThreads:'ჩემი საუბრები',refresh:'განახლება',empty:'საუბრები ჯერ არ არის.',read:'საუბრის შეტყობინებები',reply:'პასუხის გაგზავნა',replyPh:'დაწერეთ შემდეგი შეტყობინება…',pick:'აირჩიეთ საუბარი შეტყობინებების სანახავად.',admin:'მხარდაჭერის შემოსული',adminHint:'მომხმარებელთა წერილები და პასუხები მხოლოდ უფლებამოსილი ადმინისტრატორებისთვის.',open:'პასუხის მოლოდინში',answered:'პასუხგაცემული',closed:'დახურული',all:'ყველა',close:'საუბრის დახურვა',reopen:'საუბრის გახსნა',sendWait:'იგზავნება…',success:'შეტყობინება შენახულია.',needLogin:'მხარდაჭერასთან მისაწერად შედით ანგარიშში.',sql:'Supabase-ში მხარდაჭერის ცხრილები ჯერ არ არის შექმნილი; გაუშვით თანდართული SQL.',error:'მხარდაჭერის შეცდომა: ',noAdmin:'მომხმარებლის წერილები ჯერ არ არის.',pending:'პასუხის მოლოდინში',working:'შეტყობინებები იტვირთება…',you:'თქვენ',support:'მხარდაჭერა',date:'თარიღი',status:'სტატუსი',owner:'მომხმარებელი',closedHint:'საუბარი დახურულია.'}
};
Object.assign(LANG.fa,{hideMine:'حذف از صندوق من',showHidden:'گفتگوهای حذف‌شده',showVisible:'گفتگوهای من',restoreMine:'بازگرداندن به صندوق',hideWarn:'این گفتگو فقط از صندوق شما پنهان می‌شود و سابقه نزد پشتیبانی باقی می‌ماند. ادامه می‌دهید؟',archiveStaff:'بایگانی گفتگو',unarchiveStaff:'خروج از بایگانی',showArchived:'نمایش بایگانی',showInbox:'صندوق اصلی',deleteForever:'حذف دائمی (فقط مالک)',deleteWarn:'این کار تمام پیام‌های گفتگو را برای همه برای همیشه حذف می‌کند. برای تأیید، DELETE را وارد کنید:',actionError:'عملیات انجام نشد.',actionDone:'انجام شد.'});
Object.assign(LANG.en,{hideMine:'Remove from my inbox',showHidden:'Removed conversations',showVisible:'My conversations',restoreMine:'Restore to inbox',hideWarn:'This hides the conversation from your inbox only. Support retains the history. Continue?',archiveStaff:'Archive conversation',unarchiveStaff:'Unarchive conversation',showArchived:'View archive',showInbox:'Main inbox',deleteForever:'Delete permanently (owner only)',deleteWarn:'This permanently deletes the entire conversation for everyone. Type DELETE to confirm:',actionError:'Action failed.',actionDone:'Done.'});
Object.assign(LANG.ar,{hideMine:'إزالة من صندوقي',showHidden:'المحادثات المخفية',showVisible:'محادثاتي',restoreMine:'استعادة المحادثة',hideWarn:'ستُخفى المحادثة من صندوقك فقط، ويبقى سجلها لدى الدعم. هل تريد المتابعة؟',archiveStaff:'أرشفة المحادثة',unarchiveStaff:'إلغاء الأرشفة',showArchived:'عرض الأرشيف',showInbox:'صندوق الوارد',deleteForever:'حذف نهائي (للمالك فقط)',deleteWarn:'سيتم حذف جميع الرسائل نهائياً للجميع. اكتب DELETE للتأكيد:',actionError:'تعذّر التنفيذ.',actionDone:'تم.'});
Object.assign(LANG.ka,{hideMine:'ჩემი სიიდან წაშლა',showHidden:'დამალული საუბრები',showVisible:'ჩემი საუბრები',restoreMine:'სიაში დაბრუნება',hideWarn:'საუბარი დაიმალება მხოლოდ თქვენთვის; მხარდაჭერას ისტორია დარჩება. განვაგრძოთ?',archiveStaff:'საუბრის არქივში გადატანა',unarchiveStaff:'არქივიდან დაბრუნება',showArchived:'არქივის ნახვა',showInbox:'მთავარი სია',deleteForever:'სამუდამოდ წაშლა (მხოლოდ მფლობელი)',deleteWarn:'საუბარი და ყველა შეტყობინება წაიშლება ყველასთვის. დასადასტურებლად აკრიფეთ DELETE:',actionError:'ოპერაცია ვერ შესრულდა.',actionDone:'შესრულებულია.'});

Object.assign(LANG.fa,{conversations:'۱. انتخاب گفتگو',conversationDetail:'۲. گفتگو و پاسخ',manageThread:'تنظیمات گفتگو (بستن، بایگانی و حذف)',answerCustomer:'پاسخ به کاربر'});
Object.assign(LANG.en,{conversations:'1. Select a conversation',conversationDetail:'2. Messages and reply',manageThread:'Conversation actions (close, archive, delete)',answerCustomer:'Reply to customer'});
Object.assign(LANG.ar,{conversations:'١. اختيار المحادثة',conversationDetail:'٢. الرسائل والرد',manageThread:'إدارة المحادثة (إغلاق، أرشفة، حذف)',answerCustomer:'الرد على المستخدم'});
Object.assign(LANG.ka,{conversations:'1. საუბრის არჩევა',conversationDetail:'2. შეტყობინებები და პასუხი',manageThread:'საუბრის მართვა (დახურვა, არქივი, წაშლა)',answerCustomer:'მომხმარებლისთვის პასუხი'});
Object.assign(LANG.fa,{tracking:'شماره پیگیری',copyTracking:'کپی شماره',copied:'کپی شد',findTracking:'جست‌وجوی شماره پیگیری',clearTracking:'نمایش همه',invalidTracking:'شماره پیگیری ۸ رقمی را وارد کنید.',complaint:'ثبت درخواست یا شکایت جدید',noMatch:'درخواست در این صندوق یافت نشد؛ صندوق بایگانی یا حذف‌شده‌ها را هم بررسی کنید.'});
Object.assign(LANG.en,{tracking:'Tracking number',copyTracking:'Copy number',copied:'Copied',findTracking:'Find by tracking number',clearTracking:'Show all',invalidTracking:'Enter the 8-digit tracking number.',complaint:'New support request or complaint',noMatch:'Not found in this inbox; check archived or removed conversations.'});
Object.assign(LANG.ar,{tracking:'رقم المتابعة',copyTracking:'نسخ الرقم',copied:'تم النسخ',findTracking:'البحث برقم المتابعة',clearTracking:'عرض الكل',invalidTracking:'أدخل رقم المتابعة المكون من 8 أرقام.',complaint:'طلب دعم أو شكوى جديدة',noMatch:'لم يتم العثور على الطلب في هذا الصندوق؛ تحقق من الأرشيف.'});
Object.assign(LANG.ka,{tracking:'მიმართვის ნომერი',copyTracking:'ნომრის კოპირება',copied:'დაკოპირდა',findTracking:'ნომრით ძებნა',clearTracking:'ყველას ჩვენება',invalidTracking:'შეიყვანეთ 8-ნიშნა ნომერი.',complaint:'ახალი მოთხოვნა ან საჩივარი',noMatch:'მიმართვა ვერ მოიძებნა; შეამოწმეთ არქივი.'});
let personalTracking='',adminTracking='';
let lang='fa',isStaff=false,isOwnerAdmin=false,showUserHidden=false,showStaffArchived=false,personal=[],adminRows=[],selectedPersonal=null,selectedAdmin=null,personalMessages=[],adminMessages=[];
const client=()=>typeof db==='undefined'?null:db;
const account=()=>typeof user==='undefined'?null:user;
const accountId=()=>account()?.id??null;
const staffRoles=new Set(['super_admin','owner','admin','moderator','editor']);
let sessionActor=undefined,sessionEpoch=0,staffEpoch=0,staffRole=null,personalRead=0,personalDetailRead=0,adminRead=0,adminDetailRead=0;
const personalCurrent=(actor,epoch)=>!!actor&&accountId()===actor&&sessionActor===actor&&sessionEpoch===epoch;
const staffCurrent=(actor,epoch,scope)=>personalCurrent(actor,epoch)&&isStaff&&staffEpoch===scope;
function clearStaff(){++staffEpoch;++adminRead;++adminDetailRead;isStaff=false;isOwnerAdmin=false;staffRole=null;adminTracking='';selectedAdmin=null;adminRows=[];adminMessages=[];const input=$('s47AdminTracking');if(input)input.value='';renderAdmin();}
function bindSession(actor){
 if(sessionActor===actor)return;sessionActor=actor;++sessionEpoch;++personalRead;++personalDetailRead;
 personalTracking='';selectedPersonal=null;personal=[];personalMessages=[];
 const input=$('s47PersonalTracking');if(input)input.value='';$('s47NewForm')?.reset();msg('s47SendNote','');
 const submit=$('s47NewForm')?.querySelector('[type=submit]');if(submit)submit.disabled=false;
 clearStaff();renderPersonal();
}
function applyStaffRole(role){
 const actor=accountId();bindSession(actor);const next=actor&&staffRoles.has(role)?role:null;
 if(staffRole!==next){clearStaff();staffRole=next;isStaff=!!next;isOwnerAdmin=next==='super_admin';}
 renderAdmin();if(isStaff)void refreshAdmin();
}
const tr=k=>(LANG[lang]||LANG.fa)[k]||LANG.fa[k]||k;
const n=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=String(txt);return e;};
const btn=(label,fn,variant='outline')=>{const e=n('button','btn '+variant,label);e.type='button';e.addEventListener('click',fn);return e;};
const fmt=x=>{try{return new Date(x).toLocaleString(lang==='fa'?'fa-IR':lang==='ar'?'ar':lang==='ka'?'ka-GE':'en-GB')}catch{return x||''}};
// PELAK 5.49.4: email is fetched by restricted server RPC for support staff only.
const adminOwnerLabel=t=>t?.user_email||((t?.user_id||'').slice(0,8)+'…');
const stateText=s=>tr(s||'open');
const trackingCode=value=>String(value??'');
function trackingId(value){const id=String(value||'').trim().replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));return /^[1-9][0-9]{7}$/.test(id)?id:null;}
function trackingDetails(thread){const box=n('div','s47-stack');box.style.cssText='padding:10px;border:1px solid #dce5ef;border-radius:10px;background:#f8fafc';
 const code=n('code','',trackingCode(thread.tracking_number));code.dir='ltr';code.style.cssText='overflow-wrap:anywhere;user-select:all;display:block;font-size:12px';
 const label=n('strong','',tr('tracking'));const actor=accountId(),epoch=sessionEpoch;const copy=btn(tr('copyTracking'),async()=>{if(!box.isConnected||!personalCurrent(actor,epoch))return;try{await navigator.clipboard.writeText(code.textContent);copy.textContent=tr('copied');}catch{const selection=window.getSelection();if(selection){const range=document.createRange();range.selectNodeContents(code);selection.removeAllRanges();selection.addRange(range);}}});
 box.append(label,code,copy);return box;}
function trackingSearch(staff){const form=n('form','s47-stack');const label=n('label','',tr('findTracking'));const input=n('input');input.type='search';input.dir='ltr';input.autocomplete='off';input.id=staff?'s47AdminTracking':'s47PersonalTracking';input.placeholder='10000000';input.inputMode='numeric';input.maxLength=8;label.htmlFor=input.id;input.value=(staff?adminTracking:personalTracking)?trackingCode(staff?adminTracking:personalTracking):'';
 const actions=n('div','s47-row');const go=n('button','btn outline',tr('findTracking'));go.type='submit';const clear=btn(tr('clearTracking'),()=>{input.value='';if(staff){adminTracking='';selectedAdmin=null;adminMessages=[];refreshAdmin();}else{personalTracking='';selectedPersonal=null;personalMessages=[];refreshPersonal();}});actions.append(go,clear);form.append(label,input,actions);
 form.onsubmit=e=>{e.preventDefault();const id=trackingId(input.value);if(!id){input.setCustomValidity(tr('invalidTracking'));input.reportValidity();return;}input.setCustomValidity('');if(staff){adminTracking=id;selectedAdmin=null;adminMessages=[];refreshAdmin();}else{personalTracking=id;selectedPersonal=null;personalMessages=[];refreshPersonal();}};input.addEventListener('input',()=>input.setCustomValidity(''));return form;}
const msg=(id,text,error=false)=>{const e=$(id);if(!e)return;e.textContent=text||'';e.classList.toggle('s47-error',error);};
const isMissing=e=>/42P01|PGRST205|relation .* does not exist|Could not find the table/i.test((e?.code||'')+' '+(e?.message||''));
const explain=e=>isMissing(e)?tr('sql'):tr('error')+(e?.message||String(e));
function build(){
 const section=$('pelakSupport');if(!section)return;
 const existing=section.querySelector('.pelak-support-info');if(!existing)return;
 existing.classList.add('pelak-support-v547');existing.id='pelakSupportApp';existing.replaceChildren();
 const intro=n('p','s47-muted',tr('intro'));existing.append(intro);
 const guest=n('div','s47-panel');guest.id='s47Guest';guest.append(n('p','',tr('needLogin')),btn(tr('login'),()=>window.pelakNavigate?.('auth'),'primary'));
 const workspace=n('div','s47-stack');workspace.id='s47Workspace';
 const create=n('div','s47-panel');create.append(n('h3','',tr('complaint')));
 const form=n('form','s47-stack');form.id='s47NewForm';
 const fieldSubject=n('div');fieldSubject.append(n('label','',tr('subject')));const subject=n('input');subject.id='s47Subject';subject.maxLength=120;subject.minLength=3;subject.required=true;subject.placeholder=tr('subjectPh');fieldSubject.append(subject);
 const fieldBody=n('div');fieldBody.append(n('label','',tr('body')));const body=n('textarea');body.id='s47Body';body.maxLength=3000;body.required=true;body.placeholder=tr('bodyPh');fieldBody.append(body);
 const submit=n('button','btn primary',tr('send'));submit.type='submit';const sendNote=n('p','s47-notice');sendNote.id='s47SendNote';form.append(fieldSubject,fieldBody,screenshotField('s47NewScreenshot'),submit,sendNote);form.addEventListener('submit',sendNew);create.append(form);
 const history=n('div','s47-panel');const header=n('div','s47-row');header.append(n('h3','',tr('myThreads')),btn(tr('refresh'),refreshPersonal),btn(showUserHidden?tr('showVisible'):tr('showHidden'),ev=>{showUserHidden=!showUserHidden;ev.currentTarget.textContent=showUserHidden?tr('showVisible'):tr('showHidden');selectedPersonal=null;personalMessages=[];refreshPersonal();}));history.append(header,trackingSearch(false));
 const two=n('div','s47-two');const list=n('div','s47-list');list.id='s47MyList';const details=n('div','s47-stack');details.id='s47MyDetails';two.append(list,details);history.append(two);workspace.append(create,history);
 existing.append(guest,workspace);$('s47Guest').hidden=!!account();$('s47Workspace').hidden=!account();
 const adminPanel=$('adminPanel');if(adminPanel&&!$('s47AdminBox')){
  const panel=n('section','pelak-support-v547');panel.id='s47AdminBox';panel.hidden=true;
  panel.style.marginTop='22px';panel.style.borderTop='1px solid #dce5ef';panel.style.paddingTop='18px';
  const top=n('div','s47-row');const h=n('h3','',tr('admin'));h.id='s47AdminHeading';const badge=n('span','s47-badge');badge.id='s47AdminCounter';top.append(h,badge,btn(tr('refresh'),refreshAdmin),btn(showStaffArchived?tr('showInbox'):tr('showArchived'),ev=>{showStaffArchived=!showStaffArchived;ev.currentTarget.textContent=showStaffArchived?tr('showInbox'):tr('showArchived');selectedAdmin=null;adminMessages=[];refreshAdmin();}));
  const intro=n('p','s47-muted',tr('adminHint'));
  const panes=n('div','s47-two');const inbox=n('div','s47-list');inbox.id='s47AdminList';const reply=n('div','s47-stack');reply.id='s47AdminDetails';
  const inboxColumn=n('div','s47-admin-column');inboxColumn.append(n('h4','s47-section-title',tr('conversations')),inbox);
  const replyColumn=n('div','s47-admin-column');replyColumn.append(n('h4','s47-section-title',tr('conversationDetail')),reply);
  panes.append(inboxColumn,replyColumn);
  panel.append(top,intro,trackingSearch(true),panes);
  const anchor=$('adminOwnerTools');if(anchor?.parentNode)anchor.parentNode.insertBefore(panel,anchor);else adminPanel.querySelector('.panel')?.append(panel);
 }
 renderPersonal();renderAdmin();
}
function screenshotLabel(){return ({fa:'بارگذاری اسکرین‌شات',en:'Attach screenshot',ar:'إرفاق لقطة شاشة',ka:'ეკრანის სურათის მიმაგრება'})[lang]||'Attach screenshot';}
function screenshotField(id){
 const box=n('div','s47-stack'), label=n('label','',screenshotLabel()), input=n('input');
 input.type='file';input.accept='image/jpeg,image/png';input.id=id;label.htmlFor=id;
 box.append(label,input,n('small','s47-muted',({fa:'اختیاری؛ JPG یا PNG تا ۵ مگابایت. اطلاعات حساس را بپوشانید.',en:'Optional; JPG or PNG up to 5 MB. Hide sensitive information.',ar:'اختياري؛ JPG أو PNG حتى 5 MB. أخفِ البيانات الحساسة.',ka:'არასავალდებულო; JPG ან PNG, მაქსიმუმ 5 MB. დაფარეთ პირადი მონაცემები.'})[lang]));return box;
}
function validateScreenshot(file){
 if(file&&(!['image/jpeg','image/png'].includes(file.type)||file.size<1||file.size>5242880))throw Error(screenshotLabel()+' — JPG/PNG, 5 MB max');
}
async function uploadScreenshot(file,threadId,messageId,owner){
 if(!file)return [];
 validateScreenshot(file);
 const path=owner+'/'+threadId+'/'+messageId+(file.type==='image/png'?'.png':'.jpg');
 const {error}=await client().storage.from('support-images').upload(path,file,{contentType:file.type,upsert:false});
 if(error)throw error;
 return [path];
}
function bubbleList(el,arr,ownerId,staffView=false){
 const actor=accountId(),epoch=sessionEpoch,scope=staffEpoch;
 const viewCurrent=()=>staffView?staffCurrent(actor,epoch,scope):personalCurrent(actor,epoch);
 const wrap=n('div','s47-thread');if(!arr.length)wrap.append(n('p','s47-muted',tr('empty')));
 for(const row of arr){
  const fromCustomer=row.sender_id===ownerId;
  const mine=staffView?!fromCustomer:fromCustomer;
  const bubble=n('div','s47-bubble'+(mine?' mine':'')+(fromCustomer?' s47-from-customer':' s47-from-staff'));
  const sender=staffView?(fromCustomer?tr('owner'):tr('support')):(fromCustomer?tr('you'):tr('support'));
  bubble.append(n('strong','',sender),n('div','',row.body),n('small','s47-muted',fmt(row.created_at)));
  for(const path of (Array.isArray(row.attachment_paths)?row.attachment_paths:[])){
   if(typeof path!=='string'||path.split('/')[1]!==row.thread_id)continue;
   const open=btn(({fa:'مشاهده تصویر پیوست',en:'View attachment',ar:'عرض المرفق',ka:'დანართის ნახვა'})[lang]||'View attachment',async()=>{
    if(!viewCurrent()||!bubble.isConnected||open.disabled)return;open.disabled=true;
    try{const {data,error}=await client().storage.from('support-images').createSignedUrl(path,300);if(!viewCurrent()||!bubble.isConnected)return;if(error||!data?.signedUrl)throw error||Error('Attachment unavailable');
     const image=n('img');image.alt=screenshotLabel();image.src=data.signedUrl;image.style.cssText='max-width:100%;max-height:420px;object-fit:contain;display:block;margin:8px 0';image.referrerPolicy='no-referrer';bubble.append(image);open.remove();
    }catch(e){if(viewCurrent()&&bubble.isConnected)bubble.append(n('small','s47-error',explain(e)));}finally{if(viewCurrent()&&bubble.isConnected)open.disabled=false;}
   });bubble.append(open);
  }wrap.append(bubble);
 }
 el.append(wrap);
}
function renderPersonal(){const list=$('s47MyList'),d=$('s47MyDetails');if(!list||!d)return;list.replaceChildren();d.replaceChildren();
 const actor=accountId(),epoch=sessionEpoch;if(!personalCurrent(actor,epoch))return;
 if(!personal.length)list.append(n('p','s47-muted',tr(personalTracking?'noMatch':'empty')));
 personal.forEach(t=>{const e=n('button','s47-item');e.type='button';e.setAttribute('aria-current',String(selectedPersonal===t.id));e.append(n('strong','',t.subject),n('div','s47-muted',stateText(t.status)+' · '+fmt(t.last_message_at)));e.onclick=()=>{if(personalCurrent(actor,epoch)&&list.contains(e))void selectPersonal(t.id);};list.append(e);});
 const active=personal.find(x=>x.id===selectedPersonal);if(!active){d.append(n('p','s47-muted',tr('pick')));return;}
 const head=n('strong','',active.subject+' · '+stateText(active.status));d.append(head,trackingDetails(active));bubbleList(d,personalMessages,active.user_id);
 const live=()=>personalCurrent(actor,epoch)&&selectedPersonal===active.id&&d.contains(head);
 const actions=n('div','s47-row');const hide=btn(showUserHidden?tr('restoreMine'):tr('hideMine'),async()=>{
  if(!live()||hide.disabled||!showUserHidden&&!window.confirm(tr('hideWarn')))return;
  hide.disabled=true;
  try{const {data,error}=await client().rpc('pelak_support_hide_my_thread',{p_thread_id:active.id,p_hide:!showUserHidden});if(!live())return;if(error)throw error;if(data!==true)throw Error(tr('actionError'));selectedPersonal=null;personalMessages=[];await refreshPersonal();}
  catch(e){if(live())d.append(n('p','s47-error',explain(e)));}finally{if(live())hide.disabled=false;}
 });actions.append(hide);d.append(actions);
 if(showUserHidden)return;
 if(active.status==='closed'){d.append(n('p','s47-muted',tr('closedHint')));return;}
 const form=n('form','s47-stack');const ta=n('textarea');ta.maxLength=3000;ta.required=true;ta.placeholder=tr('replyPh');const send=n('button','btn primary',tr('reply'));send.type='submit';const notice=n('p','s47-notice');form.append(ta,screenshotField('s47ReplyScreenshot'),send,notice);
 form.onsubmit=async ev=>{ev.preventDefault();const body=ta.value.trim();if(!body||!live()||!client()||send.disabled)return;send.disabled=true;
  try{const file=$('s47ReplyScreenshot')?.files?.[0];validateScreenshot(file);const id=crypto.randomUUID();const attachment_paths=await uploadScreenshot(file,active.id,id,actor);if(!live())return;const {error}=await client().from('pelak_support_messages').insert({id,thread_id:active.id,sender_id:actor,body,attachment_paths});if(!live())return;if(error)throw error;ta.value='';await refreshPersonal(true);}
  catch(e){if(live()){notice.textContent=explain(e);notice.classList.add('s47-error');}}finally{if(live())send.disabled=false;}};
 d.append(form);
}
async function sendNew(ev){ev.preventDefault();const c=client(),u=account(),actor=u?.id,epoch=sessionEpoch,current=()=>personalCurrent(actor,epoch);if(!c||!u||!current()){msg('s47SendNote',tr('needLogin'),true);return;}
 const form=ev.currentTarget;const subject=$('s47Subject').value.trim(),body=$('s47Body').value.trim();if(subject.length<3||!body)return;
 const send=form.querySelector('[type=submit]');if(send.disabled)return;send.disabled=true;msg('s47SendNote',tr('sendWait'));
 try{
  const file=$('s47NewScreenshot')?.files?.[0];validateScreenshot(file);
  const {data,error}=await c.from('pelak_support_threads').insert({user_id:actor,subject}).select('id,tracking_number').single();if(!current())return;if(error)throw error;
  const id=crypto.randomUUID();const attachment_paths=await uploadScreenshot(file,data.id,id,actor);if(!current())return;
  const {error:merr}=await c.from('pelak_support_messages').insert({id,thread_id:data.id,sender_id:actor,body,attachment_paths});if(!current())return;if(merr)throw merr;
  selectedPersonal=data.id;personalTracking='';const trackingInput=$('s47PersonalTracking');if(trackingInput)trackingInput.value='';form.reset();msg('s47SendNote',tr('success')+' '+tr('tracking')+': '+trackingCode(data.tracking_number));await refreshPersonal();
 }catch(e){if(current())msg('s47SendNote',explain(e),true);}finally{if(current())send.disabled=false;}
}
async function selectPersonal(id){
 const actor=accountId(),epoch=sessionEpoch;if(!client()||!personalCurrent(actor,epoch)||!personal.some(x=>x.id===id))return;
 const request=++personalDetailRead;if(selectedPersonal!==id)personalMessages=[];selectedPersonal=id;const current=()=>personalCurrent(actor,epoch)&&request===personalDetailRead&&selectedPersonal===id;
 const {data,error}=await client().from('pelak_support_messages').select('id,thread_id,sender_id,body,created_at,attachment_paths').eq('thread_id',id).order('created_at',{ascending:true}).limit(300);if(!current())return;
 if(error){msg('s47SendNote',explain(error),true);return;}personalMessages=data||[];renderPersonal();
}
async function refreshPersonal(keep=false){const actor=accountId(),epoch=sessionEpoch;if(!client()||!personalCurrent(actor,epoch))return;
 const request=++personalRead,current=()=>personalCurrent(actor,epoch)&&request===personalRead;
 let query=client().from('pelak_support_threads').select('id,tracking_number,user_id,subject,status,created_at,last_message_at,hidden_for_user').eq('user_id',actor).eq('hidden_for_user',showUserHidden);
 if(personalTracking)query=query.eq('tracking_number',personalTracking);
 const {data,error}=await query.order('last_message_at',{ascending:false}).limit(100);if(!current())return;
 if(error){msg('s47SendNote',explain(error),true);return;}personal=(data||[]).filter(row=>row.user_id===actor);
 if(!selectedPersonal||!personal.some(x=>x.id===selectedPersonal))selectedPersonal=personal[0]?.id||null;
 if(selectedPersonal){await selectPersonal(selectedPersonal);}else{personalMessages=[];renderPersonal();}
}
function renderAdmin(){
 const panel=$('s47AdminBox'),list=$('s47AdminList'),details=$('s47AdminDetails');
 if(!panel||!list||!details)return;
 const actor=accountId(),epoch=sessionEpoch,scope=staffEpoch,allowed=()=>staffCurrent(actor,epoch,scope);
 panel.hidden=!allowed();list.replaceChildren();details.replaceChildren();
 if(!allowed()){$('s47AdminCounter').textContent='';return;}
 $('s47AdminCounter').textContent=tr('pending')+': '+adminRows.filter(x=>x.status==='open'&&!x.archived_for_staff).length;
 if(!adminRows.length){
  list.append(n('p','s47-muted',tr(adminTracking?'noMatch':'noAdmin')));
  details.append(n('p','s47-muted',tr('pick')));
  return;
 }
 for(const t of adminRows){
  const item=n('button','s47-item s47-admin-item');item.type='button';
  item.setAttribute('aria-current',String(t.id===selectedAdmin));
  const head=n('div','s47-item-head');
  const state=n('span','s47-state',stateText(t.status));state.dataset.status=t.status||'open';
  head.append(n('strong','s47-subject',t.subject),state);
  item.append(head,n('div','s47-person',tr('owner')+': '+adminOwnerLabel(t)),n('small','s47-muted',fmt(t.last_message_at)));
  item.onclick=async()=>{
   if(!allowed()||!list.contains(item))return;await selectAdmin(t.id);
   if(allowed()&&window.matchMedia('(max-width:700px)').matches)$('s47AdminDetails')?.scrollIntoView({behavior:'smooth',block:'start'});
  };
  list.append(item);
 }
 const active=adminRows.find(x=>x.id===selectedAdmin);
 if(!active){details.append(n('p','s47-muted',tr('pick')));return;}
 const current=n('div','s47-current-head');
 const badge=n('span','s47-state',stateText(active.status));badge.dataset.status=active.status||'open';
 current.append(n('strong','',active.subject),n('div','s47-person',tr('owner')+': '+adminOwnerLabel(active)),badge);
 details.append(current,trackingDetails(active));
 const live=()=>allowed()&&selectedAdmin===active.id&&details.contains(current);
 bubbleList(details,adminMessages,active.user_id,true);
 if(active.status==='closed')details.append(n('p','s47-muted',tr('closedHint')));
 else{
  const form=n('form','s47-stack s47-answer');
  const label=n('label','',tr('answerCustomer'));
  const ta=n('textarea');ta.required=true;ta.maxLength=3000;ta.placeholder=tr('replyPh');
  const send=n('button','btn primary',tr('reply'));send.type='submit';
  const notice=n('p','s47-notice');form.append(label,ta,send,notice);
  form.onsubmit=async e=>{
   e.preventDefault();const val=ta.value.trim();if(!val||!live()||send.disabled)return;send.disabled=true;
   try{const {error}=await client().from('pelak_support_messages').insert({thread_id:active.id,sender_id:actor,body:val});if(!live())return;if(error)throw error;ta.value='';await refreshAdmin();}
   catch(er){if(live()){notice.textContent=explain(er);notice.classList.add('s47-error');}}
   finally{if(live())send.disabled=false;}
  };
  details.append(form);
 }
 const manage=n('details','s47-manage');
 const summary=n('summary','',tr('manageThread'));manage.append(summary);
 const controls=n('div','s47-row s47-action-row');
 const toggle=btn(active.status==='closed'?tr('reopen'):tr('close'),async()=>{
  if(!live()||toggle.disabled)return;const next=active.status==='closed'?'open':'closed';toggle.disabled=true;
  try{const {error}=await client().from('pelak_support_threads').update({status:next}).eq('id',active.id);if(!live())return;if(error)throw error;await refreshAdmin();}
  catch(e){if(live())details.append(n('p','s47-error',explain(e)));}finally{if(live())toggle.disabled=false;}
 });controls.append(toggle);
 const arch=btn(active.archived_for_staff?tr('unarchiveStaff'):tr('archiveStaff'),async()=>{
  if(!live()||arch.disabled)return;arch.disabled=true;
  try{const {data,error}=await client().rpc('pelak_support_archive_thread',{p_thread_id:active.id,p_archive:!active.archived_for_staff});if(!live())return;if(error)throw error;if(data!==true)throw Error(tr('actionError'));selectedAdmin=null;adminMessages=[];await refreshAdmin();}
  catch(e){if(live())details.append(n('p','s47-error',explain(e)));}finally{if(live())arch.disabled=false;}
 });controls.append(arch);
 if(isOwnerAdmin){
  const permanently=btn(tr('deleteForever'),async()=>{
   if(!live()||!isOwnerAdmin||permanently.disabled||window.prompt(tr('deleteWarn'))!=='DELETE'||!live()||!isOwnerAdmin)return;
   permanently.disabled=true;
   try{const {data,error}=await client().rpc('pelak_support_delete_thread_forever',{p_thread_id:active.id});if(!live())return;if(error)throw error;if(data!==true)throw Error(tr('actionError'));selectedAdmin=null;adminMessages=[];await refreshAdmin();}
   catch(e){if(live())details.append(n('p','s47-error',explain(e)));}finally{if(live())permanently.disabled=false;}
  });
  permanently.classList.add('s47-danger');controls.append(permanently);
 }
 manage.append(controls);details.append(manage);
}
async function selectAdmin(id){
 const actor=accountId(),epoch=sessionEpoch,scope=staffEpoch;if(!client()||!staffCurrent(actor,epoch,scope)||!adminRows.some(x=>x.id===id))return;
 const request=++adminDetailRead;if(selectedAdmin!==id)adminMessages=[];selectedAdmin=id;const current=()=>staffCurrent(actor,epoch,scope)&&request===adminDetailRead&&selectedAdmin===id;
 const {data,error}=await client().from('pelak_support_messages').select('id,thread_id,sender_id,body,created_at,attachment_paths').eq('thread_id',id).order('created_at',{ascending:true}).limit(300);
 if(!current())return;if(error){$('s47AdminDetails').textContent=explain(error);return;}adminMessages=data||[];renderAdmin();
}
async function refreshAdmin(){
 const actor=accountId(),epoch=sessionEpoch,scope=staffEpoch;if(!client()||!staffCurrent(actor,epoch,scope))return;
 const request=++adminRead,current=()=>staffCurrent(actor,epoch,scope)&&request===adminRead;
 let query=client().from('pelak_support_threads').select('id,tracking_number,user_id,subject,status,created_at,last_message_at,archived_for_staff').eq('archived_for_staff',showStaffArchived);
 if(adminTracking)query=query.eq('tracking_number',adminTracking);
 const {data,error}=await query.order('last_message_at',{ascending:false}).limit(100);if(!current())return;
 if(error){$('s47AdminList').textContent=explain(error);return;}
 // Only a restricted SECURITY DEFINER RPC reads email addresses from auth.users.
 // If the RPC is not deployed or fails, keep the inbox working with short IDs.
 const rows=data||[];
 if(rows.length){
  const {data:contacts,error:contactsError}=await client().rpc('pelak_support_admin_thread_emails',{p_thread_ids:rows.map(t=>t.id)});if(!current())return;
  if(!contactsError){
   const byThread=new Map((contacts||[]).map(c=>[c.thread_id,c.user_email]));
   rows.forEach(t=>{t.user_email=byThread.get(t.id)||null;});
  }
 }
 adminRows=rows;
 if(!selectedAdmin||!adminRows.some(x=>x.id===selectedAdmin))selectedAdmin=adminRows[0]?.id||null;
 if(selectedAdmin)await selectAdmin(selectedAdmin);else{adminMessages=[];renderAdmin();}
}
function syncAuth(){const guest=$('s47Guest'),workspace=$('s47Workspace');if(!guest||!workspace)return;
 const actor=accountId();if(sessionActor===undefined)bindSession(actor);
 if(sessionActor!==actor){guest.hidden=false;workspace.hidden=true;renderAdmin();renderPersonal();return;}
 guest.hidden=!!actor;workspace.hidden=!actor;
 if(actor){void refreshPersonal();if(isStaff)void refreshAdmin();}else{renderAdmin();renderPersonal();}
}
function setLanguage(code){lang=LANG[code]?code:'fa';if(sessionActor!==accountId())bindSession(accountId());
 const drafts={subject:$('s47Subject')?.value||'',body:$('s47Body')?.value||''};const existing=$('pelakSupportApp');if(!existing)return;
 const heading=$('pelakSupport')?.querySelector('h2');if(heading)heading.textContent=({fa:'ارتباط با پشتیبانی پلاک',en:'Contact PELAK support',ar:'التواصل مع دعم بلاك',ka:'PELAK-ის მხარდაჭერა'})[lang];
 const oldAdmin=$('s47AdminBox');if(oldAdmin)oldAdmin.remove();build();$('s47Subject').value=drafts.subject;$('s47Body').value=drafts.body;
}
function start(){
 if(!$('pelakSupport'))return;
 try{lang=window.pelakSiteLanguage?.()||localStorage.getItem('pelak-site-language')||'fa';}catch{lang='fa';}
 build();
 window.addEventListener('pelak:language-changed',e=>setLanguage(e.detail?.lang));
 window.addEventListener('pelak:admin-role',e=>applyStaffRole(e.detail?.role));
 document.addEventListener('click',e=>{const path=e.target.closest?.('#pelakMenuItems button');if(path)setTimeout(()=>{if(!$('pelakSupport').classList.contains('hidden'))refreshPersonal();},80);});
 const poll=setInterval(()=>{if(client()?.auth){clearInterval(poll);client().auth.onAuthStateChange((event,session)=>{if(['SIGNED_IN','SIGNED_OUT','INITIAL_SESSION','TOKEN_REFRESHED','USER_UPDATED','PASSWORD_RECOVERY'].includes(event))bindSession(session?.user?.id??null);setTimeout(syncAuth,60);});syncAuth();const c=client(),epoch=sessionEpoch,scope=staffEpoch;void c.auth.getSession().then(async({data,error})=>{const uid=data?.session?.user?.id;if(error||!uid||!personalCurrent(uid,epoch)||staffEpoch!==scope)return;const reply=await c.rpc('pelak_my_admin_role');if(reply.error||!personalCurrent(uid,epoch)||staffEpoch!==scope)return;applyStaffRole(reply.data);}).catch(()=>{});}},500);
 setTimeout(()=>clearInterval(poll),25000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
