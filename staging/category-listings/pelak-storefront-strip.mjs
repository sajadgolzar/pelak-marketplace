import {categoryDirectoryLoaders} from './pelak-category-directory-loaders.mjs';
import {categoryShellDescriptors} from './pelak-category-shell.mjs';
const fallbackGlyph='M4 11v9h16v-9M3 7l2-3h14l2 3v4h-2a2 2 0 0 1-3-1 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-3 1H3ZM10 20v-5h4v5';
/* Vehicle strip reference: 49px band, 44px chip, 28px round avatar, separate name and city.
   One style also applies to standalone public category pages; no changes to the vehicle strip. */
const css=`
.pelak-real-category-banner:empty{display:none!important}
.pelak-real-category-banner{direction:rtl;box-sizing:border-box;min-width:0;min-height:49px;margin:4px auto;background:#f4f7fb;color:#142942;border-bottom:1px solid #dfe7f1}
#pelakRealCategoryHost>.pelak-real-category-banner{margin-inline:-8px}.pelak-standalone-shell main>.pelak-real-category-banner{margin-inline:-10px}
.pelak-real-store-inner{box-sizing:border-box;min-width:0;width:calc(100% - 24px);max-width:1120px;margin:auto;padding-block:0;padding-inline:0}
.pelak-real-store-track{min-width:0;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-inline:contain;scrollbar-width:thin;padding:2px;box-sizing:border-box}
.pelak-real-store-track>button.pelak-real-store-pill{box-sizing:border-box;display:flex;align-items:center;justify-content:flex-start;min-height:44px;min-width:0;max-width:100%;width:auto;flex:0 0 clamp(152px,23%,210px);padding:2px 8px;margin:0;border:1px solid var(--p3-line,#d5dfe9);border-radius:10px;background:#fff;color:#142942;text-decoration:none;font-family:inherit;font-size:12px;font-weight:600;line-height:normal;cursor:pointer;gap:0}
.pelak-real-store-track .pelak-real-store-avatar{flex:0 0 28px;inline-size:28px;block-size:28px;margin-inline-end:6px;display:grid;place-items:center;border-radius:50%;overflow:hidden;background:#e5edf8}
.pelak-real-store-track .pelak-real-store-avatar svg{inline-size:16px;block-size:16px;fill:none;stroke:#425e84;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.pelak-real-store-track .pelak-real-store-avatar img:not([hidden]){display:block;inline-size:28px;block-size:28px;object-fit:cover}
.pelak-real-store-track .pelak-real-store-avatar img[hidden]{display:none!important}
.pelak-real-store-track small{flex-shrink:0;max-width:37%;border-inline-start:1px solid #dfe7f1;padding-inline-start:5px;margin-inline-start:5px;color:#4b617b;font-size:11px}
.pelak-real-store-track bdi,.pelak-real-store-track small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.pelak-real-store-track :focus-visible{outline:2px solid #1d5baa;outline-offset:-2px}
@media(max-width:760px){.pelak-real-store-track>button.pelak-real-store-pill{flex-basis:clamp(155px,48%,185px)}}
`;
const eligibleKinds=new Set(['property','business','motor','parts']);
function approved(rows,kind){const seen=new Set();return(Array.isArray(rows)?rows:[]).filter(x=>{if(x?.approved!==true||x.category!==kind||!x.name||!x.id||seen.has(x.id))return false;seen.add(x.id);return true;});}
const nextScroll=(left,width,extent)=>{const end=Math.max(0,extent-width);return end<2?null:-left>=end-2?0:-Math.min(end,-left+Math.max(60,width*.72));};
export function mountStorefrontStrip(root,db,{kind,location,onOpen,loaders=categoryDirectoryLoaders(db),interval=4500}={}){
 const doc=root.ownerDocument,win=doc.defaultView,make=tag=>doc.createElement(tag),load=loaders[kind];
 root.replaceChildren();if(!load||!eligibleKinds.has(kind))return()=>{};
 root.classList.add('pelak-real-category-banner');root.setAttribute('aria-label','فروشگاه‌های تأییدشدهٔ این دسته');
 if(!doc.getElementById('pelak-storefront-strip-style')){const style=make('style');style.id='pelak-storefront-strip-style';style.textContent=css;doc.head.append(style);}
 const inner=make('div'),track=make('div');inner.className='pelak-real-store-inner';track.className='pelak-real-store-track';track.dir='rtl';track.tabIndex=0;track.setAttribute('role','group');track.setAttribute('aria-label','فروشگاه‌های تأییدشده؛ با کشیدن نوار ورق بزنید');inner.append(track);
 let closed=false,timer=null,phase=0,animating=false,animation=null,touchUntil=0,view=true,observer=null,viewObserver=null,resizeObserver=null,avatarBusy=0;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)'),hover=win.matchMedia('(hover: hover)'),queue=[],cleanups=[];
 const listen=(el,n,fn,opts)=>{el.addEventListener(n,fn,opts);cleanups.push(()=>el.removeEventListener(n,fn,opts));};
 const active=()=>!closed&&track.isConnected;
 const paused=()=>!active()||doc.hidden||!view||reduced.matches||Date.now()<touchUntil||(hover.matches&&track.matches(':hover'))||track.matches(':focus-visible')||!!track.querySelector(':focus-visible')||doc.body.classList.contains('pelak-pro-modal-open')||doc.body.classList.contains('pelak-detail-open');
 const motions=[null,[{opacity:.05},{opacity:1}],[{opacity:.18,transform:'perspective(240px) rotateX(-45deg)'},{opacity:1,transform:'perspective(240px) rotateX(0deg)'}]];
 async function advance(){
  if(paused()||animating||!track.children.length)return;
  const left=nextScroll(track.scrollLeft,track.clientWidth,track.scrollWidth);
  // A single visible merchant and a strip that entirely fits still visibly rotate.
  if(left===null){const chip=track.firstElementChild;if(!chip||typeof chip.animate!=='function')return;animation?.cancel();animation=chip.animate([{opacity:.55,transform:'perspective(240px) rotateX(-25deg)'},{opacity:1,transform:'perspective(240px) rotateX(0deg)'}],{duration:420,easing:'ease-out'});if(track.children.length>1){try{await animation.finished;if(!paused())track.append(chip);}catch{}}return;}
  const transition=motions[phase++%motions.length];
  if(!transition||typeof track.animate!=='function'){track.scrollTo({left,behavior:'smooth'});return;}
  animating=true;try{const out=track.animate([...transition].reverse(),{duration:150,easing:'ease-in',fill:'forwards'});animation=out;try{await out.finished;if(paused())return;track.scrollTo({left,behavior:'instant'});}finally{out.cancel();}animation=track.animate(transition,{duration:200,easing:'ease-out'});await animation.finished;}catch{}finally{animating=false;}
 }
 function sync(){const run=active()&&view&&!doc.hidden&&!reduced.matches;if(run&&timer===null)timer=win.setInterval(advance,Math.max(800,interval));else if(!run&&timer!==null){win.clearInterval(timer);timer=null;}}
 const takeOver=()=>{touchUntil=Date.now()+10000;};
 for(const n of ['pointerdown','touchstart','wheel'])listen(track,n,takeOver,{passive:true});
 listen(track,'keydown',event=>{if(event.target!==track)return;const edge=Math.max(0,track.scrollWidth-track.clientWidth),step=Math.max(60,track.clientWidth*.72),offsets={ArrowLeft:Math.max(-edge,track.scrollLeft-step),ArrowRight:Math.min(0,track.scrollLeft+step),Home:0,End:-edge};if(!Object.hasOwn(offsets,event.key))return;event.preventDefault();takeOver();track.scrollTo({left:offsets[event.key],behavior:'instant'});});
 listen(doc,'visibilitychange',sync);if(reduced.addEventListener)listen(reduced,'change',sync);
 if(typeof win.IntersectionObserver==='function'){viewObserver=new win.IntersectionObserver(([x])=>{view=x.isIntersecting;sync();});viewObserver.observe(root);}
 if(typeof win.ResizeObserver==='function'){resizeObserver=new win.ResizeObserver(sync);resizeObserver.observe(track);}
 function pump(){if(closed||win.navigator?.connection?.saveData)return;while(avatarBusy<2&&queue.length){const job=queue.shift();if(!job.slot.isConnected)continue;avatarBusy++;void (async()=>{try{const url=await loaders.avatarURL(job.row);if(!active()||!job.slot.isConnected||!url)return;const photo=job.photo;photo.onload=()=>{if(active()&&job.slot.isConnected&&photo.naturalWidth){photo.hidden=false;job.glyph.style.display='none';}};photo.onerror=()=>{photo.hidden=true;photo.removeAttribute('src');};photo.src=url;if(photo.complete&&photo.naturalWidth)photo.onload();}catch{}finally{avatarBusy--;pump();}})();}}
 const pending=new Map();
 function render(row){const name=make('button'),label=make('bdi'),avatar=make('span'),city=make('small'),photo=make('img'),glyph=doc.createElementNS('http://www.w3.org/2000/svg','svg'),stroke=doc.createElementNS(glyph.namespaceURI,'path');name.type='button';name.className='pelak-real-store-pill';name.setAttribute('aria-label',row.name+(row.city?'، '+row.city:''));avatar.className='pelak-real-store-avatar';avatar.setAttribute('aria-hidden','true');glyph.setAttribute('viewBox','0 0 24 24');stroke.setAttribute('d',(kind==='motor'?'M7 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0m15 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0M4 16l6-7h4l5 7':categoryShellDescriptors[kind]?.[1])||fallbackGlyph);glyph.append(stroke);photo.alt='';photo.width=28;photo.height=28;photo.decoding='async';photo.fetchPriority='low';/* IntersectionObserver already gates each avatar; hidden lazy images can deadlock before onload. */photo.loading='eager';photo.hidden=true;avatar.append(glyph,photo);label.textContent=row.name;city.textContent=row.city||'';name.append(avatar,label);if(row.city)name.append(city);name.onclick=()=>onOpen?.(kind,row.id);if(row.avatar_path)pending.set(avatar,{row,slot:avatar,glyph,photo});return name;}
 void (async()=>{try{let rows=approved(await load(location),kind);if(!rows.length&&(location?.province||location?.city||location?.cities?.length))rows=approved(await load(undefined),kind);if(closed||!root.isConnected||!rows.length)return;for(const row of rows)track.append(render(row));root.append(inner);
 if(typeof win.IntersectionObserver==='function'){observer=new win.IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting&&entry.intersectionRatio>=.65){const job=pending.get(entry.target);if(job){pending.delete(entry.target);observer.unobserve(entry.target);queue.push(job);}}}pump();},{root:track,threshold:.65});for(const slot of pending.keys())observer.observe(slot);}else{queue.push(...[...pending.values()].slice(0,2));pump();}
 sync();}catch{}})();
 return()=>{closed=true;win.clearInterval(timer);animation?.cancel();observer?.disconnect();viewObserver?.disconnect();resizeObserver?.disconnect();cleanups.forEach(fn=>fn());pending.clear();queue.length=0;root.replaceChildren();};
}
