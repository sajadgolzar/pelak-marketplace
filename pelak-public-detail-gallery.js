/* Same public detail gallery controller for SEO/share routes.
   Existing server cover route remains authoritative for every new photo. */
(function(){
'use strict';
const media=document.querySelector('[data-pelak-public-gallery]'),api=window.PelakPublicCard;if(!media||!api)return;
const image=media.querySelector('img'),counter=media.querySelector('[data-pelak-public-count]');if(!image)return;
const links=[...document.querySelectorAll('[data-pelak-gallery-alternative]')];
const first=new URL(image.dataset.pelakOriginalSrc||image.src,location.href);const allowed=u=>['pelakauto.ir','pelakauto.com',location.hostname].includes(u.hostname)&&u.pathname===first.pathname&&/^\/(?:ads\/[a-f0-9-]{36}|market\/ad\/[a-f0-9-]{36})\/cover$/i.test(u.pathname)&&[...u.searchParams.keys()].every(k=>k==='photo');
if(!allowed(first))return;
const paths=[first.href];const alternatives=[];
for(const a of links){try{const u=new URL(a.href,location.href);if(allowed(u)&&!paths.includes(u.href)){paths.push(u.href);alternatives.push(a);}}catch{}}

const expires=media.dataset.pelakExpiry?Date.parse(media.dataset.pelakExpiry):Infinity,until=Date.now()+120000;
const active=()=>Number.isFinite(expires)?Date.now()<expires:expires===Infinity;
function relay(p,opts){if(!active()||!paths.includes(p)||!['pelakauto.ir','www.pelakauto.ir','pelakauto.com','www.pelakauto.com'].includes(location.hostname))return '';const u=new URL(p);u.host='pelakauto.ir';u.protocol='https:';u.searchParams.set('relay','1');if([480,640].includes(opts?.transform?.width)){u.searchParams.set('preview',String(opts.transform.width));u.searchParams.set('card','1');}return u.href;}
const signer={scope:()=>active()&&Date.now()<until?0:null,sign:(p,opts)=>active()&&paths.includes(p)?Promise.resolve(opts?.transform?'':relay(p)||p):Promise.reject(Error('listing unavailable')),invalidate(){},relay};
const retry=document.createElement('button');retry.type='button';retry.textContent='تلاش مجدد';retry.className='button secondary';retry.style.cssText='position:absolute;bottom:32px;left:8px;z-index:5';retry.hidden=true;media.append(retry);if(counter)counter.hidden=paths.length<2;
const originalStyle=image.getAttribute('style')||'display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:contain';
const ctl=api.mountGallery({media,paths,signer,full:true,prime:true,adoptInitial:true,initialOriginal:!image.dataset.pelakOriginalSrc,image,counter,retry,makeImage(){const im=document.createElement('img');im.width=640;im.height=480;im.style.cssText=originalStyle;return im;}});
alternatives.forEach((a,i)=>{const thumb=a.querySelector('img');if(thumb){const label=thumb.alt||a.getAttribute('aria-label')||'عکس '+(i+2).toLocaleString('fa-IR');a.replaceChildren(document.createTextNode(label));}a.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!event.cancelable)return;event.preventDefault();void ctl.choose(i+1);});});
window.addEventListener('pagehide',e=>{if(!e.persisted)ctl.dispose()},{once:true});
})();
