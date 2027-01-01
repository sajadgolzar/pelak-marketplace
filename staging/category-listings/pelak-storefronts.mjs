import {mountSearchableSelect,exactText} from './pelak-searchable-select.mjs';
import {activeStorefrontCounts,storefrontCountLabel,createStorefrontProfile,shareStorefront,storefrontIcon} from './pelak-storefront-profile.mjs';
import {draftPublicPointFields,publicPointReady,publicPointFields,mountPublicPointPicker,mountPublishedPoint} from '../../pelak-public-point.mjs';
import {storefrontPublicScope} from './pelak-storefront-routing.mjs';
import {showroomTrade,matchesShowroomTrade,filteredShowrooms,publicShowrooms,storefrontCategoryFilter} from './pelak-unified-businesses.mjs';
import {createVehicleStoreCard,refreshVehicleStoreCounts} from '../../pelak-showroom-profile.mjs';
import {restoreBrowseField} from './pelak-browse-filters.mjs';
import {geographicMatch,annotateGeography,withPublicPointFields} from '../../pelak-geography-core.mjs';
import {installCategoryFormStyle} from './pelak-category-form-style.mjs';
import {applySearchLocation} from './pelak-all-category-search.mjs';
import {storefrontAvatarReady,enrichStorefrontAvatars,validAvatar,inspectAvatarJpeg} from './pelak-storefront-avatar.mjs';
export {storefrontAvatarReady};
import {bindNearEnd} from './pelak-near-end.mjs';
import {createCategoryCard} from './pelak-category-card.mjs';
import {mountCategoryCatalog} from './pelak-category-catalog.mjs';
import {prepareListingJpeg} from '../../pelak-listing-image.mjs';
import {mountAvatarCrop} from '../../pelak-avatar-crop.mjs';
import {tradeGroups,tradeById,findTrades,normalizeTrade} from './pelak-trade-taxonomy.mjs';
const labels=Object.freeze({property:'مشاوران املاک',stay:'اقامتگاه‌ها',motor:'فروشگاه‌های موتورسیکلت',parts:'فروشگاه‌های قطعات',business:'کسب‌وکارها و خدمات'});
const table='pelak_storefront_drafts',pub='pelak_public_category_storefronts';
const select='id,category,trade_key,name,city,neighborhood,description,status,share_verified_phone';
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,action)=>{const x=el('button',label);x.type='button';x.onclick=action;return x;};
function unpack(r){if(r.error)throw new Error(r.error.message==='PELAK_VERIFIED_IR_PHONE_REQUIRED'?'PELAK_VERIFIED_IR_PHONE_REQUIRED':r.error.message==='PELAK_PROFILE_PHOTO_REQUIRED'?'عکس پروفایل معتبر برای ارسال الزامی است.':'عملیات انجام نشد. دسترسی یا اطلاعات را بررسی کن.');return r.data;}
function key(k){if(!Object.hasOwn(labels,k))throw new Error('دسته معتبر نیست.');return k;}
function fillTradeSelect(select,q,empty,value=''){
 const ids=new Set(findTrades(q).map(t=>t.id));if(value)ids.add(value);
 const none=el('option',empty);none.value='';select.replaceChildren(none);
 for(const g of tradeGroups){
  const group=el('optgroup');group.label=g.label;
  for(const t of g.trades.filter(x=>ids.has(x.id))){const o=el('option',t.label);o.value=t.id;group.append(o);}
  if(group.children.length)select.append(group);
 }
 select.value=value;
}
const digits=/^\+98[0-9]{10}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const irMobile=/^\+989[0-9]{9}$/;
const ascii=v=>String(v??'').replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
export function verifiedStorePhone(u){const p=String(u?.phone??'').trim();return Boolean(u?.phone_confirmed_at&&irMobile.test(p.startsWith('+')?p:'+'+p));}
export function normalizeStorePhone(v){let n=ascii(v).replace(/[\s()-]/g,'');if(/^09[0-9]{9}$/.test(n))n='+98'+n.slice(1);else if(/^989[0-9]{9}$/.test(n))n='+'+n;else if(/^00989[0-9]{9}$/.test(n))n='+'+n.slice(2);return irMobile.test(n)?n:'';}
export function initialStoreTrade(selected,query){if(Object.hasOwn(tradeById,selected))return selected;const exact=Object.values(tradeById).filter(t=>normalizeTrade(t.label)===normalizeTrade(query));if(exact.length===1)return exact[0].id;const matches=query?.trim()?findTrades(query):[];return matches.length===1?matches[0].id:'';}
const avatarBucket='pelak-storefront-avatars';
function cols(ready,point=false){return select+(ready?',avatar_path':'')+(point?',public_latitude,public_longitude':'');}
function publicCols(ready,base){return base+(ready?',avatar_path':'');}

export function storefrontAPI(db){
 async function account(){const u=unpack(await db.auth.getUser())?.user;if(!u?.id)throw new Error('اول وارد حساب پلاک شو.');return u;}
 async function actor(){return (await account()).id;}
 async function sameOwner(id){const u=await account();if(u.id!==id)throw Error('حساب کاربری تغییر کرده است.');return u;}
 
 return {
  account,
  async revisionReady(){try{const r=await db.rpc('pelak_storefront_revision_ready_v1');return !r.error&&r.data===true;}catch{return false;}},
  async publicCopy(id){if(!uuid.test(id??''))return null;return unpack(await db.from(pub).select('id,avatar_path').eq('id',id).maybeSingle());},
  async beginRevision(id){await actor();if(!uuid.test(id??''))throw Error('شناسهٔ کسب‌وکار نامعتبر است.');return unpack(await db.rpc('pelak_storefront_begin_revision_v1',{p_id:id}));},
  async mine(k,verifiedOwner=null){const id=verifiedOwner||await actor();return unpack(await db.from(table).select(cols(await storefrontAvatarReady(db),await publicPointReady(db,table))).eq('category',key(k)).eq('owner_id',id).maybeSingle());},
  async save(k,p,id,expectedOwner=null){
   const u=await actor();if(expectedOwner&&u!==expectedOwner)throw Error('حساب کاربری تغییر کرده است.');k=key(k);const enabled=await publicPointReady(db,table);const columns=cols(await storefrontAvatarReady(db),enabled);
   const fields={name:p.name.trim(),city:p.city.trim(),neighborhood:p.neighborhood.trim(),description:p.description.trim(),share_verified_phone:p.consent===true};
   Object.assign(fields,await draftPublicPointFields(db,table,{id,owner:u,category:k,city:fields.city,fields:p}));
   if(k==='business'){if(!Object.hasOwn(tradeById,p.tradeKey))throw new Error('یک رسته را انتخاب کن.');fields.trade_key=p.tradeKey;}
   if(!id)return unpack(await db.from(table).insert({...fields,category:k}).select(columns).single());
   const row=unpack(await db.from(table).update(fields).eq('owner_id',u).eq('id',id).eq('category',k).in('status',['draft','returned']).select(columns).maybeSingle());
   if(!row)throw new Error('این درخواست فعلاً قابل ویرایش نیست.');return row;
  },
  async avatar(k,row,file,owner){
   if(!await storefrontAvatarReady(db)||!uuid.test(row?.id??'')||!['draft','returned'].includes(row.status))throw Error('ویرایش عکس در دسترس نیست.');
   await sameOwner(owner);const bucket=db.storage.from(avatarBucket);
   const previous=row.avatar_path??null;let path=null;const published=row.status==='returned'&&await this.revisionReady()?await this.publicCopy(row.id):null;
   // The former public avatar is recorded on approval; do not touch any
   // untracked in-flight or still referenced image. Existing Storage RLS checks ownership.
   if(file&&published){
    const retired=unpack(await db.from(table).select('retired_avatar_path').eq('id',row.id).eq('owner_id',owner).maybeSingle())?.retired_avatar_path;
    if(validAvatar(retired,row.id)&&retired!==previous&&retired!==published.avatar_path){await sameOwner(owner);await bucket.remove([retired]);}
   }
   if(file){const jpeg=await prepareListingJpeg(file,{maxBytes:12*1024*1024,maxEdge:720,quality:.82,maxPixels:50_000_000,maxOutputBytes:1024*1024});await sameOwner(owner);path=row.id+'/'+crypto.randomUUID()+'.jpg';const result=await bucket.upload(path,jpeg,{contentType:'image/jpeg',cacheControl:'120',upsert:false});if(result.error)throw Error('بارگذاری عکس ناموفق بود. دوباره تلاش کن.');}
   try{await sameOwner(owner);
   let q=db.from(table).update({avatar_path:path}).eq('id',row.id).eq('owner_id',owner).eq('category',key(k)).in('status',['draft','returned']);
   q=previous?q.eq('avatar_path',previous):q.is('avatar_path',null);
   const result=await q.select(cols(true)).maybeSingle();
   if(result.error||!result.data){throw Error('ذخیره عکس تأیید نشد. فرم محفوظ است؛ دوباره تلاش کن.');}
   let cleanupWarning=false;
   if(validAvatar(previous,row.id)&&previous!==path&&previous!==published?.avatar_path){try{await sameOwner(owner);const removed=await bucket.remove([previous]);if(removed.error)cleanupWarning=true;else if(!Array.isArray(removed.data)||!removed.data.length){const check=await bucket.createSignedUrl(previous,1);cleanupWarning=!check.error&&Boolean(check.data?.signedUrl);}}catch{cleanupWarning=true;}}
   return {...result.data,...(cleanupWarning?{_avatarCleanupWarning:true}:{})};}catch(e){if(path){try{await sameOwner(owner);await bucket.remove([path]);}catch{}}throw e;}
  },
  async avatarURL(path,id){if(!validAvatar(path,id))return '';const r=await db.storage.from(avatarBucket).createSignedUrl(path,120);return !r.error?r.data?.signedUrl??'':'';},
  async send(id,expectedOwner=null){const u=await actor();if(expectedOwner&&u!==expectedOwner)throw Error('حساب کاربری تغییر کرده است.');return unpack(await db.rpc('pelak_storefront_submit_with_avatar_v1',{p_id:id}));},
  async return(id){await actor();return unpack(await db.rpc('pelak_storefront_review',{p_id:id,p_return:true}));},
  async counts(){await actor();return Object.fromEntries((unpack(await db.rpc('pelak_storefront_review_count'))??[]).map(r=>[r.category,Number(r.pending_count)]));},
  async pending(k){await this.counts();return unpack(await db.from(table).select(cols(await storefrontAvatarReady(db),await publicPointReady(db,table))).eq('category',key(k)).eq('status','pending').order('created_at',{ascending:true}).limit(50))??[];},
  async markAvatarReviewed(id,path){await actor();if(!validAvatar(path,id))throw Error('مسیر عکس نامعتبر است.');const result=unpack(await db.rpc('pelak_storefront_avatar_review_v1',{p_id:id,p_path:path}));if(result!==true)throw Error('بررسی عکس ثبت نشد.');},
  async publish(id,on){await actor();return unpack(await db.rpc('pelak_storefront_publish',{p_id:id,p_publish:on===true}));},
  async removePublic(id,expectedOwner){if(!uuid.test(id??''))throw Error('شناسه فروشگاه معتبر نیست.');await sameOwner(expectedOwner);const result=await db.rpc('pelak_owner_remove_storefront_v1',{p_id:id});if(result.error||result.data!==true)throw Error('حذف فروشگاه تأیید نشد؛ وضعیت را دوباره بررسی کن.');return true;},
  async directory(k,location){key(k);if(k==='stay')return [];let q=storefrontPublicScope(db.from(pub).select(publicCols(await storefrontAvatarReady(db),withPublicPointFields('id,category,name,city,neighborhood,description,contact_phone,trade_key',location))),k);if(location)q=applySearchLocation(q,location);return unpack(await q.order('city').order('name').limit(100))??[];},
  async searchDirectory(k,{query='',trade='',city='',offset=0,limit=25,location,unified=false}={}){
   key(k);if(k==='stay'||(unified&&trade===showroomTrade.id))return [];const text=String(query??'').trim().slice(0,100);const matches=k==='business'&&text?findTrades(text).slice(0,30).map(t=>t.id):[];
   if(unified||k==='property'||k==='business'||location?.city||location?.province||location?.cities?.length){
    const clean=x=>String(x??'').normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
    const term=clean(text),cityTerm=clean(city).slice(0,80);
    const base=db.from(pub).select(publicCols(await storefrontAvatarReady(db),withPublicPointFields('id,category,name,city,neighborhood,description,contact_phone,trade_key',location)));
    let q=unified?storefrontCategoryFilter(base,trade):storefrontPublicScope(base,k);
    if(location)q=applySearchLocation(q,location);if(cityTerm)q=q.ilike('city','%'+cityTerm+'%');if(trade&&!unified)q=q.eq('trade_key',trade);
    if(term)q=q.or(['name','city','neighborhood','description'].map(f=>f+'.ilike.%'+term+'%').concat(matches.filter(t=>/^[a-z0-9-]+$/.test(t)).map(t=>'trade_key.eq.'+t)).join(','));
    return unpack(await q.order('city').order('name').order('id').range(offset,offset+limit-1))??[];
   }
   return enrichStorefrontAvatars(db,unpack(await db.rpc('pelak_search_storefronts_v1',{p_category:k,p_query:text,p_trade_matches:matches,p_trade:trade,p_city:city,p_offset:offset,p_limit:limit}))??[]);
  }
 };
}
export function mountStorefrontDirectory(root,db,{category,initialStoreId=null,location,heading,initialFilters={},onRegister,unified=false,initialTrade=''}){
 const k=key(category),api=storefrontAPI(db),message=el('p'),grid=el('div'),detail=el('section'),registration=el('section'),search=el('input'),city=el('input'),suggestions=el('div');
 let active=true,epoch=0,offset=0,timer=null,cleanup=null,cards=[],inventoryCleanup=null,storePointCleanup=null,profileCleanup=null;const countsById=new Map();let showroomRows=null,showroomError=false;
 search.type='search';search.placeholder=k==='business'?'جست‌وجوی نام یا رستهٔ کسب‌وکار':'جست‌وجوی نام';search.setAttribute('aria-label','جست‌وجوی کسب‌وکار');
 city.type='search';city.placeholder='شهر (اختیاری)';city.setAttribute('aria-label','شهر');message.setAttribute('role','status');
 suggestions.className='pelak-category-subtabs pelak-storefront-trade-suggestions';suggestions.setAttribute('aria-label','رسته‌های مرتبط');
 let sectorPicker=null;const sector=el('select');sector.setAttribute('aria-label','رستهٔ شغلی');fillTradeSelect(sector,'','همهٔ رسته‌ها');if(unified){for(const [id,n] of [[showroomTrade.id,showroomTrade.label],['pelak-category-property','دفتر مشاور املاک'],['pelak-category-motor','فروشگاه موتورسیکلت'],['pelak-category-parts','فروشگاه لوازم یدکی']]){const opt=el('option',n);opt.value=id;sector.append(opt);}if(initialTrade===showroomTrade.id)sector.value=initialTrade;}
 const more=btn('فروشگاه‌های بیشتر',()=>{});more.onclick=null;const pager=bindNearEnd(more,fetchPage);
 function paintSuggestions(){suggestions.replaceChildren();if(k!=='business'||!search.value.trim()||sector.value)return;for(const t of [...(unified&&matchesShowroomTrade(search.value)?[showroomTrade]:[]),...findTrades(search.value)].slice(0,6)){suggestions.append(btn(t.label,()=>{sector.value=t.id;sectorPicker?.sync();search.value='';reset();}));}}
 function clearCards(){cards.splice(0).forEach(c=>c.dispose());grid.replaceChildren();}
 function closeProfile(){profileCleanup?.();profileCleanup=null;storePointCleanup?.();storePointCleanup=null;inventoryCleanup?.();inventoryCleanup=null;}
 function openStore(x,card){++epoch;closeProfile();grid.hidden=true;directoryHead.hidden=true;suggestions.hidden=true;message.hidden=true;pager.reset(false);const back=btn('بازگشت به فهرست',()=>{closeProfile();detail.replaceChildren();directoryHead.hidden=false;suggestions.hidden=false;message.hidden=false;if(initialStoreId){initialStoreId=null;reset();}else{grid.hidden=false;pager.reset(more.dataset.available==='1');card?.node.querySelector('button')?.focus();}});back.className='pelak-store-back';
 const profile=createStorefrontProfile(x,{db,kind:'store',key:x.id,count:countsById.get(x.id),avatarURL:validAvatar(x.avatar_path,x.id)?()=>api.avatarURL(x.avatar_path,x.id):null,onShare:feedback=>shareStorefront(x,'https://pelakauto.ir/market/shop/'+x.id.toLowerCase()+'/?src=share#share',feedback)});
 profileCleanup=()=>profile.dispose();detail.replaceChildren(back,profile.node);window.PelakMetricsV3?.detail(x,'storefront');
 const pointDetail=el('div');pointDetail.className='pelak-store-map-slot';profile.node.append(pointDetail);void mountPublishedPoint(pointDetail,{db,table:pub,id:x.id,read:()=>({city:x.city,neighborhood:x.neighborhood})}).then(done=>{if(!active||!pointDetail.isConnected){done?.();return;}storePointCleanup=done;const button=pointDetail.querySelector('button');if(button){button.textContent='موقعیت';button.prepend(storefrontIcon(document,'pin'));profile.actions.append(button);}else pointDetail.remove();});
 const stock=el('section');stock.append(el('h3','آگهی‌های فعال'));const inventory=el('div');stock.append(inventory);detail.append(stock);
 inventoryCleanup=mountCategoryCatalog(inventory,db,{category:x.category==='business'?'services':x.category,storefrontId:x.id});profile.heading.focus();
 void activeStorefrontCounts(db,[x]).then(counts=>{if(active&&profile.node.isConnected&&counts.has(x.id)){countsById.set(x.id,counts.get(x.id));profile.count(counts.get(x.id));}}).catch(()=>{});
 }
 function draw(rows){const visible=[];for(const x of rows){if(geographicMatch(x,location)==='outside')continue;let card;const actualCategory=unified?x.category:k;card=createCategoryCard({...x,category:actualCategory,activeCount:countsById.get(x.id)},{db,category:actualCategory,store:true,onOpen:()=>openStore(x,card)});annotateGeography(card.node,x,location);cards.push(card);grid.append(card.node);visible.push([x,card]);}
 void activeStorefrontCounts(db,visible.map(([x])=>x)).then(counts=>{if(!active)return;for(const [x,card] of visible){if(!card.node.isConnected||!counts.has(x.id))continue;countsById.set(x.id,counts.get(x.id));const el=card.node.querySelector('.pelak-store-count');if(el)el.textContent=storefrontCountLabel(counts.get(x.id));}}).catch(()=>{});
 }
 function drawShowrooms(rows){const nodes=[];for(const row of rows){let avatarURL='';try{if(typeof row.avatar_path==='string'&&/^[a-zA-Z0-9._/-]+$/.test(row.avatar_path)&&!row.avatar_path.includes('..'))avatarURL=db.storage.from('pelak-showrooms').getPublicUrl(row.avatar_path).data.publicUrl;else avatarURL=row.logo;}catch{}const card=createVehicleStoreCard(row,{avatarURL,db});if(card){annotateGeography(card,row,location);nodes.push(card);cards.push({node:card,dispose:()=>card.__pelakDisposeStoreCard?.()});grid.append(card);}}
  void refreshVehicleStoreCounts(nodes,(name,args)=>db.rpc(name,args));
 }
 async function loadShowrooms(){if(!unified)return [];if(showroomRows)return showroomRows;const r=await db.rpc('pelak_public_showroom_directory');if(r.error||!Array.isArray(r.data))throw Error('فهرست نمایشگاه‌ها در دسترس نیست.');showroomRows=publicShowrooms(r.data);return showroomRows;}
 async function fetchPage(){
  const v=epoch,current=offset;message.textContent='در حال جست‌وجو…';
  try{const filter={query:search.value,trade:k==='business'?sector.value:'',city:city.value,offset:current,limit:26,location,unified};const [storeResult,showResult]=await Promise.allSettled([api.searchDirectory(k,filter),current===0&&unified&&(!filter.trade||filter.trade===showroomTrade.id)?loadShowrooms():Promise.resolve([])]);if(!active||v!==epoch)return false;const rows=storeResult.status==='fulfilled'?storeResult.value:[];showroomError=showResult.status==='rejected';if(storeResult.status==='rejected'&&showroomError)throw Error('دریافت کسب‌وکارها انجام نشد.');
   if(current===0){clearCards();detail.replaceChildren();grid.hidden=false;}
   draw(rows.slice(0,25));if(current===0&&showResult.status==='fulfilled')drawShowrooms(filteredShowrooms(showResult.value,filter));offset=current+Math.min(rows.length,25);more.dataset.available=rows.length>25?'1':'0';
   if(showroomError||storeResult.status==='rejected'){message.replaceChildren(document.createTextNode('بخشی از فهرست بارگذاری نشد. '),btn('تلاش دوباره',reset));}else message.textContent=grid.children.length?'':'کسب‌وکار مرتبط ثبت و تأیید نشده است.';return rows.length>25;
  }catch(e){if(active&&v===epoch){message.textContent='دریافت کسب‌وکارها انجام نشد.';}throw e;}
 }
 function reset(){closeProfile();directoryHead.hidden=false;suggestions.hidden=false;message.hidden=false;clearTimeout(timer);++epoch;offset=0;clearCards();detail.replaceChildren();grid.hidden=false;pager.reset();paintSuggestions();void pager.start();}
 function debounce(){clearTimeout(timer);epoch++;pager.reset(false);paintSuggestions();timer=setTimeout(reset,260);}
 search.addEventListener('input',debounce);city.addEventListener('input',debounce);sector.addEventListener('change',reset);
 installCategoryFormStyle(root.ownerDocument);
 const directoryHead=el('div');directoryHead.className='pelak-storefront-directory-head';if(unified&&!root.ownerDocument.getElementById('pelak-unified-business-grid-style')){const style=el('style');style.id='pelak-unified-business-grid-style';style.textContent='.pelak-unified-business-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:8px}.pelak-unified-business-grid>.pelak-category-catalog-card{margin:0}.pelak-unified-business-grid[hidden]{display:none!important}';root.ownerDocument.head.append(style);}
 const register=btn(k==='property'?'ثبت دفتر مشاور املاک':k==='stay'?'ثبت اقامتگاه':k==='business'?'ثبت کسب‌وکار جدید':'ثبت فروشگاه',()=>{if(onRegister){onRegister(k);return;}if(cleanup){registration.scrollIntoView({block:'start'});return;}registration.hidden=false;++epoch;clearTimeout(timer);// Directory search is browsing state, not the new store's registration data.
 filters.hidden=true;suggestions.hidden=true;message.hidden=true;grid.hidden=true;detail.hidden=true;pager.reset(false);cleanup=mountStorefrontOwner(registration,db,{category:k,registrationOnly:true,onClose:()=>{cleanup?.();cleanup=null;registration.hidden=true;filters.hidden=false;suggestions.hidden=false;message.hidden=false;detail.hidden=false;reset();register.focus();}});registration.scrollIntoView({block:'start'});});register.className='pelak-storefront-register';register.dataset.storefrontCategory=k;
 const filters=el('div');filters.className='pelak-storefront-directory-filters';filters.append(search,...(!location?[city]:[]),...(k==='business'?[sector]:[]));
 for(const field of [search,city,sector])restoreBrowseField(field,initialFilters);if(k==='business')sectorPicker=mountSearchableSelect(sector,{matches:q=>new Set([...findTrades(q).map(t=>t.id),...(unified&&matchesShowroomTrade(q)?[showroomTrade.id]:[])])});directoryHead.append(...(unified?[]:[el('h2',heading||labels[k]),register]),filters);registration.hidden=true;registration.className='pelak-storefront-registration';
 if(unified)grid.className='pelak-unified-business-grid';root.replaceChildren(directoryHead,registration,suggestions,message,grid,more,detail);
 if(k==='stay')message.textContent='فهرست عمومی این بخش هنوز فعال نیست.';
 else if(initialStoreId&&/^[a-f0-9-]{36}$/i.test(initialStoreId)){const v=++epoch;message.textContent='در حال دریافت فروشگاه…';void storefrontAvatarReady(db).then(ready=>{const base=db.from(pub).select(publicCols(ready,'id,category,name,city,neighborhood,description,contact_phone,trade_key'));return (unified?storefrontCategoryFilter(base,''):storefrontPublicScope(base,k)).eq('id',initialStoreId).maybeSingle();}).then(r=>{if(!active||epoch!==v)return;if(r.error||!r.data){message.textContent='فروشگاه در دسترس نیست.';return;}message.textContent='';openStore(r.data,null);}).catch(()=>{if(active)message.textContent='فروشگاه در دسترس نیست.';});}else reset();
 return ()=>{active=false;epoch++;clearTimeout(timer);pager.close();clearCards();closeProfile();cleanup?.();sectorPicker?.dispose();root.replaceChildren();};
}
export function mountStorefrontOwner(root,db,{category,onClose,registrationOnly=false,initialTrade=''}){
 const k=key(category),api=storefrontAPI(db),form=el('form'),status=el('p'),controls=el('div'),editor=el('div'),section=el('section'),grid=el('div');let row,active=true,busy=false,owner=null,registrationStarted=false,manageExisting=false,photoFile=null,photoRemove=false,objectURL='',photoReady=false,phoneBusy=false,pendingPhone='',avatarCleanupWarning=false;
 installCategoryFormStyle(root.ownerDocument);editor.className='pelak-ad-editor pelak-storefront-editor';
 section.className='pelak-ad-editor__section';grid.className='pelak-ad-editor__grid';controls.className='pelak-ad-editor__actions';
 status.setAttribute('role','status');status.className='pelak-ad-editor__message';status.textContent='در حال آماده‌سازی فرم…';
 form.setAttribute('aria-label','فرم ثبت دفتر یا فروشگاه');form.autocomplete='off';form.hidden=true;
 const fields={tradeKey:el('select'),name:el('input'),province:el('select'),city:el('select'),neighborhood:el('input'),description:el('textarea')};
 fields.province.setAttribute('aria-label','استان *');fields.city.setAttribute('aria-label','شهر *');fields.name.required=fields.province.required=fields.city.required=true;fields.name.minLength=2;
 fields.name.autocomplete='off';fields.name.name='pelakStoreDisplayName';fields.name.maxLength=100;fields.name.placeholder=k==='property'?'نام دفتر مشاور املاک':'نام کسب‌وکار یا فروشگاه';
 fields.neighborhood.maxLength=100;fields.neighborhood.placeholder='مثلاً گلسار';fields.description.maxLength=700;fields.description.rows=4;fields.description.placeholder='معرفی کوتاه فعالیت و خدمات';
 const location=window.PelakLocation?.bindRegistrationSelect(fields.province,fields.city);
 if(!location){fields.province.append(el('option','فهرست استان‌ها در دسترس نیست'));fields.province.firstChild.value='';fields.city.disabled=true;}
 function label(text,a,wide=false){const l=el('label'),name=el('span',text.replace(/\s*\*\s*$/,''));l.className='pelak-ad-editor__field'+(wide?' pelak-ad-editor__field--wide':'');if(!a.hasAttribute('aria-label'))a.setAttribute('aria-label',text);if(a.required){const star=el('span',' *');star.className='pelak-required-star';star.setAttribute('aria-hidden','true');name.append(star);}l.append(name,a);return l;}
 // One visible field: type directly to find the trade, or open the entire list.
 let resetTradeSearch=()=>{};const locationAssignShowroom=()=>{root.closest('dialog')?.close();if(window.pelakNavigate)window.pelakNavigate('dealer-register');else window.location.assign('/?pelakView=dealer-register');};
 const nameLabel=label(k==='property'?'نام دفتر مشاور املاک *':'نام فروشگاه یا کسب‌وکار *',fields.name,true);
 if(k!=='business')grid.append(nameLabel);
 if(k==='business'){
  const select=fields.tradeKey;
  // Retain the canonical trade ID for saving and existing owner/review flows.
  select.name='tradeKey';select.hidden=true;select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  fillTradeSelect(select,'','رسته را انتخاب کن','');
  const tradeSearch=el('input'),matches=el('div'),tradeField=el('div'),caption=el('span','رستهٔ شغلی'),star=el('span',' *'),toggle=btn('⌄',()=>{if(matches.hidden){tradeSearch.focus();openTrades(select.value?'':tradeSearch.value);}else closeTrades();}),inputRow=el('div');
  tradeField.className='pelak-ad-editor__field pelak-ad-editor__field--wide pelak-store-trade-field';
  star.className='pelak-required-star';star.setAttribute('aria-hidden','true');caption.append(star);
  tradeSearch.type='search';tradeSearch.required=true;tradeSearch.autocomplete='off';tradeSearch.placeholder='جست‌وجو: نقاشی، تعمیرگاه، آرایشگاه…';tradeSearch.setAttribute('aria-label','جست‌وجوی رستهٔ شغلی');tradeSearch.setAttribute('aria-controls','pelak-store-trade-matches');tradeSearch.setAttribute('aria-expanded','false');
  inputRow.className='pelak-store-trade-input';toggle.setAttribute('aria-label','نمایش فهرست کامل رسته‌ها');toggle.setAttribute('aria-controls','pelak-store-trade-matches');toggle.setAttribute('aria-expanded','false');
  matches.id='pelak-store-trade-matches';matches.className='pelak-store-trade-matches';matches.setAttribute('aria-label','نتایج جست‌وجوی رسته');matches.hidden=true;
  const empty=el('p','رسته‌ای پیدا نشد. عبارت دیگری بنویس.');
  function validity(){tradeSearch.setCustomValidity(select.value?'':'یک رسته را از نتایج انتخاب کن.');}
  function closeTrades(){matches.hidden=true;tradeSearch.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');}
  function syncSelection(){tradeSearch.value=tradeById[select.value]?.label||'';validity();closeTrades();}
  function pickTrade(id){if(id===showroomTrade.id&&registrationOnly){if((fields.name.value||photoFile)&&!window.confirm('فرم نمایشگاه خودرو جداست و اطلاعات واردشده در این فرم منتقل نمی‌شود. ادامه می‌دهی؟'))return;locationAssignShowroom();return;}select.value=id;syncSelection();tradeSearch.focus();closeTrades();select.dispatchEvent(new Event('change',{bubbles:true}));}
  function openTrades(query=''){
   matches.replaceChildren();const found=[...(registrationOnly&&matchesShowroomTrade(query)?[showroomTrade]:[]),...findTrades(query)];
   for(const t of found){const choice=btn(t.label,()=>pickTrade(t.id));choice.dataset.tradeId=t.id;choice.setAttribute('aria-pressed',String(select.value===t.id));choice.append(el('small',tradeGroups.find(g=>g.id===t.group)?.label||''));matches.append(choice);}
   if(!found.length)matches.append(empty);
   matches.hidden=false;tradeSearch.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');matches.scrollTop=0;
  }
  tradeSearch.addEventListener('focus',()=>{if(matches.hidden)openTrades(select.value?'':tradeSearch.value);});
  tradeSearch.addEventListener('click',()=>{if(matches.hidden)openTrades(select.value?'':tradeSearch.value);});
  let composing=false;function chooseTypedTrade(){if(composing)return;const q=exactText(tradeSearch.value),exact=q?Object.values(tradeById).filter(t=>exactText(t.label)===q):[];
   // Showroom is a navigation action with a possible unsaved-data warning, not
   // an ordinary choice; keep its explicit user tap.
   if(exact.length===1){pickTrade(exact[0].id);return;}select.value='';validity();openTrades(tradeSearch.value);}
  tradeSearch.addEventListener('input',e=>{if(!e.isComposing)chooseTypedTrade();});tradeSearch.addEventListener('compositionstart',()=>{composing=true;});tradeSearch.addEventListener('compositionend',()=>{composing=false;chooseTypedTrade();});
  tradeSearch.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeTrades();}else if(e.key==='ArrowDown'){e.preventDefault();if(matches.hidden)openTrades(select.value?'':tradeSearch.value);matches.querySelector('button')?.focus();}else if(e.key==='Enter'&&!matches.hidden){e.preventDefault();const choices=matches.querySelectorAll('button');if(choices.length===1)choices[0].click();else choices[0]?.focus();}});
  matches.addEventListener('keydown',e=>{const choices=[...matches.querySelectorAll('button')],i=choices.indexOf(e.target);if(e.key==='Escape'||e.key==='ArrowUp'&&i===0){e.preventDefault();e.stopPropagation();tradeSearch.focus();if(e.key==='Escape')closeTrades();}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();choices[Math.max(0,Math.min(choices.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();}});
  // Safari touch buttons may not receive focus; keep the list alive until their click.
  matches.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();});
  toggle.addEventListener('pointerdown',e=>e.preventDefault());
  // Close after outside click, not on focusout: collapsing earlier can move the tapped action.
  const outsideTrade=e=>{if(!tradeField.isConnected){document.removeEventListener('click',outsideTrade);return;}if(!tradeField.contains(e.target))closeTrades();};document.addEventListener('click',outsideTrade);
  tradeField.addEventListener('keydown',e=>{if(e.key==='Tab')queueMicrotask(()=>{if(!tradeField.contains(document.activeElement))closeTrades();});});
  select.addEventListener('change',syncSelection);resetTradeSearch=syncSelection;
  const inputLabel=el('label');inputLabel.className='pelak-store-trade-label';inputLabel.append(caption,tradeSearch);
  inputRow.append(inputLabel,toggle);tradeField.append(inputRow,select,matches);grid.append(tradeField,nameLabel);syncSelection();
 }
 grid.append(label('استان *',fields.province),label('شهر *',fields.city),label('محله (اختیاری)',fields.neighborhood,true));
 const exactMap=el('section');exactMap.hidden=true;let pointPicker=null,pointEnabled=false,pointState=publicPointFields(),pointKnown=false,pointDirty=false;
 const mapCard=el('section'),mapPanel=el('div'),mapSummary=el('p','استان، شهر و محله محل کسب‌وکار را از روی نقشه انتخاب کن.'),mapToggle=btn('انتخاب موقعیت روی نقشه',toggleMap),mapDone=btn('تأیید موقعیت',()=>{if(!location?.valid()){mapSummary.textContent='ابتدا یک شهر معتبر انتخاب کن.';return;}mapPanel.hidden=true;mapDone.hidden=true;mapToggle.setAttribute('aria-expanded','false');mapSummary.textContent=[fields.province.value,fields.city.value,fields.neighborhood.value].filter(Boolean).join(' · ');mapToggle.focus();});
 let mapCleanup=null,mapLoading=false;
 mapCard.className='pelak-storefront-map pelak-ad-editor__field--wide';mapToggle.className='pelak-map-launch';mapToggle.setAttribute('aria-expanded','false');mapSummary.setAttribute('role','status');mapPanel.hidden=mapDone.hidden=true;mapDone.className='pelak-ad-editor__primary';
 mapCard.append(mapToggle,mapSummary,mapPanel,mapDone);grid.append(mapCard,exactMap,label('معرفی کوتاه (اختیاری)',fields.description,true));
 function syncMap(){if(!mapPanel.hidden)mapCleanup?.refresh?.();}
 async function toggleMap(){if(mapLoading||!location)return;mapPanel.hidden=!mapPanel.hidden;mapDone.hidden=mapPanel.hidden;mapToggle.setAttribute('aria-expanded',String(!mapPanel.hidden));if(mapPanel.hidden)return;
  if(mapCleanup){mapCleanup.refresh?.();return;}mapLoading=true;mapPanel.textContent='در حال آماده‌سازی نقشه…';
  try{const source='/pelak-geography-map.mjs?v=7',module=await import(source);if(!active||!mapPanel.isConnected)return;
   mapCleanup=await module.mountGeographyMap(mapPanel,{registration:true,read:()=>({province:fields.province.value,city:fields.city.value,neighborhood:fields.neighborhood.value}),onChoose:next=>{
    if(!next.city){fields.province.value=next.province;fields.province.dispatchEvent(new Event('change',{bubbles:true}));}
    else location.setCity(next.city,next.province);
    fields.neighborhood.value=next.neighborhood||'';mapSummary.textContent=[fields.province.value,fields.city.value,fields.neighborhood.value].filter(Boolean).join(' · ')||'شهر را انتخاب کن.';
   }});
  }catch{if(active)mapPanel.textContent='نقشه در دسترس نیست؛ می‌توانی استان، شهر و محله را دستی انتخاب کنی.';}finally{mapLoading=false;}
 }
 function clearPoint(){pointState=publicPointFields();pointKnown=pointEnabled;pointDirty=pointEnabled;pointPicker?.set(pointState);}
 fields.province.addEventListener('change',()=>{fields.neighborhood.value='';clearPoint();syncMap();});fields.city.addEventListener('change',()=>{fields.neighborhood.value='';clearPoint();syncMap();});
 fields.neighborhood.addEventListener('change',syncMap);
 const photoBox=el('div');photoBox.className='pelak-storefront-photo-box';photoBox.hidden=true;
 const photo=el('img');photo.className='pelak-storefront-avatar';photo.alt='پیش‌نمایش عکس پروفایل';photo.hidden=true;
 const photoInput=el('input');photoInput.type='file';photoInput.accept='image/*,.heic,.heif';photoInput.setAttribute('aria-label','عکس پروفایل فروشگاه');
 const removePhoto=btn('حذف عکس',()=>{crop.reset();photoRemove=true;photoFile=null;clearPreview();photo.hidden=true;removePhoto.hidden=true;});removePhoto.hidden=true;
 function clearPreview(){if(objectURL){URL.revokeObjectURL(objectURL);objectURL='';}photo.removeAttribute('src');}
 const photoTitle=el('strong','عکس یا لوگوی پروفایل');const photoStar=el('span',' *');photoStar.className='pelak-required-star';photoStar.setAttribute('aria-hidden','true');if(k!=='stay'){photoTitle.append(photoStar);photoInput.setAttribute('aria-required','true');}
 photoBox.append(photoTitle,photo,photoInput,removePhoto);const crop=mountAvatarCrop(photoInput,photoBox,{onPreview:url=>{photoFile=photoInput.files?.[0]??null;photoRemove=false;clearPreview();photo.src=url;photo.hidden=false;removePhoto.hidden=false;},onError:message=>{photoFile=null;status.textContent=message;status.dataset.state='error';},onState:()=>{if(crop?.pending){status.textContent='در حال آماده‌سازی عکس…';status.dataset.state='';}}});if(k==='business')section.append(grid,photoBox);else section.append(photoBox,grid);
 if(k!=='stay'){const notice=el('p','با ارسال برای بررسی، شمارهٔ تأییدشدهٔ حسابت پس از انتشار برای همه نمایش داده می‌شود.');notice.className='pelak-contact-notice';section.append(notice);}
 const phoneBox=el('section');phoneBox.className='pelak-storefront-phone-box';phoneBox.hidden=true;
 const phoneText=el('p','برای ارسال، شمارهٔ همراه همین حساب را تأیید کن. لازم نیست از حساب خارج شوی.');
 const phoneNumber=el('input');phoneNumber.type='tel';phoneNumber.autocomplete='tel';phoneNumber.dir='ltr';phoneNumber.placeholder='09xxxxxxxxx';phoneNumber.setAttribute('aria-label','شماره همراه ایران');
 const code=el('input');code.inputMode='numeric';code.autocomplete='one-time-code';code.maxLength=6;code.placeholder='کد ۶ رقمی';code.setAttribute('aria-label','کد تأیید شماره');code.hidden=true;
 const phoneMessage=el('p');phoneMessage.setAttribute('role','status');
 const checkOwner=async()=>{const u=await api.account();if(!active||u.id!==owner)throw Error('حساب کاربری تغییر کرده است.');return u;};
 const requestCode=btn('ارسال کد تأیید',async()=>{if(phoneBusy||busy)return;phoneBusy=true;requestCode.disabled=true;verifyCode.disabled=true;pendingPhone='';code.hidden=verifyCode.hidden=true;
  try{const u=await checkOwner();if(verifiedStorePhone(u)){phoneMessage.textContent='شمارهٔ این حساب تأیید شده است؛ دوباره ارسال برای بررسی را بزن.';return;}const target=normalizeStorePhone(phoneNumber.value);if(!target)throw Error('شمارهٔ همراه ایران را درست وارد کن.');
   const r=await db.auth.updateUser({phone:target});if(r.error)throw Error('ارسال پیامک تأیید نشد. اگر شماره در حساب دیگری ثبت شده است، با پشتیبانی تماس بگیر.');await checkOwner();if(!active)return;pendingPhone=target;code.hidden=verifyCode.hidden=false;phoneMessage.textContent='کد پیامک را وارد کن.';code.focus();
  }catch(e){if(active)phoneMessage.textContent=e.message;}finally{phoneBusy=false;requestCode.disabled=verifyCode.disabled=false;}});
 const verifyCode=btn('تأیید کد',async()=>{if(phoneBusy||busy||!pendingPhone)return;const token=ascii(code.value).trim();if(!/^\d{6}$/.test(token)){phoneMessage.textContent='کد باید ۶ رقم باشد.';return;}phoneBusy=true;requestCode.disabled=verifyCode.disabled=true;
 try{await checkOwner();const target=pendingPhone;const r=await db.auth.verifyOtp({phone:target,token,type:'phone_change'});if(r.error)throw Error('کد تأیید نشد. دوباره امتحان کن.');const u=await checkOwner();if(!verifiedStorePhone(u)||'+'+String(u.phone).replace(/^\+/,'')!==target)throw Error('تأیید شماره در حساب ثبت نشد.');pendingPhone='';code.value='';phoneBox.hidden=true;status.textContent='شماره تأیید شد. حالا ارسال برای بررسی را بزن.';status.dataset.state='success';
 }catch(e){if(active)phoneMessage.textContent=e.message;}finally{phoneBusy=false;requestCode.disabled=verifyCode.disabled=false;}});
 verifyCode.hidden=true;phoneBox.append(phoneText,phoneNumber,requestCode,code,verifyCode,phoneMessage);
 let submitted=false,hasPublishedRevision=false;
 function progress(text){status.textContent=text;progressText.textContent=text;}
 async function persistStore(send){progress('در حال آماده‌سازی اطلاعات…');const cropped=photoFile?await crop.file():null;
  if(!active)return;progress('در حال ذخیره مشخصات…');row=await api.save(k,payload(send),row?.id,owner);if(!active)return;
  if(photoReady&&(cropped||photoRemove)){progress('در حال بارگذاری و ذخیره عکس…');row=await api.avatar(k,row,cropped,owner);avatarCleanupWarning=Boolean(row._avatarCleanupWarning);photoFile=null;photoRemove=false;crop.reset();}
  if(send){if(!validAvatar(row.avatar_path,row.id))throw Error('عکس پروفایل ذخیره نشده است؛ بدون عکس درخواست ارسال نمی‌شود.');progress('در حال ارسال درخواست برای مدیریت…');await api.send(row.id,owner);submitted=true;if(active){row={...row,status:'pending'};form.hidden=true;phoneBox.hidden=true;status.dataset.state='success';status.textContent=hasPublishedRevision?'درخواست ویرایش در انتظار تأیید مدیریت است؛ نسخهٔ قبلی همچنان نمایش داده می‌شود.':'درخواست ارسال شد و در انتظار تأیید مدیریت است.';controls.replaceChildren();}}
 }
 const save=el('button','ذخیرهٔ پیش‌نویس');save.type='submit';
 const actions=el('div');actions.className='pelak-ad-editor__actions pelak-storefront-actions';
 const progressBox=el('div'),spinner=el('span'),progressText=el('span');progressBox.className='pelak-storefront-progress';progressBox.hidden=true;progressBox.setAttribute('role','status');spinner.className='pelak-storefront-spinner';spinner.setAttribute('aria-hidden','true');progressBox.append(spinner,progressText);
 if(k!=='stay'){const send=btn('ارسال برای بررسی',()=>{if(!validate(true))return;void doAction(async()=>{await persistStore(true);},'در حال ارسال…');});send.className='pelak-ad-editor__primary';actions.append(send);}
 else save.className='pelak-ad-editor__primary';actions.append(save);

 form.append(section,actions,progressBox);
 function payload(send=false){return {...(pointEnabled&&(pointKnown||pointDirty)?publicPointFields(pointState):{}),...Object.fromEntries(Object.entries(fields).map(([a,i])=>[a,i.value])),consent:send||row?.share_verified_phone===true};}
 function validate(send=false){if(!location?.valid()){status.textContent='ابتدا استان و سپس شهر را از فهرست انتخاب کنید.';(!fields.province.value?fields.province:fields.city).focus();return false;}if(crop.pending){status.textContent='صبر کن تا تصویر آماده شود.';return false;}if(send&&(!photoReady||!(crop.ready&&photoFile||!photoRemove&&validAvatar(row?.avatar_path,row?.id)))){status.textContent='عکس یا لوگوی پروفایل برای ارسال الزامی است. یک عکس معتبر انتخاب کن.';status.dataset.state='error';if(photoReady)photoInput.focus();return false;}return form.reportValidity();}
 async function doAction(f,buttonText='در حال ذخیره…'){
  if(busy||phoneBusy)return;busy=true;submitted=false;status.dataset.state='';progressBox.hidden=false;progress(buttonText);form.inert=true;form.setAttribute('aria-busy','true');
  const buttons=[...actions.querySelectorAll('button'),...controls.querySelectorAll('button')],labels=buttons.map(b=>b.textContent);
  for(const b of buttons){b.disabled=true;if(actions.contains(b))b.textContent=buttonText;}
  try{await f();if(active&&!submitted)await refresh();if(active&&avatarCleanupWarning){status.textContent+=' عکس جدید ذخیره شده ولی پاک‌سازی فایل قبلی تأیید نشد.';avatarCleanupWarning=false;}}
  catch(e){if(active){status.dataset.state='error';if(e.message==='PELAK_VERIFIED_IR_PHONE_REQUIRED'){status.textContent='پیش‌نویس ذخیره شد، اما هنوز ارسال نشده است. شماره همراه همین حساب را تأیید کن.';phoneBox.hidden=false;phoneBox.scrollIntoView({block:'center'});}else status.textContent=e.message;}}
  finally{busy=false;progressBox.hidden=true;form.inert=false;form.setAttribute('aria-busy','false');buttons.forEach((b,i)=>{b.disabled=false;b.textContent=labels[i];});}
 }
 async function refresh(){
  const u=await api.account();if(owner&&owner!==u.id)throw Error('حساب کاربری تغییر کرده است.');owner=u.id;
  row=await api.mine(k,u.id);if(!active)return;
  // New registration and management are distinct: never silently resume another form.
  if(k==='business'&&registrationOnly&&row&&!registrationStarted&&!manageExisting){
   form.hidden=true;phoneBox.hidden=true;controls.replaceChildren();status.dataset.state='';editor.insertBefore(status,controls);
   heading.textContent='ثبت کسب‌وکار مجازی';
   const states={draft:'پیش‌نویس ذخیره‌شده',returned:'در انتظار اصلاح',pending:'در انتظار تأیید مدیریت',approved:'فعال و تأییدشده',archived:'بایگانی‌شده'};
   status.textContent='برای این حساب یک کسب‌وکار با نام «'+row.name+'» ('+(states[row.status]||'ثبت‌شده')+') وجود دارد. اطلاعات قبلی خودکار وارد فرم ثبت جدید نمی‌شود. برای ادامه از دکمه زیر استفاده کن.';
   const resume=btn(['draft','returned'].includes(row.status)?'ادامه پیش‌نویس یا اصلاح':'مدیریت کسب‌وکار من',()=>{manageExisting=true;void refresh().catch(error=>{if(active){status.dataset.state='error';status.textContent=error.message;}});});resume.className='pelak-ad-editor__primary';controls.append(resume);return;
  }
  if(registrationOnly&&!row)registrationStarted=true;
  photoReady=await storefrontAvatarReady(db);let revisionReady=false,published=null;
  if(row&&(!registrationOnly||manageExisting)&&k!=='stay'){revisionReady=await api.revisionReady();if(revisionReady)published=await api.publicCopy(row.id);}
  hasPublishedRevision=Boolean(published);
  if(!active)return;
  photoBox.hidden=!photoReady;photoBox.inert=!!row&&!['draft','returned'].includes(row.status);
  if(!photoFile){clearPreview();photo.hidden=true;removePhoto.hidden=!row?.avatar_path;if(photoReady&&row?.avatar_path){const path=row.avatar_path;void api.avatarURL(path,row.id).then(url=>{if(active&&!photoFile&&!photoRemove&&row?.avatar_path===path&&url){photo.src=url;photo.hidden=false;}}).catch(()=>{});}}
  phoneBox.hidden=k==='stay'||(!!row&&!['draft','returned'].includes(row.status))||verifiedStorePhone(u);
  
  for(const a of ['name','neighborhood','description'])fields[a].value=row?.[a]??'';
  location?.setCity(row?.city??'',fields.province.value);syncMap();
  pointEnabled=k!=='stay'&&await publicPointReady(db,table);if(!active)return;
  if(pointEnabled){if(!pointPicker)pointPicker=mountPublicPointPicker(exactMap,{read:()=>({province:fields.province.value,city:fields.city.value,neighborhood:fields.neighborhood.value}),onChange:next=>{pointState=next;pointKnown=true;pointDirty=true;}});pointState=publicPointFields(row);pointKnown=!!row&&Object.hasOwn(row,'public_latitude');pointDirty=false;pointPicker.set(pointState);mapCard.hidden=true;exactMap.hidden=false;}else{exactMap.hidden=true;mapCard.hidden=false;}
  if(k==='business'){fillTradeSelect(fields.tradeKey,'','رسته را انتخاب کن',row?.trade_key??'');resetTradeSearch();}
  form.hidden=!!row&&!['draft','returned'].includes(row.status);
  status.dataset.state='success';status.textContent=row?({draft:'پیش‌نویس ذخیره شد؛ هنوز ارسال نشده است.',pending:'درخواست ارسال شد و در انتظار تأیید مدیریت است.',returned:'برگشت برای اصلاح',approved:'نمایش عمومی فعال است',archived:'درخواست توسط مدیریت بایگانی شده است؛ برای درخواست بررسی مجدد با پشتیبانی تماس بگیر.'}[row.status]??''):'';
  if(published&&row?.status==='returned'){heading.textContent='ویرایش '+(k==='business'?'کسب‌وکار':'فروشگاه');status.textContent='نسخهٔ تأییدشده همچنان نمایش داده می‌شود. تغییرات را برای بررسی مدیریت ارسال کن.';}
  if(published&&row?.status==='pending')status.textContent='درخواست ویرایش در انتظار تأیید مدیریت است؛ نسخهٔ قبلی همچنان نمایش داده می‌شود.';
  if(published&&row?.status==='archived')status.textContent='درخواست ویرایش بایگانی شده است؛ نسخهٔ قبلی همچنان نمایش داده می‌شود.';
  if(k==='business')heading.textContent=manageExisting||!registrationOnly&&row?'مدیریت کسب‌وکار من':'ثبت کسب‌وکار مجازی';
  if(published&&row?.status==='returned')heading.textContent='ویرایش کسب‌وکار';
  controls.replaceChildren();
  if(row?.status==='approved'&&(!registrationOnly||manageExisting)){
   if(revisionReady&&published){const edit=btn('ویرایش کسب‌وکار و عکس',()=>void doAction(()=>api.beginRevision(row.id)));edit.className='pelak-ad-editor__primary';controls.append(edit);}
  }
  if(row&&(published||row.status==='approved')&&(!registrationOnly||manageExisting)){
   const remove=btn('حذف فروشگاه',()=>{if(busy||phoneBusy)return;if(!window.confirm('فروشگاه «'+row.name+'» از نمایش عمومی حذف شود؟ آگهی‌های مستقل، اطلاعات و عکس‌ها حذف دائمی نمی‌شوند.'))return;
    const id=row.id;void doAction(async()=>{await api.removePublic(id,owner);window.dispatchEvent(new Event('pelak:listing-withdrawn'));if(!active)return;submitted=true;await refresh();if(active){status.dataset.state='success';status.textContent='فروشگاه از نمایش عمومی خارج شد؛ درخواست حذف ثبت شد.';}},'در حال حذف فروشگاه…');
   });remove.className='btn outline mini pelak-owner-delete';controls.append(remove);
  }
 }
 form.onsubmit=e=>{e.preventDefault();if(!validate())return;void doAction(async()=>{await persistStore(false);});};
 const heading=el('h2',k==='property'?'ثبت دفتر مشاور املاک':k==='business'?'ثبت کسب‌وکار مجازی':k==='stay'?'ثبت اقامتگاه':'ثبت فروشگاه');
 const head=el('div');head.className='pelak-storefront-editor-head';head.append(heading);if(onClose)head.append(btn('بستن فرم',()=>{if(!busy)onClose();}));editor.append(head,form,phoneBox,controls,status);root.replaceChildren(editor);void refresh().catch(error=>{if(active){status.textContent=error.message;if(error.message==='اول وارد حساب پلاک شو.'){const signIn=btn('ورود به پلاک',()=>{if(window.pelakNavigate)window.pelakNavigate('auth');else window.location.assign('/?pelakView=auth');});signIn.className='pelak-ad-editor__primary';controls.replaceChildren(signIn);}}});
 const listener=db.auth.onAuthStateChange?.((event,session)=>{if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&owner&&session?.user?.id!==owner)){active=false;mapCleanup?.();pointPicker?.dispose();crop.reset();clearPreview();photoFile=null;pendingPhone='';form.hidden=true;phoneBox.hidden=true;controls.replaceChildren();status.textContent='حساب تغییر کرد؛ فرم را دوباره باز کن.';}});
 return ()=>{active=false;listener?.data?.subscription?.unsubscribe?.();mapCleanup?.();pointPicker?.dispose();crop.dispose();clearPreview();photoFile=null;pendingPhone='';root.replaceChildren();};
}
export function mountStorefrontReview(root,db){
 const api=storefrontAPI(db),nav=el('nav'),status=el('p'),list=el('div');let k='property',epoch=0;
 const controls=Object.fromEntries(Object.keys(labels).map(a=>[a,btn(labels[a],()=>{k=a;void render();})]));
 status.setAttribute('role','status');nav.setAttribute('aria-label','صف ثبت دفتر و فروشگاه');nav.append(...Object.values(controls));
 root.replaceChildren(el('h2','بررسی درخواست دفتر و فروشگاه'),nav,status,list);
 async function render(){const current=++epoch,category=k;list.replaceChildren();
  try{
   const counts=await api.counts();if(current!==epoch)return;
   for(const [a,b] of Object.entries(controls)){b.textContent=labels[a]+(counts[a]?' ('+counts[a].toLocaleString('fa-IR')+')':'');b.setAttribute('aria-pressed',String(a===category));}
   const rows=await api.pending(category);if(current!==epoch)return;status.textContent=rows.length?'':'درخواست منتظر بررسی نیست.';
   list.replaceChildren(...rows.map(x=>{const row=el('article');
    const action=(label,fn)=>btn(label,async ev=>{ev.currentTarget.disabled=true;const b=ev.currentTarget;try{await fn();await render();}catch(e){if(current===epoch){status.textContent=e.message;b.disabled=false;}}});
    row.append(el('strong',x.name),el('p',[x.city,tradeById[x.trade_key]?.label].filter(Boolean).join(' · ')),el('p',x.description),action('برگرداندن برای اصلاح',()=>api.return(x.id)));
    if(category!=='stay'&&!(category==='business'&&tradeById[x.trade_key]?.review)){
     let ready=!x.avatar_path;const approval=action('تأیید و نمایش عمومی',async()=>{if(current!==epoch||!ready)throw Error('ابتدا عکس را بررسی کن.');if(x.avatar_path)await api.markAvatarReviewed(x.id,x.avatar_path);if(current!==epoch)throw Error('نشست بررسی تغییر کرد.');return api.publish(x.id,true);});row.append(approval);if(x.avatar_path){approval.disabled=true;const info=el('p','در حال دریافت عکس پروفایل…'),photo=el('img');photo.alt='عکس پروفایل در انتظار بررسی';photo.width=120;photo.hidden=true;row.append(photo,info);
      if(validAvatar(x.avatar_path,x.id))void api.avatarURL(x.avatar_path,x.id).then(async url=>{if(current!==epoch||!root.contains(row))return;if(!url){info.textContent='عکس در دسترس نیست؛ تأیید غیرفعال است.';return;}const jpeg=await inspectAvatarJpeg(url);if(current!==epoch||!root.contains(row))return;const local=URL.createObjectURL(jpeg);photo.onload=()=>{URL.revokeObjectURL(local);if(current===epoch&&root.contains(row)&&photo.naturalWidth&&photo.naturalHeight&&Math.max(photo.naturalWidth,photo.naturalHeight)<=720){photo.hidden=false;info.textContent='عکس را قبل از تأیید بررسی کن.';ready=true;approval.disabled=false;}else if(current===epoch){info.textContent='ابعاد عکس نامعتبر است؛ درخواست را برای اصلاح برگردان.';}};photo.onerror=()=>{URL.revokeObjectURL(local);if(current===epoch){info.textContent='فایل عکس قابل نمایش نیست؛ درخواست را برای اصلاح برگردان.';}};photo.src=local;}).catch(()=>{if(current===epoch)info.textContent='عکس JPEG معتبر نیست یا دریافت نشد؛ تأیید غیرفعال است.';});else info.textContent='مسیر عکس نامعتبر است؛ درخواست را برای اصلاح برگردان.';
     }
    }
    if(category==='business'&&tradeById[x.trade_key]?.review)row.append(el('p','این رسته نیاز به بررسی جداگانه دارد.'));
    return row;
   }));
  }catch(error){if(current===epoch){status.textContent=error.message;for(const [a,b] of Object.entries(controls))b.textContent=labels[a];}}
 }
 const listener=db.auth.onAuthStateChange?.(()=>{++epoch;list.replaceChildren();for(const [a,b] of Object.entries(controls))b.textContent=labels[a];setTimeout(()=>{if(root.contains(nav))void render();},0);});
 void render();return ()=>{++epoch;listener?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
}
