import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const flow=html.slice(html.indexOf('function normalizeIranPhone('),html.indexOf('async function pelakLoadSdk('));
const submit={preventDefault(){}};
function setup(){
 const els=Object.fromEntries(['phoneNumber','otpCode','sendOtpBtn','verifyOtpBtn','otpForm'].map(k=>[k,{value:'',classList:new Set(['hidden']),focus(){this.focused=true;}}]));
 for(const el of Object.values(els))el.classList.remove=el.classList.delete;
 const calls=[];
 const auth={
  async signInWithOtp(data){calls.push(['send',data.phone]);return {};},
  async verifyOtp(data){calls.push(['verify',data.phone,data.token,data.type]);return {data:{session:{user:{id:'fixture'}}}};}
 };
 const ctx=vm.createContext({$:k=>els[k],PHONE_AUTH_READY:true,db:{auth},window:{},updateAuth(){},pelakReturnHomeAfterLogin(){},msg(){},errText:String});
 vm.runInContext(flow,ctx);
 els.phoneNumber.value='۰۹۱۲۰۰۰۰۰۰۰';
 return {els,ctx,calls,auth};
}
test('editing the number clears the prior request before confirming',async()=>{
 const {els,ctx,calls}=setup();
 await ctx.sendPhoneOtp(submit);
 assert.equal(els.otpCode.focused,true);
 els.otpCode.value='123456';els.phoneNumber.value='09120000001';
 ctx.resetPhoneOtpForChangedNumber();
 assert.equal(els.otpCode.value,'');
 assert.equal(els.otpForm.classList.has('hidden'),true);
 await ctx.verifyPhoneOtp(submit);
 assert.deepEqual(calls,[['send','+989120000000']]);
 await ctx.sendPhoneOtp(submit);
 els.otpCode.value='۱۲۳۴۵۶';await ctx.verifyPhoneOtp(submit);
 assert.deepEqual(calls.slice(1),[['send','+989120000001'],['verify','+989120000001','123456','sms']]);
 assert.equal(ctx.user.id,'fixture');
});
test('equivalent phone formatting preserves the issued code',async()=>{
 const {els,ctx,calls}=setup();await ctx.sendPhoneOtp(submit);
 els.phoneNumber.value='+98 9120000000';ctx.resetPhoneOtpForChangedNumber();
 els.otpCode.value='123456';await ctx.verifyPhoneOtp(submit);
 assert.deepEqual(calls[1],['verify','+989120000000','123456','sms']);
});
test('no simultaneous send or verify, and failed verification unlocks the form',async()=>{
 const {els,ctx,calls,auth}=setup();await ctx.sendPhoneOtp(submit);
 let resolve;
 auth.verifyOtp=data=>{calls.push(['verify',data.phone]);return new Promise(r=>{resolve=r;});};
 els.otpCode.value='123456';
 const pending=ctx.verifyPhoneOtp(submit);
 assert.equal(els.phoneNumber.readOnly,true);
 await ctx.sendPhoneOtp(submit);await ctx.verifyPhoneOtp(submit);
 assert.equal(calls.length,2);
 resolve({error:new Error('invalid code')});
 await pending;
 assert.equal(els.phoneNumber.readOnly,false);
 assert.equal(els.otpForm.classList.has('hidden'),false);
});
test('signup view binds number changes to invalidate the visible code form',()=>{
 assert.match(html,/\$\('phoneNumber'\)\.addEventListener\('input',resetPhoneOtpForChangedNumber\)/);
 assert.match(html,/پس از تأیید کد حساب ساخته می‌شود/);
});
