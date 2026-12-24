import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import {webcrypto} from 'node:crypto';
const {googleVisit}=createRequire(import.meta.url)('../pelak-google-sale-funnel.js');
const js=readFileSync(new URL('../pelak-google-sale-funnel.js',import.meta.url),'utf8');

test('only recognized Google referrals without paid or unrelated campaign markers',()=>{
 assert.ok(googleVisit('https://www.google.com/search?q=private',''));
 assert.ok(googleVisit('https://www.google.co.uk/','?utm_medium=organic'));
 assert.equal(googleVisit('https://www.google.com.example.org/',''),false);
 assert.equal(googleVisit('https://example.org/?x=google.com',''),false);
 assert.equal(googleVisit('https://www.google.com/','?gclid=synthetic'),false);
 assert.equal(googleVisit('https://www.google.com/','?utm_medium=paidsearch'),false);
 assert.equal(googleVisit('',''),false);
});

test('one entry per tab; same-tab stages without transmitting page or referrer',async()=>{
 const data=new Map(),pings=[],stages=[];
 let activeSell=false;const fakeUser={id:'owner-that-is-never-sent'};
 function make(ref){
  const c={URL,URLSearchParams,Intl,Date,JSON,crypto:webcrypto,
   user:fakeUser,location:{search:'?x=not-sent'},
   document:{referrer:ref,getElementById(id){return id==='editingId'?{value:''}:{classList:{contains(x){return x==='pelak-mode-sell'&&activeSell;}}};}},
   sessionStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},
   fetch:async(url,params)=>{pings.push(params);return{ok:true,json:async()=>true};},
   db:{rpc:async(name,params)=>{stages.push([name,params]);return {data:true,error:null};}}};
  runInNewContext(js,c);return c;
 }
 const settle=()=>new Promise(r=>setImmediate(r));
 assert.equal(make('https://place.example/').pelakSaleFunnel,undefined);
 const first=make('https://www.google.com/search?q=secret-omitted');await settle();
 assert.equal(pings.length,1);const entry=JSON.parse(pings[0].body);
 assert.deepEqual(Object.keys(entry).sort(),['p_phase','p_tab']);assert.equal(entry.p_phase,0);assert.equal(pings[0].referrerPolicy,'no-referrer');
 activeSell=true;const sale=make('https://pelakauto.ir/sell-car/');await settle();
 sale.pelakSaleFunnel.stage(1);sale.pelakSaleFunnel.stage(0);sale.pelakSaleFunnel.stage(4);
 sale.pelakSaleFunnel.submitted('test-listing');await settle();
 assert.equal(pings.length,1);assert.deepEqual(stages.map(x=>x[1].p_phase),[1,2,4,5]);
 assert.ok(stages.every(x=>x[1].p_tab===entry.p_tab));
 assert.ok(!JSON.stringify(stages).includes(fakeUser.id));
});

test('submission metric runs only after real review success, report is inserted in existing owner stats',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const block=html.slice(html.indexOf("db.rpc('pelak_submit_draft_for_review'"),html.indexOf("msg('sellerMessage',submitReview?"));
 assert.ok(block.indexOf("if(error||data===false)")>=0);
 assert.ok(block.indexOf('pelakSaleFunnel?.submitted(savedId)')>block.indexOf('if(error||data===false)'));
 const analytics=readFileSync(new URL('../pelak-analytics.js',import.meta.url),'utf8');
 assert.match(analytics,/paSaleFunnel/);
 assert.match(analytics,/!owner\|\|!open\|\|panel\.hidden/);
});

test('the sell-car CTA survives the sign-in redirect',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const returnStart=html.indexOf('function pelakReturnHomeAfterLogin()');
 const returnEnd=html.indexOf('function pelakFinishLogin',returnStart);
 const returnBlock=html.slice(returnStart,returnEnd);
 assert.match(returnBlock,/pelak_after_login_view/);
 assert.ok(returnBlock.includes('window.pelakNavigate(target'));
 const routeStart=html.indexOf("const legacyView=url.searchParams.get('pelakView')");
 const routeEnd=html.indexOf("if(document.readyState==='complete')warmUpWorker();",routeStart);
 const routeBlock=html.slice(routeStart,routeEnd);
 assert.ok(routeBlock.includes("go==='sell'"));
 assert.ok(routeBlock.includes("sessionStorage.setItem('pelak_after_login_view'"));
});

test('homepage signup resumes seller or exact category only; normal login stays home',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const block=html.slice(html.indexOf('let pelakListingLoginIntent=null;'),html.indexOf(' function pelakFinishLogin'));
 const run=(intent,{deny=false,sell=false,category=false,cancel=false}={})=>{
  const routes=[],resumed=[];let stored=null;const sessionStorage={setItem(k,v){if(deny)throw Error('blocked');stored=v},getItem(){if(deny)throw Error('blocked');return stored},removeItem(){if(deny)throw Error('blocked');stored=null}};
  const window={pelakNavigate:r=>routes.push(r),scrollTo:()=>{},...(category?{pelakResumeCategoryAfterLogin:x=>{resumed.push(x.category);return true}}:{})};
  const document={getElementById:()=>sell?{classList:{contains:k=>k==='pelak-mode-sell'}}:null};
  Function('window','document','sessionStorage','intent','cancel','let pelakAfterLoginDealer="";function pelakRememberDealerLogin(){};'+block+';if(intent)pelakRememberListingLogin(intent);if(cancel)pelakRememberListingLogin(null);pelakReturnHomeAfterLogin();')(window,document,sessionStorage,intent,cancel);
  return {routes,resumed,stored};
 };
 assert.deepEqual(run({route:'sell'}).routes,['sell']);assert.deepEqual(run({route:'sell'},{deny:true}).routes,['sell']);assert.deepEqual(run(null,{sell:true}).routes,['sell']);assert.deepEqual(run(null).routes,['listings']);assert.deepEqual(run({route:'sell'},{cancel:true}).routes,['listings']);
 const cat=run({route:'category',category:'property',panel:'listing',initialIntent:'offer',marketGroup:''},{category:true});assert.deepEqual(cat.resumed,['property']);assert.equal(cat.stored,null);
 assert.match(html,/if\(view==='sell'&&[^\n]+pelakRememberListingLogin\(\{route:'sell'\}\)/);
});
