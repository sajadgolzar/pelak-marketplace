// Optional public map point. Device location only suggests a marker; only confirmed rounded coordinates may be saved. No raw GPS or profile-coordinate storage.
const cols='public_latitude,public_longitude';
const allowed=new Set(['listings','pelak_category_listing_drafts','pelak_category_public_listings','pelak_storefront_drafts','pelak_public_category_storefronts']);
const checks=new WeakMap();
export async function publicPointStatus(db,table){
 if(!db?.from||!allowed.has(table))return 'unknown';
 let states=checks.get(db);if(!states){states=new Map();checks.set(db,states);}
 if(states.has(table))return states.get(table);
 let task=(async()=>{try{const r=await db.from(table).select(cols,{head:true}).limit(0);
  if(!r.error&&[200,204].includes(r.status))return 'ready';
  if(['42703','PGRST204'].includes(r.error?.code))return 'absent';
  // HEAD can omit the PostgREST error body; a zero-row GET may identify schema absence.
  if(r.status===400||r.status===404){const g=await db.from(table).select(cols).limit(0);if(!g.error&&[200,204].includes(g.status))return 'ready';if(['42703','PGRST204'].includes(g.error?.code))return 'absent';}
  return 'unknown';
 }catch{return 'unknown';}})();
 states.set(table,task);const result=await task;if(result!=='ready')states.delete(table);return result;
}
export async function publicPointReady(db,table){return (await publicPointStatus(db,table))==='ready';}
export async function draftPublicPointFields(db,table,{id,owner,category,city,fields}){
 if(!['pelak_category_listing_drafts','pelak_storefront_drafts'].includes(table))throw Error('موقعیت نامعتبر است.');
 const explicit=Object.hasOwn(fields,'public_latitude')||Object.hasOwn(fields,'public_longitude');
 if(!explicit&&!id)return {};
 const state=await publicPointStatus(db,table);
 if(explicit){
  if(state!=='ready')throw Error('موقعیت فعلاً قابل ذخیره نیست؛ دوباره تلاش کن.');
  return publicPointFields(fields);
 }
 if(state==='absent')return {};
 const prior=await db.from(table).select('city').eq('id',id).eq('owner_id',owner).eq('category',category).in('status',['draft','returned']).maybeSingle();
 if(prior.error||!prior.data||typeof prior.data.city!=='string')throw Error('موقعیت فعلی قابل بررسی نیست؛ دوباره تلاش کن.');
 if(prior.data.city===city)return {};
 if(state!=='ready')throw Error('برای تغییر شهر، بررسی موقعیت لازم است؛ دوباره تلاش کن.');
 return publicPointFields();
}
const finite=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
export function publicPointFields(row={}){
 const a=row?.public_latitude??row?.latitude,b=row?.public_longitude??row?.longitude;
 if(!finite(a)||!finite(b)||Math.abs(Number(a))>90||Math.abs(Number(b))>180)return {public_latitude:null,public_longitude:null};
 return {public_latitude:Math.round(Number(a)*1e5)/1e5,public_longitude:Math.round(Number(b)*1e5)/1e5};
}
export function hasPublicPoint(row){return publicPointFields(row).public_latitude!==null;}
export function mountPublicPointPicker(root,{read,onChange,value}={}){
 const doc=root.ownerDocument,el=(tag,text)=>{const a=doc.createElement(tag);if(text)a.textContent=text;return a;};
 const open=el('button','انتخاب موقعیت روی نقشه'),remove=el('button','حذف موقعیت'),summary=el('p'),panel=el('dialog'),head=el('div'),heading=el('strong','انتخاب موقعیت'),closeBtn=el('button','بستن نقشه');let p=publicPointFields(value),stop=null,dead=false,epoch=0,mapHost=null;
 open.type=remove.type='button';open.className='pelak-map-launch';open.setAttribute('aria-expanded','false');remove.className='btn outline mini';panel.className='pelak-point-dialog';closeBtn.type='button';closeBtn.className='btn outline mini';head.className='pelak-point-dialog-head';head.append(heading,closeBtn);panel.append(head);panel.setAttribute('aria-label','انتخاب موقعیت روی نقشه');summary.setAttribute('role','status');root.classList.add('pelak-ad-editor__field--wide');
 function render(){summary.textContent=hasPublicPoint(p)?'موقعیت انتخاب شد؛ پس از تأیید آگهی نمایش داده می‌شود.':'';remove.hidden=!hasPublicPoint(p);}
 function close(){epoch++;stop?.();stop=null;mapHost?.remove();mapHost=null;if(panel.open)panel.close();open.setAttribute('aria-expanded','false');}
 function set(row){p=publicPointFields(row);close();render();}
 function commit(row){set(row);onChange?.({...p});}
 remove.onclick=()=>commit(null);closeBtn.onclick=close;panel.addEventListener('cancel',e=>{e.preventDefault();close();});
 open.onclick=async()=>{if(dead)return;if(panel.open){close();return;}const scope=read?.()??{};
  if(!scope.province||!scope.city){summary.textContent='ابتدا استان و شهر را انتخاب کن.';return;}
  const token=++epoch;mapHost=el('section');const host=mapHost;panel.append(host);panel.showModal();open.setAttribute('aria-expanded','true');mapHost.textContent='در حال آماده‌سازی نقشه…';
  try{const source=await import('/pelak-geography-map.mjs?v=6');if(dead||token!==epoch)return;
   const done=await source.mountGeographyMap(host,{registration:true,read,onChoose:()=>{},pointSelection:commit,initialPoint:hasPublicPoint(p)?{latitude:p.public_latitude,longitude:p.public_longitude}:null,pointOnly:true});
   if(dead||token!==epoch){done?.();return;}stop=done;
  }catch{if(!dead&&token===epoch)mapHost.textContent='نقشه در دسترس نیست؛ بعداً دوباره امتحان کن.';}
 };
 root.replaceChildren(open,summary,remove,panel);render();return {value:()=>({...p}),set,clear:()=>set(null),dispose(){dead=true;close();root.replaceChildren();}};
}
export async function mountPublishedPoint(root,{db,table,id,read}={}){
 if(!['listings','pelak_category_public_listings','pelak_public_category_storefronts'].includes(table)||!id||!root.isConnected)return ()=>{};
 if(!await publicPointReady(db,table)||!root.isConnected)return ()=>{};
 let q=db.from(table).select(cols+',city').eq('id',id);
 if(table==='listings')q=q.eq('listing_status','published');
 if(table!=='pelak_public_category_storefronts')q=q.or('expires_at.is.null,expires_at.gt.'+new Date().toISOString());
 let r;try{r=await q.maybeSingle();}catch{return ()=>{};}
 if(!root.isConnected||r.error||!hasPublicPoint(r.data))return ()=>{};
 const p=publicPointFields(r.data),doc=root.ownerDocument,open=doc.createElement('button'),panel=doc.createElement('section');open.type='button';open.className='pelak-map-launch';open.textContent='موقعیت روی نقشه';panel.hidden=true;
 let stop=null,dead=false,seq=0;
 open.onclick=async()=>{if(!panel.hidden){panel.hidden=true;seq++;stop?.();stop=null;return;}panel.hidden=false;const epoch=++seq;panel.textContent='در حال آماده‌سازی نقشه…';try{const m=await import('/pelak-geography-map.mjs?v=6');if(dead||seq!==epoch)return;const done=await m.mountGeographyMap(panel,{read:()=>({...read?.(),city:r.data.city}),initialPoint:{latitude:p.public_latitude,longitude:p.public_longitude},displayPoint:true,registration:true,onChoose:()=>{}});if(dead||seq!==epoch){done?.();return;}stop=done;}catch{if(!dead&&seq===epoch)panel.textContent='نقشه در دسترس نیست.';}};
 root.append(open,panel);return ()=>{dead=true;seq++;stop?.();panel.remove();open.remove();};
}
