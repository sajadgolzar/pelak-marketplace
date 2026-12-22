const labels=Object.freeze({auto:'خودرو',property:'املاک',stay:'اقامت',newspaper:'آگهی روزنامه‌ای',payments:'خدمات پرداخت',motor:'موتورسیکلت',parts:'لوازم یدکی',business:'کسب‌وکارها و خدمات'});
const main=['auto','property','stay','business','newspaper','payments'], vehicle=['auto','motor','parts'];
const make=(t,s)=>{const a=document.createElement(t);if(s!==undefined)a.textContent=s;return a;};
const button=(s)=>{const b=make('button',s);b.type='button';return b;};
const strokes=Object.freeze({
 auto:'M3 15v-3l2-5h14l2 5v3H3Zm0 0v2m18-2v2M5 11h14M6 13h2m8 0h2',
 property:'m3 11 9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
 stay:'M3 6v14m18-7v7M3 16h18v-3a2 2 0 0 0-2-2h-7v5M3 16v-5h6v5',
 business:'M4 10l2-5h12l2 5v3h-2v7H6v-7H4Zm2 3h12m-8 7v-4h4v4',
 newspaper:'M5 3h14v18H5zM8 7h8v4H8zM8 15h8m-8 3h5',
 payments:'M3 6h18v12H3zM3 10h18m-14 5h4',
 motor:'M8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5 17l4-6h6l4 6m-10-6 2 6h4m0-6-2-4h3m-9 4H5',
 parts:'M14 6 18 2a6 6 0 0 1-7 9l-7 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 8-8l-4 4z'
});
function symbol(k){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');path.setAttribute('d',strokes[k]);svg.append(path);return svg;}

function clean(rows,kind){
 const used=new Set();
 return (Array.isArray(rows)?rows:[]).filter(r=>{
  if(!r||r.approved!==true||r.category!==kind||typeof r.id!=='string'||!r.id||used.has(r.id)||typeof r.name!=='string'||!r.name.trim())return false;
  used.add(r.id);return true;
 }).slice(0,20);
}
// Provide read-only loaders for each category, adapters must only expose approved directory entries.
// Missing, empty or failed category loaders leave no empty ticker behind.
export function mountCategoryHeader(root,options={}){
 const tabs=make('nav'),sub=make('nav'),ticker=make('section'),spot=button(''),play=button(''),face=make('span');
 const note=make('span');
 tabs.className='pelak-category-tabs';sub.className='pelak-category-subtabs';ticker.className='pelak-category-ticker';
 tabs.setAttribute('aria-label','دسته‌های پلاک');sub.setAttribute('aria-label','بخش‌های خودرو');ticker.setAttribute('aria-label','فروشگاه‌های این دسته');
 tabs.dir=sub.dir=ticker.dir='rtl';play.className='pelak-category-ticker-pause';spot.className='pelak-category-ticker-spot';
 face.className='pelak-category-ticker-face';note.className='pelak-category-ticker-location';spot.append(face,note);ticker.append(spot,play);ticker.hidden=true;
 const topButtons={},vehicleButtons={};
 for(const k of main){const b=button(labels[k]);b.prepend(symbol(k));b.dataset.category=k;b.onclick=()=>void select(k);tabs.append(b);topButtons[k]=b;}
 for(const k of vehicle){const b=button(k==='auto'?'خودرو و نمایشگاه‌ها':labels[k]);b.prepend(symbol(k));b.dataset.vehicleCategory=k;b.onclick=()=>void select(k);sub.append(b);vehicleButtons[k]=b;}
 root.replaceChildren(tabs,sub,ticker);
 const media=matchMedia('(prefers-reduced-motion: reduce)'),tickMs=Math.max(350,options.intervalMs??6500);
 let source='auto',rows=[],at=0,generation=0,timer=null,dead=false,paused=false,hover=false,focus=false,visible=true,start=null,suppress=0,animation=null;
 const cleanups=[];const cache=new Map();
 function listen(el,name,fn,opts){el.addEventListener(name,fn,opts);cleanups.push(()=>el.removeEventListener(name,fn,opts));}
 function stop(){if(timer!==null){clearTimeout(timer);timer=null;}}
 function render(){
  const item=rows[at];if(!item)return;
  face.textContent=item.name.trim().slice(0,95);note.textContent=typeof item.city==='string'?item.city.slice(0,45):'';
  spot.setAttribute('aria-label',face.textContent+(note.textContent?'، '+note.textContent:''));
 }
 function motion(single=false,manual=false){
  if(media.matches||typeof spot.animate!=='function')return;
  animation?.cancel();
  animation=spot.animate(single?
   [{transform:'perspective(420px) rotateX(0) translateY(0)'},{transform:'perspective(420px) rotateX(10deg) translateY(-2px)'},{transform:'perspective(420px) rotateX(0) translateY(0)'}]:
   [{transform:`perspective(420px) rotateX(${manual?'-12':'13'}deg) translateY(3px)`,opacity:.82},{transform:'perspective(420px) rotateX(0deg) translateY(0)',opacity:1}],
   {duration:420,easing:'ease-out'});
 }
 function step(delta,manual=false){if(!rows.length)return;if(rows.length>1){at=(at+delta+rows.length)%rows.length;render();}motion(rows.length===1,manual);}
 function sync(){
  stop();
  play.hidden=ticker.hidden||media.matches;
  play.textContent=paused?'▷':'Ⅱ';play.setAttribute('aria-label',paused?'ادامهٔ حرکت نوار':'توقف حرکت نوار');
  if(dead||ticker.hidden||document.hidden||media.matches||paused||hover||focus||start||!visible||!rows.length)return;
  timer=setTimeout(()=>{timer=null;step(1);sync();},tickMs);
 }
 async function select(k){
  if(dead||(!main.includes(k)&&!vehicle.includes(k)))return;
  const changed=source!==k||generation===0;
  if(!changed)return;
  const v=++generation;source=k;rows=[];at=0;start=null;suppress=0;ticker.hidden=true;animation?.cancel();sync();
  const top=vehicle.includes(k)?'auto':k;
  for(const [a,b] of Object.entries(topButtons))b.setAttribute('aria-pressed',String(a===top));
  for(const [a,b] of Object.entries(vehicleButtons))b.setAttribute('aria-pressed',String(a===k));
  sub.hidden=top!=='auto';
  options.onChange?.(k);
  try{
   const cached=cache.get(k),loader=options.loaders?.[k];
   const r=cached&&Date.now()-cached.time<45000?cached.rows:typeof loader==='function'?clean(await loader(),k):[];
   if(v!==generation||dead)return;
   if(r.length)cache.set(k,{rows:r,time:Date.now()});
   rows=r;ticker.hidden=!rows.length;render();sync();
  }catch{if(v===generation){rows=[];ticker.hidden=true;sync();}}
 }
 spot.onclick=()=>{const r=rows[at];if(!r||Date.now()<suppress)return;options.onOpen?.(source,r.id);};
 play.onclick=()=>{paused=!paused;sync();};
 listen(ticker,'pointerenter',ev=>{if(ev.pointerType==='mouse'){hover=true;animation?.cancel();sync();}});
 listen(ticker,'pointerleave',()=>{hover=false;start=null;sync();});
 listen(ticker,'focusin',()=>{focus=true;animation?.cancel();sync();});
 listen(ticker,'focusout',ev=>{focus=ticker.contains(ev.relatedTarget);sync();});
 listen(spot,'pointerdown',ev=>{if(rows.length){start={id:ev.pointerId,x:ev.clientX,y:ev.clientY};animation?.cancel();sync();}});
 listen(window,'pointerup',ev=>{
  if(!start||start.id!==ev.pointerId)return;const x=ev.clientX-start.x,y=ev.clientY-start.y;start=null;
  if(Math.abs(x)>36&&Math.abs(x)>Math.abs(y)*1.25){suppress=Date.now()+500;step(x>0?1:-1,true);}
  sync();
 });
 listen(window,'pointercancel',()=>{start=null;sync();});
 listen(spot,'keydown',ev=>{if(ev.key==='ArrowLeft'||ev.key==='ArrowRight'){ev.preventDefault();step(ev.key==='ArrowLeft'?1:-1,true);sync();}});
 listen(document,'visibilitychange',sync);listen(media,'change',()=>{animation?.cancel();sync();});
 const obs='IntersectionObserver' in window?new IntersectionObserver(es=>{visible=!!es[0]?.isIntersecting;sync();}):null;
 if(obs)obs.observe(ticker);
 void select('auto');
 return {select,destroy(){dead=true;++generation;stop();animation?.cancel();obs?.disconnect();cleanups.forEach(fn=>fn());root.replaceChildren();}};
}
