import {exactText} from './staging/category-listings/pelak-searchable-select.mjs';
import {listingSection,groupedIntakeChoices} from './staging/category-listings/pelak-listing-taxonomy.mjs';
export {listingSections,listingSection,groupedIntakeChoices} from './staging/category-listings/pelak-listing-taxonomy.mjs';
import {isListingImageCandidate} from './pelak-listing-image.mjs';
import {tradeGroups,tradeById,findTrades} from './staging/category-listings/pelak-trade-taxonomy.mjs';
import {marketGroupForRow} from './staging/category-listings/pelak-market-groups.mjs';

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
// Searchable choices are display-only aliases of existing enabled listing routes.
// No trade text or invented category is trusted as a database key.
const propertyTypes=Object.freeze([['apartment','آپارتمان'],['house','خانه و ویلا'],['land','زمین'],['commercial','مغازه و تجاری'],['office','اداری'],['other','سایر']]);
export function propertyChoiceForTitle(input,rows){const text=normalizeIntakeText(input);const id=/(?:مغازه|تجاری|تجاري|فروشگاه)/u.test(text)?'commercial':/(?:اداری|دفتر)/u.test(text)?'office':/(?:آپارتمان|اپارتمان)/u.test(text)?'apartment':/(?:ویلا|ویلایی|خانه)/u.test(text)?'house':/زمین/u.test(text)?'land':'';return rows.find(c=>c.id==='property:'+id);}
export function expandIntakeChoices(choices=intakeChoices){
 const byId=new Map(choices.map(c=>[c.id,c])),rows=[...choices];
 const property=byId.get("property");if(property)for(const [id,propertyType] of propertyTypes)rows.push({...property,id:"property:"+id,propertyType,label:propertyType==="سایر"?"سایر املاک":propertyType,groupLabel:"املاک"});
 for(const group of tradeGroups)for(const trade of group.trades){
  const marketGroup=marketGroupForRow({category:'services',details:{'رستهٔ شغلی':trade.id}});
  const service=byId.get(marketGroup);
  if(service)rows.push({...service,id:'trade:'+trade.id,trade:trade.id,tradeLabel:trade.label,label:trade.label,groupLabel:group.label});
  const job=byId.get('jobs');
  if(job)rows.push({...job,id:'job:'+trade.id,trade:trade.id,tradeLabel:trade.label,label:'فرصت شغلی · '+trade.label,groupLabel:group.label});
 }
 return rows;
}
const searchSynonyms={
 auto:'وسایل نقلیه ماشین اتومبیل سواری پژو پراید ۲۰۶ ۲۰۷ ۴۰۵',car_wanted:'وسایل نقلیه ماشین خریدار خودرو میخرم خرید ماشین',
 property:'ملک منزل اپارتمان آپارتمان ویلا زمین مغازه رهن اجاره',motor:'وسایل نقلیه موتور سیکلت موتور هوندا ۱۲۵ اسکوتر',
 parts:'لوازم خودرو یدکی قطعات زاپاس لنت لاستیک',services:'خدمت خدمات شغل تعمیر نصب ارائه درخواست',goods:'کالا محصول فروش جنس فروشندگی صنایع دستی لباس پوشاک کفش موبایل گوشی مبلمان',
 jobs:'استخدام جویای کار کارآموزی کارفرما فرصت استخدامی شغل',lost_items:'گمشده پیدا شده مفقودی',roommates:'همخانه هم اتاقی',newspaper:'روزنامه آگهی عمومی',other:'سایر متفرقه'
};
const flattenText=value=>typeof value==='string'?value:Array.isArray(value)?value.map(flattenText).join(' '):value&&typeof value==='object'?Object.values(value).filter(v=>typeof v==='string'||typeof v==='number').join(' '):'';
const packed=v=>normalizeIntakeText(v).replace(/ /g,'').replace(/[آأإ]/g,'ا');
export function searchIntakeChoices(query,choices=intakeChoices){
 const all=expandIntakeChoices(choices),q=normalizeIntakeText(query),p=packed(query);
 if(!q)return all;
 // Test both natural words and the no-space spelling used by Persian trade aliases.
 const matchedTrades=new Set(findTrades(q).map(t=>t.id));
 const tokens=q.split(' ').filter(Boolean),tokenMatches=new Map(tokens.map(t=>[t,new Set(findTrades(t).map(m=>m.id))]));
 const jobQuery=/(?:استخدام|فرصت شغلی|جویای کار|کارآموز)/u.test(q);
 return all.filter(c=>{
  if(jobQuery&&c.trade&&!c.id.startsWith('job:'))return false;
  const routeTerms=c.propertyType?'املاک خرید فروش اجاره رهن ملک':c.trade?(c.category==='jobs'?searchSynonyms.jobs:c.marketGroup==='goods'?'فروش کالا محصول':'ارائه درخواست خدمات'):searchSynonyms[c.id];
  const hay=normalizeIntakeText([c.label,c.groupLabel,listingSection(c),c.tradeLabel,routeTerms,...(occupationHint[c.trade]||[])].filter(Boolean).join(' ')),compact=packed(hay);
  return compact.includes(p)||tokens.every(t=>compact.includes(packed(t))||c.trade&&tokenMatches.get(t).has(c.trade))||!!(c.trade&&matchedTrades.has(c.trade));
 });
}
const genericWords=new Set(['فروشگاه','فروش','خرید','خدمات','ارائه','درخواست','تولید','محصولات','مشاغل','خدماتی','سایر','مورد','تجهیزات','انواع','کار','کارشناس','کارشناسی','و','با','در','برای','یک','از','به']);
const occupationHint=Object.freeze({
 electrician:['برقکار','برقکاری','سیم کشی'],plumber:['لوله کش','تاسیساتچی','تاسیسات'],autocare:['مکانیک','تعمیرگاه','تعمیر خودرو','تعمیرکار خودرو'],carwash:['کارواش','شستشوی خودرو'],inspection:['کارشناسی خودرو','کارشناس خودرو'],
 decor:['نقاشی ساختمان','رنگ آمیزی دیوار','نقاش ساختمان'],craftshop:['نقاشی هنری','سیاه قلم','تابلو نقاشی','طراحی چهره'],bakery:['قنادی','شیرینی پزی'],cafe:['کافی شاپ'],
 legal:['وکیل'],clinic:['پزشک','مامایی'],therapy:['روانشناس'],realestate:['املاکی'],wholesale:['بنکدار'],it:['خدمات کامپیوتر'],
 guide:['تورگردان'],carpenter:['نجار'],electronics:['موبایل فروشی','گوشی موبایل'],salon:['آرایشگر'],tailor:['خیاط'],photography:['عکاس'],accounting:['حسابدار'],graphic:['گرافیست'],clothes:['لباس','لباس فروشی'],furniture:['مبل','تخت خواب','تختخواب','میز','صندلی','کمد'],homegoods:['لوازم منزل','آشپزخانه','ظروف']
});
export function suggestSearchableIntakeChoices(state,choices=intakeChoices){
 const text=normalizeIntakeText(typeof state==='string'?state:[state?.title,flattenText(state?.description),flattenText(state?.specifications)].filter(Boolean).join(' '));
 if(text.length<3)return [];
 const base=suggestIntakeChoices(text,choices),all=expandIntakeChoices(choices);
 // Explicit non-trade context (vehicle, real estate, missing items etc.) must stay ahead of occupational guesses.
 const isJob=base.some(c=>c.id==='jobs')&&/(?:استخدام|کاریابی|جویای کار|فرصت شغلی|نیروی کار|کارآموز|کار آموز|همکار می پذیریم)/u.test(text);
 if(!isJob&&base[0]&&['lost_items','roommates','parts','motor','car_wanted'].includes(base[0].id))return base;
 const normalizedWords=text.split(' '),packedText=packed(text),scores=new Map(),aliasMatches=new Set(findTrades(text).map(t=>t.id));
 for(const c of all){
  if(!c.trade||(isJob?!c.id.startsWith('job:'):c.id.startsWith('job:')))continue;
  const terms=[c.tradeLabel,...(occupationHint[c.trade]||[])].flatMap(t=>[t,...normalizeIntakeText(t).split(' و ')]);
  let score=0;
  for(const term of terms){
   const words=normalizeIntakeText(term).split(' ').filter(w=>w.length>=3&&!genericWords.has(w));
   if(!words.length)continue;
   const phrase=packed(term);
   if(normalizeIntakeText(term).split(' ').length>=2&&phrase.length>=7&&packedText.includes(phrase))score=Math.max(score,12+words.length);
   for(const word of words)if(normalizedWords.includes(word)||packedText.includes(packed(word))&&packed(word).length>=5)score=Math.max(score,5+Math.min(word.length,8)/8);
  }
  // Existing normalized alias search supports joined/half-space Persian spellings.
  if((occupationHint[c.trade]||[]).some(a=>normalizedWords.includes(normalizeIntakeText(a))))score=Math.max(score,10);
  if(aliasMatches.has(c.trade))score=Math.max(score,8);
  if(score>=5)scores.set(c.id,score);
 }
 const concrete=all.filter(c=>scores.has(c.id)).sort((a,b)=>scores.get(b.id)-scores.get(a.id));
 if(!isJob&&['auto','property'].includes(base[0]?.id)&&(!concrete.length||scores.get(concrete[0].id)<10)&&!aliasMatches.size)return base;
 return [...concrete.slice(0,2),...base].slice(0,4);
}
// Broad occupational headings are search hints, not an extra selection step.
export function isFinalIntakeChoice(choice){
 return !!choice&&(!['services','jobs'].includes(choice.category)||!!choice.trade)&&(choice.category!=='property'||!!choice.propertyType);
}
export function mergeIntakeFiles(existing,added){
 const files=[...existing],signature=f=>[f.name,f.size,f.lastModified,f.type].join('|');let invalid=0,overflow=0;
 for(const f of added){if(!isListingImageCandidate(f,12*1024*1024)){invalid++;continue;}if(files.some(x=>signature(x)===signature(f)))continue;if(files.length>=8){overflow++;continue;}files.push(f);}return {files,invalid,overflow};
}
const style=`
.pelak-intake-dialog{width:min(94vw,480px);max-width:480px;max-height:90dvh;overflow:auto;box-sizing:border-box;border:0;border-radius:20px;padding:18px;color:#0b6174;background:#fff;direction:rtl;font:inherit;box-shadow:0 12px 50px #087b9155}
.pelak-intake-dialog::backdrop{background:#087b9188}.pelak-intake-dialog h2{margin:8px 0;font-size:19px}.pelak-intake-dialog p{font-size:13px;line-height:1.75;color:#526174}.pelak-intake-head,.pelak-intake-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}.pelak-intake-head small{font-weight:750;color:#23784b}.pelak-intake-dialog button,.pelak-intake-dialog input{box-sizing:border-box;font:inherit;min-height:44px}
.pelak-intake-dialog button{cursor:pointer;border:1px solid #d6e0e9;border-radius:12px;background:#fff;color:#0b6174;padding:8px 12px;font-weight:650}.pelak-intake-dialog button:focus-visible,.pelak-intake-dialog input:focus-visible{outline:2px solid #238451;outline-offset:2px}.pelak-intake-dialog .pelak-intake-primary{background:#238451;border-color:#238451;color:white;flex:1}.pelak-intake-dialog button:disabled{opacity:.55;cursor:default}
.pelak-intake-dialog label{display:grid;gap:6px;margin:12px 0;font-size:14px;font-weight:700}.pelak-intake-dialog input[type=text]{width:100%;border:1px solid #ccd8e3;border-radius:12px;padding:10px;background:white;color:#0b6174}.pelak-intake-photo-picker{min-height:90px;padding:16px;border:1.5px dashed #7ebd99;border-radius:14px;background:#f1faf5;text-align:center;place-items:center;cursor:pointer}.pelak-intake-photo-picker{position:relative}.pelak-intake-photo-picker input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.pelak-intake-photo-picker:focus-within{outline:2px solid #238451;outline-offset:2px}
.pelak-intake-previews{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:10px 0}.pelak-intake-previews figure{position:relative;margin:0;min-width:0;border:1px solid #dce5eb;border-radius:12px;padding:4px;overflow:hidden}.pelak-intake-previews img{width:100%;aspect-ratio:1;object-fit:contain;display:block;background:#f4f6f7}.pelak-intake-previews figcaption{font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pelak-intake-previews button{width:100%;font-size:12px;min-height:36px;margin-top:3px}
.pelak-intake-category-search{margin:8px 0!important;display:grid;gap:6px}.pelak-intake-combobox{display:flex;align-items:center;border:1px solid #ccd8e3;border-radius:12px;background:#fff;overflow:hidden}.pelak-intake-combobox:focus-within{outline:2px solid #238451;outline-offset:1px}.pelak-intake-dialog .pelak-intake-combobox input{flex:1;min-width:0;width:100%;font-size:16px!important;font-weight:650;border:0;border-radius:0;outline:none!important;box-shadow:none;background:white;padding:11px 10px}.pelak-intake-dialog .pelak-intake-combobox button{flex:0 0 44px;border:0;border-radius:0;background:white;min-height:44px;padding:0;display:grid;place-items:center}.pelak-intake-combobox svg{width:18px;height:18px;fill:none;stroke:#436f78;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.pelak-intake-combobox button[aria-expanded=true] svg{transform:rotate(180deg)}.pelak-intake-options{display:grid;grid-template-columns:1fr;gap:2px;margin:4px 0 8px;max-height:min(34dvh,250px);overflow:auto;overscroll-behavior:contain;border:1px solid #d6e0e9;border-radius:12px;padding:3px;scrollbar-gutter:stable}.pelak-intake-options[hidden]{display:none!important}.pelak-intake-options button{text-align:right;white-space:normal;min-height:44px;line-height:1.55;padding:7px 10px;font-size:13px;border:0;border-bottom:1px solid #eef2f4;border-radius:5px;width:100%}.pelak-intake-options button small{display:block;color:#526174;font-size:10px;font-weight:500}.pelak-intake-options button[data-suggested="1"]{background:#f2faf5}.pelak-intake-options button[aria-selected=true]{background:#e8f5e9;color:#16673d;font-weight:800}.pelak-intake-options button.is-active{outline:2px solid #238451;outline-offset:-2px}.pelak-intake-actions{position:sticky;bottom:0;background:#fff;z-index:1;padding-top:8px;border-top:1px solid #eef2f4}.pelak-intake-status{color:#a12727!important;min-height:22px;margin:8px 0}.pelak-intake-status:empty{min-height:0;margin:0}.pelak-intake-steps{height:4px;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:8px 0}.pelak-intake-steps i{background:#e4e9ec;border-radius:8px}.pelak-intake-steps i.active{background:#238451}
`;
export function openListingIntake({doc=document,choices=intakeChoices,state={},onChange=()=>{},onContinue,onClose=()=>{}}={}){
 const node=(t,txt,cls)=>{const a=doc.createElement(t);if(txt)a.textContent=txt;if(cls)a.className=cls;return a;};
 if(!doc.getElementById('pelak-intake-style')){const sheet=node('style');sheet.id='pelak-intake-style';sheet.textContent=style;doc.head.append(sheet);}
 const dialog=node('dialog',null,'pelak-intake-dialog');dialog.setAttribute('aria-label','ثبت آگهی');const body=node('div'),footer=node('div',null,'pelak-intake-actions'),status=node('p',null,'pelak-intake-status');status.setAttribute('role','status');
 const allChoices=expandIntakeChoices(choices).filter(isFinalIntakeChoice);
 let step=Math.max(0,Math.min(2,Number(state.step)||0)),files=Array.isArray(state.files)?state.files:[],title=String(state.title??'').slice(0,100),selected=allChoices.find(c=>c.id===state.selected)?.id??'',urls=[],handoff=false,busy=false;
 const cleanURLs=()=>{urls.forEach(u=>URL.revokeObjectURL(u));urls=[];};
 const snapshot=()=>({step,files:[...files],title,selected});
 const changed=()=>onChange(snapshot());
 const button=(label,fn,cls)=>{const b=node('button',label,cls);b.type='button';b.onclick=fn;return b;};
 const header=node('div',null,'pelak-intake-head'),stepText=node('small'),close=button('بستن',()=>dialog.close());header.append(stepText,close);
 const progress=node('div',null,'pelak-intake-steps');dialog.append(header,progress,body,status,footer);doc.body.append(dialog);
 const setMessage=m=>status.textContent=m;let dismissCategory=null;
 // Closing before the pointer click moves the sticky footer and can swallow Back.
 dialog.addEventListener('click',e=>dismissCategory?.(e));
 dialog.addEventListener('keydown',e=>{if(e.key==='Tab')queueMicrotask(()=>{if(!dialog.contains(doc.activeElement))return;dismissCategory?.({target:doc.activeElement});});});
 function move(n){if(busy)return;step=n;changed();render();}
 function render(){
  dismissCategory=null;cleanURLs();body.replaceChildren();footer.replaceChildren();status.textContent='';progress.replaceChildren(...[0,1,2].map(n=>node('i',null,n<=step?'active':'')));stepText.textContent='مرحله '+(step+1).toLocaleString('fa-IR')+' از ۳';
  if(step===0){
   body.append(node('h2','عکس آگهی'),node('p','تا ۸ عکس انتخاب کن؛ بدون عکس هم می‌توانی ادامه بدهی. بارگذاری خصوصی پس از انتخاب دسته و ورود آغاز می‌شود. تا پایان ورود صفحه را باز نگه دار.'));
   const pick=node('label','＋ انتخاب عکس از گالری','pelak-intake-photo-picker'),input=node('input');input.type='file';input.multiple=true;input.accept='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';input.setAttribute('aria-label','انتخاب عکس آگهی');pick.append(input);body.append(pick);
   input.onchange=()=>{const result=mergeIntakeFiles(files,Array.from(input.files??[]));files=result.files;changed();render();if(result.invalid)setMessage('عکس معتبر JPEG، PNG، WebP یا HEIC تا ۱۲ مگابایت انتخاب کن.');else if(result.overflow)setMessage('حداکثر ۸ عکس برای هر آگهی.');};
   const grid=node('div',null,'pelak-intake-previews');for(const [i,file] of files.entries()){const figure=node('figure'),image=node('img');image.alt='عکس '+(i+1);const url=URL.createObjectURL(file);urls.push(url);image.src=url;image.onerror=()=>{image.hidden=true;};figure.append(image,node('figcaption',file.name),button('حذف عکس',()=>{files=files.filter((_,n)=>n!==i);changed();render();}));grid.append(figure);}body.append(grid);
   footer.append(button(files.length?'ادامه':'ادامه بدون عکس',()=>move(1),'pelak-intake-primary'));
  }else if(step===1){
   body.append(node('h2','عنوان آگهی'));
   const label=node('label','عنوان آگهی *'),input=node('input');input.type='text';input.required=true;input.maxLength=100;input.placeholder='عنوان آگهی خود را وارد کنید';input.value=title;input.setAttribute('aria-label','عنوان آگهی');label.append(input);body.append(label,node('p','موضوع اصلی آگهی را کوتاه و دقیق بنویسید. مثلاً: فروش پژو ۲۰۷ مدل ۹۹، کم‌کارکرد.'));
   const next=button('ادامه',()=>{if(title.trim().length<3){setMessage('عنوانی با حداقل ۳ حرف وارد کن.');input.focus();return;}move(2);},'pelak-intake-primary');
   input.oninput=()=>{title=input.value;selected='';changed();};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();next.click();}};
   footer.append(button('قبلی',()=>move(0)),next);queueMicrotask(()=>input.focus());
  }else{
   body.append(node('h2','دسته آگهی'),node('p',title));
   const inferred=suggestSearchableIntakeChoices({title,description:state.description,specifications:state.specifications},choices),propertySuggestion=inferred.some(c=>c.id==='property')?propertyChoiceForTitle(title,allChoices):null,suggested=[...(propertySuggestion?[propertySuggestion]:[]),...inferred.filter(isFinalIntakeChoice)],suggestedIds=new Set(suggested.map(c=>c.id));
   const field=node('div',null,'pelak-intake-category-search'),searchLabel=node('label','دسته آگهی *'),search=node('input'),inputRow=node('div',null,'pelak-intake-combobox'),options=node('div',null,'pelak-intake-options');
   search.id='pelak-intake-category-field';searchLabel.htmlFor=search.id;search.type='text';search.inputMode='search';search.autocomplete='off';search.placeholder='انتخاب یا جست‌وجوی دسته';search.setAttribute('aria-label','جست‌وجوی دسته یا رستهٔ شغلی');search.setAttribute('role','combobox');search.setAttribute('aria-autocomplete','list');search.setAttribute('aria-expanded','false');search.setAttribute('aria-controls','pelak-intake-category-options');
   options.id='pelak-intake-category-options';options.setAttribute('role','listbox');options.setAttribute('aria-label','نتایج جست‌وجوی دسته‌ها');options.hidden=true;
   const toggle=button('',()=>{if(options.hidden){openList(selected?'':search.value);search.focus();if(selected)search.select();}else closeList();});toggle.setAttribute('aria-label','نمایش فهرست دسته‌ها');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',options.id);
   const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),stroke=doc.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');stroke.setAttribute('d','m6 9 6 6 6-6');svg.append(stroke);toggle.append(svg);
   inputRow.append(search,toggle);field.append(searchLabel,inputRow,options);body.append(field);
   let active=-1,rows=[],query='';
   search.value=allChoices.find(c=>c.id===selected)?.label??'';
   const markActive=(i,scroll=false)=>{active=i;rows.forEach((b,j)=>b.classList.toggle('is-active',j===i));if(active>=0){search.setAttribute('aria-activedescendant',rows[active].id);if(scroll)rows[active].scrollIntoView?.({block:'nearest'});}else search.removeAttribute('aria-activedescendant');};
   function closeList(){options.hidden=true;search.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');search.removeAttribute('aria-activedescendant');active=-1;options.replaceChildren();rows=[];}
   function pick(c){if(busy)return;selected=c.id;search.value=c.label;changed();setMessage('');closeList();}
   function openList(value='',section=''){
    if(busy)return;query=value;const found=searchIntakeChoices(query,choices).filter(isFinalIntakeChoice),foundById=new Map(found.map(c=>[c.id,c]));const ordered=[...suggested.filter(c=>foundById.has(c.id)),...found.filter(c=>!suggestedIds.has(c.id))];options.replaceChildren();rows=[];
    function addRow(label,action,{choice,group,back=false}={}){
     const b=button(label,action);b.id='pelak-intake-choice-'+rows.length;b.setAttribute('role','option');b.tabIndex=-1;
     if(choice){const isSuggested=suggestedIds.has(choice.id);b.dataset.choice=choice.id;if(choice.trade)b.dataset.tradeId=choice.trade;if(isSuggested)b.dataset.suggested='1';b.setAttribute('aria-selected',String(choice.id===selected));b.setAttribute('aria-pressed',String(choice.id===selected));if(isSuggested||query)b.append(node('small',[listingSection(choice),isSuggested?'پیشنهاد':null].filter(Boolean).join(' · ')));}
     else{b.dataset.section=group||'back';b.classList.add('pelak-intake-group');b.setAttribute('aria-selected','false');b.append(node('small',back?'بازگشت به دسته‌ها':'مشاهده زیرمجموعه‌ها'));}
     options.append(b);rows.push(b);
    }
    if(query){for(const c of ordered)addRow(c.label,()=>pick(c),{choice:c});}
    else if(section){addRow('بازگشت به دسته‌ها',()=>openList(''),{back:true});for(const c of found.filter(c=>listingSection(c)===section))addRow(c.label,()=>pick(c),{choice:c});}
    else{for(const c of suggested)addRow(c.label,()=>pick(c),{choice:c});for(const g of groupedIntakeChoices(found))addRow(g.label,()=>openList('',g.label),{group:g.label});}
    if(!rows.length)options.append(node('p','نتیجه‌ای پیدا نشد. عبارت دیگری جست‌وجو کن.'));
    options.hidden=false;search.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');options.scrollTop=0;markActive(-1);
   }
   search.addEventListener('click',()=>{if(options.hidden){openList(selected?'':search.value);if(selected)search.select();}});
   let composing=false;function chooseTyped(){if(composing||busy)return;const q=exactText(search.value),exact=q?allChoices.filter(c=>isFinalIntakeChoice(c)&&exactText(c.label)===q):[];if(exact.length===1){pick(exact[0]);return;}selected='';changed();openList(search.value);}
   search.addEventListener('input',e=>{if(!e.isComposing)chooseTyped();});search.addEventListener('compositionstart',()=>{composing=true;});search.addEventListener('compositionend',()=>{composing=false;chooseTyped();});
   search.addEventListener('keydown',e=>{if(e.key==='Escape'&&!options.hidden){e.preventDefault();e.stopPropagation();closeList();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(options.hidden)openList(selected?'':search.value);if(rows.length)markActive(Math.max(0,Math.min(rows.length-1,active+(e.key==='ArrowDown'?1:-1))),true);}else if(e.key==='Enter'){e.preventDefault();if(options.hidden)openList(selected?'':search.value);else if(active>=0)rows[active]?.click();}});
   options.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeList();search.focus();}});
   dismissCategory=e=>{if(!field.contains(e.target)&&!e.composedPath?.().includes(field))closeList();};
   const next=button('ادامه ثبت آگهی',async()=>{if(busy)return;const choice=allChoices.find(c=>c.id===selected);if(!choice){setMessage('یک دسته را از فهرست انتخاب کن.');search.focus();openList(search.value);return;}if(choice.category==='auto'&&files.some(f=>f.size>10*1024*1024)){setMessage('برای آگهی خودرو، هر عکس باید حداکثر ۱۰ مگابایت باشد. به مرحله عکس‌ها برگرد.');return;}
    busy=true;next.disabled=true;close.disabled=true;try{const accepted=await onContinue({...snapshot(),choice});if(accepted!==false){handoff=true;dialog.close();}}catch(e){setMessage(e?.message||'ادامه ثبت ممکن نشد. اطلاعات حفظ شده است.');}finally{busy=false;next.disabled=false;close.disabled=false;}},'pelak-intake-primary');
   footer.append(button('قبلی',()=>move(1)),next);
  }
 }
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{cleanURLs();if(!handoff)onClose(snapshot());dialog.remove();},{once:true});render();dialog.showModal();return {dialog,snapshot,close:()=>dialog.close()};
}
