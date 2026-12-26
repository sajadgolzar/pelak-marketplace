import {isListingImageCandidate} from './pelak-listing-image.mjs';

export const intakeChoices=Object.freeze([
 {id:'auto',category:'auto',label:'فروش خودرو',intent:'offer'},
 {id:'car_wanted',category:'car_wanted',label:'درخواست خرید خودرو',intent:'wanted'},
 {id:'property',category:'property',label:'املاک؛ خرید، فروش و اجاره',intent:'offer'},
 {id:'motor',category:'motor',label:'موتورسیکلت',intent:'offer'},
 {id:'parts',category:'parts',label:'لوازم یدکی خودرو',intent:'offer'},
 {id:'services',category:'services',label:'ارائه و درخواست خدمات',intent:'offer',marketGroup:'services'},
 {id:'goods',category:'services',label:'فروش کالا و محصولات',intent:'offer',marketGroup:'goods'},
 {id:'jobs',category:'jobs',label:'کاریابی و فرصت‌های شغلی',intent:'offer'},
 {id:'lost_items',category:'lost_items',label:'گمشده و پیدا شده',intent:'offer'},
 {id:'roommates',category:'roommates',label:'هم‌خانه',intent:'offer'},
 {id:'newspaper',category:'newspaper',label:'سایر آگهی‌های روزنامه',intent:'offer'},
 {id:'other',category:'other',label:'سایر',intent:'offer'}
]);
export function normalizeIntakeText(value=''){
 return String(value).normalize('NFKC').replace(/ي|ى/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.includes(d)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[‌‍\s]+/g,' ').replace(/[^\p{L}\p{N} ]/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
}
const rules=[
 ['lost_items',12,/(?:گم شده|گمشده|مفقود|پیدا شده|پیداشده|گم کردم)/u],
 ['roommates',12,/(?:هم خانه|همخانه|هم اتاق|هم اتاقی)/u],
 ['jobs',10,/(?:استخدام|کاریابی|جویای کار|فرصت شغلی|نیروی کار|کارآموز|کار آموز|همکار می پذیریم)/u],
 ['property',8,/(?:آپارتمان|ویلا|زمین|مغازه|ملک|خانه|رهن|اجاره|مسکونی|سوئیت|سویت|دفتر اداری)/u],
 ['motor',9,/(?:موتورسیکلت|موتور سیکلت|اسکوتر|هوندا 125|وسپا|بنلی|پالس|یاماها)/u],
 ['parts',12,/(?:لوازم یدکی|قطعه خودرو|چراغ جلو|چراغ عقب|سپر|دیسک و صفحه|لنت|رینگ|لاستیک|گیربکس|باتری خودرو|فیلتر روغن|آینه بغل)/u],
 ['auto',7,/(?:خودرو|ماشین|پژو|پراید|تیبا|سمند|دنا|تارا|کوییک|ساینا|رانا|شاهین|تویوتا|بنز|بی ام و|مزدا|سوناتا|سانتافه|النترا|206|207|405)/u],
 ['services',8,/(?:تعمیر|نصب|سرویس|نقاشی ساختمان|نقاش ساختمان|طراحی سایت|نظافت|تدریس|آموزش|خیاطی|برقکار|برق کار|لوله کش|آرایشگر|خدمات)/u],
 ['goods',9,/(?:تابلو|سیاه قلم|سیاهقلم|صنایع دستی|محصولات هنری|مبل|موبایل|لباس|کفش|لوازم خانگی|یخچال|فرش|گوشی|لپ تاپ|کالا|محصول)/u]
];
export function availableIntakeChoices(caps={}){
 const allowed=k=>k==='auto'||caps.public?.includes(k)||caps.privateDrafts?.includes(k)||(['jobs','lost_items','roommates'].includes(k)&&caps.public?.includes('newspaper'));
 return intakeChoices.filter(c=>allowed(c.category));
}
export function suggestIntakeChoices(title,choices=intakeChoices){
 const text=normalizeIntakeText(title);if(text.length<3)return [];
 const scores=new Map();for(const [id,n,re] of rules){if(re.test(text))scores.set(id,(scores.get(id)||0)+n);}
 if(scores.has('auto')&&/(?:خریدار|درخواست خرید|دنبال خرید|می خرم|میخرم)/u.test(text)){scores.set('car_wanted',scores.get('auto')+6);scores.delete('auto');}
 // Explicit parts/repair context is more informative than a vehicle brand.
 if(scores.has('parts')||scores.has('motor'))scores.delete('auto');
 if(scores.has('services')&&/نقاشی ساختمان|نقاش ساختمان|تعمیر|نصب|خدمات/u.test(text))scores.set('services',scores.get('services')+5);
 return choices.filter(c=>scores.has(c.id)).sort((a,b)=>scores.get(b.id)-scores.get(a.id)).slice(0,3);
}
export function mergeIntakeFiles(existing,added){
 const files=[...existing],signature=f=>[f.name,f.size,f.lastModified,f.type].join('|');let invalid=0,overflow=0;
 for(const f of added){if(!isListingImageCandidate(f,12*1024*1024)){invalid++;continue;}if(files.some(x=>signature(x)===signature(f)))continue;if(files.length>=8){overflow++;continue;}files.push(f);}return {files,invalid,overflow};
}
const style=`
.pelak-intake-dialog{width:min(94vw,480px);max-width:480px;max-height:90dvh;overflow:auto;box-sizing:border-box;border:0;border-radius:20px;padding:18px;color:#11243d;background:#fff;direction:rtl;font:inherit;box-shadow:0 12px 50px #10233f55}
.pelak-intake-dialog::backdrop{background:#10233f88}.pelak-intake-dialog h2{margin:8px 0;font-size:19px}.pelak-intake-dialog p{font-size:13px;line-height:1.75;color:#526174}.pelak-intake-head,.pelak-intake-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}.pelak-intake-head small{font-weight:750;color:#23784b}.pelak-intake-dialog button,.pelak-intake-dialog input{box-sizing:border-box;font:inherit;min-height:44px}
.pelak-intake-dialog button{cursor:pointer;border:1px solid #d6e0e9;border-radius:12px;background:#fff;color:#11243d;padding:8px 12px;font-weight:650}.pelak-intake-dialog button:focus-visible,.pelak-intake-dialog input:focus-visible{outline:2px solid #238451;outline-offset:2px}.pelak-intake-dialog .pelak-intake-primary{background:#238451;border-color:#238451;color:white;flex:1}.pelak-intake-dialog button:disabled{opacity:.55;cursor:default}
.pelak-intake-dialog label{display:grid;gap:6px;margin:12px 0;font-size:14px;font-weight:700}.pelak-intake-dialog input[type=text]{width:100%;border:1px solid #ccd8e3;border-radius:12px;padding:10px;background:white;color:#11243d}.pelak-intake-photo-picker{min-height:90px;padding:16px;border:1.5px dashed #7ebd99;border-radius:14px;background:#f1faf5;text-align:center;place-items:center;cursor:pointer}.pelak-intake-photo-picker{position:relative}.pelak-intake-photo-picker input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.pelak-intake-photo-picker:focus-within{outline:2px solid #238451;outline-offset:2px}
.pelak-intake-previews{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:10px 0}.pelak-intake-previews figure{position:relative;margin:0;min-width:0;border:1px solid #dce5eb;border-radius:12px;padding:4px;overflow:hidden}.pelak-intake-previews img{width:100%;aspect-ratio:1;object-fit:contain;display:block;background:#f4f6f7}.pelak-intake-previews figcaption{font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pelak-intake-previews button{width:100%;font-size:12px;min-height:36px;margin-top:3px}
.pelak-intake-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:10px 0}.pelak-intake-options button{text-align:right;white-space:normal;min-height:48px;line-height:1.55;padding:7px 8px;font-size:12px}.pelak-intake-options button[data-suggested="1"]{grid-column:1/-1;background:#f2faf5;border-color:#a6d7b8;font-size:13px}.pelak-intake-actions{position:sticky;bottom:0;background:#fff;z-index:1;padding-top:8px;border-top:1px solid #eef2f4}.pelak-intake-options button[aria-pressed=true]{background:#e8f5e9;border-color:#238451;color:#16673d}.pelak-intake-suggested{color:#176739;background:#e8f5e9;border-radius:10px;padding:8px;font-size:12px;font-weight:750}.pelak-intake-status{color:#a12727!important;min-height:22px;margin:8px 0}.pelak-intake-status:empty{min-height:0;margin:0}.pelak-intake-steps{height:4px;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:8px 0}.pelak-intake-steps i{background:#e4e9ec;border-radius:8px}.pelak-intake-steps i.active{background:#238451}
`;
export function openListingIntake({doc=document,choices=intakeChoices,state={},onChange=()=>{},onContinue,onClose=()=>{},onBusiness}={}){
 const node=(t,txt,cls)=>{const a=doc.createElement(t);if(txt)a.textContent=txt;if(cls)a.className=cls;return a;};
 if(!doc.getElementById('pelak-intake-style')){const sheet=node('style');sheet.id='pelak-intake-style';sheet.textContent=style;doc.head.append(sheet);}
 const dialog=node('dialog',null,'pelak-intake-dialog');dialog.setAttribute('aria-label','ثبت آگهی');const body=node('div'),footer=node('div',null,'pelak-intake-actions'),status=node('p',null,'pelak-intake-status');status.setAttribute('role','status');
 let step=Math.max(0,Math.min(2,Number(state.step)||0)),files=Array.isArray(state.files)?state.files:[],title=String(state.title??'').slice(0,100),selected=choices.find(c=>c.id===state.selected)?.id??'',urls=[],handoff=false,busy=false,businessChoice=false;
 const cleanURLs=()=>{urls.forEach(u=>URL.revokeObjectURL(u));urls=[];};
 const snapshot=()=>({step,files:[...files],title,selected});
 const changed=()=>onChange(snapshot());
 const button=(label,fn,cls)=>{const b=node('button',label,cls);b.type='button';b.onclick=fn;return b;};
 const header=node('div',null,'pelak-intake-head'),stepText=node('small'),close=button('بستن',()=>dialog.close());header.append(stepText,close);
 const progress=node('div',null,'pelak-intake-steps');dialog.append(header,progress,body,status,footer);doc.body.append(dialog);
 const setMessage=m=>status.textContent=m;
 function move(n){step=n;changed();render();}
 function render(){
  cleanURLs();body.replaceChildren();footer.replaceChildren();status.textContent='';progress.replaceChildren(...[0,1,2].map(n=>node('i',null,n<=step?'active':'')));stepText.textContent='مرحله '+(step+1).toLocaleString('fa-IR')+' از ۳';
  if(step===0){
   body.append(node('h2','عکس آگهی'),node('p','تا ۸ عکس انتخاب کن؛ بدون عکس هم می‌توانی ادامه بدهی. بارگذاری خصوصی پس از انتخاب دسته و ورود آغاز می‌شود. تا پایان ورود صفحه را باز نگه دار.'));
   const pick=node('label','＋ انتخاب عکس از گالری','pelak-intake-photo-picker'),input=node('input');input.type='file';input.multiple=true;input.accept='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';input.setAttribute('aria-label','انتخاب عکس آگهی');pick.append(input);body.append(pick);
   input.onchange=()=>{const result=mergeIntakeFiles(files,Array.from(input.files??[]));files=result.files;changed();render();if(result.invalid)setMessage('عکس معتبر JPEG، PNG، WebP یا HEIC تا ۱۲ مگابایت انتخاب کن.');else if(result.overflow)setMessage('حداکثر ۸ عکس برای هر آگهی.');};
   const grid=node('div',null,'pelak-intake-previews');for(const [i,file] of files.entries()){const figure=node('figure'),image=node('img');image.alt='عکس '+(i+1);const url=URL.createObjectURL(file);urls.push(url);image.src=url;image.onerror=()=>{image.hidden=true;};figure.append(image,node('figcaption',file.name),button('حذف عکس',()=>{files=files.filter((_,n)=>n!==i);changed();render();}));grid.append(figure);}body.append(grid);
   footer.append(button(files.length?'ادامه':'ادامه بدون عکس',()=>move(1),'pelak-intake-primary'));
  }else if(step===1){
   body.append(node('h2','عنوان آگهی'),node('p','کوتاه و واضح بنویس تا دسته مناسب پیشنهاد شود.'));
   const label=node('label','عنوان آگهی *'),input=node('input');input.type='text';input.required=true;input.maxLength=100;input.placeholder='مثلاً فروش پژو ۲۰۷ کم‌کار یا آپارتمان در رشت';input.value=title;input.setAttribute('aria-label','عنوان آگهی');label.append(input);body.append(label);
   const next=button('ادامه',()=>{if(title.trim().length<3){setMessage('عنوانی با حداقل ۳ حرف وارد کن.');input.focus();return;}move(2);},'pelak-intake-primary');
   input.oninput=()=>{title=input.value;selected='';changed();};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();next.click();}};
   footer.append(button('قبلی',()=>move(0)),next);queueMicrotask(()=>input.focus());
  }else if(businessChoice){
   body.append(node('h2','ثبت کسب‌وکار'),node('p','نوع فعالیت را انتخاب کن.'));
   const types=node('div',null,'pelak-intake-options');
   for(const [kind,label] of [['store','کسب‌وکار مجازی'],['showroom','نمایشگاه خودرو']])types.append(button(label,()=>{const accepted=onBusiness(kind,snapshot());if(accepted!==false&&dialog.open)dialog.close();}));body.append(types);
   footer.append(button('بازگشت به دسته‌ها',()=>{businessChoice=false;render();}));
  }else{
   body.append(node('h2','دسته آگهی'),node('p',title));
   const suggested=suggestIntakeChoices(title,choices),options=node('div',null,'pelak-intake-options');if(suggested.length)body.append(node('div','پیشنهاد براساس عنوان؛ انتخاب با توست','pelak-intake-suggested'));else body.append(node('p','دسته مناسب را از فهرست انتخاب کن.'));
   for(const c of [...suggested,...choices.filter(c=>!suggested.includes(c))]){const b=button(c.label+(suggested.includes(c)?' · پیشنهاد':''),()=>{selected=c.id;changed();for(const el of options.children)el.setAttribute('aria-pressed',String(el.dataset.choice===selected));});b.dataset.choice=c.id;if(suggested.includes(c))b.dataset.suggested='1';b.setAttribute('aria-pressed',String(c.id===selected));options.append(b);}body.append(options);
   if(onBusiness)body.append(button('ثبت کسب‌وکار یا نمایشگاه مجازی',()=>{businessChoice=true;render();}));
   const next=button('ادامه ثبت آگهی',async()=>{if(busy)return;const choice=choices.find(c=>c.id===selected);if(!choice){setMessage('یک دسته را انتخاب کن.');return;}if(choice.category==='auto'&&files.some(f=>f.size>10*1024*1024)){setMessage('برای آگهی خودرو، هر عکس باید حداکثر ۱۰ مگابایت باشد. به مرحله عکس‌ها برگرد.');return;}
    busy=true;next.disabled=true;close.disabled=true;try{const accepted=await onContinue({...snapshot(),choice});if(accepted!==false){handoff=true;dialog.close();}}catch(e){setMessage(e?.message||'ادامه ثبت ممکن نشد. اطلاعات حفظ شده است.');}finally{busy=false;next.disabled=false;close.disabled=false;}},'pelak-intake-primary');
   footer.append(button('قبلی',()=>move(1)),next);
  }
 }
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{cleanURLs();if(!handoff)onClose(snapshot());dialog.remove();},{once:true});render();dialog.showModal();return {dialog,snapshot,close:()=>dialog.close()};
}
