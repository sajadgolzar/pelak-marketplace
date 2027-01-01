// Same-account mobile verification for category review, mirroring the existing
// storefront phone-change flow. Never changes listing consent or server policy.
const irMobile=/^\+989[0-9]{9}$/;
const ascii=v=>String(v??'').replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
export function confirmedCategoryReviewPhone(user){return Boolean(user?.phone_confirmed_at&&/^\+?989[0-9]{9}$/.test(String(user.phone??'')));}
export function normalizeCategoryReviewPhone(value){let n=ascii(value).replace(/[\s()-]/g,'');if(/^09[0-9]{9}$/.test(n))n='+98'+n.slice(1);else if(/^989[0-9]{9}$/.test(n))n='+'+n;else if(/^00989[0-9]{9}$/.test(n))n='+'+n.slice(2);return irMobile.test(n)?n:'';}
export function createCategoryReviewEnrollment(auth,owner,active=()=>true){
 let pending='';
 async function account(){if(!owner||!active())throw Error('حساب کاربری تغییر کرده است.');const r=await auth.getUser();if(r?.error||r?.data?.user?.id!==owner||!active())throw Error('حساب کاربری تغییر کرده است.');return r.data.user;}
 return Object.freeze({async send(raw){pending='';const phone=normalizeCategoryReviewPhone(raw);if(!phone)throw Error('شمارهٔ همراه ایران را درست وارد کن.');const user=await account();if(confirmedCategoryReviewPhone(user))return 'verified';if(!active())throw Error('حساب کاربری تغییر کرده است.');const r=await auth.updateUser({phone});if(r?.error)throw Error('ارسال پیامک تأیید نشد؛ اگر این شماره در حساب دیگری ثبت شده با پشتیبانی تماس بگیر.');await account();pending=phone;return 'sent';},async verify(raw){const token=ascii(raw).trim();if(!pending||!/^\d{6}$/.test(token))throw Error('کد باید ۶ رقم باشد.');const phone=pending;await account();if(!active())throw Error('حساب کاربری تغییر کرده است.');const r=await auth.verifyOtp({phone,token,type:'phone_change'});if(r?.error)throw Error('کد تأیید نشد؛ دوباره امتحان کن.');const user=await account();if(!confirmedCategoryReviewPhone(user)||'+'+String(user.phone).replace(/^\+/,'')!==phone)throw Error('تأیید شماره در حساب ثبت نشد.');pending='';return 'verified';}});
}
export function mountCategoryReviewPhone(root,auth,owner,{active=()=>true,onVerified=()=>{},isBusy=()=>false}={}){
 const doc=root.ownerDocument,node=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};const btn=(name)=>{const e=node('button',name);e.type='button';return e;};
 root.className='pelak-ad-editor__section pelak-category-review-phone';const note=node('p','برای ارسال آگهی، شمارهٔ همراه همین حساب را تأیید کن. نیازی به خروج یا ساخت حساب جدید نیست.');
 const phoneLabel=node('label','شماره همراه ایران'),phone=node('input');phone.type='tel';phone.inputMode='tel';phone.autocomplete='tel';phone.dir='ltr';phone.placeholder='09xxxxxxxxx';phone.setAttribute('aria-label','شماره همراه ایران');phoneLabel.append(phone);
 const codeLabel=node('label','کد تأیید شماره'),code=node('input');code.inputMode='numeric';code.autocomplete='one-time-code';code.maxLength=6;code.dir='ltr';code.setAttribute('aria-label','کد تأیید شماره');codeLabel.append(code);
 const ask=btn('ارسال کد تأیید'),verify=btn('تأیید کد'),message=node('p');message.setAttribute('role','status');codeLabel.hidden=verify.hidden=true;root.replaceChildren(note,phoneLabel,ask,codeLabel,verify,message);
 let working=false;const live=()=>active()&&root.isConnected&&!root.hidden;const flow=createCategoryReviewEnrollment(auth,owner,live);
 function verified(){if(!live())return;root.hidden=true;onVerified();}
 async function action(fn){if(working||isBusy()||!live())return;working=true;ask.disabled=verify.disabled=true;try{await fn();}catch(e){if(live())message.textContent=e.message;}finally{working=false;ask.disabled=verify.disabled=false;}}
 ask.onclick=()=>void action(async()=>{codeLabel.hidden=verify.hidden=true;code.value='';message.textContent='در حال درخواست پیامک…';const state=await flow.send(phone.value);if(!live())return;if(state==='verified'){verified();return;}codeLabel.hidden=verify.hidden=false;message.textContent='کد پیامک را وارد کن.';code.focus();});
 verify.onclick=()=>void action(async()=>{message.textContent='در حال بررسی کد…';await flow.verify(code.value);verified();});
 return {isBusy:()=>working};
}
