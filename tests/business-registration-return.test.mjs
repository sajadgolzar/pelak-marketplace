import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('index.html','utf8'),host=readFileSync('staging/category-listings/pelak-category-live-host.mjs','utf8'),entry=readFileSync('staging/category-listings/public-bundle-entry.mjs','utf8');
const callback=html.slice(html.indexOf('let pelakListingLoginIntent=null;'),html.indexOf(' function pelakFinishLogin('));
function login(intent,{dealer='',hostReady=true}={}){
 const calls=[],stored=new Map([['pelak_after_login_view',JSON.stringify(intent)]]);
 const window={location:{assign:url=>calls.push(['assign',url])},pelakNavigate:(...args)=>calls.push(['navigate',...args]),scrollTo:()=>{}};
 if(hostReady)window.pelakResumeCategoryAfterLogin=(x)=>{calls.push(['resume',x.category,x.panel]);return true;};
 const context={window,sessionStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)},document:{getElementById:()=>null},pelakAfterLoginDealer:dealer,pelakRememberDealerLogin:()=>{},Date};
 vm.runInNewContext(callback+'\npelakReturnHomeAfterLogin();',context);return {calls,stored,window};
}
const now=()=>Date.now(),business=()=>({route:'category',category:'business',panel:'store',initialIntent:'offer',t:now()});
test('business signup resumes the exact dedicated registration page, not vehicle listings even before the category bundle loads',()=>{
 for(const hostReady of [true,false]){
  const f=login(business(),{hostReady});assert.deepEqual(f.calls,[['assign','/businesses/?register=1']]);assert.equal(f.stored.has('pelak_after_login_view'),false);
 }
});
test('stale business intent is not replayed; other categories and dealer flow stay independent',()=>{
 const old=login({...business(),t:now()-3600000});assert.equal(old.calls.some(c=>c[0]==='assign'),false);assert.equal(old.calls[0][1],'listings');
 const other=login({...business(),category:'property',panel:'listing'});assert.deepEqual(other.calls,[['resume','property','listing']]);
 const dealer=login(business(),{dealer:'dealer-register'});assert.equal(dealer.calls[0][1],'dealer-register');assert.equal(dealer.calls.some(c=>c[0]==='assign'),false);
});
test('deferred resume selects all as the backdrop, while virtual business always goes to its actual page',()=>{
 const block=host.slice(host.indexOf(' const resumeAfterLogin=intent=>'),host.indexOf(' win.pelakResumeCategoryAfterLogin=resumeAfterLogin;'));
 const calls=[],ctx=vm.createContext({closed:false,capabilities:{owner:true,public:['business','property','motor','services','newspaper']},win:{location:{assign:url=>calls.push(['assign',url])}},nav:(...a)=>calls.push(['nav',a[0]]),select:(...a)=>calls.push(['select',a[0]]),close:()=>calls.push(['close']),modal:(...a)=>calls.push(['modal',a[1],a[3]])});
 vm.runInContext(block+'\nwindowResume=resumeAfterLogin;',ctx);assert.equal(ctx.windowResume(business()),true);assert.deepEqual(calls.splice(0),[['assign','/businesses/?register=1']]);
 assert.equal(ctx.windowResume({...business(),category:'property',panel:'listing'}),true);assert.deepEqual(calls,[['nav','listings'],['select','all'],['modal','property','listing']]);assert.equal(ctx.windowResume({...business(),category:'unavailable'}),false);
});
test('standalone business form explicitly returns to all ads',()=>{
 assert.match(entry,/back\.href=category==='business'&&panel==='store'\?'\/all\/'/);assert.match(entry,/بازگشت به همه آگهی‌ها/);
});
