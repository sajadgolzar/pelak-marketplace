// Storefront-specific adapter for the established five-icon listing interaction UI.
// A store is NEVER treated as a listing or sent to its API.
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const slug=/^[a-z0-9-]{4,100}$/i;
const valid=(kind,key)=>kind==='store'?uuid.test(key):kind==='showroom'&&slug.test(key);
const action=(db,p_action,p_data={})=>db.rpc('pelak_storefront_social_api_v1',{p_action,p_data});
const checked=async(db,a,p)=>{const r=await action(db,a,p);if(r?.error)throw r.error;return r?.data;};
const label=(fa,en)=>document.documentElement.lang==='fa'?fa:en;
const sharePath='M22 2 7 11l-5-2 20-7ZM22 2l-7 20-4-10M11 12l11-10';
const bookmarkPath='M6 3h12v18l-6-4-6 4z';
const compactStatus=new WeakMap();
function cardStatus(db){let entry=compactStatus.get(db);if(!entry||Date.now()-entry.at>60000){entry={at:Date.now(),promise:checked(db,'status').catch(e=>{compactStatus.delete(db);throw e;})};compactStatus.set(db,entry);}return entry.promise;}
function button(name,path,cls){const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',name);b.title=name;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',path);svg.append(p);b.append(svg);return b;}
function login(){if(window.pelakNavigate)window.pelakNavigate('auth');else location.assign('/?pelakView=auth');}
let loader;
function ui(){if(window.PelakListingSocial)return Promise.resolve(window.PelakListingSocial);if(!loader)loader=new Promise((resolve,reject)=>{let script=[...document.scripts].find(s=>s.src.includes('/pelak-listing-social.js')),fresh=!script;if(fresh){script=document.createElement('script');script.async=true;script.src='/pelak-listing-social.js?v=37';}let timeout;const done=()=>{clearTimeout(timeout);window.PelakListingSocial?resolve(window.PelakListingSocial):reject(Error('social unavailable'));};script.addEventListener('load',done,{once:true});script.addEventListener('error',()=>{clearTimeout(timeout);if(fresh)script.remove();reject(Error('social unavailable'));},{once:true});timeout=setTimeout(done,5000);if(fresh)document.head.append(script);}).catch(e=>{loader=null;throw e;});return loader;}
export function mountStorefrontSocial({db,kind,key,host,onShare,onReady,onUnavailable,onLogin=login,compact=false,onSettled=()=>{}}){
 let disposed=false,epoch=0,instance,subscription,listen,observer,booking=false;
 const clean=()=>{instance?.dispose();instance=null;if(listen)window.removeEventListener('pelak:store-bookmarked',listen);listen=null;host.replaceChildren();host.hidden=true;host.style.setProperty('display','none','important');onUnavailable?.();};
 const dispose=()=>{disposed=true;epoch++;observer?.disconnect();subscription?.unsubscribe?.();clean();};
 if(!db?.rpc||!valid(kind,key)||!host)return {dispose};
 host.hidden=true;host.style.setProperty('display','none','important');host.className=compact?'pelak-store-socialbar pelak-store-card-social':'pelak-detail-socialbar pelak-store-socialbar';globalThis.PelakPublicCard?.installStyle?.(host.ownerDocument);
 const target={target_kind:kind,target_key:kind==='store'?key.toLowerCase():key},synthetic=kind+':'+target.target_key;
 const active=t=>!disposed&&t===epoch&&host.isConnected;
 async function start(){const t=++epoch;clean();try{
  const status=await (compact?cardStatus(db):checked(db,'status'));if(status?.enabled!==true||!active(t))return;
  const widget=await ui();if(!active(t))return;
  const slot=document.createElement('div');slot.className='pelak-category-social-host';host.append(slot);let stats=null;
  const proxy={auth:db.auth,storage:db.storage,rpc:async(name,args)=>{
    if(name!=='pelak_social_api_v1')return db.rpc(name,args);
    if(compact&&args.p_action==='status')return {data:status,error:null};
    const {listing_id,...p}=args.p_data||{}; // remove synthetic ID at boundary
    const response=await action(db,args.p_action,{...p,...target});
    if(args.p_action==='stats'&&!response.error)stats=response.data;
    return response;
  }};
  const mounted=await widget.mount({db:proxy,listing:{id:synthetic,listing_status:'published'},host:slot,onLogin,compact});
  if(!active(t)){mounted?.dispose();return;}if(!mounted||!stats||!Object.hasOwn(stats,'bookmarked')||!Object.hasOwn(stats,'likes')){mounted?.dispose();clean();return;}
  instance=mounted;let saved=stats.bookmarked===true;
  const share=button(label('اشتراک‌گذاری','Share'),sharePath,compact?'pelak-store-share pelak-category-share':'pelak-category-share'),bookmark=button(label('نشان فروشگاه','Bookmark store'),bookmarkPath,'pelak-category-bookmark-shared');
  share.onclick=()=>onShare?.();const paint=()=>bookmark.setAttribute('aria-pressed',String(saved));paint();
  bookmark.onclick=async()=>{if(booking||!active(t))return;booking=true;bookmark.disabled=true;try{const {data,error}=await db.auth.getSession();if(!active(t))return;if(error||!data?.session?.user||data.session.user.is_anonymous){onLogin();return;}const r=await checked(db,'bookmark',{...target,saved:!saved});if(!active(t))return;if(typeof r?.saved!=='boolean')throw Error('not confirmed');saved=r.saved;paint();window.dispatchEvent(new CustomEvent('pelak:store-bookmarked',{detail:{kind,key:target.target_key,source:bookmark}}));}catch{if(active(t)){const msg=slot.querySelector('[role=status]');if(msg)msg.textContent=label('ثبت نشان انجام نشد. دوباره تلاش کنید.','Could not save bookmark.');}}finally{booking=false;bookmark.disabled=false;}};
  listen=e=>{if(e.detail?.kind===kind&&e.detail?.key===target.target_key&&e.detail.source!==bookmark)void checked(db,'stats',target).then(r=>{if(active(t)){saved=r.bookmarked===true;paint();}}).catch(()=>{});};window.addEventListener('pelak:store-bookmarked',listen);
  host.append(share,bookmark);host.hidden=false;if(compact)host.style.setProperty('display','contents','important');else host.style.removeProperty('display');onReady?.();
 }catch{if(active(t))clean();}finally{if(active(t))onSettled();}}
 function activate(){if(disposed||!host.isConnected)return;const sub=db.auth?.onAuthStateChange?.((event)=>{if(['SIGNED_IN','SIGNED_OUT','USER_UPDATED'].includes(event)){epoch++;clean();queueMicrotask(()=>{if(!disposed)void start();});}});subscription=sub?.data?.subscription;void start();}
 if(compact&&typeof IntersectionObserver==='function'){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();activate();}},{rootMargin:'150px'});observer.observe(host.parentElement||host);}else activate();return {dispose};
}

export function mountStorefrontCardSocial({db,kind,key,bar,shareButton,onSettled=()=>{}}){
 if(!db?.rpc||!bar||!shareButton||!valid(kind,key))return {dispose(){}};
 const host=document.createElement('div');bar.prepend(host);
 const doc=bar.ownerDocument;if(!doc.getElementById('pelak-store-card-social-style')){const style=doc.createElement('style');style.id='pelak-store-card-social-style';style.textContent='html[dir] body .pelak-shared-card-social .pelak-store-card-social .pelak-category-bookmark-shared[aria-pressed=true] svg{fill:#D6A74C!important;stroke:#A77820!important}';doc.head.append(style);}
 const fallback=visible=>{shareButton.hidden=!visible;if(visible)shareButton.style.removeProperty('display');else shareButton.style.setProperty('display','none','important');};
 return mountStorefrontSocial({db,kind,key,host,compact:true,onSettled,onShare:()=>shareButton.click(),onReady:()=>fallback(false),onUnavailable:()=>fallback(true)});
}

export function mountStorefrontFavorites({db,host}){
 let disposed=false,epoch=0;host.hidden=true;const dispose=()=>{disposed=true;epoch++;window.removeEventListener('pelak:store-bookmarked',reload);host.replaceChildren();host.hidden=true;};
 const h=document.createElement('h3');h.textContent=label('کسب‌وکارهای نشان‌شده','Saved stores');const list=document.createElement('div'),status=document.createElement('p');status.setAttribute('role','status');
 const show=async(cursor=null)=>{const t=epoch;try{const rows=await checked(db,'my_bookmarks',cursor?{before:cursor.created_at,before_kind:cursor.kind,before_id:cursor.cursor}:{});if(disposed||t!==epoch)return;if(!Array.isArray(rows))throw Error();if(!cursor)list.replaceChildren();for(const r of rows){if(!valid(r.kind,r.key))continue;const line=document.createElement('p'),a=document.createElement('a'),remove=document.createElement('button');a.textContent=r.name;a.href=r.kind==='showroom'?'/?showroom='+encodeURIComponent(r.key):'/market/shop/'+r.key+'/';remove.type='button';remove.textContent=label('حذف نشان','Remove');remove.onclick=async()=>{remove.disabled=true;try{const result=await checked(db,'bookmark',{target_kind:r.kind,target_key:r.key,saved:false});if(result.saved!==false)throw Error();window.dispatchEvent(new CustomEvent('pelak:store-bookmarked',{detail:{kind:r.kind,key:r.key}}));}catch{remove.disabled=false;status.textContent=label('حذف نشان ناموفق بود.','Could not remove.');}};line.append(a,remove);list.append(line);}if(rows.length===20){const more=document.createElement('button');more.type='button';more.textContent=label('بیشتر','More');more.onclick=()=>{more.remove();void show(rows.at(-1));};list.append(more);}status.textContent=!list.children.length?label('هنوز کسب‌وکاری نشان نشده.','No saved stores yet.'):'';}catch{if(!disposed&&t===epoch)status.textContent=label('دریافت نشان‌ها ناموفق بود.','Could not load bookmarks.');}};
 function reload(){epoch++;void show();}
 (async()=>{try{if((await checked(db,'status'))?.enabled!==true||disposed)return;const {data,error}=await db.auth.getSession();if(error||!data?.session?.user||data.session.user.is_anonymous||disposed)return;host.replaceChildren(h,status,list);host.hidden=false;window.addEventListener('pelak:store-bookmarked',reload);reload();}catch{dispose();}})();return {dispose};
}

const adminHooks=new WeakSet();
export function hookStorefrontModeration(db){
 if(!db?.rpc||adminHooks.has(db))return;adminHooks.add(db);
 let role=null,section='',root=null,epoch=0;
 function clear(){epoch++;root?.remove();root=null;}
 const allowed=()=>['super_admin','admin','moderator'].includes(role)&&section==='reports';
 async function sync(){if(!allowed()){clear();return;}if(root)return;const t=++epoch;
 try{if((await checked(db,'status'))?.enabled!==true||t!==epoch||!allowed())return;const target=document.getElementById('pelakAdminTab-reports');if(!target)return;
 root=document.createElement('section');root.className='pelak-category-reports-panel';target.append(root);const h=document.createElement('h3'),status=document.createElement('p'),list=document.createElement('div'),refresh=document.createElement('button');h.textContent='گزارش دیدگاه‌های فروشگاه‌ها';status.setAttribute('role','status');refresh.type='button';refresh.textContent='به‌روزرسانی';root.append(h,status,list,refresh);const live=()=>root&&t===epoch&&allowed();async function load(){if(!live()||refresh.disabled)return;refresh.disabled=true;try{const rows=await checked(db,'moderation_queue');if(!Array.isArray(rows)||!live())return;list.replaceChildren();status.textContent=rows.length?'':'گزارش باز وجود ندارد.';for(const r of rows){const a=document.createElement('article'),title=document.createElement('strong'),body=document.createElement('p'),meta=document.createElement('p');title.textContent=r.name;body.textContent=r.body;meta.textContent=String(r.reports)+' گزارش';a.append(title,body,meta);for(const [command,label] of (r.status==='deleted'?[['dismiss','بستن گزارش']]:r.status==='hidden'?[['restore','بازگرداندن'],['dismiss','بستن گزارش']]:[['hide','پنهان کردن'],['dismiss','رد گزارش']])){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{if(!live()||b.disabled)return;if(command!=='dismiss'&&!confirm(label+'؟'))return;b.disabled=true;try{const out=await checked(db,'moderate',{comment_id:r.id,action:command});if(out?.ok!==true)throw Error();await load();}catch{if(live())status.textContent='عملیات ناموفق بود.';}finally{b.disabled=false;}};a.append(b);}list.append(a);}}catch{if(live())status.textContent='دریافت گزارش‌ها ناموفق بود.';}finally{refresh.disabled=false;}}refresh.onclick=()=>void load();void load();
 }catch{clear();}}
 window.addEventListener('pelak:admin-role',e=>{role=e.detail?.role;void sync();});window.addEventListener('pelak:admin-section',e=>{section=e.detail?.section;void sync();});
}
