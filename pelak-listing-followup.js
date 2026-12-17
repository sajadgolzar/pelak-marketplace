/* Private listing-start follow-up; no form contents are read or sent. */
(function(root){
'use strict';
function makeTracker({account,call,now=()=>Date.now()}){
 let current=null;
 const valid=entry=>current===entry&&account()===entry.owner;
 function leave(){current=null;}
 function accountChanged(){if(current&&!valid(current))leave();}
 function enter(view,editing){
  if(view!=='sell'||editing||!account()){leave();return;}
  if(current&&valid(current))return;
  const entry={owner:account(),token:null,lastSent:now(),ready:null,saved:false};
  current=entry;
  entry.ready=Promise.resolve().then(()=>valid(entry)?call('pelak_listing_help_open'):null)
   .then(token=>typeof token==='string'&&valid(entry)?(entry.token=token):null).catch(()=>null);
 }
 async function activity(editing){
  const entry=current;
  if(!entry||!valid(entry)||editing||entry.saved||now()-entry.lastSent<60000)return;
  entry.lastSent=now();
  const token=await entry.ready;
  if(token&&valid(entry)&&!entry.saved)try{await call('pelak_listing_help_touch',{p_attempt:token});}catch{}
 }
 async function saved(draftId){
  const entry=current;
  if(!entry||!valid(entry)||!draftId||entry.saved)return;
  entry.saved=true;
  const token=await entry.ready;
  if(token&&valid(entry))try{await call('pelak_listing_help_touch',{p_attempt:token,p_saved_draft:draftId});}catch{}
 }
 return {enter,activity,saved,leave,accountChanged};
}
const dbClient=()=>typeof db!=='undefined'?db:null;
const account=()=>typeof user!=='undefined'&&user?.id||null;
const call=async(name,args)=>{
 const client=dbClient();if(!client)throw Error('offline');
 const {data,error}=await client.rpc(name,args);
 if(error)throw error;
 return data;
};
const tracker=makeTracker({account,call});
const $=id=>document.getElementById(id);
const editing=()=>!!$('editingId')?.value;
let observedView='', bound=false, role=null, roleOwner=null, generation=0, selected=null, boundClient=null, mounted=null, sectionOpen=false;
function onView(view){
 observedView=view;
 tracker.enter(view,editing());
 if(view==='sell'&&!editing())root.pelakSaleFunnel?.stage(0);
}
function bind(){
 if(bound)return;
 const form=$('listingForm');if(!form)return;bound=true;
 for(const event of ['input','change'])form.addEventListener(event,()=>{if(observedView==='sell'&&document.visibilityState==='visible')void tracker.activity(editing());});
 $('resetForm')?.addEventListener('click',()=>setTimeout(()=>{if(observedView==='sell'&&!editing()){tracker.leave();tracker.enter('sell',false);}},0));
 window.addEventListener('pelak:admin-role',e=>setRole(e.detail?.role));
 bindClient();
}
function bindClient(){
 const client=dbClient();
 if(client?.auth&&client!==boundClient){
  boundClient=client;client.auth.onAuthStateChange(()=>setTimeout(onAccountChanged,0));
 }
}
async function mountPane(pane){
 if(!pane)return;
 if(mounted?.parentElement===pane)return;
 const body=element('div');body.hidden=true;pane.append(body);mounted=body;
 const owner=account();
 if(!owner)return;
 try{const actual=await call('pelak_my_admin_role');if(mounted===body&&owner===account())setRole(actual);}catch{}
}
function setRole(next){
 const mount=mounted;
 if(!mount)return;
 role=next==='super_admin'&&account()?next:null; roleOwner=role?account():null;
 generation++;selected=null;mount.replaceChildren();mount.hidden=!role;
 if(role)renderHome(mount);
}
function onAccountChanged(){
 tracker.accountChanged();
 if(roleOwner&&roleOwner!==account())setRole(null);
 if(observedView==='sell'&&account()&&!editing()){tracker.enter('sell',false);root.pelakSaleFunnel?.stage(0);}
}
const active=seq=>seq===generation&&role==='super_admin'&&roleOwner&&account()===roleOwner;
function element(tag,value,cls){
 const node=document.createElement(tag);if(value)node.textContent=value;if(cls)node.className=cls;return node;
}
function button(label,fn){
 const b=element('button',label,'btn outline mini');b.type='button';b.addEventListener('click',fn);return b;
}
function renderHome(mount){
 const status=element('p',null,'hint');status.setAttribute('role','status');
 const list=element('div');
 const refresh=button('بررسی موارد ناتمام',()=>void refreshQueue(list,status));
 mount.replaceChildren(element('p','فقط حساب‌هایی که بیش از یک ساعت فعال نبوده‌اند؛ تماس به‌صورت دستی و فقط برای پیشنهاد راهنمایی است.','hint'),
  refresh,status,list);
 if(sectionOpen)void refreshQueue(list,status);
}
async function refreshQueue(list,status){
 const seq=++generation;selected=null;list.replaceChildren();status.textContent='در حال بررسی…';
 try{
  let rows;
  try{rows=await call('pelak_listing_help_queue_v2');}
  catch(err){
   if(!active(seq)||err?.code!=='PGRST202')throw err;
   rows=await call('pelak_listing_help_queue');
  }
  if(!active(seq))return;
  status.textContent=rows?.length?'':'مورد ناتمامی برای پیگیری نیست.';
  for(const item of rows||[]){
   const row=element('div');
   row.style.cssText='padding:10px 12px;border:1px solid #e0e7ef;border-radius:10px;background:#f8fafc;margin-block:8px;overflow-wrap:anywhere';
   const label=item.has_draft?'پیش‌نویس ذخیره‌شده':'شروع ثبت، بدون ذخیره';
   const date=new Date(item.last_active_at);
   const detail=element('p',label+' · آخرین فعالیت: '+(Number.isNaN(date.valueOf())?'نامشخص':date.toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})));
   row.append(detail);
   if(item.can_contact)row.append(button('آماده‌کردن متن راهنمایی',()=>void showContact(item.attempt_id,list,status,row)));
   else if(item.can_sms)row.append(button('آماده‌کردن متن پیامک',()=>void showSms(item.attempt_id,list,status,row)));
   else row.append(element('p','راه تماس تأییدشده‌ای برای پیگیری موجود نیست.','hint'));
   row.append(button('دیگر پیگیری نشود',async()=>{
    try{const before=generation;await call('pelak_listing_help_dismiss',{p_attempt:item.attempt_id});if(active(before))void refreshQueue(list,status);}
    catch{if(active(seq))status.textContent='ثبت نشد؛ دوباره امتحان کن.';}
   }));
   list.append(row);
  }
 }catch{if(active(seq))status.textContent='دریافت فهرست ممکن نشد؛ دوباره امتحان کن.';}
}
async function showContact(id,list,status,row){
 const seq=generation;const ticket={id};selected=ticket;
 list.querySelector('[data-pelak-help-contact]')?.remove();
 status.textContent='در حال بررسی ایمیل تأییدشده…';
 try{
  const email=await call('pelak_listing_help_contact',{p_attempt:id});
  if(!active(seq)||selected!==ticket)return;
  if(typeof email!=='string'||!/^[^\s@,;<>?]+@[^\s@,;<>?]+$/.test(email)){
   status.textContent='این مورد دیگر قابل تماس نیست.';return;
  }
  status.textContent='';
  const panel=element('div');panel.dataset.pelakHelpContact='1';
  const subject='راهنمای ثبت آگهی در پلاک';
  const draft='سلام! اگر برای ثبت آگهی خودرو در پلاک به کمک نیاز دارید، می‌توانید به همین ایمیل پاسخ بدهید. اگر نیازی نیست، لازم نیست کاری انجام دهید.';
  const link=element('a','باز کردن پیش‌نویس ایمیل','btn outline mini');
  link.href='mailto:'+encodeURIComponent(email).replace('%40','@')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(draft);
  panel.append(element('p',email),element('p',draft),link,button('بستن اطلاعات تماس',()=>{selected=null;panel.remove();}));
  row.append(panel);
 }catch{if(active(seq)&&selected===ticket)status.textContent='ایمیل تأییدشده دریافت نشد.';}
}
async function showSms(id,list,status,row){
 const seq=generation;const ticket={id};selected=ticket;
 list.querySelector('[data-pelak-help-contact]')?.remove();
 status.textContent='در حال بررسی شمارهٔ تأییدشده…';
 try{
  const phone=await call('pelak_listing_help_sms_contact',{p_attempt:id});
  if(!active(seq)||selected!==ticket)return;
  if(typeof phone!=='string'||!/^\+[1-9][0-9]{7,14}$/.test(phone)){
   status.textContent='این مورد دیگر قابل پیگیری با پیامک نیست.';return;
  }
  status.textContent='';
  const panel=element('div');panel.dataset.pelakHelpContact='1';
  const address=element('p',phone);address.dir='ltr';address.style.textAlign='right';
  const draft='سلام، از پلاک پیام می‌دیم. اگر برای ثبت آگهی خودرو به راهنمایی نیاز دارید، می‌تونید به همین پیام پاسخ بدید.';
  const txt=element('textarea');txt.value=draft;txt.rows=3;txt.setAttribute('aria-label','متن پیشنهادی پیامک');
  txt.style.cssText='width:100%;margin-block:8px;resize:vertical;box-sizing:border-box;font:inherit';
  const link=element('a','باز کردن برنامهٔ پیامک','btn outline mini');link.href='sms:'+phone;
  link.addEventListener('click',e=>{if(!active(seq)||selected!==ticket)e.preventDefault();});
  const feedback=element('p',null,'hint');feedback.setAttribute('role','status');
  const copy=button('کپی متن پیامک',async()=>{
   if(!active(seq)||selected!==ticket)return;
   try{
    await navigator.clipboard.writeText(txt.value);
    if(active(seq)&&selected===ticket)feedback.textContent='کپی شد. در برنامهٔ پیامک متن را بچسبان.';
   }catch{
    if(active(seq)&&selected===ticket){txt.focus();txt.select();feedback.textContent='متن را انتخاب و دستی کپی کن.';}
   }
  });
  panel.append(address,txt,element('p','متن را کپی کن و در برنامهٔ پیامک بچسبان. ارسال فقط با خودت است.','hint'),
   copy,link,button('بستن اطلاعات تماس',()=>{selected=null;panel.remove();}),feedback);
  row.append(panel);
 }catch{if(active(seq)&&selected===ticket)status.textContent='شمارهٔ تأییدشده دریافت نشد.';}
}
root.pelakMountListingFollowup=mountPane;
root.pelakListingHelp={onView,saved:tracker.saved,onAccountChanged,setRole,makeTracker};
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
 window.addEventListener('pelak:db-ready',bindClient);
 window.addEventListener('pelak:admin-section',e=>{
  sectionOpen=e.detail?.section==='listing-followup';
  if(mounted&&role==='super_admin'){
   generation++;selected=null;renderHome(mounted);
  }
 });
}
})(globalThis);
