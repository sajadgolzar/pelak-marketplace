/* One public listing shell and gallery controller. Private/admin media is not cached here. */
(function(G){
'use strict';
if(G.PelakPublicCard)return;
const clients=new WeakMap(),galleries=new WeakMap(),gallerySet=new Set(),prepared=new Set(),visiblePending=new Set(),coverWaits=new Map(),watchers=new WeakMap();
let warming=0;const warmQueue=[];
const connected=el=>!!el?.isConnected;
const number=n=>Number(n).toLocaleString('fa-IR');
function state(db){
 let s=clients.get(db);if(s)return s;
 s={generation:0,cache:new Map(),tracked:false,controllers:new Set(),identity:undefined};clients.set(db,s);
 try{if(db.auth?.onAuthStateChange){db.auth.onAuthStateChange((event,session)=>{
  if(event==='INITIAL_SESSION'){s.identity=session?.user?.id??null;return;}
  if(!['SIGNED_IN','SIGNED_OUT','USER_UPDATED','PASSWORD_RECOVERY'].includes(event))return;
  const identity=session?.user?.id??null;if(event==='SIGNED_IN'&&s.identity===identity&&identity!==null)return;s.identity=identity;
  s.generation++;G.pelakEarlyPublicCover=null;s.cache.clear();for(const ctl of s.controllers)ctl.authChanged();
 });s.tracked=true;}}catch{}
 return s;
}
function createSigner(db,row,{category='auto',store=false,bucket=store?'pelak-storefront-avatars':category==='auto'?'car-images':'pelak-category-photos'}={}){
 const s=state(db),expires=row.expires_at==null?Infinity:Date.parse(row.expires_at);
 const eligible=!store&&category!=='lost_documents'&&(row.listing_status==='published'||(!row.listing_status&&Number.isFinite(Date.parse(row.published_at))))&&expires>Date.now();
 const scope=()=>eligible&&s.tracked&&expires>Date.now()?s.generation:null;let claimed=null;
 const key=(path,opts)=>JSON.stringify([bucket,row.id,path,opts?.transform??null]);
 function validate(path){return typeof path==='string'&&path.trim()&&!path.includes('..')&&(category==='auto'&&!store||path.startsWith(row.id+'/'));}
 function sign(path,opts,force=false){
  if(!validate(path))return Promise.reject(Error('invalid public image path'));
  const k=key(path,opts),generation=s.generation,cacheable=scope()!==null,now=Date.now();
  if(force)s.cache.delete(k);
  for(const [x,v] of s.cache)if(v.until<=now)s.cache.delete(x);
  const known=cacheable&&s.cache.get(k);if(known){
   if(!known.batch)return known.task;
   if(!known.fallback)known.fallback=known.task.catch(()=>{if(scope()!==generation)throw Error('session changed');if(s.cache.get(k)===known)s.cache.delete(k);return sign(path,opts);});
   return known.fallback;
  }
  const request=()=>Promise.resolve().then(()=>db.storage.from(bucket).createSignedUrl(path,store?120:600,opts)).then(r=>{if(r?.error||!r?.data?.signedUrl)throw Error('photo unavailable');return r.data.signedUrl;});
  let pending=null;const early=G.pelakEarlyPublicCover;
  if(!force&&cacheable&&category==='auto'&&!store&&opts?.transform&&early?.task&&early?.until>now&&early.id===row.id&&early.path===path&&JSON.stringify(early.transform)===JSON.stringify(opts.transform)){G.pelakEarlyPublicCover=null;early.claimed=true;claimed={path,opts,task:early.imageTask};pending=early.task.catch(()=>request());}
  const task=(pending||request()).then(url=>{if(generation!==s.generation||expires<=Date.now())throw Error('photo unavailable');return url;});
  if(cacheable){while(s.cache.size>=120)s.cache.delete(s.cache.keys().next().value);s.cache.set(k,{task,until:Math.min(now+120000,expires)});task.catch(()=>{if(s.cache.get(k)?.task===task)s.cache.delete(k);});}
  return task;
 }
 function primeOriginals(paths){
  const generation=scope();if(generation===null||store)return;const api=db.storage.from(bucket);if(typeof api.createSignedUrls!=='function')return;
  const now=Date.now(),selected=[...new Set(paths)].filter(validate).slice(0,8).filter(p=>{const e=s.cache.get(key(p,undefined));return !e||e.until<=now});if(!selected.length)return;
  // Only short-lived authorization URLs are batched. No image bytes are fetched.
  const batch=Promise.resolve().then(()=>api.createSignedUrls(selected,600)).then(r=>{if(r?.error||!Array.isArray(r?.data)||generation!==scope())throw Error('batch unavailable');return new Map(r.data.filter(x=>x?.path&&x?.signedUrl&&!x.error).map(x=>[x.path,x.signedUrl]));});
  for(const p of selected){const k=key(p,undefined),task=batch.then(m=>{const url=m.get(p);if(!url)throw Error('photo unavailable');return url;});while(s.cache.size>=120)s.cache.delete(s.cache.keys().next().value);s.cache.set(k,{task,batch:true,until:Math.min(now+120000,expires)});task.catch(()=>{});}
 }
 function invalidate(path,opts){s.cache.delete(key(path,opts));}
 function relay(path,opts){
  if(!eligible||scope()===null||store||!validate(path)||!['auto','motor','parts','services','property','car_wanted','newspaper','jobs','other'].includes(category)||!/^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(row.id||''))return '';
  const list=category==='auto'?row.image_paths:row.photo_paths,i=Array.isArray(list)?list.indexOf(path):-1;
  if(i<0||i>7)return '';const origin=G.location?.hostname==='pelakauto.com'||G.location?.hostname==='www.pelakauto.com'?'https://pelakauto.ir':G.location?.hostname==='pelakauto.ir'||G.location?.hostname==='www.pelakauto.ir'?'':'';
  if(!origin&&!['pelakauto.ir','www.pelakauto.ir'].includes(G.location?.hostname))return '';
  return origin+(category==='auto'?'/ads/':'/market/ad/')+row.id+'/cover?relay=1'+(i?'&photo='+(i+1):'')+([320,400,480,640].includes(opts?.transform?.width)?'&preview='+opts.transform.width+'&card=1':'');
 }
 return {sign,scope,invalidate,primeOriginals,relay,hasDirectEarly(path,opts){const early=G.pelakEarlyPublicCover;return Boolean(scope()!==null&&early?.task&&early.id===row.id&&early.path===path&&early.until>Date.now()&&JSON.stringify(early.transform)===JSON.stringify(opts?.transform));},takeEarlyRelay(path,opts,url){const early=G.pelakEarlyPublicCover;if(!eligible||scope()===null||early?.id!==row.id||early.path!==path||early?.relayURL!==url||early.until<=Date.now()||JSON.stringify(early.transform)!==JSON.stringify(opts?.transform))return null;G.pelakEarlyPublicCover=null;early.claimed=true;return early.imageTask;},takeEarlyImage(path,opts){if(claimed?.path!==path||JSON.stringify(claimed.opts)!==JSON.stringify(opts))return null;const p=claimed.task;claimed=null;return p;},subscribe(ctl){s.controllers.add(ctl);return()=>s.controllers.delete(ctl);}};
}
function publishLabel(r){const raw=r.published_at||null,date=new Date(raw||r.created_at||'');if(!Number.isFinite(date.valueOf()))return 'تاریخ نامشخص';const stamp=date.toLocaleDateString('fa-IR',{year:'numeric',month:'long',day:'numeric'});if(!raw)return 'ثبت اولیه: '+stamp+' • زمان انتشار ثبت نشده';const days=Math.max(0,Math.floor((Date.now()-date.getTime())/86400000));return 'انتشار: '+stamp+' • '+(days===0?'امروز':days===1?'دیروز':number(days)+' روز پیش');}
// Cards render into square ~140 CSS-pixel media. Bound both axes of the
// new thumbnails; use 400px on high-density screens and preserve originals.
function previewOptions({full=false,connection,devicePixelRatio=1}={}){if(full)return undefined;const constrained=connection?.saveData||['slow-2g','2g','3g'].includes(connection?.effectiveType);return {transform:!constrained&&devicePixelRatio>2.25?{width:400,height:400,quality:68,resize:'contain'}:{width:320,height:320,quality:68,resize:'contain'}};}
// RTL photo order: first dot on the right, later dots to the left.
// Physical drag right = next (left neighbor), drag left = previous.
// Arrow keys move the indicator spatially: ArrowLeft = next.
function paintGalleryDots(counter,index,length){
 if(!counter)return;
 const count=Math.max(0,Number(length)||0),doc=counter.ownerDocument;
 counter.hidden=count<2;counter.classList.add('pelak-gallery-dots');
 if(!doc.getElementById('pelak-gallery-dots-style')){
  const style=doc.createElement('style');style.id='pelak-gallery-dots-style';style.textContent='.pelak-gallery-dots{display:inline-flex!important;direction:rtl!important;flex-direction:row!important;justify-content:center!important;align-items:center!important;gap:4px!important;white-space:nowrap;box-sizing:border-box!important;border:0!important;border-radius:999px!important;background:#087b91ba!important;padding:4px 7px!important;pointer-events:none;z-index:4}.pelak-gallery-dots[hidden]{display:none!important}.pelak-gallery-dots>.pelak-gallery-dot{position:static!important;display:block!important;box-sizing:border-box!important;flex:0 0 7px!important;width:7px!important;height:7px!important;border:1.5px solid #fff!important;background:transparent!important;border-radius:50%!important}.pelak-gallery-dots>.pelak-gallery-dot[aria-current=true]{border-color:#5ce294!important;background:#5ce294!important}.pelak-gallery-dots>.pelak-gallery-dot-label{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;border:0!important}';doc.head.append(style);
 }
 if(count<2){counter.replaceChildren();return;}
 if(counter.children.length!==count+1||!counter.lastElementChild?.classList.contains('pelak-gallery-dot-label')){
  const children=[];for(let i=0;i<count;i++){const dot=doc.createElement('span');dot.className='pelak-gallery-dot';dot.setAttribute('aria-hidden','true');children.push(dot);}
  const label=doc.createElement('span');label.className='pelak-gallery-dot-label';children.push(label);counter.replaceChildren(...children);
 }
 for(let i=0;i<count;i++)counter.children[i].setAttribute('aria-current',String(i===index));
 counter.setAttribute('aria-live','polite');counter.setAttribute('aria-atomic','true');
 counter.lastElementChild.textContent=number(index+1)+' از '+number(count);
}

function bindGesture(media,step,feedback=()=>{},anticipate=()=>{}){
 media.tabIndex=0;media.setAttribute('role','group');media.setAttribute('aria-label','عکس‌های آگهی؛ با کشیدن تصویر یا کلیدهای جهت‌دار ورق بزنید');media.classList.add('pelak-gallery-gesture');
 // Keep vertical scrolling and pinch zoom enabled. Some iOS/WebView versions
 // cancel pointer events before pointerup, so track the actual touch separately.
 const control=e=>{const el=e.target.closest?.('button,a,input,select,textarea,summary');return !!el&&media.contains(el);};
 let start=null,touch=null,suppress=false,intentStarted=false;
 const threshold=()=>Math.min(35,Math.max(18,Math.round((media.getBoundingClientRect?.().width||150)*.18)));
 const vertical=(dx,dy)=>Math.abs(dy)>14&&Math.abs(dy)>Math.abs(dx)*1.1;
 const horizontal=(dx,dy)=>Math.abs(dx)>=threshold()&&Math.abs(dx)>Math.abs(dy)*1.18;
 const prepare=(dx,dy)=>{if(!intentStarted&&horizontal(dx,dy)){intentStarted=true;anticipate(dx>0?1:-1);}};
 const finish=(dx,dy)=>{feedback(0);if(horizontal(dx,dy)){suppress=true;step(dx>0?1:-1);}};
 media.addEventListener('dragstart',e=>{if(e.target.tagName==='IMG')e.preventDefault();});
 media.addEventListener('pointerdown',e=>{if(e.isPrimary===false||e.button!==0||control(e)){start=null;return;}suppress=false;intentStarted=false;start={id:e.pointerId,x:e.clientX,y:e.clientY};if(e.pointerType==='mouse'){e.preventDefault();media.focus({preventScroll:true});}try{media.setPointerCapture(e.pointerId);}catch{}});
 media.addEventListener('pointermove',e=>{if(!start||start.id!==e.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(vertical(dx,dy)){start=null;feedback(0);}else if(e.pointerType!=='touch'||!touch){if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.18){prepare(dx,dy);feedback(dx);}}});
 media.addEventListener('pointerup',e=>{if(!start||start.id!==e.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(e.pointerType==='touch'&&touch)return;finish(dx,dy);});
 media.addEventListener('pointercancel',()=>{start=null;if(!touch)feedback(0);});
 media.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||control(e)){touch=null;start=null;feedback(0);return;}
  const t=e.changedTouches[0];if(!t)return;suppress=false;intentStarted=false;touch={id:t.identifier,x:t.clientX,y:t.clientY,axis:null};
 },{passive:true});
 media.addEventListener('touchmove',e=>{
  if(!touch)return;if(e.touches.length!==1){touch=null;start=null;feedback(0);return;}
  const t=Array.from(e.touches).find(x=>x.identifier===touch.id);if(!t)return;
  const dx=t.clientX-touch.x,dy=t.clientY-touch.y;
  if(!touch.axis){if(vertical(dx,dy)){touch.axis='vertical';start=null;}else if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.18)touch.axis='horizontal';}
  if(touch.axis==='horizontal'){if(e.cancelable)e.preventDefault();prepare(dx,dy);feedback(dx);}
 },{passive:false});
 media.addEventListener('touchend',e=>{
  if(!touch)return;const t=Array.from(e.changedTouches).find(x=>x.identifier===touch.id);if(!t)return;
  const previous=touch;touch=null;start=null;if(previous.axis==='vertical'||e.touches.length){feedback(0);return;}
  const dx=t.clientX-previous.x,dy=t.clientY-previous.y;if(horizontal(dx,dy)&&e.cancelable)e.preventDefault();finish(dx,dy);
 },{passive:false});
 media.addEventListener('touchcancel',()=>{touch=null;start=null;feedback(0);},{passive:true});
 media.addEventListener('click',e=>{if(suppress&&!control(e)){suppress=false;e.preventDefault();e.stopImmediatePropagation();}},true);
 media.addEventListener('keydown',e=>{if(e.target!==media||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();feedback(0);step(e.key==='ArrowLeft'?1:-1);});
}
// Keep the established near/view observers. A third, shared lookahead only
// becomes active after a real visible cover has decoded on a suitable link.
// It authorizes no new media: the additional jobs require the same strict
// public preview relay, never a private or full-size image.
function lookLimit(doc){const c=doc.defaultView.navigator?.connection;if(doc.visibilityState==='hidden'||c?.saveData||['slow-2g','2g','3g'].includes(c?.effectiveType)||Number.isFinite(c?.downlink)&&c.downlink<2||Number.isFinite(c?.rtt)&&c.rtt>350)return 0;return c?.effectiveType==='4g'?2:1;}
function lookDistance(media){const b=media.getBoundingClientRect(),w=media.ownerDocument.defaultView;if(!connected(media)||!b.width||!b.height||b.right<=0||b.left>=w.innerWidth)return Infinity;return b.top>=w.innerHeight?b.top-w.innerHeight:b.bottom<=0?-b.bottom:0;}
function lookHorizon(doc){return Math.min(700,Math.round(doc.defaultView.innerHeight*.8));}
function pumpLook(doc){const s=watchers.get(doc);if(!s?.lookReady||s.pumpQueued)return;s.pumpQueued=true;queueMicrotask(()=>{s.pumpQueued=false;const cap=lookLimit(doc),horizon=lookHorizon(doc);
 for(const [media,cancel] of s.speculative){if(!viewport(media)&&(!cap||lookDistance(media)>horizon+180))cancel();}
 for(const media of s.coverPending)if(!connected(media)){s.coverPending.delete(media);s.speculative.delete(media);}
 if(!cap||visiblePending.size)return;
 // View observer dispatch can lag a scroll tick; never queue ahead of an
 // unstarted card whose live bounding box is already visible.
 for(const media of s.near.targets.keys())if(viewport(media))return;
 let busy=[...s.coverPending].filter(media=>!viewport(media)).length;if(busy>=cap)return;
 const candidates=[...s.lookCandidates].filter(media=>s.near.targets.has(media)&&lookDistance(media)<=horizon&&!viewport(media)).sort((a,b)=>lookDistance(a)-lookDistance(b));
 for(const media of candidates){if(busy>=cap)break;const sub=s.near.targets.get(media);if(!sub?.eligible?.())continue;if(sub.fn({target:media,isIntersecting:true,boundingClientRect:media.getBoundingClientRect()},true))busy++;}
 });}
function decodedCover(media,elapsed){const doc=media.ownerDocument,s=watchers.get(doc);if(!s||s.lookReady||!viewport(media)||!lookLimit(doc))return;
 // On Safari/other browsers without Network Information, use a measured
 // successful quick visible transfer and allow just one lookahead.
 if(!doc.defaultView.navigator?.connection?.effectiveType&&elapsed>1200)return;
 s.lookReady=true;s.look=new doc.defaultView.IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting&&s.near.targets.has(e.target))s.lookCandidates.add(e.target);else s.lookCandidates.delete(e.target);}pumpLook(doc);},{threshold:0,rootMargin:'180px 0px '+lookHorizon(doc)+'px 0px'});
 for(const target of s.near.targets.keys())s.look.observe(target);pumpLook(doc);
}
function coverStart(media,cancel){const s=watchers.get(media.ownerDocument);if(!s)return;s.coverPending.add(media);if(cancel)s.speculative.set(media,cancel);}
function coverPromote(media){watchers.get(media.ownerDocument)?.speculative.delete(media);}
function coverDone(media){const doc=media.ownerDocument,s=watchers.get(doc);if(!s)return;s.coverPending.delete(media);s.speculative.delete(media);pumpLook(doc);}
function watch(doc,media,kind,fn,eligible){const win=doc.defaultView;if(typeof win.IntersectionObserver!=='function')return null;let state=watchers.get(doc);if(!state){state={lookReady:false,lookCandidates:new Set(),coverPending:new Set(),speculative:new Map()};for(const k of ['view','near']){const targets=new Map();const observer=new win.IntersectionObserver(entries=>{for(const e of entries){const sub=targets.get(e.target);if(!sub)continue;
 // Once lookahead is active, also bound ordinary eligible near covers.
 // Visible and ineligible/weak-link baseline behavior stays unchanged.
 if(k==='near'&&e.isIntersecting&&state.lookReady&&lookLimit(doc)&&!viewport(e.target)&&sub.eligible?.()){state.lookCandidates.add(e.target);pumpLook(doc);}else sub.fn(e,false);
 }if(k==='view')pumpLook(doc);},{threshold:0,rootMargin:k==='near'?'180px 0px':'0px'});state[k]={targets,observer};}
 watchers.set(doc,state);doc.addEventListener('visibilitychange',()=>pumpLook(doc));win.navigator?.connection?.addEventListener?.('change',()=>pumpLook(doc));}
 const s=state[kind],sub={fn,eligible};s.targets.set(media,sub);s.observer.observe(media);if(kind==='near'&&state.look)state.look.observe(media);return {disconnect(){if(s.targets.get(media)===sub){s.targets.delete(media);s.observer.unobserve(media);if(kind==='near'){state.look?.unobserve(media);state.lookCandidates.delete(media);}}}};}
function viewport(media){const b=media.getBoundingClientRect();const w=media.ownerDocument.defaultView;return b.width>0&&b.height>0&&b.bottom>0&&b.top<w.innerHeight&&b.right>0&&b.left<w.innerWidth;}
function canWarm(media,inView){const c=media.ownerDocument.defaultView.navigator?.connection;return (inView??viewport(media))&&!c?.saveData&&!['2g','slow-2g'].includes(c?.effectiveType)&&media.ownerDocument.visibilityState!=='hidden';}
function reserve(entry){prepared.delete(entry);prepared.add(entry);while(prepared.size>6){const first=prepared.values().next().value;prepared.delete(first);first.evict();}}
function releaseCover(media){const finish=coverWaits.get(media);finish?.();visiblePending.delete(media);if(!visiblePending.size)for(const done of [...coverWaits.values()])done();pump();}
function waitVisibleCover(media){if(viewport(media)||!visiblePending.size)return;const win=media.ownerDocument.defaultView,c=win.navigator?.connection,compact=win.matchMedia?.('(max-width:480px)').matches,constrained=c?.saveData||['slow-2g','2g','3g'].includes(c?.effectiveType);if(!compact&&!constrained)return;return new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);if(coverWaits.get(media)===finish)coverWaits.delete(media);resolve();};const timer=setTimeout(finish,constrained?1400:900);coverWaits.set(media,finish);});}
function pump(){while(warming<1&&warmQueue.length&&!visiblePending.size){const job=warmQueue.shift();if(!job.valid())continue;warming++;Promise.resolve().then(job.work).catch(()=>{}).finally(()=>{warming--;pump()});}}
/** Move the already-decoded public detail gallery into a modal. No new signer,
 * request, photo copy, or index is created; closing restores the same DOM. */
let activeFullscreen=null;
function mountFullscreen({media,visible,image,loaded,step,feedback,anticipate,disposeGallery,ensurePending,ensureOriginal=()=>{},cancelOriginal=()=>{}}){
 const doc=media.ownerDocument,win=doc.defaultView,history=win.history;
 let dialog=null,anchor=null,closeButton=null,observer=null,historyToken=null,historyPending=false,historyTimer=0,dead=false,oldOverflow=null;
 let pointers=new Map(),gesture=null,pinch=null,scale=1,panX=0,panY=0,wasMulti=false;
 const actual=()=>image()?.complete&&image()?.naturalWidth&&loaded()>=0;
 const painted=()=>actual()||!!media.querySelector('canvas.pelak-detail-instant-cover,canvas.pelak-category-instant-cover');
 const control=e=>!!e.target.closest?.('button,a,input,select,textarea,summary');
 function install(){
  if(doc.getElementById('pelak-fullscreen-photo-style'))return;
  const s=doc.createElement('style');s.id='pelak-fullscreen-photo-style';s.textContent=`
.pelak-photo-fullscreen-trigger{cursor:zoom-in}
dialog.pelak-photo-viewer{position:fixed!important;inset:0!important;box-sizing:border-box!important;width:100vw!important;height:100dvh!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;background:#050505!important;border:0!important;border-radius:0!important;overflow:hidden!important;color:#fff!important;overscroll-behavior:contain}
dialog.pelak-photo-viewer:not([open]){display:none!important}
dialog.pelak-photo-viewer[open]{display:flex!important;flex-direction:column;align-items:stretch}
dialog.pelak-photo-viewer::backdrop{background:#050505}
.pelak-photo-viewer-bar{display:flex;align-items:center;justify-content:space-between;flex:none;min-height:56px;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 8px max(12px,env(safe-area-inset-left));box-sizing:border-box;background:#050505}
.pelak-photo-viewer-close{display:grid!important;place-items:center;flex:0 0 44px;width:44px;height:44px;min-width:44px!important;min-height:44px!important;padding:0!important;font:inherit;font-size:30px!important;background:#202020!important;color:#fff!important;border:0!important;border-radius:50%!important;cursor:pointer;line-height:1!important}
.pelak-photo-viewer-close:focus-visible{outline:2px solid #5ce294;outline-offset:2px}
.pelak-photo-viewer-title{font:inherit;font-size:15px;font-weight:650;color:#fff;padding-inline:12px}
dialog.pelak-photo-viewer>[data-pelak-fullscreen="1"]{position:relative!important;display:grid!important;place-items:center!important;flex:1 1 0%!important;width:100%!important;height:auto!important;min-width:0!important;max-width:none!important;min-height:0!important;max-height:none!important;aspect-ratio:auto!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;overflow:hidden!important;touch-action:none!important;background:#050505!important;direction:ltr!important;isolation:isolate;cursor:grab!important}
dialog.pelak-photo-viewer>[data-pelak-fullscreen="1"]>img,dialog.pelak-photo-viewer>[data-pelak-fullscreen="1"]>canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important;aspect-ratio:auto!important;margin:0!important;border:0!important;border-radius:0!important;background:#050505!important;transform-origin:center center}
dialog.pelak-photo-viewer>[data-pelak-fullscreen="1"]>img[hidden],dialog.pelak-photo-viewer>[data-pelak-fullscreen="1"]>canvas[hidden]{display:none!important}
dialog.pelak-photo-viewer .pelak-gallery-wave{display:none!important}
dialog.pelak-photo-viewer .pelak-gallery-dots{position:absolute!important;bottom:calc(16px + env(safe-area-inset-bottom))!important;left:50%!important;transform:translateX(-50%)!important;background:#101010bd!important;gap:7px!important;padding:7px 10px!important}
dialog.pelak-photo-viewer .pelak-gallery-dot{width:8px!important;height:8px!important;flex-basis:8px!important}
dialog.pelak-photo-viewer .pelak-photo-zoomed>img[data-pelak-loaded-photo]{transform:translate3d(var(--pelak-fs-x,0px),var(--pelak-fs-y,0px),0) scale(var(--pelak-fs-scale,1))!important}
dialog.pelak-photo-viewer .pelak-photo-zoomed{cursor:move!important}
`;doc.head.append(s);
 }
 const bounds=()=>{const r=media.getBoundingClientRect();return {x:r.width*(scale-1)/2,y:r.height*(scale-1)/2};};
 const clamp=(n,m)=>Math.max(-m,Math.min(m,n));
 function applyZoom(){if(scale>1.001)ensureOriginal();const b=bounds();panX=clamp(panX,b.x);panY=clamp(panY,b.y);media.classList.toggle('pelak-photo-zoomed',scale>1.001);media.style.setProperty('--pelak-fs-scale',String(scale));media.style.setProperty('--pelak-fs-x',panX+'px');media.style.setProperty('--pelak-fs-y',panY+'px');}
 function resetZoom(){cancelOriginal();scale=1;panX=panY=0;media.classList.remove('pelak-photo-zoomed');for(const k of ['--pelak-fs-scale','--pelak-fs-x','--pelak-fs-y'])media.style.removeProperty(k);}
 function zoom(next){feedback(0);scale=Math.max(1,Math.min(4,next));if(scale<=1)resetZoom();else applyZoom();}
 function points(){return [...pointers.values()];}
 function pair(){const [a,b]=points();return b?{d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2}:null;}
 function down(e){if(!dialog||control(e)||e.button!==0&&e.pointerType==='mouse')return;e.preventDefault();e.stopImmediatePropagation();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});try{media.setPointerCapture(e.pointerId);}catch{}
  if(pointers.size>=2){feedback(0);wasMulti=true;gesture=null;const p=pair();pinch={...p,scale,panX,panY};return;}
  wasMulti=false;gesture={x:e.clientX,y:e.clientY,panX,panY,anticipated:false};}
 function move(e){if(!dialog||!pointers.has(e.pointerId))return;e.preventDefault();e.stopImmediatePropagation();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size>=2&&pinch){const p=pair();scale=Math.max(1,Math.min(4,pinch.scale*p.d/pinch.d));panX=pinch.panX+p.x-pinch.x;panY=pinch.panY+p.y-pinch.y;applyZoom();return;}
  if(!gesture||wasMulti)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(scale>1.001){panX=gesture.panX+dx;panY=gesture.panY+dy;applyZoom();return;}
  if(Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.15){if(!gesture.anticipated&&Math.abs(dx)>=30){gesture.anticipated=true;anticipate(dx>0?1:-1);}feedback(dx);}
 }
 function up(e){if(!dialog||!pointers.has(e.pointerId))return;e.preventDefault();e.stopImmediatePropagation();pointers.delete(e.pointerId);const g=gesture;gesture=null;feedback(0);
  if(!wasMulti&&g&&scale<=1.001&&e.type!=='pointercancel'){const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)>=30&&Math.abs(dx)>Math.abs(dy)*1.15)step(dx>0?1:-1);}
  if(!pointers.size){pinch=null;wasMulti=false;}
 }
 function cancelTouch(e){if(dialog)e.stopImmediatePropagation();}
 function keys(e){if(!dialog)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();requestClose();return;}
  if(['ArrowLeft','ArrowRight','+','=','-','0'].includes(e.key)&&!e.target.closest?.('input,textarea,select')){e.preventDefault();e.stopImmediatePropagation();if(e.key==='ArrowLeft'||e.key==='ArrowRight'){resetZoom();step(e.key==='ArrowLeft'?1:-1);}else zoom(e.key==='0'?1:scale+(e.key==='-'?-.5:.5));}}
 function clearHistory(){clearTimeout(historyTimer);historyTimer=0;historyPending=false;historyToken=null;win.removeEventListener('popstate',onBack,true);}
 function onBack(e){if(!historyToken)return;if(e.state?.pelakFullscreenPhoto===historyToken)return;e.stopImmediatePropagation();restore();clearHistory();}
 function restore(focus=true){if(!dialog)return;const old=dialog;dialog=null;observer?.disconnect();observer=null;feedback(0);resetZoom();pointers.clear();gesture=pinch=null;delete media.dataset.pelakFullscreen;
  if(anchor?.isConnected)anchor.replaceWith(media);else media.remove();anchor=null;
  doc.removeEventListener('keydown',keys,true);for(const [k,f] of [['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',up],['touchstart',cancelTouch],['touchmove',cancelTouch],['touchend',cancelTouch],['touchcancel',cancelTouch]])media.removeEventListener(k,f,true);
  try{old.close();}catch{}old.remove();if(oldOverflow!==null){doc.body.style.overflow=oldOverflow;oldOverflow=null;}if(activeFullscreen===requestClose)activeFullscreen=null;
  if(focus&&visible()&&media.isConnected)media.focus?.({preventScroll:true});
 }
 function requestClose(focus=true){if(!dialog)return;restore(focus);
  if(historyToken&&history.state?.pelakFullscreenPhoto===historyToken){historyPending=true;try{history.back();historyTimer=win.setTimeout(clearHistory,1200);}catch{clearHistory();}}
  else clearHistory();
 }
 function open(){if(dead||dialog||historyPending||!visible()||!painted()||!media.isConnected||typeof doc.createElement('dialog').showModal!=='function')return;
  if(activeFullscreen)activeFullscreen(false);
  install();feedback(0);const r=media.getBoundingClientRect(),c=win.getComputedStyle(media);anchor=doc.createElement('div');anchor.style.cssText='display:block;width:100%;height:'+r.height+'px;flex:none;margin:'+c.margin+';';anchor.setAttribute('aria-hidden','true');media.replaceWith(anchor);
  dialog=doc.createElement('dialog');dialog.className='pelak-photo-viewer';dialog.setAttribute('aria-label','نمایش تمام صفحه عکس آگهی');dialog.dir='rtl';
  const bar=doc.createElement('div');bar.className='pelak-photo-viewer-bar';const title=doc.createElement('span');title.className='pelak-photo-viewer-title';title.textContent='تصاویر آگهی';closeButton=doc.createElement('button');closeButton.type='button';closeButton.className='pelak-photo-viewer-close';closeButton.textContent='×';closeButton.setAttribute('aria-label','بستن نمایش تمام صفحه');closeButton.onclick=()=>requestClose();
  bar.append(title,closeButton);media.dataset.pelakFullscreen='1';dialog.append(bar,media);doc.body.append(dialog);
  try{dialog.showModal();}catch{restore();return;}
  activeFullscreen=requestClose;oldOverflow=doc.body.style.overflow;doc.body.style.overflow='hidden';media.focus({preventScroll:true});ensurePending?.();dialog.addEventListener('cancel',e=>{e.preventDefault();requestClose();});
  for(const [k,f] of [['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',up],['touchstart',cancelTouch],['touchmove',cancelTouch],['touchend',cancelTouch],['touchcancel',cancelTouch]])media.addEventListener(k,f,{capture:true,passive:false});
  doc.addEventListener('keydown',keys,true);
  if(win.MutationObserver){observer=new win.MutationObserver(()=>{if(dialog&&(!anchor?.isConnected||!visible())){requestClose(false);disposeGallery();}});observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class']});}
  try{historyToken='photo-'+Date.now()+'-'+Math.random().toString(36).slice(2);history.pushState({...((history.state&&typeof history.state==='object')?history.state:{}),pelakFullscreenPhoto:historyToken},'',win.location.href);win.addEventListener('popstate',onBack,true);}catch{historyToken=null;}
 }
 // A gallery drag (including a single-photo drag or a cancelled vertical
 // movement) is never treated as a tap. Existing multi-photo swipe suppression
 // remains unchanged on the original detail and card.
 let tap=null,tapMoved=false;
 function tapStart(e){if(dialog||control(e))return;if(e.isPrimary===false||e.touches?.length>1){tapMoved=true;return;}const p=e.touches?.[0]||e;tap={x:p.clientX,y:p.clientY};tapMoved=false;}
 function tapMove(e){if(dialog||!tap)return;const p=e.touches?.[0]||e;if(e.touches?.length>1||Math.hypot(p.clientX-tap.x,p.clientY-tap.y)>8)tapMoved=true;}
 function tapCancel(){if(!dialog)tapMoved=true;}
 const tapEvents=[['pointerdown',tapStart],['pointermove',tapMove],['pointercancel',tapCancel],['touchstart',tapStart],['touchmove',tapMove],['touchcancel',tapCancel]];
 for(const [k,f] of tapEvents)media.addEventListener(k,f,{capture:true,passive:true});
 const onClick=e=>{if(!dialog&&!control(e)&&!tapMoved)open();tap=null;tapMoved=false;};
 const onKey=e=>{if(!dialog&&e.target===media&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open();}};
 install();media.classList.add('pelak-photo-fullscreen-trigger');media.tabIndex=0;media.setAttribute('aria-haspopup','dialog');media.setAttribute('aria-label','عکس آگهی؛ برای نمایش تمام صفحه لمس کنید یا کلید ورود را بزنید؛ با کشیدن یا جهت‌ها ورق بزنید');
 media.addEventListener('click',onClick);media.addEventListener('keydown',onKey);
 return {frameChanged(){if(dialog)resetZoom();},close:requestClose,dispose(){dead=true;requestClose(false);media.removeEventListener('click',onClick);media.removeEventListener('keydown',onKey);for(const [k,f] of tapEvents)media.removeEventListener(k,f,true);}};
}

function mountGallery({media,paths,signer,full=false,prime=false,visible=()=>connected(media),image=null,makeImage,counter,retry,onPaint=()=>{},onLoading=()=>{},onError=()=>{},onStart=()=>{},onDispose=()=>{},onAuthChanged=()=>{},waitForTransfer=()=>waitVisibleCover(media),initialPriority='auto',warm=true,adoptInitial=false,primeOriginals=false,initialOriginal=true}){
 if(galleries.has(media))return galleries.get(media);
 let dead=false,seq=0,current=0,displayed=-1,view=false,started=false,firstObserver,viewObserver,loadedScope=null,lastUser=0,clock=0,signAhead=null,gestureBound=false,initialAvailable=adoptInitial&&!!image;
 const entries=new Map();const doc=media.ownerDocument,win=doc.defaultView;
 function initialPending(on){if(full||!paths.length)return;media.classList.toggle('pelak-initial-photo-pending',on);if(on)media.setAttribute('aria-busy','true');else media.removeAttribute('aria-busy');}
 if(!full&&paths.length){installStyle(doc);initialPending(true);}
let drag=null,coverRetry=false,queuedStep=0,waiting=null,wave=null,pendingDirection=0,fullscreenViewer=null,upgrade=null;
 const reduced=()=>win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const wrap=i=>(i+paths.length)%paths.length;
 const active=()=>!dead&&connected(media)&&visible();const inView=()=>viewObserver?view:viewport(media);
 // Public full details use the already supported strict display-resolution
 // relay. Private/unsupported galleries retain their original path.
 const connection=win.navigator?.connection,compactLink=connection?.saveData||['slow-2g','2g','3g'].includes(connection?.effectiveType)||Number.isFinite(connection?.downlink)&&connection.downlink<2;
 const detailOptions={transform:{width:compactLink?480:640,height:compactLink?480:640,quality:68,resize:'contain'}};
 const detailPreview=Boolean(full&&paths.length&&signer.relay?.(paths[0],detailOptions)),displayOriginal=full&&!detailPreview;
 const opts=()=>detailPreview?detailOptions:previewOptions({full,connection:win.navigator?.connection,devicePixelRatio:win.devicePixelRatio});
 const scope=()=>signer.scope();
 // The directional edge follows the finger even before the next image exists.
 // The wait wave never substitutes a blank or fake image, and animates only during an actual request.
 function showWave(mode,direction){
  if(!direction||!active()||!image?.isConnected||displayed<0)return;
  if(!wave){
   if(!doc.getElementById('pelak-gallery-wave-style')){const style=doc.createElement('style');style.id='pelak-gallery-wave-style';style.textContent='.pelak-gallery-wave{position:absolute!important;inset:0!important;z-index:3;display:block!important;pointer-events:none!important;overflow:hidden!important;border-radius:inherit;--pelak-wave-angle:90deg;background:linear-gradient(var(--pelak-wave-angle),#087b9180 0%,#ffffff75 5%,#ffffff18 14%,transparent 34%);opacity:.85}.pelak-gallery-wave[hidden]{display:none!important}.pelak-gallery-wave[data-direction=left]{--pelak-wave-angle:270deg}.pelak-gallery-wave[data-mode=wait]{animation:pelak-photo-wave 1.1s ease-in-out infinite}.pelak-gallery-wave[data-mode=settle]{animation:pelak-photo-settle 95ms ease-out both}@keyframes pelak-photo-wave{0%,100%{opacity:.55}50%{opacity:1}}@keyframes pelak-photo-settle{from{opacity:.85}to{opacity:0}}@media(prefers-reduced-motion:reduce){.pelak-gallery-wave{animation:none!important}.pelak-gallery-wave[data-mode=settle]{display:none!important}}';doc.head.append(style);}
   wave=doc.createElement('span');wave.className='pelak-gallery-wave';wave.setAttribute('aria-hidden','true');media.append(wave);
  }
  wave.dataset.direction=direction>0?'right':'left';wave.dataset.mode=mode;wave.hidden=false;
 }
 function hideWave(){if(wave)wave.hidden=true;}
 function setWait(i,direction=0){
  pendingDirection=direction;
  if(!waiting){
   if(!doc.getElementById('pelak-gallery-wait-style')){const style=doc.createElement('style');style.id='pelak-gallery-wait-style';style.textContent='.pelak-gallery-next-wait{position:absolute;z-index:6;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;width:25px;height:25px;box-sizing:border-box;border-radius:50%;background:#087b9180;pointer-events:none}.pelak-gallery-next-wait[hidden]{display:none!important}.pelak-gallery-next-wait>span{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;border:0!important}.pelak-gallery-next-wait::before{content:"";box-sizing:border-box;width:17px;height:17px;border:2px solid #ffffff99;border-top-color:#5ce294;border-radius:50%;animation:pelak-photo-wait .8s linear infinite}@keyframes pelak-photo-wait{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.pelak-gallery-next-wait::before{animation:none}}';doc.head.append(style);}
   waiting=doc.createElement('span');waiting.className='pelak-gallery-next-wait';waiting.setAttribute('role','status');waiting.setAttribute('aria-live','polite');waiting.setAttribute('aria-atomic','true');waiting.append(doc.createElement('span'));media.append(waiting);
  }
  waiting.firstElementChild.textContent='در حال دریافت عکس '+number(i+1);waiting.setAttribute('aria-label',waiting.firstElementChild.textContent);waiting.hidden=false;media.setAttribute('aria-busy','true');showWave('wait',direction);
 }
 function clearWait(){if(waiting)waiting.hidden=true;pendingDirection=0;media.removeAttribute('aria-busy');hideWave();}

 const valid=e=>e&&e.scope!==null&&scope()===e.scope&&Date.now()-e.time<120000;
 // Full-size bytes are requested only by deliberate fullscreen zoom, not
 // initial rendering or neighbor prefetch. Keep the display frame visible.
 function cancelOriginal(){const job=upgrade;if(!job)return;upgrade=null;job.cancelled=true;job.cancelTransfer?.();}
 async function ensureOriginal(){
  if(!detailPreview||displayed<0||!active()||!image?.naturalWidth)return;
  const i=displayed,entry=entries.get(i),before=image,identity=scope();if(!entry||entry.original||upgrade)return;
  const job={i,entry,before,cancelled:false};upgrade=job;
  const live=()=>upgrade===job&&!job.cancelled&&active()&&displayed===i&&image===before&&entries.get(i)===entry&&(identity===null||scope()===identity);
  const bounded=(task,ms)=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('image timeout')),ms);Promise.resolve(task).then(v=>{clearTimeout(t);resolve(v);},e=>{clearTimeout(t);reject(e);});});
  try{
   let url;
   try{url=await bounded(signer.sign(paths[i],undefined),5000);}catch{if(live())url=signer.relay?.(paths[i]);}
   if(!url||!live())return;
   const im=makeImage?makeImage():doc.createElement('img');im.loading='eager';im.decoding='async';im.draggable=false;im.fetchPriority='high';
   await new Promise((resolve,reject)=>{let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(t);im.onload=im.onerror=null;if(ok)resolve();else{im.removeAttribute('src');reject(Error('original unavailable'));}};const t=setTimeout(()=>finish(false),12000);job.cancelTransfer=()=>finish(false);im.onload=()=>finish(true);im.onerror=()=>finish(false);im.src=url;if(im.complete&&im.naturalWidth)finish(true);});
   if(im.decode)try{await bounded(im.decode(),2000);}catch{}
   if(!live()||!im.naturalWidth)return;
   im.alt=before.alt;im.hidden=false;for(const key of ['pelakLoadedPhoto','pelakFrame'])im.dataset[key]=before.dataset[key];im.dataset.pelakOriginal='1';
   before.replaceWith(im);image=im;revokeEntry(entry);entry.img=im;entry.original=true;
  }catch{/* Preview remains usable when original is unavailable. */}
  // Do not repeat a failed original on every pinch event. Close/reset or a
  // new frame releases this attempt and permits a fresh explicit zoom.
 }
 function cancelOtherPending(target){if(detailPreview)for(const [j,e] of entries)if(j!==displayed&&j!==target&&!e.ready)evict(j);}
 function revokeEntry(e){if(e?.objectURL){win.URL?.revokeObjectURL(e.objectURL);e.objectURL=null;}}
 function evict(i){const e=entries.get(i);if(!e)return;if(drag?.neighbor===e.img)feedback(0);prepared.delete(e);entries.delete(i);e.cancel=true;e.cancelTransfer?.();revokeEntry(e);if(media.dataset.pelakPreparedFrame===String(i))delete media.dataset.pelakPreparedFrame;}
 function trim(){for(const [i,e] of entries)if(i!==displayed&&i!==current)evict(i);}
 function clearWarm(){clock++;for(const i of [...entries.keys()])if(i!==displayed&&i!==current)evict(i);}
 function build(i,priority,force=false,speculative=false){
  let e=entries.get(i);if(!force&&valid(e)){e.priority=priority;if(e.img)e.img.fetchPriority=priority;return e;}
  if(e)evict(i);
  e={scope:scope(),time:Date.now(),img:null,cancel:false,priority,relayAttempted:false,speculative,original:false};entries.set(i,e);
  e.evict=()=>{if(entries.get(i)===e&&i!==displayed&&i!==current)evict(i);};
  const bounded=(task,ms)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('image connection timeout')),ms);Promise.resolve(task).then(v=>{clearTimeout(timer);resolve(v);},err=>{clearTimeout(timer);reject(err);});});
  const fetchImage=async(original,useRelay=false)=>{
   const o=original?undefined:opts();let url;
   try{const signature=useRelay?Promise.resolve(signer.relay?.(paths[i],o)):signer.sign(paths[i],o,force),earlyImage=useRelay?signer.takeEarlyRelay?.(paths[i],o,signer.relay?.(paths[i],o)):signer.takeEarlyImage?.(paths[i],o);url=await (signer.relay?.(paths[i])?bounded(signature,5000):signature);if(!url)throw Error('photo unavailable');if(e.cancel||!active()||e.scope!==null&&e.scope!==scope())throw Error('gallery inactive');
    if(i===0&&e.priority!=='high')await waitForTransfer();
    if(e.cancel||!active())throw Error('gallery inactive');
    if(earlyImage){try{const warmed=await (signer.relay?.(paths[i])?bounded(earlyImage,useRelay?8000:6000):earlyImage);if(warmed?.naturalWidth&&warmed.src===new URL(url,doc.baseURI).href&&!e.cancel&&active()&&(e.scope===null||e.scope===scope())){e.img=warmed;e.original=original;return warmed;}}catch(err){if(!e.cancel&&active()&&e.priority==='high'&&i===current&&signer.relay?.(paths[i]))throw err;}}
    let loadURL=url;
    // For same-origin authorized detail variants, abort the actual HTTP
    // transfer on rapid opposite swipes/disposal (detached <img> cancellation
    // is not reliable). The strict server relay already caps public bytes.
    if(detailPreview&&!original&&useRelay&&win.fetch&&win.AbortController&&win.URL?.createObjectURL&&new URL(url,doc.baseURI).origin===win.location.origin){
     const control=new win.AbortController(),timer=setTimeout(()=>control.abort(),8000);e.cancelTransfer=()=>control.abort();
     try{const response=await win.fetch(url,{signal:control.signal,credentials:'omit',cache:'no-store'});
      const type=(response.headers.get('content-type')||'').split(';')[0].toLowerCase();if(!response.ok||!['image/jpeg','image/png','image/webp','image/avif'].includes(type)||Number(response.headers.get('content-length'))>512*1024)throw Error('preview unavailable');
      let blob;if(response.body?.getReader){const reader=response.body.getReader(),chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512*1024){await reader.cancel();throw Error('preview too large');}chunks.push(value);}}finally{reader.releaseLock();}blob=new win.Blob(chunks,{type});}else blob=await response.blob();
      if(!blob.size||blob.size>512*1024||e.cancel||!active())throw Error('preview unavailable');e.objectURL=win.URL.createObjectURL(blob);loadURL=e.objectURL;
     }finally{clearTimeout(timer);}
    }
    const candidate=makeImage?makeImage():doc.createElement('img');e.img=candidate;if(detailPreview&&!original)candidate.dataset.pelakDisplayPreview='1';candidate.loading='eager';candidate.decoding='async';candidate.draggable=false;candidate.fetchPriority=e.priority;
    await new Promise((resolve,reject)=>{let settled=false;const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);candidate.onload=candidate.onerror=null;if(ok)resolve();else{candidate.removeAttribute('src');reject(Error('image load'));}};const timer=signer.relay?.(paths[i])?setTimeout(()=>finish(false),useRelay?(original?12000:8000):6000):null;candidate.onload=()=>finish(true);candidate.onerror=()=>finish(false);if(speculative||detailPreview)e.cancelTransfer=()=>finish(false);candidate.src=loadURL;if(candidate.complete&&candidate.naturalWidth)finish(true);});
    if(candidate.decode)try{const decoding=candidate.decode();await (signer.relay?.(paths[i])?bounded(decoding,2000):decoding);}catch{if(!candidate.naturalWidth)throw Error('image decode');}
    if(e.cancel||!active()||e.scope!==null&&e.scope!==scope()||!candidate.naturalWidth)throw Error('gallery inactive');
    e.original=original;return candidate;
   }catch(err){revokeEntry(e);if(!e.cancel&&active())signer.invalidate(paths[i],o);if(!e.cancel&&active()){if(!useRelay&&!e.relayAttempted&&e.priority==='high'&&i===current&&signer.relay?.(paths[i])){e.relayAttempted=true;try{return await fetchImage(original,true);}catch{}}if(!original&&!useRelay&&e.priority==='high'&&i===current)return fetchImage(true);}throw err;}
  };
  if(initialAvailable&&i===0&&!force&&image?.getAttribute('src')){
   initialAvailable=false;e.img=image;e.original=initialOriginal;
   e.task=new Promise((resolve,reject)=>{let timer=null,settled=false;const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);image.removeEventListener('load',loaded);image.removeEventListener('error',failed);if(ok)resolve(image);else reject(Error('cover unavailable'));};const loaded=()=>finish(true),failed=()=>finish(false);if(image.complete){finish(Boolean(image.naturalWidth));return;}image.addEventListener('load',loaded,{once:true});image.addEventListener('error',failed,{once:true});if(signer.relay?.(paths[i]))timer=setTimeout(failed,6000);}).then(async im=>{if(im.decode)try{const decoding=im.decode();await (signer.relay?.(paths[i])?bounded(decoding,2000):decoding);}catch{}if(!im.naturalWidth)throw Error('cover unavailable');return im;}).catch(()=>{if(!e.cancel&&active()&&!e.relayAttempted&&e.priority==='high'&&i===current&&signer.relay?.(paths[i])){e.relayAttempted=true;if(!image.naturalWidth)image.removeAttribute('src');return fetchImage(displayOriginal,true).catch(()=>fetchImage(displayOriginal));}return fetchImage(displayOriginal);}).then(img=>{e.ready=true;return img;});
  }else{
   // Begin with the existing public, revalidated bounded preview, not a series
   // of direct signing and transfer timeouts. Originals remain detail-only
   // except recovery from a genuine visible preview failure.
   const firstRelay=!displayOriginal&&(!force||detailPreview)&&!signer.hasDirectEarly?.(paths[i],opts())&&signer.relay?.(paths[i],opts());
   if(firstRelay){e.relayAttempted=true;e.task=fetchImage(false,true).catch(err=>{if(e.cancel||!active()||e.speculative&&!inView())throw err;return fetchImage(false);}).then(img=>{e.ready=true;return img;});}
   else e.task=fetchImage(displayOriginal).then(img=>{e.ready=true;return img;});
  }
  e.task.catch(()=>{if(entries.get(i)===e)evict(i);});
  return e;
 }
 function schedule(i){
  if(!active()||!warm||paths.length<2||!canWarm(media,inView())||scope()===null)return;
  const targets=[...new Set([wrap(i+1),...(detailPreview&&lookLimit(doc)?[wrap(i-1)]:[])])].filter(j=>!valid(entries.get(j)));if(!targets.length)return;
  const ticket=++clock;
  for(const next of targets){if(warmQueue.length>=40)warmQueue.splice(0,warmQueue.length-39);warmQueue.push({valid:()=>active()&&ticket===clock&&displayed===i&&canWarm(media,inView()),work:async()=>{if(!active()||displayed!==i||ticket!==clock||!canWarm(media,inView()))return;const e=build(next,'low');reserve(e);await e.task;if(!e.cancel&&active()&&e.ready&&entries.get(next)===e&&next!==displayed)media.dataset.pelakPreparedFrame=String(next);}});}
  pump();
 }
 function feedback(dx){
  if(!dx||!active()||displayed<0||!image?.isConnected||paths.length<2){
   if(drag){drag.image.style.transform=drag.transform;drag.image.style.transition=drag.transition;if(drag.neighbor){drag.neighbor.remove();drag.neighbor.style.cssText=drag.neighborStyle;drag.neighbor.removeAttribute('aria-hidden');}drag=null;}if(waiting&&!waiting.hidden)showWave('wait',pendingDirection);else hideWave();return;
  }
  showWave('drag',dx);if(reduced())return;
  const width=media.getBoundingClientRect().width;if(!width)return;
  const target=wrap(displayed+(dx>0?1:-1)),e=entries.get(target),neighbor=valid(e)&&e.ready&&e.img?.complete&&e.img.naturalWidth?e.img:null;
  if(!drag||drag.image!==image||drag.neighbor!==neighbor){feedback(0);drag={image,transform:image.style.transform,transition:image.style.transition,neighbor,neighborStyle:neighbor?.style.cssText};if(neighbor){const r=image.getBoundingClientRect(),b=media.getBoundingClientRect(),fit=win.getComputedStyle(image).objectFit;neighbor.style.cssText='position:absolute;pointer-events:none;left:'+(r.left-b.left)+'px;top:'+(r.top-b.top)+'px;width:'+r.width+'px;height:'+r.height+'px;max-width:none;max-height:none;object-fit:'+fit+';z-index:1;transition:none;';neighbor.setAttribute('aria-hidden','true');neighbor.hidden=false;media.append(neighbor);}}
  // Never drag the old image into an empty slot and snap it back when a slow next photo is still decoding.
  // The directional wave acknowledges intent until a real decoded neighbor can move with the finger.
  const shift=neighbor?Math.sign(dx)*Math.min(Math.abs(dx),width):0;
  showWave('drag',dx);if(neighbor){image.style.transition='none';image.style.transform='translate3d('+shift+'px,0,0)';}
  if(neighbor)neighbor.style.transform='translate3d('+(shift+(dx<0?width:-width))+'px,0,0)';
 }
 function paint(i,candidate,e,n,direction=0){
  if(!active()||n!==seq||e.cancel||e.scope!==null&&e.scope!==scope())return;
  feedback(0);const old=displayed,oldEntry=entries.get(old);if(old!==i)cancelOriginal();candidate.hidden=false;candidate.alt='عکس '+number(i+1)+' از '+number(paths.length)+' آگهی';
  candidate.dataset.pelakLoadedPhoto=paths[i];candidate.dataset.pelakFrame=String(i);
  if(image?.parentNode===media&&image!==candidate)image.replaceWith(candidate);else if(!candidate.isConnected)media.prepend(candidate);
  image=candidate;displayed=i;loadedScope=e.scope;clearWait();releaseCover(media);if(i===0){coverDone(media);if(!full&&scope()!==null&&signer.relay?.(paths[0],opts()))decodedCover(media,Date.now()-e.time);}prepared.delete(e);if(media.dataset.pelakPreparedFrame===String(i))delete media.dataset.pelakPreparedFrame;paintGalleryDots(counter,i,paths.length);
  if(old>=0&&old!==i&&direction&&!reduced())showWave('settle',direction);
  if(retry)retry.hidden=true;initialPending(false);media.classList.remove('pelak-image-waiting');fullscreenViewer?.frameChanged();onPaint(candidate,i,old);
  // One previous frame (bounded globally) makes reverse swipe instant. No duplicate download.
  if(oldEntry&&old!==i&&valid(oldEntry)&&(!detailPreview||[wrap(i-1),wrap(i+1)].includes(old)))reserve(oldEntry);
  // Retain a recently viewed first frame within the same six-entry global prepared budget.
  for(const [j] of entries)if(detailPreview?![i,wrap(i-1),wrap(i+1)].includes(j):j!==0&&j!==i&&j!==old&&j!==wrap(i+1))evict(j);
  schedule(i);if(queuedStep){const delta=queuedStep;queuedStep=0;queueMicrotask(()=>step(delta));}
 }
 async function choose(next,force=false,manual=true,direction=0,speculative=false){
  if(!active()||!paths.length)return;
  started=true;firstObserver?.disconnect();if(primeOriginals&&!detailPreview&&seq===0)signer.primeOriginals?.(paths);current=Math.max(0,Math.min(paths.length-1,next));const n=++seq,i=current;
  if(manual){lastUser=Date.now();clock++;if(detailPreview){cancelOriginal();cancelOtherPending(i);}}
  if(retry)retry.hidden=true;
  const old=entries.get(i);
  // Cached decoded image is swapped synchronously, including its counter.
  if(!force&&valid(old)&&old.img?.complete&&old.img.naturalWidth&&old.ready){paint(i,old.img,old,n,direction);return;}
  if(displayed<0)initialPending(true);if(manual)setWait(i,direction);onLoading(i,displayed);if(displayed<0&&inView())visiblePending.add(media);const priority=manual||inView()||full?'high':initialPriority==='high'?'high':'low';const e=build(i,priority,force,speculative);if(i===0&&!full&&displayed<0)coverStart(media,speculative?cancelLook:null);
  if(full&&!detailPreview&&paths.length>1&&scope()!==null&&canWarm(media,viewport(media))){const nextIndex=wrap(i+1);if(signAhead!==nextIndex){signAhead=nextIndex;void signer.sign(paths[nextIndex],undefined).catch(()=>{});}}
  try{const img=await e.task;e.ready=true;paint(i,img,e,n,direction);}catch{if(active()&&n===seq){queuedStep=0;clearWait();releaseCover(media);if(i===0)coverDone(media);if(e.speculative&&!inView()){started=false;return;}if(displayed<0)initialPending(false);if(retry)retry.hidden=false;onError(i,displayed);}}finally{if(i===0&&n===seq)coverDone(media);}
 }
 function anticipate(delta){
  if(displayed<0||!active()||!canWarm(media,inView())||scope()===null||paths.length<2)return;
  const target=wrap(displayed+delta);if(valid(entries.get(target)))return;
  // A genuinely horizontal, threshold-sized gesture may start its intended photo
  // before finger-up. No second direction, preload for all cards, or extra network on Save-Data.
  cancelOtherPending(target);const e=build(target,'high');reserve(e);
 }
 function step(delta){if(paths.length<2)return;
  if(displayed<0){queuedStep=delta;setWait(current,delta);if(!entries.has(current))void choose(current,true,true);return;}
  // Repeated swipes while a photo is in flight do not silently jump over another frame.
  const next=wrap(displayed+delta);if(next===current&&displayed!==current&&entries.has(next))return;
  if(next!==displayed)void choose(next,false,true,delta);
 }
 function cancelLook(){const e=entries.get(0);if(!e?.speculative||viewport(media)||displayed>=0)return;seq++;clock++;evict(0);started=false;releaseCover(media);coverDone(media);}
 function dispose(){if(dead)return;cancelOriginal();initialPending(false);fullscreenViewer?.dispose();coverDone(media);feedback(0);clearWait();queuedStep=0;dead=true;seq++;clock++;releaseCover(media);firstObserver?.disconnect();viewObserver?.disconnect();for(const i of [...entries.keys()])evict(i);galleries.delete(media);gallerySet.delete(ctl);unsubscribe?.();onDispose();}
 function authChanged(){cancelOriginal();initialPending(false);fullscreenViewer?.close(false);coverDone(media);feedback(0);clearWait();queuedStep=0;coverRetry=false;seq++;clock++;onAuthChanged();for(const i of [...entries.keys()])evict(i);loadedScope=null;displayed=-1;if(image){image.removeAttribute('src');image.hidden=true;}if(active()){releaseCover(media);if(retry)retry.hidden=false;onError(current,-1);if(scope()!==null&&inView())void choose(current,false,false);}}
 function updatePaths(next){if(!Array.isArray(next)||!next.length||next[0]!==paths[0]||dead)return false;paths.splice(0,paths.length,...next.slice(0,8));paintGalleryDots(counter,Math.max(0,displayed),paths.length);if(paths.length>1&&!gestureBound){bindGesture(media,step,feedback,anticipate);gestureBound=true;}if(displayed>=0)schedule(displayed);return true;}
 const ctl={choose,step,dispose,authChanged,updatePaths,scope:()=>loadedScope,loaded:()=>displayed,image:()=>image,cover(path){
  // Only a still-authorized decoded first frame from this active public gallery.
  const e=entries.get(0);return !dead&&active()&&path===paths[0]&&valid(e)&&e.ready&&e.img?.complete&&e.img.naturalWidth?e.img:null;
 }};const unsubscribe=signer.subscribe?.(ctl);
 galleries.set(media,ctl);gallerySet.add(ctl);ctl.media=media;
 if(retry)retry.onclick=()=>void choose(current,true,true);
 paintGalleryDots(counter,0,paths.length);
 if(paths.length>1){bindGesture(media,step,feedback,anticipate);gestureBound=true;}
 if(full&&paths.length)fullscreenViewer=mountFullscreen({media,visible,image:()=>image,loaded:()=>displayed,step,feedback,anticipate,disposeGallery:dispose,ensureOriginal,cancelOriginal,ensurePending:()=>{if(displayed<0&&started&&entries.has(current))setWait(current,0);}});
 const canLook=()=>!full&&!prime&&!started&&active()&&scope()!==null&&Boolean(signer.relay?.(paths[0],opts()))&&!signer.hasDirectEarly?.(paths[0],opts());
 function start(entry,speculative=false){if(started||!active()||!media.getClientRects().length||speculative&&!canLook())return false;started=true;view=viewport(media);if(image)image.fetchPriority=view?'high':'low';onStart(entry);void choose(0,false,false,0,speculative&&!view);return true;}
 if(paths.length){
  if(typeof win.IntersectionObserver==='function'){
   viewObserver=watch(doc,media,'view',x=>{view=x.isIntersecting;if(view){if(!started)start(x);else if(displayed>=0)schedule(displayed);else if(entries.get(current)&&!entries.get(current).ready)visiblePending.add(media);else if(!entries.has(current)&&!coverRetry&&scope()!==null){coverRetry=true;void choose(current,false,false);}const pending=entries.get(current);if(pending){pending.priority='high';pending.speculative=false;coverPromote(media);if(pending.img)pending.img.fetchPriority='high';}coverWaits.get(media)?.();}else{releaseCover(media);clearWarm();}});
   if(full||prime)queueMicrotask(()=>start());else firstObserver=watch(doc,media,'near',(e,speculative)=>{if(e.isIntersecting&&start(e,speculative)){firstObserver?.disconnect();return true;}return false;},canLook);
  }else queueMicrotask(()=>start());
 }
 return ctl;
}
function prune(){for(const ctl of gallerySet)if(!connected(ctl.media))ctl.dispose();}
const sharedCSS=`
.pelak-initial-photo-pending>.pelak-category-card-fallback,.pelak-initial-photo-pending>svg,.pelak-initial-photo-pending .pelak-gallery-dots{visibility:hidden!important}
.pelak-initial-photo-pending{background:#eaf0f2!important}
.pelak-initial-photo-pending::after{content:'';position:absolute;box-sizing:border-box;top:calc(50% - 12px);left:calc(50% - 12px);width:24px;height:24px;border:2px solid #c8d6de;border-top-color:#16836b;border-radius:50%;pointer-events:none;animation:pelak-initial-photo-spin .85s linear infinite}
@keyframes pelak-initial-photo-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.pelak-initial-photo-pending::after{animation:none}}


/* One compact shared card, including the approved right-side photo and combined action row.
   Existing grid IDs in :is keep the canonical shell ahead of legacy card-specific rules. */
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card{
 box-sizing:border-box;display:grid!important;grid-template-columns:minmax(0,42%) minmax(0,1fr)!important;align-items:start;gap:0!important;min-width:0;padding:8px!important;border:1px solid #dfe7ed!important;border-radius:16px!important;box-shadow:none!important;overflow:hidden;transform:none!important;background:#fff
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card>.pelak-shared-card-media{
 grid-column:1;grid-row:1;position:relative;display:grid;place-items:center;overflow:hidden;background:#eaf0f2;width:100%!important;height:auto!important;min-height:0!important;max-height:none!important;aspect-ratio:1/1!important;border-radius:12px!important;margin:0!important;isolation:isolate
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-media>img{
 position:absolute;inset:0;width:100%;height:100%;object-fit:cover!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card.pelak-category-card--store .pelak-shared-card-media>img{object-fit:contain!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card>.pelak-shared-card-body{
 grid-column:2;grid-row:1;min-width:0;padding:2px 0!important;padding-inline-start:10px!important;overflow:visible!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-body h3{
 margin:0 0 3px!important;font-size:clamp(14px,3.8vw,16px)!important;font-weight:850!important;line-height:1.55!important;color:#0b6174!important;white-space:normal!important;overflow-wrap:anywhere;overflow:visible!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-body :is(.price,strong){
 font-variant-numeric:tabular-nums;color:#0b6174!important;font-size:clamp(16px,4.6vw,19px)!important;line-height:1.45!important;white-space:normal!important;overflow-wrap:anywhere;overflow:visible!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-body :is(p,.meta,time,.pelak-publish-time,.psr-meta,.pelak-fav-item-content small){
 white-space:normal!important;overflow-wrap:anywhere;overflow:visible!important;text-overflow:clip!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-body :is(time,.pelak-publish-time){font-size:11px!important;line-height:1.45!important;margin:4px 0 0!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-body :is(.specs,.pelak-category-chips){display:flex;flex-wrap:wrap;gap:4px!important;min-width:0;padding:2px 0!important;margin:3px 0!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-body :is(.specs,.pelak-category-chips) span{max-width:100%;white-space:normal!important;overflow-wrap:anywhere}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-body .price-row{border:0!important;margin:4px 0!important;padding:0!important;min-width:0}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card>.pelak-shared-card-footer{
 grid-column:1/-1;grid-row:2;display:flex!important;align-items:center;justify-content:space-between;flex-wrap:wrap;column-gap:4px;row-gap:2px;min-width:0;margin:8px 0 0!important;padding:5px 0 0!important;border-top:1px solid #e1e7ed;background:#fff;direction:inherit
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-actions{
 display:flex!important;flex:1 1 100%;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:4px!important;min-width:0;max-width:100%;padding:0!important;margin:0!important;border:0!important;background:transparent!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-footer--social .pelak-shared-card-actions{
 flex:0 1 auto
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-actions :is(.pelak-card-open,.pelak-category-open,.pelak-fav-details){
 display:inline-flex!important;align-items:center;justify-content:center;flex:0 1 auto!important;min-height:44px!important;min-width:92px!important;max-width:100%;width:auto!important;margin:0!important;padding:5px 4px!important;border:1px solid #dcefe4!important;border-radius:10px!important;background:#e4f4eb!important;font-size:13px!important;font-weight:800!important;line-height:1.4!important;color:#0b7842!important;white-space:normal!important;overflow-wrap:anywhere;text-align:center
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-actions .pelak-short-open::after{content:'';display:block;width:6px;height:6px;flex:none;margin-inline-start:5px;border-left:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg)}
html[dir=ltr] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-actions .pelak-short-open::after{transform:rotate(225deg)}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-actions :is(.pelak-card-open,.pelak-category-open,.pelak-fav-details):hover{background:#d6efdf!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-actions :is(button,a):focus-visible{outline:2px solid #145365;outline-offset:-2px}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar){
 display:flex!important;direction:ltr;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:0!important;flex:0 1 auto;min-width:0;max-width:100%;min-height:44px;padding:0!important;margin:0!important;border:0!important;order:0!important;background:white;color:#0b6174
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) :is(.pelak-feed-social-slot,.pelak-category-social-host:not([hidden])){
 min-width:0;max-width:100%;flex:0 1 auto
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) :is(.ps-feed-bar,.ps-bar){
 display:flex;flex-wrap:wrap!important;align-items:center;gap:0!important;min-width:0
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) button{
 display:inline-flex!important;position:static!important;align-items:center;justify-content:center;gap:2px!important;min-height:44px!important;min-width:44px!important;width:auto!important;margin:0!important;padding:4px 3px!important;border:0!important;background:transparent!important;box-shadow:none!important;border-radius:7px!important;color:#0b6174!important;transform:none!important;line-height:1!important;backdrop-filter:none!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) button svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) .ps-action-count{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) :is(.ps-feed-bar,.ps-bar) button[aria-pressed=true]:first-child{color:#e33c54!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) :is(.ps-feed-bar,.ps-bar) button[aria-pressed=true]:first-child svg{fill:currentColor}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) :is(.ps-feed-bar,.ps-bar) button[aria-pressed=true]:nth-child(2){color:#64748b!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) .ps-note:empty{display:none!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) .ps-note:not(:empty){white-space:normal!important;overflow-wrap:anywhere;max-width:100%!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) :is(.pelak-bookmark,.pelak-category-bookmark-shared){margin:0!important;font-size:0!important;min-width:44px!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) .pelak-category-bookmark-shared[aria-pressed=true] svg{fill:currentColor}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) :is(article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-social,.pelak-detail-socialbar) button:focus-visible{outline:2px solid #145365;outline-offset:-2px}
html[dir] body .pelak-detail-socialbar{direction:ltr!important;justify-content:flex-start!important;width:100%;margin:8px 0!important;overflow-wrap:anywhere;}
html[dir] body .pelak-detail-socialbar :is(.ps-feed-bar,.ps-bar){direction:ltr!important}
html[dir] body .pelak-detail-socialbar .pelak-bookmark{inset:auto!important;-webkit-backdrop-filter:none!important;height:44px!important}
html[dir] body .pelak-detail-socialbar .pelak-category-social-host:not([hidden]){flex:0 1 auto;grid-column:auto}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-media :is(.pelak-photo-count,.pelak-card-count){position:absolute;bottom:8px;left:50%;transform:translateX(-50%);white-space:nowrap;line-height:1.4;padding:3px 7px!important;font-size:11px!important;z-index:4}
/* Five intrinsic, non-wrapping slots. Counts never participate in sizing.
   The same SVG positions exist before the first network response. */
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-footer--social .pelak-shared-card-actions{flex:0 0 auto}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable{
 display:grid!important;grid-template-columns:repeat(5,minmax(44px,1fr));grid-template-rows:44px;grid-auto-rows:auto;align-items:center;justify-items:center;gap:0!important;direction:ltr!important;width:220px!important;flex:0 0 220px!important;min-width:220px!important;max-width:100%!important
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable:is(.pelak-detail-socialbar){width:220px!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is(.pelak-feed-social-slot,.pelak-category-social-host,.ps-feed-bar,.ps-bar,.pelak-store-card-social):not([hidden]){display:contents!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable [hidden]{display:none!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable .pelak-social-skeleton{display:none!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is(button,.pelak-social-reserved){
 box-sizing:border-box;position:relative!important;inset:auto!important;grid-row:1;display:grid!important;place-items:center;justify-items:center;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;padding:0!important;margin:0!important;gap:0!important;flex:none!important;align-self:center;justify-self:center
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable .pelak-social-reserved{pointer-events:none;color:#0b6174;opacity:.5}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is(button,.pelak-social-reserved) svg{position:absolute!important;left:calc(50% - 10.5px)!important;top:5px!important;width:21px!important;height:21px!important;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable .ps-action-count{position:absolute;top:29px;left:0;right:0;max-width:44px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;line-height:12px;text-align:center;direction:ltr;pointer-events:none}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is([data-action=like],[data-social-slot=like]){grid-column:1}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is([data-action=dislike],[data-social-slot=dislike]){grid-column:2}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is([data-action=comments],[data-social-slot=comments]){grid-column:3}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is(.pelak-feed-share,.pelak-category-share:not(.pelak-category-bookmark-shared),[data-social-slot=share]){grid-column:4}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is(.pelak-bookmark,.pelak-category-bookmark-shared,[data-action=bookmark],[data-social-slot=bookmark]){grid-column:5}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable .pelak-bookmark::after{position:absolute;top:5px;left:calc(50% - 10.5px);width:21px!important;height:21px!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is(.ps-note,.pelak-category-share-note,input){grid-column:1/-1;grid-row:auto;justify-self:stretch}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable .pelak-category-share-note:empty{display:none!important}
/* At small widths reserve the CTA separately, independent of social hydration. */
@media(max-width:350px){
 html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-footer--social .pelak-shared-card-actions{flex:1 1 100%;width:100%}
 html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-shared-card-footer--social .pelak-shared-card-actions :is(.pelak-card-open,.pelak-category-open){flex:1 1 100%!important;width:100%!important}
 html[dir] :is(body,#carsGrid,.pelak-global-car-grid) article.pelak-shared-public-card.pelak-compact-card .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable{flex:1 1 100%!important;width:100%!important}
}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable [hidden]{display:none!important}
html[dir] :is(body,#carsGrid,.pelak-global-car-grid) .pelak-social-stable.pelak-social-stable.pelak-social-stable.pelak-social-stable :is([data-action=like],.pelak-category-bookmark-shared)[aria-pressed=true] svg{fill:currentColor}
.pelak-shared-card-media.pelak-gallery-gesture{touch-action:pan-y pinch-zoom;cursor:grab;user-select:none;-webkit-user-select:none}
`;
function installStyle(doc){if(doc.getElementById('pelak-shared-card-style'))return;const el=doc.createElement('style');el.id='pelak-shared-card-style';el.textContent=sharedCSS;doc.head.append(el);}
function assemble({card,media,body,actions,social}){
 installStyle(card.ownerDocument);card.classList.add('pelak-shared-public-card','pelak-compact-card');media.classList.add('pelak-shared-card-media');body.classList.add('pelak-shared-card-body');
 if(actions)actions.classList.add('pelak-shared-card-actions');if(social){social.classList.add('pelak-shared-card-social');reserveSocial(social);}
 card.append(media,body);
 // Move only existing, genuine actions into one responsive row. No new social controls or requests.
 if(actions||social){const footer=card.ownerDocument.createElement('div');footer.className='pelak-shared-card-footer'+(social?' pelak-shared-card-footer--social':'');if(actions)footer.append(actions);if(social)footer.append(social);card.append(footer);}
 return card;
}
// All genuine telephone links share one compact, accessible action. The existing caller validates and sets href.
function reserveSocial(bar,share){
 if(!bar)return ()=>{};
 if(bar.classList.contains('pelak-social-stable'))return ()=>{};
 bar.classList.add('pelak-social-stable');
 const icons={like:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',dislike:'M7 3v12m0-12H3v12h4m0-12h11a2 2 0 0 1 2 2l-1 8a2 2 0 0 1-2 2h-4l1 5a2 2 0 0 1-3 1l-4-6',comments:'M21 11.5a9 9 0 0 1-9 9c-1.8 0-3.5-.5-5-1.5l-4 1 1-4a9 9 0 1 1 17-4.5Z',share:'M22 2 7 11l-5-2 20-7ZM22 2l-7 20-4-10M11 12l11-10',bookmark:'M6 3h12v18l-6-4-6 4z'};
 const doc=bar.ownerDocument,ns='http://www.w3.org/2000/svg',fallbacks=new Map();
 for(const [key,path] of Object.entries(icons)){
  const n=doc.createElement('span');n.className='pelak-social-reserved';n.dataset.socialSlot=key;n.setAttribute('aria-hidden','true');
  const svg=doc.createElementNS(ns,'svg'),p=doc.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',path);svg.append(p);n.append(svg);fallbacks.set(key,n);bar.append(n);
 }
 const selectors={like:'[data-action=like]',dislike:'[data-action=dislike]',comments:'[data-action=comments]',share:'.pelak-feed-share,.pelak-category-share:not(.pelak-category-bookmark-shared)',bookmark:'.pelak-bookmark,.pelak-category-bookmark-shared,[data-action=bookmark]'};
 const visible=b=>{for(let node=b;node&&node!==bar;node=node.parentElement){if(node.hidden||node.style.display==='none')return false;}return true;};
 function sync(){for(const [key,n] of fallbacks){const present=[...bar.querySelectorAll(selectors[key])].some(visible);n.hidden=present;if(present)n.classList.remove('pelak-social-reserved');else n.classList.add('pelak-social-reserved');}}
 // All changes are local to this row: no remote requests, polling or hydration timers.
 const observer=new MutationObserver(records=>{if(records.some(r=>!fallbacks.has(r.target.dataset?.socialSlot)))sync();});
 observer.observe(bar,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','style']});sync();
 // Existing callbacks mean hydration settled, not that every control is available.
 // Keep the five slots even if a capability is unavailable or authentication refreshes.
 return sync;
}
function phoneButton(link,label='تماس تلفنی'){
 if(!link||!/^tel:\+?[0-9]{3,15}$/.test(link.getAttribute('href')||''))return link;
 const doc=link.ownerDocument,ns='http://www.w3.org/2000/svg';
 if(!doc.getElementById('pelak-phone-button-style')){const style=doc.createElement('style');style.id='pelak-phone-button-style';style.textContent='html body a.pelak-phone-button.pelak-phone-button.pelak-phone-button{display:inline-flex!important;align-items:center!important;justify-content:center!important;box-sizing:border-box!important;width:48px!important;height:48px!important;min-width:48px!important;min-height:48px!important;max-width:48px!important;flex:0 0 48px!important;padding:0!important;margin:0!important;border:0!important;border-radius:12px!important;background:#13853f!important;color:#fff!important;text-decoration:none!important;vertical-align:middle;line-height:1!important;box-shadow:none!important}html body a.pelak-phone-button.pelak-phone-button.pelak-phone-button:hover{background:#116b33!important}html body a.pelak-phone-button.pelak-phone-button.pelak-phone-button:focus-visible{outline:2px solid #184852;outline-offset:3px}html body a.pelak-phone-button.pelak-phone-button.pelak-phone-button svg{width:26px!important;height:26px!important;display:block!important;fill:currentColor!important;stroke:none!important}';doc.head.append(style);}
 const svg=doc.createElementNS(ns,'svg'),handset=doc.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');handset.setAttribute('d','M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1C10.61 21 3 13.39 3 4c0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z');svg.append(handset);link.classList.add('pelak-phone-button');link.setAttribute('aria-label',label);link.title=label;link.replaceChildren(svg);return link;
}
G.PelakPublicCard=Object.freeze({createSigner,previewOptions,publishLabel,paintGalleryDots,bindGesture,mountGallery,assemble,phoneButton,installStyle,reserveSocial,prune,coverFor:(media,path)=>galleries.get(media)?.cover(path)||null,disposeFor:media=>galleries.get(media)?.dispose()});
})(globalThis);
