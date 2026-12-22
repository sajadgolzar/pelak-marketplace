(() => {
 'use strict';
 const table='pelak_property_pilot_drafts';
 const fields='title,city,neighborhood,deal,meters,rooms,sale_price,deposit,rent,description,status';
 const make=(tag,label)=>{const a=document.createElement(tag);if(label!==undefined)a.textContent=label;return a;};
 const fail=()=>new Error('ذخیره یا دریافت انجام نشد. کمی بعد دوباره تلاش کن.');
 function digit(s){return s.replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.includes(d)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim();}
 function number(s){const v=digit(s);if(!/^\d{1,16}$/.test(v)||!Number.isSafeInteger(Number(v)))throw new Error('مبلغ، متراژ و تعداد اتاق را فقط با عدد وارد کن.');return Number(v);}
 function mount(root,db){
  if(!root||!db?.auth?.getUser||!db?.rpc)return ()=>{};
  let active=true,row=null,actor=null,busy=false,epoch=0;
  const status=make('p'),form=make('form'),actions=make('div'),contents=make('div');
  status.setAttribute('role','status');
  const elements=Object.create(null),labels=Object.create(null);
  function input(k,label,config={}){
   const f=make(config.tag||'input');f.name=k;if(config.max)f.maxLength=config.max;if(config.numeric)f.inputMode='numeric';
   if(config.options)for(const [v,s] of config.options){const o=make('option',s);o.value=v;f.append(o);}
   const l=make('label',label);l.style.cssText='display:grid;gap:4px;margin-block:8px;min-width:0';l.append(f);form.append(l);elements[k]=f;labels[k]=l;
   f.required=config.required!==false;
  }
  input('deal','نوع آگهی',{tag:'select',options:[['sale','فروش'],['rent','رهن و اجاره']]});
  input('title','عنوان آگهی',{max:100});input('city','شهر',{max:60});input('neighborhood','محله',{max:100});
  input('meters','متراژ',{numeric:true});input('rooms','تعداد اتاق',{numeric:true});
  input('sale_price','قیمت فروش (تومان)',{numeric:true});input('deposit','ودیعه (تومان)',{numeric:true});
  input('rent','اجارهٔ ماهانه (تومان)',{numeric:true});input('description','توضیحات ملک',{tag:'textarea',max:1800,required:false});
  const save=make('button','ذخیرهٔ پیش‌نویس');save.type='submit';save.className='btn primary';form.append(save);
  const control=(label,fn)=>{const b=make('button',label);b.type='button';b.className='btn outline';b.onclick=fn;return b;};
  const retry=control('تلاش دوباره',()=>void refresh());
  function dealFields(){const sale=elements.deal.value==='sale';for(const k of ['sale_price','deposit','rent']){
   const visible=k==='sale_price'?sale:!sale;labels[k].hidden=!visible;labels[k].style.display=visible?'grid':'none';elements[k].disabled=!visible;elements[k].required=visible;
  }}
  elements.deal.onchange=dealFields;dealFields();form.hidden=true;
  const guide=make('p','این بخش مخصوص حساب مدیر اصلی است. ذخیره و ارسال برای بررسی، آگهی را عمومی نمی‌کند. عکس و کدپستی در این نسخه دریافت نمی‌شوند.');
  form.style.cssText='max-width:560px';root.replaceChildren(guide,status,contents,form,actions);
  async function checkUser(){
   const res=await db.auth.getUser();const id=res.data?.user?.id;
   if(res.error||!id)throw new Error('اول با حساب مدیر اصلی وارد پلاک شو.');
   const role=await db.rpc('pelak_my_admin_role');
   if(role.error||role.data!=='super_admin')throw new Error('فقط حساب مدیر اصلی به این بخش دسترسی دارد.');
   return id;
  }
  async function refresh(){
   const v=++epoch;
   try{
    const id=await checkUser();if(!active||v!==epoch)return;
    const r=await db.from(table).select(fields).eq('owner_id',id).maybeSingle();
    if(r.error)throw fail();if(!active||v!==epoch)return;
    actor=id;row=r.data;form.reset();contents.replaceChildren();actions.replaceChildren();
    if(row)for(const [k,f] of Object.entries(elements))f.value=row[k]??'';
    dealFields();form.hidden=row?.status==='pending';
    status.textContent=({draft:'پیش‌نویس ذخیره شده.',pending:'در صف بررسی خصوصی است.',returned:'برای ویرایش برگشته است.'})[row?.status]??'هنوز پیش‌نویسی نداری.';
    if(row){
     const label=make('p',row.title+' · '+row.city+'، '+row.neighborhood);contents.append(label);
     actions.append(row.status==='pending'?control('برگشت برای ویرایش',()=>void transition('return_to_draft')):control('ارسال برای بررسی خصوصی',()=>void transition('submit')));
    }
   }catch(e){if(active&&v===epoch){actor=null;row=null;form.hidden=true;contents.replaceChildren();actions.replaceChildren(retry);status.textContent=e.message;}}
  }
  async function transition(p_action){
   if(busy||!active||!actor)return;busy=true;
   try{if(await checkUser()!==actor)throw fail();const {error}=await db.rpc('pelak_property_pilot_transition',{p_action});if(error)throw fail();await refresh();}
   catch(e){if(active)status.textContent=e.message;}finally{busy=false;}
  }
  form.onsubmit=async ev=>{
   ev.preventDefault();if(busy||!active||!actor)return;busy=true;save.disabled=true;
   try{
    const id=actor;if(await checkUser()!==id||!active||actor!==id)throw fail();const v=Object.fromEntries(Object.entries(elements).map(([k,a])=>[k,a.value.trim()]));
    const sale=v.deal==='sale',payload={title:v.title,city:v.city,neighborhood:v.neighborhood,deal:v.deal,meters:number(v.meters),rooms:number(v.rooms),
      sale_price:sale?number(v.sale_price):null,deposit:sale?null:number(v.deposit),rent:sale?null:number(v.rent),description:v.description};
    const op=row?db.from(table).update(payload).eq('owner_id',id).in('status',['draft','returned']):db.from(table).insert(payload);
    const r=await op.select(fields).maybeSingle();if(r.error||!r.data)throw fail();if(active)await refresh();
   }catch(e){if(active)status.textContent=e.message;}finally{busy=false;save.disabled=false;}
  };
  const sub=db.auth.onAuthStateChange?.((event,session)=>{
   if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&actor&&session?.user?.id!==actor)){++epoch;actor=null;row=null;form.reset();form.hidden=true;actions.replaceChildren();contents.replaceChildren();status.textContent='از حساب خارج شدی.';}
   if(event==='SIGNED_IN'&&session?.user?.id&&!actor)setTimeout(()=>{if(active)void refresh();},0);
  });
  status.textContent='در حال بررسی دسترسی…';void refresh();
  return ()=>{active=false;++epoch;sub?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
 }
 window.pelakMountPrivatePropertyPilot=mount;
})();
