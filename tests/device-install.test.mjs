import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('index.html','utf8');
const script=html.split('<script id="pelak-v5495-pwa-install">')[1].split('</script>')[0];
test('installer script syntax',()=>assert.doesNotThrow(()=>new vm.Script(script)));
test('native Android has priority over browser prompt; explicit web choice remains available',()=>{assert.match(script,/if\(isAndroid\(\)&&!webOnly\)return 'native-android';\s*if\(deferredPrompt\)/);assert.match(script,/window\.location\.assign\('\/android\.html'\)/);assert.match(script,/pelakOpenInstallGuide=\(\)=>openInstall\('web'\)/);});
test('auto offer covers mobile and desktop, suppresses repeats and skips active forms',()=>{assert.match(script,/isIOS\(\)\|\|isAndroid\(\)\|\|isDesktop\(\)/);assert.match(script,/if\(visits<2\)return/);assert.match(script,/90\*24\*3600\*1000/);assert.match(script,/document\.activeElement\?\.matches/);assert.match(script,/has\('listing'\)/);});
test('release metadata matches web script and keeps Android release',()=>{const r=JSON.parse(readFileSync('pelak-release.json','utf8'));assert.match(readFileSync('pelak-platform-downloads.js','utf8'),new RegExp('bundledWebBuild = '+r.web.build));const a=r.android;assert.ok(Number.isInteger(a.versionCode)&&a.versionCode>=14,'Android release must not predate the original supported release');assert.ok(Number.isInteger(a.minimumVersionCode)&&a.minimumVersionCode>=1&&a.minimumVersionCode<=a.versionCode);const version=a.versionName.match(/^(\d+\.\d+\.\d+)(?:-native-preview)?$/);assert.ok(version,'Invalid Android release name');const expected='/downloads/PELAK-Native-v'+version[1]+'-preview.apk';const url=new URL(a.apkUrl);assert.equal(url.origin,'https://pelakauto.ir');assert.equal(url.pathname,expected);assert.ok(statSync('.'+expected).size>1000000,'Published APK is missing or unexpectedly small');assert.ok(readFileSync('android.html','utf8').includes('href=".'+expected+'"'),'Download page must link to the current APK');});

function fixture(ua,{visits=1,installed=false,busy=false,prompt=false,language='fa'}={}){
 const nodes=new Map(), listeners=new Map(), storage=new Map([['pelak-device-install-intro-count-v2',String(visits)]]), session=new Map(), timers=[];
 let destination='',prompted=0;
 function node(id){
  if(nodes.has(id))return nodes.get(id);
  const el={id,hidden:false,textContent:'',isConnected:true,disabled:false,
   handlers:new Map(),classList:{add(){},remove(){},contains(c){return c==='hidden'&&(id==='#apps'||id==='#sell');}},
   setAttribute(){},addEventListener(e,fn){this.handlers.set(e,fn);},focus(){},matches(){return busy;},
   getClientRects(){return [];},closest(){return null;},prepend(){},querySelector:node};
  nodes.set(id,el);return el;
 }
 const store=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)});
 const document={documentElement:{lang:language},visibilityState:'visible',readyState:'complete',
  activeElement:node('focus'),body:{appendChild(){}},querySelector:s=>s==='#pelakInstallLayer'?null:node(s),querySelectorAll:()=>[],
  getElementById:()=>null,createElement:()=>node('created'),addEventListener(){}};
 const location={pathname:'/',search:'',assign(v){destination=v;}};
 const window={matchMedia:()=>({matches:installed}),location,addEventListener:(e,fn)=>listeners.set(e,fn)};
 const context={window,document,location,navigator:{userAgent:ua,maxTouchPoints:0},localStorage:store(storage),sessionStorage:store(session),setTimeout:fn=>{timers.push(fn);},URLSearchParams,Date};
 vm.runInNewContext(script,context);
 if(prompt)listeners.get('beforeinstallprompt')({preventDefault(){},async prompt(){prompted++;},userChoice:Promise.resolve({outcome:'accepted'})});
 for(const fn of timers)fn();
 return {node,window,storage,async click(){await node('#pelakInstallDo').handlers.get('click')();},get destination(){return destination;},get prompted(){return prompted;},get opened(){return node('created').hidden===false;}};
}
test('Android auto offer opens official download page instead of browser install prompt',async()=>{
 const x=fixture('Mozilla Android 15 Chrome',{prompt:true});
 assert.equal(x.opened,true);
 assert.equal(x.node('#pelakInstallDo').textContent,'دریافت اپلیکیشن اندروید');
 await x.click();assert.equal(x.destination,'/android.html');assert.equal(x.prompted,0);
});
test('iPhone gets iOS instructions, Windows gets browser PWA prompt, Mac gets manual fallback',async()=>{
 const ios=fixture('Mozilla iPhone Safari');assert.match(ios.node('#pelakInstallGuideText').textContent,/Add to Home Screen/);
 assert.equal(ios.node('#pelakInstallDo').hidden,true);
 await ios.click();assert.equal(ios.node('#pelakInstallStatus').textContent,'');
 const win=fixture('Mozilla Windows NT 10.0 Chrome',{prompt:true});assert.equal(win.node('#pelakInstallDo').textContent,'نصب وب‌اپ دسکتاپ');await win.click();assert.equal(win.prompted,1);
 const mac=fixture('Mozilla Macintosh Safari');assert.match(mac.node('#pelakInstallGuideText').textContent,/Add to Dock/);
});
test('first visit, installed PWA and active input do not open automatic offer',()=>{
 assert.equal(fixture('Android',{visits:0}).opened,false);
 assert.equal(fixture('iPhone',{installed:true}).opened,false);
 assert.equal(fixture('Windows',{busy:true}).opened,false);
});
test('Android explicit web app option still opens web installer',async()=>{
 const x=fixture('Android',{visits:0,prompt:true});x.window.pelakOpenInstallGuide();await x.click();assert.equal(x.prompted,1);assert.equal(x.destination,'');
});
test('English Android offer is translated',()=>{
 const x=fixture('Android',{language:'en'});assert.equal(x.node('#pelakInstallDo').textContent,'Get the Android app');
});

test('mobile shell is available in normal mobile browsers and installed PWA; classic and desktop remain supported',()=>{
 const source=html.split('<script id="pelak-pwa-native-shell">')[1].split('</script>')[0];
 for(const scenario of [{standalone:false,mobile:true,touch:true,classic:false,active:true},{standalone:true,mobile:true,touch:true,classic:false,active:true},{standalone:false,mobile:true,touch:true,classic:true,active:false},{standalone:true,mobile:true,touch:true,classic:true,active:true},{standalone:true,mobile:false,touch:true,classic:false,active:false},{standalone:false,mobile:false,touch:false,classic:false,active:false}]){
  let attempted=false;
  const window={matchMedia:q=>({matches:q.includes('standalone')?scenario.standalone:q.includes('max-width')?scenario.mobile:scenario.touch})};
  const document={documentElement:{},getElementById(){attempted=true;return null}};
  vm.runInNewContext(source,{window,document,navigator:{standalone:false},location:{search:scenario.classic?'?classic=1':''},URLSearchParams});
  assert.equal(attempted,scenario.active,JSON.stringify(scenario));
 }
 const code=readFileSync('pelak-platform-downloads.js','utf8');
 assert.match(code,/const installed=\(\)=>Boolean\(window\.matchMedia/);
 assert.match(code,/const mobileShell=\(\)=>document\.documentElement\.classList\.contains\('pelak-pwa-mode'\)/);
});

test('standalone compact card actions retain details, reporting and account controls',()=>{
 assert.match(html,/window\.pelakPublicDetailExtras\?\.\(r,secondary\)/);
 assert.match(html,/addShareToolbar\(section,row,\{detail:true\}\)/);
 assert.match(html,/window\.pelakOpenListingReport\(row\)/);
 assert.match(html,/pelak-share-actions:not\(:has\(\.pelak-owner-remove-admin\)\)/);
 assert.match(html,/original\.dispatchEvent\(new Event\('change',\{bubbles:true\}\)\)/);
 assert.match(html,/headerNav\.append\(menuTrigger\)/);
 assert.match(html,/pelak-bookmark\.is-saved::after/);
});

test('web release number matches loaded HTML and script cache key',()=>{
 const release=JSON.parse(readFileSync('pelak-release.json','utf8')).web;
 assert.match(html,new RegExp('window\\.pelakLoadedWebBuild = '+release.build+';'));
 assert.ok(html.includes('pelak-platform-downloads.js?v='+release.build+'"'));
 assert.match(html,/pelakPwaCheckUpdate/);
});
test('web updater detects only newer valid builds, avoids false update loops',()=>{
 const code=readFileSync('pelak-platform-downloads.js','utf8');
 const rule=code.match(/function webUpdateRelation\(loaded,remote\)\{[\s\S]*?\n    \}/)[0];
 const compare=vm.runInNewContext('('+rule+')');
 assert.equal(compare(2,3),'new');assert.equal(compare(3,3),'current');
 assert.equal(compare(4,3),'lagging');assert.equal(compare(3,'4'),'invalid');
 assert.equal(compare(3,0),'invalid');assert.equal(compare(3,null),'invalid');
 assert.match(code,/window\.pelakLoadedWebBuild/);
 assert.match(code,/location\.replace\(url\.href\)/);
 assert.match(code,/safeToOffer\(\)/);
});

test('public bookmark uses social row when available, falls back to bottom row, and retains the same button',()=>{
 const source=html.split(' function addHeart(card){')[1].split(' window.pelakMountDetailBookmark=')[0];
 const add=vm.runInNewContext('(function(card,idOk,makeBookmark,paintHearts,document){'+source+')');
 function scenario(withSocial){
  let button=null,created=0,painted=0;
  const makeTarget=()=>({append(b){if(b.dataset){button=b;b.parentNode=this;}}});
  const photo=makeTarget();photo.style={};
  let bottom=null,social=withSocial?makeTarget():null;
  const card={dataset:{listingId:'listing'},closest:()=>true,querySelector(q){return q==='.car-photo'?photo:q==='.pelak-feed-social'?social:q==='.pelak-card-bottom'?bottom:q==='button.pelak-heart'?button:null;},append(x){bottom=x;}};
  const makeBookmark=(id,compact)=>{created++;assert.equal(id,'listing');assert.equal(compact,true);return {dataset:{id},classList:{add(){}}};};
  const run=()=>add(card,()=>true,makeBookmark,()=>painted++,{createElement:()=>makeTarget()});
  run();assert.equal(button.parentNode,withSocial?social:bottom);
  const original=button;social=makeTarget();run();
  assert.equal(button,original);assert.equal(button.parentNode,social);assert.equal(created,1);assert.equal(painted,2);
 }
 scenario(true);scenario(false);
 assert.match(html,/row\.prepend\(btn\)/);
 assert.match(html,/window\.pelakMountDetailBookmark\?\.\(r,bookmarkSlot\)/);
 assert.match(html,/makeBookmark\(row\.id,true\)/);
 assert.match(html,/querySelectorAll\('button\.pelak-heart'\)/);
 assert.match(html,/pelak-card-bottom \.pelak-bookmark\{grid-column:2;grid-row:1/);
 assert.match(html,/pelak-feed-social \.pelak-bookmark\{margin-inline-start:auto/);
 assert.doesNotMatch(html,/if\(bookmark\)card\.append\(bookmark\)/);
});

test('obsolete showroom promo never renders; showroom routes and compact strip remain',()=>{
 assert.doesNotMatch(html,/pelakV526ShowroomHome|pelak-showcase-original-20261208|data-v526-show-dealer|data-v526-directory/);
 assert.match(html,/id="pelakDealerPanel"/);
 assert.match(html,/id="pelakShowroomStrip"/);
 assert.match(html,/\$\('pelakMyShowroomEntry'\)\?\.addEventListener\('click',\(\)=>show\('dealer'\)\)/);
 assert.match(html,/href="\/showrooms\/"/);
 assert.match(html,/db\.rpc\('pelak_public_listing_seller_options',\{p_listing:row\.id\}\)/);
});

test('public feed stays compact; full detail preserves conditional seller and contact actions',()=>{
 const card=html.split('function card(row,own=false)')[1].split("if(own&&row.listing_status==='draft')")[0];
 assert.match(card,/pelak-compact-public-card/);
 assert.match(card,/own&&row\.description/);
 assert.match(card,/own&&row\.engine_cc/);
 assert.doesNotMatch(card,/pelakMakePublicContact|آگهی ثبت‌شده/);
 assert.match(html,/مشاهده آگهی کامل/);
 assert.match(html,/if\(card\.closest\('#myGrid'\)\)addShareToolbar\(card,row\)/);
 assert.match(html,/data\.other_ads===true/);
 assert.match(html,/window\.pelakShowFreeShowroom\(data\.showroom_slug\)/);
 assert.doesNotMatch(html,/viewShowroom\(row\.user_id\)/);
 assert.match(html,/tel:\s*'\+phone|href='tel:'\+phone/);
 assert.doesNotMatch(html,/window\.pelakOpenChat\?\.\(r\)/);
});

test('full listing header holds bookmark and contact precedes secondary actions',()=>{
 assert.match(html,/class="pelak-detail-header"><div id="pelakDetailBookmarkSlot"/);
 assert.match(html,/id="pelakDetailActions" class="pelak-detail-actions"><\/div><div id="pelakDetailSecondary"/);
 assert.match(html,/bookmarkSlot\.replaceChildren\(\);bookmarkSlot\.hidden=true;secondary\.replaceChildren\(\);secondary\.hidden=true/);
 assert.match(html,/window\.pelakMountDetailBookmark\?\.\(r,bookmarkSlot\)/);
 assert.match(html,/window\.pelakPublicDetailExtras\?\.\(r,secondary\)/);
});

test('full listing uses RTL descriptions, private-in-button phone presentation and distinct contact colors',()=>{
 assert.match(html,/desc\.className='pelak-detail-description';desc\.dir='rtl'/);
 assert.match(html,/pelak-detail-description\{direction:rtl!important;text-align:right!important/);
 assert.doesNotMatch(html,/note\('شماره تماس فروشنده: '/);
 assert.match(html,/call\.href='tel:'\+phone/);
 assert.match(html,/sms\.href='sms:'\+phone/);
 assert.match(html,/pelak-detail-call\{background:#15803d!important/);
 assert.doesNotMatch(html,/pelak-detail-chat\{background:#087eb5!important/);
 assert.match(html,/note\('پیش از بررسی خودرو و مدارک، بیعانه پرداخت نکنید\.'\)/);
});

test('email domain typo suggestions preserve local part and never rewrite valid or unfamiliar addresses',()=>{
 const source=html.split('function pelakSuggestedEmail(email){')[1].split('const pelakEmailTypoOverride=')[0];
 const suggest=vm.runInNewContext('(function pelakSuggestedEmail(email){'+source+')');
 for(const [input,expected] of [['friend@gnail.com','friend@gmail.com'],['name+tag@GMIAL.COM','name+tag@gmail.com'],['a@yahoo.con','a@yahoo.com'],['a@outlok.com','a@outlook.com'],['a@iclod.com','a@icloud.com'],['a@gmail.com',null],['a@example.org',null],['a@company.ir',null],['a@sub.gmail.com',null],['a@@gnail.com',null]])assert.equal(suggest(input),expected,input);
 assert.match(html,/if\(!pelakCheckEmailTypo\(\$\('email'\),\(\)=>login\(signup\)\)\)return/);
 assert.match(html,/if\(!pelakCheckEmailTypo\(\$\('pelakResetEmail'\)/);
 assert.match(html,/yes\.addEventListener\('click',\(\)=>\{if\(input\.value\.trim\(\)\.toLowerCase\(\)!==value\)\{cleanup\(\);return;\}input\.value=suggestion/);
 assert.match(html,/pelakEmailTypoOverride\.set\(input,value\);cleanup\(\);retry\(\)/);
});

test('related search asset follows web release and public cache revalidation',()=>{
 const release=JSON.parse(readFileSync('pelak-release.json','utf8')).web;
 assert.ok(html.includes('pelak-discovery-entry.js?v='+release.build+'"'));
 assert.match(html,/updateViaCache:'none'/);
 const headers=readFileSync('_headers','utf8');
 assert.ok(headers.includes('/pelak-discovery-entry.js\n  Cache-Control: no-cache, must-revalidate'));
 assert.ok(headers.includes('/downloads/PELAK-Android-Latest.apk\n  Cache-Control: no-store'));
});

test('first paint stays visible and a slow listing request gets bounded feedback after DOM readiness',()=>{
 const boot=html.split('<script id="pelak-first-paint-guard">')[1].split('</script>')[0];
 function simulate({loading=true,error=false,ready='loading',missing=false}={}){
  const handlers={},timers=[];
  const message={className:error?'notice error':'notice',textContent:'original',classList:{contains:k=>k==='error'&&error}};
  const grid={querySelector:q=>q==='.loading'&&loading?{}:null};
  const document={readyState:ready,getElementById:id=>missing?null:id==='carsGrid'?grid:message,addEventListener:(k,fn)=>handlers[k]=fn};
  vm.runInNewContext(boot,{document,setTimeout:(fn,delay)=>timers.push({fn,delay})});
  if(ready==='loading'){assert.equal(timers.length,1);assert.equal(timers[0].delay,12000);timers[0].fn();document.readyState='interactive';handlers.DOMContentLoaded();}
  assert.equal(timers.length,2);assert.equal(timers[1].delay,12000);timers[1].fn();return message;
 }
 const stalled=simulate();assert.equal(stalled.className,'notice error');assert.match(stalled.textContent,/تلاش مجدد/);
 for(const args of [{loading:false},{error:true},{missing:true}])assert.equal(simulate(args).textContent,'original');
 assert.match(simulate({ready:'complete'}).textContent,/تلاش مجدد/);
 assert.doesNotMatch(boot,/classList\.add\(|visibility\s*[:=]|display\s*[:=]/);
 assert.ok(html.indexOf('id="pelak-first-paint-guard"')<html.indexOf('<body>'));
 const styleHref=html.match(/<link rel="stylesheet" href="(\/pelak-approved-ui\.css\?v=\d+)">/)?.[1];assert.ok(styleHref);assert.ok(html.includes('rel="preload" as="style" href="'+styleHref+'"'));
});

test('linked empty search offers radar draft without automatic subscription',()=>{
 const entry=readFileSync('pelak-discovery-entry.js','utf8');const radar=readFileSync('radar.html','utf8');
 assert.ok(html.includes("n.dataset.pelakSearchEmpty='1'"));
 assert.ok(entry.includes('[data-pelak-search-empty="1"]'));
 assert.ok(entry.includes("url.searchParams.set('model',radarTarget.model)"));
 assert.ok(entry.includes("url.searchParams.set('make',radarTarget.make)"));
 const prefill=radar.split('function prefillLinkedSearch(){')[1].split('prefillLinkedSearch();')[0];
 assert.ok(prefill.includes("el('newAlert').checked=true"));assert.ok(prefill.includes("el('deviceAlert').checked=false"));
 assert.doesNotMatch(prefill,/\.insert\(|\.click\(|requestPermission/);
});

test('approved menu keeps public tools outside management and hides the guest heading',()=>{
 const script=readFileSync('pelak-approved-ui.js','utf8');
 const body=script.split('function organizeApprovedMenu(){')[1].split('\nfunction sync(){')[0];
 const children=[], observers=[];
 function item(key,id,expanded='false'){
  const attrs=new Map();if(key)attrs.set('data-pelak-menu-group',key);
  const x={dataset:{pelakMenuGroup:key},id,hidden:false,get previousElementSibling(){return children[children.indexOf(this)-1]||null},get nextElementSibling(){return children[children.indexOf(this)+1]||null},hasAttribute:k=>attrs.has(k),getAttribute:k=>k==='aria-expanded'?expanded:attrs.get(k)||null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
  children.push(x);return x;
 }
 const main=item('main'),knowledge=item('knowledge'),services=item('services'),title=item('admin'),admin=item(null,'pelakAdminMenuItem'),price=item(null,'price'),radar=item(null,'radar'),other=item(null,'other');admin.hidden=true;
 const menu={children,querySelectorAll:s=>s.includes('a[data-pelak-price-link]')?[price,radar]:children.filter(x=>x.dataset.pelakMenuGroup),insertBefore(n,next){children.splice(children.indexOf(n),1);children.splice(next?children.indexOf(next):children.length,0,n);}};
 const events={};const setup=vm.runInNewContext('(function(menu,$,MutationObserver,window){function organizeApprovedMenu(){'+body+';organizeApprovedMenu();})');
 setup(menu,id=>id===admin.id?admin:null,class{constructor(fn){observers.push(fn)}observe(){}},{addEventListener:(k,fn)=>events[k]=fn});
 assert.equal(title.hidden,true);
 assert.equal(knowledge.nextElementSibling,price);
 assert.equal(price.nextElementSibling,radar);
 assert.equal(radar.nextElementSibling,services);
 assert.equal(other.nextElementSibling,title);
 assert.equal(price.getAttribute('data-pv-group-collapsed'),'true');
 admin.hidden=false;events['pelak:admin-role']();assert.equal(title.hidden,false);
 admin.hidden=true;observers[1]();assert.equal(title.hidden,true);
});

test('brand histories cover every original tile and logos are same-origin',()=>{
 const gallery=html.split('<div class="brand-gallery">')[1].split('</div><p class="hint">')[0];
 const logos=readFileSync('pelak-brand-logos.css','utf8');
 const marks=[...gallery.matchAll(/data-brand-logo="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(marks.length,73);assert.equal(new Set(marks).size,73);
 assert.equal((gallery.match(/<details>/g)||[]).length,73);
 assert.equal((gallery.match(/منبع تاریخچه|اطلاعات مرجع برند/g)||[]).length,73);
 assert.doesNotMatch(html,/\.brand-symbol\s*\{\s*display\s*:\s*none\s*!important/);
 assert.match(html,/#brands \.brand-history-card \.brand-symbol\{display:flex!important/);
 for(const mark of marks)assert.ok(logos.includes('[data-brand-logo="'+mark+'"]'));
 assert.doesNotMatch(gallery,/cdn\.jsdelivr\.net/);
 assert.ok(html.includes("window.pelakOpenVipAssistant=pelakOpenVipLazily;"));assert.ok(readFileSync('pelak-vip-voice-photo.js','utf8').includes('window.pelakOpenVipAssistant=openVIP;'));
 assert.doesNotMatch(html,/menu\.className='pvai-menu-btn'/);
});
test('dealer invitations give explicit guest, empty, error and acceptance feedback',async()=>{
 const source=html.split(' async function myInvites(){')[1].split("\n document.querySelectorAll('[data-pro-tab]')")[0];
 const build=new Function('user','$','openModal','overlayBody','button','closeModal','window','rpc','overlay','document','action','refreshPro','return (async function myInvites(){'+source+')');
 function fixture(user,mode){
  const events=[],children=[],overlay={hidden:false};let title='',message='';
  const body={append(x){children.push(x)},replaceChildren(){children.length=0;message=''},set textContent(v){message=v;children.length=0},get textContent(){return message}};
  const make=()=>({children:[],textContent:'',append(x){this.children.push(x)},querySelector(){return this.children[0]}});
  const run=build(user,id=>id==='pelakProOverlayTitle'?{textContent:title}:{click(){events.push('close menu')}},(t,m)=>{title=t;body.textContent=m;overlay.hidden=false},body,(label,click)=>({label,click}),()=>{overlay.hidden=true}, {pelakNavigate:x=>events.push(x)},async(name,args)=>{events.push([name,args]);if(name==='pelak_pro_accept_team')return true;if(mode==='error')throw Error('offline');return mode==='empty'?[]:[{business_name:'test',role:'staff',dealer_id:'test-id'}]},overlay,{createElement:make},(_b,fn)=>fn(),async()=>events.push('refresh'));
  return {run,events,children,body};
 }
 const guest=fixture(null,'empty');await guest.run();assert.match(guest.body.textContent,/ابتدا وارد حساب/);guest.children[0].click();assert.ok(guest.events.includes('auth'));
 const empty=fixture({id:'u'},'empty');await empty.run();assert.match(empty.children[0].textContent,/دعوت‌نامه همکاری فعالی/);
 const fail=fixture({id:'u'},'error');await fail.run();assert.match(fail.body.textContent,/ناموفق/);assert.equal(fail.children[0].label,'تلاش مجدد');
 const found=fixture({id:'u'},'found');await found.run();await found.children[1].children[0].click();assert.ok(found.events.some(e=>Array.isArray(e)&&e[0]==='pelak_pro_accept_team'&&e[1].p_dealer==='test-id'));assert.ok(found.events.includes('refresh'));
});


test('critical HTML is independent of blocking SDK and optional CSS and has a standalone recovery page',()=>{
 assert.doesNotMatch(html,/<script\s+src="\.\/vendor\/supabase\.js[^"]*"\s*>/);
 assert.match(html,/SDK timeout/);
 assert.match(html,/pelak:db-ready/);
 assert.ok(html.includes('href="/pelak-font.css?v=1" media="print"'));
 assert.doesNotMatch(html,/<link[^>]+href="\/pelak-brand-logos\.css/);
 assert.match(html,/if\(view==='brands'\)loadBrandLogos\(\);/);
 assert.match(html,/function loadBrandLogos\(\)\{[\s\S]*?if\(\$\('pelakBrandLogosStyle'\)\)return;[\s\S]*?link\.href='\/pelak-brand-logos\.css\?v=2'/);
 assert.match(html,/href="\/connection-check\.html"/);
 const page=readFileSync('connection-check.html','utf8');
 assert.ok(page.length<10000);
 assert.doesNotMatch(page,/<script[^>]+src=|<link[^>]+stylesheet/i);
 assert.match(page,/AbortController/);
 assert.match(page,/pelak-release\.json/);
 assert.match(page,/vendor\/supabase\.js/);
});
