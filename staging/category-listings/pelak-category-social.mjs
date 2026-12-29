import {mountStorefrontFavorites,hookStorefrontModeration} from './pelak-storefront-social.mjs';
import {createCategoryCard,openCategoryDetail} from './pelak-category-card.mjs';
// Existing social UI, routed to the separately enabled category gateway.
// No placeholders or writes until actual capability and published-listing stats succeed.
const ids=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const states=new WeakMap();
const action=(db,p_action,p_data={})=>db.rpc('pelak_category_social_api_v1',{p_action,p_data});
const checked=async(db,a,p)=>{const r=await action(db,a,p);if(r?.error)throw r.error;return r?.data;};
function ready(db){let s=states.get(db);if(!s||Date.now()-s.at>60000){s={at:Date.now(),promise:checked(db,'status').then(v=>v?.enabled===true).catch(()=>false)};states.set(db,s);}return s.promise;}
function adapt(db,id,capture){const passthrough=new Set(['my_profile','save_profile','my_blocks','unblock']);return {auth:db.auth,storage:db.storage,from:db.from.bind(db),rpc:async(name,args)=>{if(name!=='pelak_social_api_v1'||passthrough.has(args?.p_action))return db.rpc(name,args);const r=await action(db,args.p_action,args.p_data);if(args?.p_action==='stats'&&args?.p_data?.listing_id===id&&!r?.error)capture(r.data);return r;}};}
let scriptPromise;
function loadUI(){if(window.PelakListingSocial)return Promise.resolve(window.PelakListingSocial);
 if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{let script=[...document.scripts].find(s=>s.src.includes('/pelak-listing-social.js'));let fresh=!script;if(fresh){script=document.createElement('script');script.async=true;script.src='/pelak-listing-social.js?v=37';}const done=()=>window.PelakListingSocial?resolve(window.PelakListingSocial):reject(Error('social unavailable'));script.addEventListener('load',done,{once:true});script.addEventListener('error',()=>reject(Error('social unavailable')),{once:true});if(fresh)document.head.append(script);if(window.PelakListingSocial)done();}).catch(e=>{scriptPromise=null;throw e;});return scriptPromise;}
function node(tag,text){const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;}
function login(onLogin){if(onLogin)onLogin();else if(window.pelakNavigate)window.pelakNavigate('auth');else location.assign('/?pelakView=auth');}
async function auth(db){const r=await db.auth.getSession();return !r.error&&r.data?.session?.user&&!r.data.session.user.is_anonymous;}
function bind({db,listing,host,compact=false,onLogin,onSettled=()=>{}}={}){
 let disposed=false,instance,observer,bookmark,refresh,listener,initialStats;const id=listing?.id;const dispose=()=>{onSettled();disposed=true;observer?.disconnect();instance?.dispose();bookmark?.remove();if(listener)window.removeEventListener('pelak:category-bookmark',listener);host?.replaceChildren();if(host)host.hidden=true;};
 if(!db?.rpc||!ids.test(id||'')||!host)return {dispose};host.hidden=true;
 const start=async()=>{try{if(!await ready(db)||disposed||!host.isConnected)return;const ui=await loadUI();if(disposed||!host.isConnected)return;
 instance=await ui.mount({db:adapt(db,id,value=>{initialStats=value;}),listing:{...listing,listing_status:'published'},host,compact,onLogin:()=>login(onLogin)});if(disposed||!host.isConnected){instance?.dispose();return;}
 const bar=host.querySelector('.ps-bar');if(!instance||!bar||bar.hidden){dispose();return;}
 let saved=false,busy=false;
 bookmark=node('button','نشان');bookmark.type='button';bookmark.className='ps-reaction';bookmark.dataset.action='bookmark';bookmark.setAttribute('aria-label','نشان آگهی');bookmark.setAttribute('aria-pressed','false');
 bookmark.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 4h12v17l-6-4-6 4z"/></svg>';
 refresh=async()=>{const r=await checked(db,'stats',{listing_id:id});if(!r||!('bookmarked' in r))throw Error('listing unavailable');saved=r.bookmarked===true;bookmark.setAttribute('aria-pressed',String(saved));};
 if(initialStats&&Object.hasOwn(initialStats,'bookmarked')){saved=initialStats.bookmarked===true;bookmark.setAttribute('aria-pressed',String(saved));}else await refresh();initialStats=null;if(disposed)return;bookmark.onclick=async(e)=>{e.stopPropagation();if(busy)return;busy=true;bookmark.disabled=true;try{if(!await auth(db)){login(onLogin);return;}const r=await checked(db,'bookmark',{listing_id:id,saved:!saved});if(r?.saved!==!saved)throw Error('unconfirmed');await refresh();window.dispatchEvent(new CustomEvent('pelak:category-bookmark',{detail:{id}}));}catch(_){const status=bar.querySelector('[role=status]');if(status)status.textContent='ذخیره نشان ناموفق بود. دوباره تلاش کنید.';}finally{busy=false;bookmark.disabled=false;}};
 listener=e=>{if(e.detail?.id===id&&!disposed)refresh().catch(()=>{});};window.addEventListener('pelak:category-bookmark',listener);if(host.parentElement?.classList.contains('pelak-shared-card-social')){bookmark.classList.add('pelak-category-bookmark-shared');host.parentElement.append(bookmark);}else bar.insertBefore(bookmark,bar.querySelector('[role=status]'));host.hidden=false;
 }catch(_){dispose();}finally{onSettled();}};
 // Hidden hosts cannot intersect: observe the containing card/detail instead.
 const anchor=host.parentElement||host;
 if(compact&&typeof IntersectionObserver!=='undefined'){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void start();}},{rootMargin:'150px'});observer.observe(anchor);}else void start();
 return {dispose};
}
function mountFavorites({db,host,onLogin}={}){
 let disposed=false,epoch=0;const cards=[];const clear=()=>{for(const card of cards.splice(0))card.dispose();};const dispose=()=>{disposed=true;clear();window.removeEventListener('pelak:category-bookmark',reload);if(host){host.hidden=true;host.replaceChildren();}};
 if(!db?.rpc||!host)return {dispose};host.hidden=true;
 const heading=node('h3','نشان‌های سایر دسته‌ها'),list=node('div'),status=node('p');list.className='pelak-category-catalog-grid';status.setAttribute('role','status');
 const load=async(before=null)=>{const ticket=epoch;try{const rows=await checked(db,'my_bookmarks',before?{before:before.created_at,before_id:before.id}:{});if(disposed||ticket!==epoch)return;if(!Array.isArray(rows))throw Error('invalid response');if(!before){clear();list.replaceChildren();}
 let published=new Map();if(rows.length)try{const result=await db.from('pelak_category_public_listings').select('id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id').in('id',rows.filter(r=>ids.test(r.id)).map(r=>r.id).slice(0,20));if(!result.error&&Array.isArray(result.data))published=new Map(result.data.map(r=>[r.id,r]));}catch{}if(disposed||ticket!==epoch)return;
 for(const row of rows){if(!ids.test(row.id))continue;const line=node('p'),link=node('a',row.title||'مشاهده آگهی');link.href='/market/ad/'+row.id+'/';const remove=node('button','حذف نشان');remove.type='button';remove.className='pelak-fav-remove';remove.onclick=async()=>{remove.disabled=true;try{const r=await checked(db,'bookmark',{listing_id:row.id,saved:false});if(r?.saved!==false)throw Error('unconfirmed');window.dispatchEvent(new CustomEvent('pelak:category-bookmark',{detail:{id:row.id}}));}catch(_){status.textContent='حذف نشان ناموفق بود.';remove.disabled=false;}};const item=published.get(row.id);if(item&&item.category===row.category){const card=createCategoryCard(item,{db,onOpen:sourceCard=>openCategoryDetail(item,{db,sourceCard})});cards.push(card);card.node.querySelector('.pelak-category-card-actions')?.append(remove);list.append(card.node);}else{line.append(link,document.createTextNode(row.city?' · '+row.city+' ': ' '),remove);list.append(line);}}
 if(!before&&!rows.length)status.textContent='هنوز آگهی دیگری نشان نکرده‌ای.';else status.textContent='';
 if(rows.length===20){const more=node('button','نشان‌های بیشتر');more.type='button';more.onclick=()=>{more.remove();void load(rows.at(-1));};list.append(more);}
 }catch(_){if(!disposed&&ticket===epoch)status.textContent='دریافت نشان‌ها ناموفق بود.';}};
 function reload(){if(disposed)return;epoch++;void load();}
 (async()=>{try{if(!await ready(db)||!await auth(db)||disposed)return;host.replaceChildren(heading,status,list);host.hidden=false;window.addEventListener('pelak:category-bookmark',reload);reload();}catch(_){dispose();}})();return {dispose};
}
if(typeof window!=='undefined'){window.PelakCategorySocial={bind,mountFavorites,mountStorefrontFavorites};window.dispatchEvent(new Event('pelak:category-social-ready'));}
export {bind,mountFavorites};

// Integrate reported comments into the existing admin Reports screen, not a new tab.
const adminHooks=new WeakSet();
function hookCategorySocialModeration(db){
 hookStorefrontModeration(db);
 if(!db?.rpc||adminHooks.has(db))return;adminHooks.add(db);
 let role=null,section='',generation=0,root=null;
 const allowed=()=>['super_admin','admin','moderator'].includes(role)&&section==='reports';
 function clear(){generation++;root?.remove();root=null;}
 async function sync(){
  if(!allowed()){clear();return;}
  if(root)return;const ticket=++generation;
  if(!await ready(db)||ticket!==generation||!allowed())return;
  const target=document.getElementById('pelakAdminTab-reports');if(!target)return;
  root=node('section');root.className='pelak-category-reports-panel';target.append(root);
  const own=root,title=node('h3','گزارش دیدگاه‌های سایر دسته‌ها'),status=node('p'),list=node('div'),refresh=node('button','به‌روزرسانی گزارش‌ها');
  refresh.type='button';status.setAttribute('role','status');own.append(title,status,list,refresh);
  const valid=()=>root===own&&allowed()&&ticket===generation;
  const reasons={spam:'هرزنامه',abuse:'توهین',fraud:'کلاهبرداری',threat:'تهدید',privacy:'حریم خصوصی',off_topic:'نامرتبط',other:'سایر'};
  async function load(){if(!valid()||refresh.disabled)return;refresh.disabled=true;try{
   const rows=await checked(db,'moderation_queue');if(!valid())return;if(!Array.isArray(rows))throw Error('invalid queue');
   list.replaceChildren();status.textContent=rows.length?'':'گزارش باز وجود ندارد.';
   for(const row of rows){if(!ids.test(row.id)||!ids.test(row.listing_id))continue;const item=node('article'),link=node('a','مشاهده آگهی');link.href='/market/ad/'+row.listing_id+'/';link.target='_blank';link.rel='noopener';item.append(link,node('p',row.body||''),node('p',String(row.reports||0)+' گزارش · '+(Array.isArray(row.reasons)?row.reasons.map(r=>reasons[r]||r).join('، '):'')));
    const commands=row.status==='deleted'?{dismiss:'بستن گزارش'}:row.status==='hidden'?{restore:'بازگرداندن دیدگاه',dismiss:'بستن گزارش'}:{hide:'پنهان کردن دیدگاه',dismiss:'رد گزارش'};
    for(const [command,label] of Object.entries(commands)){const b=node('button',label);b.type='button';b.onclick=async()=>{if(!valid()||b.disabled)return;if(command!=='dismiss'&&!window.confirm(label+'؟'))return;for(const x of item.querySelectorAll('button'))x.disabled=true;try{const r=await checked(db,'moderate',{comment_id:row.id,action:command});if(r?.ok!==true)throw Error('unconfirmed');if(valid()){item.remove();status.textContent='نتیجه بررسی ثبت شد.';}}catch(_){if(valid()){status.textContent='ثبت نتیجه ناموفق بود.';for(const x of item.querySelectorAll('button'))x.disabled=false;}}};item.append(b);}list.append(item);}
  }catch(_){if(valid())status.textContent='دریافت گزارش‌ها ناموفق بود. دوباره تلاش کنید.';}finally{if(valid())refresh.disabled=false;}}
  refresh.onclick=()=>void load();void load();
 }
 window.addEventListener('pelak:admin-role',e=>{role=e.detail?.role;void sync();});
 window.addEventListener('pelak:admin-section',e=>{section=e.detail?.section;void sync();});
}
export {hookCategorySocialModeration};

// Standalone mixed feeds do not have the main vehicle card's inline controllers.
// Route vehicle votes/comments to the existing vehicle gateway, and favorites to
// the existing pelak_favorites table and exactly the same per-account/browser keys.
const vehicleFavorites=new WeakMap(),guestKey='pelak:favorites:ids:v1',accountKey=uid=>'pelak:favorites:account:'+uid+':v1';
const cleanIds=value=>Array.isArray(value)?[...new Set(value.filter(id=>ids.test(String(id))))]:[];
function localIds(key){try{return cleanIds(JSON.parse(localStorage.getItem(key)||'[]'));}catch{return [];}}
function currentVehicleState(db){let s=vehicleFavorites.get(db);if(s)return s;s={epoch:0,actor:null,known:false,ids:new Set(),promise:null,listeners:new Set(),busy:new Set()};vehicleFavorites.set(db,s);
 const publish=()=>{for(const fn of s.listeners)fn(s.ids);};s.publish=publish;
 const invalidate=()=>{s.epoch++;s.actor=null;s.known=false;s.ids=new Set();s.promise=null;publish();if(s.listeners.size)void vehicleFavoriteState(db).catch(()=>{});};
 db.auth.onAuthStateChange?.((event,session)=>{if(!['SIGNED_IN','SIGNED_OUT','USER_UPDATED','INITIAL_SESSION'].includes(event))return;const next=session?.user&&!session.user.is_anonymous?session.user.id:null;if(!s.known&&event==='INITIAL_SESSION')return;if(s.known&&next===s.actor)return;queueMicrotask(invalidate);});
 window.addEventListener('storage',e=>{if(e.key!==guestKey&&e.key!==accountKey(s.actor))return;if(!s.actor){s.ids=new Set(localIds(guestKey));publish();}else if(!s.busy.size)invalidate();});return s;}
async function vehicleFavoriteState(db){const s=currentVehicleState(db);if(s.promise)return s.promise;const epoch=s.epoch;
 s.promise=(async()=>{const {data,error}=await db.auth.getSession();if(error)throw error;const actor=data?.session?.user&&!data.session.user.is_anonymous?data.session.user.id:null;let rows=[];
 if(actor){for(let offset=0;;offset+=500){const part=await db.from('pelak_favorites').select('listing_id').eq('user_id',actor).order('created_at',{ascending:false}).range(offset,offset+499);if(part.error)throw part.error;const next=part.data||[];rows.push(...next.map(r=>r.listing_id));if(next.length<500)break;}rows=cleanIds(rows);const guest=localIds(guestKey),remote=new Set(rows),imported=guest.filter(id=>!remote.has(id));for(let i=0;i<imported.length;i+=80){if(s.epoch!==epoch)throw Error('account changed');const result=await db.from('pelak_favorites').upsert(imported.slice(i,i+80).map(listing_id=>({user_id:actor,listing_id})),{onConflict:'user_id,listing_id',ignoreDuplicates:true});if(result.error)throw result.error;}if(s.epoch!==epoch)throw Error('account changed');rows=cleanIds([...guest,...rows]);try{localStorage.setItem(accountKey(actor),JSON.stringify(rows));const remaining=localIds(guestKey).filter(id=>!guest.includes(id));if(remaining.length)localStorage.setItem(guestKey,JSON.stringify(remaining));else localStorage.removeItem(guestKey);}catch{} }
 else rows=localIds(guestKey);
 if(s.epoch!==epoch)throw Error('account changed');s.actor=actor;s.known=true;s.ids=new Set(rows);s.publish();return s;})().catch(err=>{if(s.epoch===epoch)s.promise=null;throw err;});return s.promise;}
async function toggleVehicleFavorite(db,id){if(!ids.test(String(id)))throw Error('invalid listing');const s=await vehicleFavoriteState(db),epoch=s.epoch,actor=s.actor;if(s.busy.has(id))return;s.busy.add(id);const want=!s.ids.has(id);try{
 if(actor){const r=want?await db.from('pelak_favorites').upsert({user_id:actor,listing_id:id},{onConflict:'user_id,listing_id',ignoreDuplicates:true}):await db.from('pelak_favorites').delete().eq('user_id',actor).eq('listing_id',id);if(r.error)throw r.error;if(s.epoch!==epoch)return; if(want)s.ids.add(id);else s.ids.delete(id);try{localStorage.setItem(accountKey(actor),JSON.stringify([...s.ids]));}catch{} }
 else {const next=new Set(localIds(guestKey));if(want)next.add(id);else next.delete(id);localStorage.setItem(guestKey,JSON.stringify([...next]));if(s.epoch!==epoch)return;s.ids=next;}
 s.publish();}finally{s.busy.delete(id);}}
function bindVehicle({db,listing,host,compact=true,onLogin,onSettled=()=>{}}={}){let disposed=false,instance,observer,bookmark,listener,started=false;const id=listing?.id;const dispose=()=>{disposed=true;observer?.disconnect();instance?.dispose();bookmark?.remove();const s=vehicleFavorites.get(db);if(listener)s?.listeners.delete(listener);host?.replaceChildren();if(host)host.hidden=true;};if(!db?.auth?.getSession||!ids.test(String(id))||!host)return {dispose};
 const start=async()=>{if(started||disposed||!host.isConnected)return;started=true;try{const ui=await loadUI();if(disposed||!host.isConnected)return;instance=await ui.mount({db,listing:{...listing,listing_status:'published'},host,compact,onLogin:()=>login(onLogin)});if(disposed){instance?.dispose();return;}if(instance&&!host.querySelector('.ps-bar')?.hidden)host.hidden=false;}catch{}
 try{const state=await vehicleFavoriteState(db);if(disposed||!host.isConnected)return;bookmark=node('button');bookmark.type='button';bookmark.className='pelak-category-share pelak-category-bookmark-shared';bookmark.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg>';bookmark.setAttribute('aria-label','افزودن به علاقه‌مندی‌ها');listener=set=>{const on=set.has(id);bookmark.setAttribute('aria-pressed',String(on));bookmark.setAttribute('aria-label',on?'برداشتن از علاقه‌مندی‌ها':'افزودن به علاقه‌مندی‌ها');};listener(state.ids);state.listeners.add(listener);const anchor=host.parentElement||host;anchor.append(bookmark);bookmark.onclick=async(e)=>{e.stopPropagation();if(bookmark.disabled)return;bookmark.disabled=true;try{await toggleVehicleFavorite(db,id);}catch{const note=anchor.querySelector('[role=status]');if(note)note.textContent='تغییر نشان ذخیره نشد؛ دوباره تلاش کن.';else bookmark.title='تغییر نشان ذخیره نشد';}finally{bookmark.disabled=false;}};}catch{}finally{onSettled();}}
 if(compact&&typeof IntersectionObserver!=='undefined'){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void start();}},{rootMargin:'150px'});observer.observe(host.parentElement||host);}else void start();return {dispose};}
if(typeof window!=='undefined'&&window.PelakCategorySocial)window.PelakCategorySocial.bindVehicle=bindVehicle;
export {bindVehicle,vehicleFavoriteState,toggleVehicleFavorite};
