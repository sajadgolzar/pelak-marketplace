import {intakeChoices,expandIntakeChoices,searchIntakeChoices,isFinalIntakeChoice,groupedIntakeChoices} from '../../pelak-listing-intake.mjs';
import {confirmedCategoryReviewPhone,mountCategoryReviewPhone} from "./pelak-category-review-phone.mjs";
import {mountSearchableSelect,exactText} from './pelak-searchable-select.mjs';
import {draftPublicPointFields,publicPointReady,publicPointFields,hasPublicPoint,mountPublicPointPicker} from '../../pelak-public-point.mjs';
import {installCategoryFormStyle} from './pelak-category-form-style.mjs';
import {marketGroupForRow} from './pelak-market-groups.mjs';
import {tradeGroups,tradeById,findTrades} from './pelak-trade-taxonomy.mjs';
import {createLocalDraftRecovery} from '../../pelak-local-draft-recovery.mjs';
import {isListingImageCandidate} from '../../pelak-listing-image.mjs';
import { createCategoryMediaAPI, makeListingJpeg } from './pelak-category-media.mjs';
// Staging adapter, using the existing authenticated Supabase client.
// Deliberately never provisions a client or writes to production by itself.
export const categoryLabels = Object.freeze({services:'آگهی خدماتی',car_wanted:'درخواست خرید خودرو',motor:'موتورسیکلت',parts:'لوازم یدکی',property:'املاک',stay:'اقامت',newspaper:'آگهی روزنامه‌ای',other:'سایر',jobs:'فرصت‌های شغلی',lost_items:'گمشده و پیداشده',lost_documents:'مدارک مفقودی',roommates:'هم‌خانه'});
export const categoryFields = Object.freeze({
 services:['رستهٔ شغلی','شرح خدمات','محدودهٔ خدمت'],
 car_wanted:['برند و مدل موردنظر','حدود سال ساخت','توضیحات'],
 motor:['مدل','سال ساخت','کارکرد (کیلومتر)','قیمت (تومان)'],
 parts:['نام قطعه','سازگار با چه خودرویی؟','وضعیت قطعه','قیمت (تومان)'],
 property:['نوع معامله','نوع ملک','محله','متراژ (متر مربع)','تعداد اتاق','سال ساخت','طبقه','پارکینگ','آسانسور','انباری','مبلغ رهن یا ودیعه (تومان)','اجاره ماهانه (تومان)','توضیحات ملک'],
 stay:['نوع اقامتگاه','ظرفیت','تعداد اتاق','قیمت هر شب'],
 newspaper:['متن آگهی'],
 other:['متن آگهی'],
 jobs:['نام کارفرما','رستهٔ شغلی','نوع همکاری','شیوهٔ کار','شرح موقعیت'],
 lost_items:['وضعیت','نوع وسیله','محدودهٔ تقریبی','توضیحات'],
 lost_documents:['وضعیت','نوع مدرک','محدودهٔ تقریبی','توضیحات'],
 roommates:['نوع درخواست','محلهٔ تقریبی','سهم ماهانه (تومان)','توضیحات']
});
const table='pelak_category_listing_drafts';
let tradeSearchSerial=0;
function exactCategory(key){if(!Object.hasOwn(categoryLabels,key))throw new Error('دستهٔ آگهی معتبر نیست.');return key;}
function tidy(value,min,max){if(typeof value!=='string')throw new Error('ورودی معتبر نیست.');const s=value.trim();if(s.length<min||s.length>max)throw new Error('طول ورودی معتبر نیست.');return s;}
function dataOrThrow(res){if(res.error){const e=new Error(res.error.message==='PELAK_VERIFIED_IR_PHONE_REQUIRED'?'PELAK_VERIFIED_IR_PHONE_REQUIRED':res.error.message==='PELAK_PROPERTY_FIELDS_REQUIRED'?'نوع معامله و ملک را تکمیل کن.':({'A valid body is required':'متن آگهی باید حداقل ۱۰ نویسه باشد.','Item details required':'نوع وسیله و وضعیت را تکمیل کن.','Roommate details required':'نوع درخواست و محله را وارد کن.','Document identification is not allowed':'شمارهٔ شناسایی و ایمیل در آگهی مدارک مجاز نیست.','Notice text is invalid':'توضیحات آگهی معتبر نیست.','Contact consent is required':'تأیید نمایش شمارهٔ تماس برای ارسال لازم است.','Do not attach photos or identifiers to document notices':'در آگهی مدارک فقط نوع مدرک، محدودهٔ تقریبی و توضیحات مجاز است.','Job details required':'مشخصات شغلی را کامل کن.','A valid job profile is required':'مشخصات شغلی را کامل کن.','A valid photo is required':'عکس‌های آگهی باید کامل بارگذاری شده باشند.','PELAK_RESERVATION_EXPIRED':'مهلت پیش‌نویس خصوصی تمام شده؛ اطلاعات و عکس‌ها روی دستگاه باقی مانده‌اند.','PELAK_RESERVATION_LIMIT':'تعداد پیش‌نویس‌های خصوصی به حد مجاز رسیده است.','Service details required':'شرح خدمات را کامل کن.','Choose a valid trade':'رستهٔ شغلی معتبر را انتخاب کن.'}[res.error.message]??'دریافت یا ذخیره انجام نشد. اتصال اینترنت را بررسی کن و دوباره تلاش کن.')); e.code=res.error.code;throw e;}return res.data;}
export function createCategoryDraftAPI(db,{mediaEnabled=false}={}){
 if(!db?.auth?.getUser||!db?.from||!db?.rpc)throw new TypeError('An existing Supabase client is required');
 async function owner(expected){const res=await db.auth.getUser();if(res.error||!res.data?.user?.id)throw new Error('اول وارد حساب پلاک شو.');if(expected&&expected!==res.data.user.id)throw Error('حساب کاربری تغییر کرده است.');return res.data.user.id}
 const selected='id,owner_id,category,title,city,details,status,created_at,intent,amount_toman,moderation_note'+(mediaEnabled?',photo_paths,share_verified_phone':'');
 const selectFields=async()=>selected+(await publicPointReady(db,table)?',public_latitude,public_longitude':'');
 return Object.freeze({
  owner,
  async reservationReady(){const result=await db.rpc('pelak_category_reservation_ready_v2');return !result.error&&result.data===true;},
  async reserve(category,attempt,expected){await owner(expected);const r=dataOrThrow(await db.rpc('pelak_category_reserve_draft_v2',{p_category:exactCategory(category),p_attempt_id:attempt}));if(!r?.id||r.category!==category)throw Error('شناسهٔ پیش‌نویس معتبر نیست.');return r;},
  async materialize(id,category,fields,paths,expected){await owner(expected);return dataOrThrow(await db.rpc('pelak_category_materialize_draft_v2',{p_reservation_id:id,p_category:exactCategory(category),p_title:fields.title,p_city:fields.city,p_details:fields.details,p_intent:fields.intent,p_amount_toman:fields.amount,p_share_verified_phone:fields.shareVerifiedPhone===true,p_photo_paths:paths}));},
  async cancelReservation(id,expected){await owner(expected);return dataOrThrow(await db.rpc('pelak_category_reservation_cancel_v2',{p_reservation_id:id}));},
  async abandonedPhotos(expected){await owner(expected);const rows=dataOrThrow(await db.rpc('pelak_category_abandoned_photos_v2'));const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;return (Array.isArray(rows)?rows:[]).filter(r=>uuid.test(r.reservation_id??'')&&typeof r.path==='string'&&r.path.startsWith(r.reservation_id+'/')&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.jpg$/.test(r.path.slice(37))).slice(0,24);},
  async get(id,category,expected){const actor=await owner(expected);return dataOrThrow(await db.from(table).select(await selectFields()).eq('id',id).eq('owner_id',actor).eq('category',exactCategory(category)).maybeSingle());},
  async mine(category,expected){
   const id=await owner(expected);let query=db.from(table).select(await selectFields()).eq('owner_id',id);
   if(category!==undefined)query=query.eq('category',exactCategory(category));
   return dataOrThrow(await query.order('created_at',{ascending:false}).limit(50))??[];
  },
  async save(category,fields,id,expected){
   const actor=await owner(expected); const k=exactCategory(category);
   const payload={title:tidy(fields.title,1,100),city:tidy(fields.city,1,80),details:tidy(fields.details??'',0,1500),intent:fields.intent==='wanted'?'wanted':'offer',amount_toman:fields.amount??null};if(mediaEnabled)payload.share_verified_phone=fields.shareVerifiedPhone===true;
   Object.assign(payload,await draftPublicPointFields(db,table,{id,owner:actor,category:k,city:payload.city,fields}));
   if(!id)return dataOrThrow(await db.from(table).insert({category:k,...payload}).select(await selectFields()).single());
   const row=dataOrThrow(await db.from(table).update(payload).eq('id',id).eq('owner_id',actor).eq('category',k).in('status',['draft','returned']).select(await selectFields()).maybeSingle());
   if(!row)throw new Error('این پیش‌نویس قابل ویرایش نیست.');return row;
  },
  async submit(id,expected){await owner(expected);dataOrThrow(await db.rpc('pelak_category_draft_submit',{p_id:id}));},
  async counts(){
   await owner();const rows=dataOrThrow(await db.rpc('pelak_category_review_counts'))??[];
   return Object.fromEntries(Object.keys(categoryLabels).map(k=>[k,Number(rows.find(x=>x.category===k)?.pending_count??0)]));
  },
  async pending(category){
   const k=exactCategory(category);
   // Fail before requesting queue rows if the server doesn't recognize the reviewer.
   await this.counts();
   return dataOrThrow(await db.from(table).select(await selectFields()).eq('category',k).eq('status','pending').order('created_at',{ascending:true}).limit(50))??[];
  },
  async returnForEdit(id){await owner();dataOrThrow(await db.rpc('pelak_category_draft_return',{p_id:id}));}
 });
}
const node=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const button=(text,action)=>{const a=node('button',text);a.type='button';a.addEventListener('click',action);return a;};
export function mountCategorySeller(root,db,{category,mediaEnabled=false,initialIntent='offer',registrationOnly=false,marketGroup='',initialIntake=null,onIntakeApplied,onIntakeBlocked,focusListingId=null,switchOptions=[],onCategoryChanged}){
 const k=exactCategory(category),api=createCategoryDraftAPI(db,{mediaEnabled}),media=mediaEnabled?createCategoryMediaAPI(db):null;
 installCategoryFormStyle(root.ownerDocument);
 const editor=node('div');editor.className='pelak-ad-editor';
 let goods=k==='services'&&marketGroup==='goods';
 let refreshMaster=()=>{},switchControl=null,masterPanel=null,master=null,masterSummary=null;
 const community=['lost_items','lost_documents','roommates'].includes(k);
 const mediaFields=media&&k!=='lost_documents';
 const canWant=['services','car_wanted','motor','parts','property','stay'].includes(k);
 const draftField=(s,currentTrade='')=>{
  const choices={'نوع معامله':['فروش','رهن و اجاره'],'نوع درخواست خرید یا اجاره':['خرید','رهن و اجاره'],'نوع ملک':['آپارتمان','خانه و ویلا','زمین','مغازه و تجاری','اداری','سایر'],'پارکینگ':['دارد','ندارد'],'آسانسور':['دارد','ندارد'],'انباری':['دارد','ندارد'],'نوع همکاری':['تمام‌وقت','پاره‌وقت','پروژه‌ای','کارآموزی'],'شیوهٔ کار':['حضوری','دورکاری','ترکیبی'],'وضعیت':['گمشده','پیداشده'],'نوع مدرک':['مدرک هویتی','مدرک خودرو','مدرک تحصیلی','سایر مدارک'],'نوع درخواست':['دنبال هم‌خانه‌ام','دنبال اتاق در خانهٔ مشترک هستم']};
  const add=(parent,value,label=value)=>{const a=node('option',label);a.value=value;parent.append(a);};
  if((k==='jobs'||k==='services'||k==='property'||community)&&(choices[s]||s==='رستهٔ شغلی')){
   const select=node('select');select.required=k!=='property'||['نوع معامله','نوع درخواست خرید یا اجاره','نوع ملک'].includes(s);add(select,'','انتخاب کن');
   if(choices[s])choices[s].forEach(x=>add(select,x));
   else tradeGroups.forEach(g=>{const group=node('optgroup');group.label=g.label;const trades=g.trades.filter(t=>!(k==='services'&&registrationOnly&&!canSwitch&&['services','goods'].includes(marketGroup))||marketGroupForRow({category:'services',details:{'رستهٔ شغلی':t.id}})===marketGroup||t.id===currentTrade);trades.forEach(t=>add(group,t.id,t.label));if(group.children.length)select.append(group);});
   return select;
  }
  const input=node(['newspaper','other'].includes(k)||s==='شرح موقعیت'||s==='شرح خدمات'||s==='توضیحات'||s==='توضیحات ملک'?'textarea':'input');
  if(['newspaper','other'].includes(k)||k==='jobs'||(k==='services'&&s==='شرح خدمات')||(community&&!['محدودهٔ تقریبی','سهم ماهانه (تومان)'].includes(s)))input.required=true;
  input.maxLength=['newspaper','other'].includes(k)?1300:s==='شرح موقعیت'||s==='شرح خدمات'?1100:(s==='توضیحات'||s==='توضیحات ملک')?700:(k==='jobs'||community)?80:180;
  if(['newspaper','other'].includes(k)||s==='شرح موقعیت'||s==='شرح خدمات'||s==='توضیحات'||s==='توضیحات ملک'){input.minLength=['newspaper','other'].includes(k)||s==='شرح موقعیت'?10:8;input.rows=6;}
  if(['نام کارفرما','نوع وسیله','محلهٔ تقریبی'].includes(s)){input.required=true;input.minLength=2;input.maxLength=s==='نام کارفرما'?100:80;}
  return input;
 };
 function searchableTrade(select){
  select.hidden=true;select.required=false;select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  const allowed=new Set([...select.options].map(o=>o.value).filter(Boolean));
  const id='pelak-draft-trade-matches-'+(++tradeSearchSerial);
  const btn=(text,action)=>{const a=node('button',text);a.type='button';a.onclick=action;return a;};
  const tradeSearch=node('input'),matches=node('div'),tradeField=node('div'),caption=node('span','رستهٔ شغلی'),star=node('span',' *'),toggle=btn('⌄',()=>{if(matches.hidden){tradeSearch.focus();openTrades(select.value?'':tradeSearch.value);}else closeTrades();}),inputRow=node('div');
  tradeField.className='pelak-ad-editor__field pelak-ad-editor__field--wide pelak-store-trade-field';
  star.className='pelak-required-star';star.setAttribute('aria-hidden','true');caption.append(star);
  tradeSearch.type='search';tradeSearch.required=true;tradeSearch.autocomplete='off';tradeSearch.placeholder='جست‌وجو: نقاشی، تعمیرگاه، آرایشگاه…';tradeSearch.setAttribute('aria-label','جست‌وجوی رستهٔ شغلی');tradeSearch.setAttribute('aria-controls',id);tradeSearch.setAttribute('aria-expanded','false');
  inputRow.className='pelak-store-trade-input';toggle.setAttribute('aria-label','نمایش فهرست کامل رسته‌ها');toggle.setAttribute('aria-controls',id);toggle.setAttribute('aria-expanded','false');
  matches.id=id;matches.className='pelak-store-trade-matches';matches.setAttribute('aria-label','نتایج جست‌وجوی رسته');matches.hidden=true;
  const empty=node('p','رسته‌ای پیدا نشد. عبارت دیگری بنویس.');
  function validity(){tradeSearch.setCustomValidity(select.value?'':'یک رسته را از نتایج انتخاب کن.');}
  function closeTrades(){matches.hidden=true;tradeSearch.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');}
  function syncSelection(){tradeSearch.value=tradeById[select.value]?.label||'';validity();closeTrades();}
  function pickTrade(id){if(!allowed.has(id))return;select.value=id;syncSelection();tradeSearch.focus();closeTrades();select.dispatchEvent(new Event('change',{bubbles:true}));}
  function openTrades(query=''){
   matches.replaceChildren();const found=findTrades(query).filter(t=>allowed.has(t.id));
   for(const t of found){const choice=btn(t.label,()=>pickTrade(t.id));choice.dataset.tradeId=t.id;choice.setAttribute('aria-pressed',String(select.value===t.id));choice.append(node('small',tradeGroups.find(g=>g.id===t.group)?.label||''));matches.append(choice);}
   if(!found.length)matches.append(empty);
   matches.hidden=false;tradeSearch.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');matches.scrollTop=0;
  }
  tradeSearch.addEventListener('focus',()=>{if(matches.hidden)openTrades(select.value?'':tradeSearch.value);});
  tradeSearch.addEventListener('click',()=>{if(matches.hidden)openTrades(select.value?'':tradeSearch.value);});
  let composing=false;function chooseTypedTrade(){if(composing)return;const q=exactText(tradeSearch.value),exact=q?[...select.options].filter(o=>allowed.has(o.value)&&!o.disabled&&!o.parentElement?.disabled&&exactText(o.textContent)===q):[];
   if(exact.length===1){pickTrade(exact[0].value);return;}select.value='';validity();openTrades(tradeSearch.value);
  }
  tradeSearch.addEventListener('input',e=>{if(!e.isComposing)chooseTypedTrade();});tradeSearch.addEventListener('compositionstart',()=>{composing=true;});tradeSearch.addEventListener('compositionend',()=>{composing=false;chooseTypedTrade();});
  tradeSearch.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeTrades();}else if(e.key==='ArrowDown'){e.preventDefault();if(matches.hidden)openTrades(select.value?'':tradeSearch.value);matches.querySelector('button')?.focus();}else if(e.key==='Enter'&&!matches.hidden){e.preventDefault();const choices=matches.querySelectorAll('button');if(choices.length===1)choices[0].click();else choices[0]?.focus();}});
  matches.addEventListener('keydown',e=>{const choices=[...matches.querySelectorAll('button')],i=choices.indexOf(e.target);if(e.key==='Escape'||e.key==='ArrowUp'&&i===0){e.preventDefault();e.stopPropagation();tradeSearch.focus();if(e.key==='Escape')closeTrades();}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();choices[Math.max(0,Math.min(choices.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();}});
  // Safari touch buttons may not receive focus; keep the list alive until their click.
  matches.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();});
  toggle.addEventListener('pointerdown',e=>e.preventDefault());
  // Close after outside click, not on focusout: collapsing earlier can move the tapped action.
  const outsideTrade=e=>{if(!tradeField.isConnected){document.removeEventListener('click',outsideTrade);return;}if(!tradeField.contains(e.target))closeTrades();};document.addEventListener('click',outsideTrade);
  tradeField.addEventListener('keydown',e=>{if(e.key==='Tab')queueMicrotask(()=>{if(!tradeField.contains(document.activeElement))closeTrades();});});
  select.addEventListener('change',syncSelection);
  const inputLabel=node('label');inputLabel.className='pelak-store-trade-label';inputLabel.append(caption,tradeSearch);
  inputRow.append(inputLabel,toggle);tradeField.append(inputRow,select,matches);syncSelection();return tradeField;
 }
 const form=node('form'),list=node('div'),status=node('p'),title=node('input'),province=node('select'),city=node('select'),detailBox=node('div'),intent=node('select'),amount=node('input');
 const isPriced=canWant;
 const buyerFields={services:categoryFields.services,car_wanted:categoryFields.car_wanted,motor:['مدل موردنظر','حدود سال ساخت','توضیحات'],parts:['نام قطعه','سازگار با چه خودرویی؟','وضعیت موردنظر','توضیحات'],property:['نوع درخواست خرید یا اجاره','نوع ملک','محله','متراژ موردنظر','تعداد اتاق','حداکثر ودیعه (تومان)','حداکثر اجاره ماهانه (تومان)','توضیحات'],stay:['نوع اقامتگاه','ظرفیت','تاریخ مدنظر','توضیحات']};
 const offerFields=categoryFields[k].filter(name=>k==='property'||!(isPriced&&/قیمت|ودیعه/.test(name)));
 let details={};
 for(const [v,t] of (k==='car_wanted'?[['wanted','خریدارم']] :k==='services'?(goods?[['offer','فروشنده‌ام'],['wanted','خریدارم']]:[['offer','ارائه‌دهنده خدماتم'],['wanted','درخواست خدمات دارم']]):[['offer','فروشنده‌ام'],['wanted','خریدارم']])){const o=node('option',t);o.value=v;intent.append(o);}
 intent.value=k==='car_wanted'||initialIntent==='wanted'?'wanted':'offer';
 if(!canWant)intent.value='offer';
 amount.inputMode='numeric';amount.placeholder='تومان';amount.maxLength=20;
 const amountLabel=node('label');const amountText=node('span');amountLabel.append(amountText,amount);
 function paintFields(values={}){
  if(unifiedTrade&&k==='services'){
   const selected=values['رستهٔ شغلی'];
   if(Object.hasOwn(tradeById,selected))goods=marketGroupForRow({category:'services',details:{'رستهٔ شغلی':selected}})==='goods';
   const labels=goods?['فروشنده‌ام','خریدارم']:['ارائه‌دهنده خدماتم','درخواست خدمات دارم'];
   [...intent.options].forEach((o,i)=>o.textContent=labels[i]??o.textContent);
  }
  details=Object.fromEntries((canWant&&intent.value==='wanted'?buyerFields[k]:offerFields).map(s=>[s,draftField(s,values[s])]));
  detailBox.replaceChildren(...Object.entries(details).map(([s,a])=>{a.value=typeof values[s]==='string'?values[s]:'';if((s==='رستهٔ شغلی'&&unifiedTrade||s==='نوع ملک'&&unifiedProperty)&&a.tagName==='SELECT'){a.hidden=true;a.required=false;a.tabIndex=-1;a.setAttribute('aria-hidden','true');a.setAttribute('aria-label',s);return a;}return s==='رستهٔ شغلی'&&a.tagName==='SELECT'?searchableTrade(a):field(goods&&s==='شرح خدمات'?'شرح کالا و محصول':goods&&s==='محدودهٔ خدمت'?'محدودهٔ عرضه':s,a);}));
  amountText.textContent=intent.value==='wanted'?'حداکثر بودجه (تومان، اختیاری)':k==='services'?(goods?'قیمت پیشنهادی (تومان، اختیاری)':'دستمزد تقریبی (تومان، اختیاری)'):k==='property'?'قیمت فروش (تومان، اختیاری)':'قیمت پیشنهادی (تومان، اختیاری)';
  amountLabel.hidden=!isPriced;
  if(k==='property'){const deal=details['نوع معامله']||details['نوع درخواست خرید یا اجاره'];const adapt=()=>{const rental=deal?.value==='رهن و اجاره';amountLabel.hidden=rental;for(const [name,input] of Object.entries(details))if(/ودیعه|اجاره ماهانه/.test(name))input.closest('label').hidden=!rental;};deal?.addEventListener('change',adapt);adapt();}
  refreshMaster();
 }
 function parseAmount(v){const digits=String(v).replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.includes(d)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٬,\s]/g,'');if(!digits)return null;if(!/^\d{1,16}$/.test(digits)||!Number.isSafeInteger(Number(digits)))throw Error('مبلغ را به تومان و فقط با عدد وارد کن.');return Number(digits);}
 
 let edit=null,busy=false,epoch=0,photos=[],queued=[],closed=false,previouslyShared=false;
 let switching=false,categoryLocked=false,switchHistory={},intakeTransferReady=!initialIntake;
 const canSwitch=registrationOnly&&switchOptions.includes(k)&&typeof onCategoryChanged==='function';
 const unifiedTrade=registrationOnly&&(k==='services'&&canSwitch||k==='jobs'&&!!initialIntake);
 const unifiedProperty=canSwitch&&k==='property';
 const deferUpload=()=>canSwitch&&!categoryLocked&&!edit&&!reservation&&!pendingInsert&&!pendingSubmit;
 let recovery,actor,restoring=true,localLoaded=false,reservationReady=false,reservation=null,reserveTask=null,pendingInsert=null,pendingSubmit=null,localWarning='',uploadTask=null,prepareTask=Promise.resolve();
 const photoJobs=new Map();let activeUploadController=null;
 function snapshot(){return {switchHistory,categoryLocked,publicPoint:pointState,publicPointKnown:pointKnown,publicPointDirty:pointDirty,edit,reservation,photos,previouslyShared,pendingInsert,pendingSubmit,step:currentStep,title:title.value,province:province.value,city:city.value,intent:intent.value,amount:amount.value,details:Object.fromEntries(Object.entries(details).map(([k,a])=>[k,a.value])),queued:queued.map(file=>({file,...photoJobs.get(file)}))};}
 function meaningfulDraft(v){return !!(v&&(v.edit||v.pendingInsert||v.pendingSubmit||v.reservation||v.queued?.length||v.photos?.length||v.title?.trim()||v.city||v.province||v.amount?.trim()||Object.values(v.details??{}).some(x=>typeof x==='string'&&x.trim())));}
 async function persist(){if(restoring||switching||closed||!recovery||!localLoaded)return;try{const v=snapshot();if(meaningfulDraft(v))await recovery.save(v);else await recovery.clear();localWarning='';}catch(e){localWarning=e.message;if(success.hidden)showMessage(localWarning,'error',nav,{focus:false});}}
 function beginPrepare(file){const job=photoJobs.get(file);if(!job||job.jpeg)return;job.state='preparing';prepareTask=prepareTask.catch(()=>{}).then(async()=>{if(closed||photoJobs.get(file)!==job)return;try{const jpeg=await makeListingJpeg(file);if(closed||photoJobs.get(file)!==job)return;job.jpeg=jpeg;job.state='ready';job.error='';}catch(e){if(closed||photoJobs.get(file)!==job)return;job.state='failed';job.error=e.message;}paintPhotos();await persist();void pump();});}
 async function ensureReservation(){
  if(edit||deferUpload()||switching||!reservationReady||closed||!actor||!media)return null;
  if(reservation?.id&&reservation.expiresAt&&Date.parse(reservation.expiresAt)>Date.now())return reservation;
  if(reserveTask)return reserveTask;
  reserveTask=(async()=>{if(!reservation)reservation={attempt:crypto.randomUUID(),id:null};await persist();
   let row=await api.reserve(k,reservation.attempt,actor);if(closed)throw Error('فرم بسته شد.');
   if(['expired','cancelled'].includes(row.state)){
    // Only the server can establish that this attempt never materialized.
    for(const f of queued){const job=photoJobs.get(f);if(job?.photoId)await media.removeReserved(row.id,job.photoId,actor).catch(()=>{});if(job?.jpeg){job.state='ready';job.path=undefined;job.error='';}}
    reservation={attempt:crypto.randomUUID(),id:null};await persist();row=await api.reserve(k,reservation.attempt,actor);
   }
   if(!['reserved','materialized'].includes(row.state))throw Error('پیش‌نویس خصوصی در دسترس نیست؛ دوباره تلاش کن.');
   reservation={...reservation,id:row.id,expiresAt:row.expires_at,materialized:row.materialized===true};await persist();return reservation;
  })();try{return await reserveTask;}finally{reserveTask=null;}
 }
 async function pump(){
  if(uploadTask)return uploadTask;if(deferUpload()||switching||(!edit&&!reservationReady)||closed||!actor||navigator.onLine===false)return;
  uploadTask=(async()=>{
   if(!edit&&queued.some(file=>photoJobs.get(file)?.state==='ready')){
    try{await ensureReservation();}catch(e){for(const f of queued){const job=photoJobs.get(f);if(job?.state==='ready'){job.state='failed';job.error=e.message;}}await persist();paintPhotos();return;}
   }
   for(const file of [...queued]){const job=photoJobs.get(file);if(closed||(!edit&&!reservation?.id)||!queued.includes(file)||job?.state!=='ready')continue;
    job.state='uploading';await persist();paintPhotos();
    const owner=actor,draftId=edit,reservationId=reservation?.id,controller=new AbortController();activeUploadController=controller;
    const active=()=>!closed&&!switching&&actor===owner&&photoJobs.get(file)===job&&queued.includes(file)&&edit===draftId&&(draftId||reservation?.id===reservationId);
    const options={photoId:job.photoId,jpeg:job.jpeg,owner,active,signal:controller.signal};
    try{
     if(draftId){const paths=await media.upload(draftId,file,options);if(!active())continue;photos=paths;unqueue(file,draftId+'/'+job.photoId+'.jpg');}
     else{const path=await media.uploadReserved(reservationId,file,options);if(!active())continue;job.path=path;job.state='uploaded';}
    }catch(e){if(!active())continue;job.state='failed';job.error=e.message;}
    finally{if(activeUploadController===controller)activeUploadController=null;}
    paintPhotos();await persist();
   }
  })();try{await uploadTask;}finally{uploadTask=null;if(!closed&&actor&&navigator.onLine!==false&&(edit||reservationReady)&&queued.some(file=>photoJobs.get(file)?.state==='ready'))void pump();}
 }
 function retryPhotos(){for(const file of queued){const job=photoJobs.get(file);if(job?.state==='failed'){if(job.jpeg){job.state='ready';job.error='';}else beginPrepare(file);}}void pump();paintPhotos();}
 const currentObjectUrls=new Map();
 // A JPEG URL is shared by the editor and its final preview. Never create an
 // <img> URL for the original HEIC/HEIF and never revoke a visible preview URL.
 const previewLocalPaths=new Map(),retiredPreviewUrls=new Set();
 function fileUrl(file){const jpeg=photoJobs.get(file)?.jpeg;if(!jpeg)return null;if(!currentObjectUrls.has(file))currentObjectUrls.set(file,URL.createObjectURL(jpeg));return currentObjectUrls.get(file);}
 function releasePreviewUrls(){for(const url of retiredPreviewUrls)URL.revokeObjectURL(url);retiredPreviewUrls.clear();previewLocalPaths.clear();}
 function unqueue(file,attachedPath=null){queued=queued.filter(f=>f!==file);const url=currentObjectUrls.get(file);if(url){currentObjectUrls.delete(file);if(!preview.hidden&&attachedPath&&!closed){previewLocalPaths.set(attachedPath,url);retiredPreviewUrls.add(url);const tile=previewTiles.get(file);if(tile){previewTiles.delete(file);previewTiles.set(attachedPath,tile);}}else URL.revokeObjectURL(url);}photoJobs.delete(file);}
 function flushQueue(){activeUploadController?.abort();for(const file of [...queued])unqueue(file);}
 function needsPhoto(kind=intent.value){return !!mediaFields&&kind==='offer'&&!['services','jobs','lost_items','lost_documents','roommates'].includes(k);}
 const picture=node('input');picture.type='file';picture.multiple=true;picture.accept='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
 const photoPanel=node('div');
 const abandonedBox=node('details');abandonedBox.hidden=true;abandonedBox.className='pelak-ad-editor__section';
 const abandonedSummary=node('summary','عکس‌های آپلود ناقص قبلی'),abandonedBody=node('div');
 abandonedBox.append(abandonedSummary,abandonedBody);
 let abandonedRows=[],abandonedBusy=false,abandonedConfirm=false;
 function drawAbandoned(){
  abandonedBox.hidden=!abandonedRows.length;
  abandonedBody.replaceChildren();if(abandonedBox.hidden)return;
  abandonedBody.append(hint(abandonedRows.length.toLocaleString('fa-IR')+' عکس از آپلودهای رهاشده باقی مانده که به هیچ آگهی متصل نیستند.'));
  if(!abandonedConfirm){const ask=button('مدیریت عکس‌های باقی‌مانده',()=>{abandonedConfirm=true;drawAbandoned();});abandonedBody.append(ask);return;}
  abandonedBody.append(hint('در صورت حذف، فقط عکس‌های رهاشدهٔ خودت پاک می‌شوند؛ تصاویر آگهی‌ها تغییر نمی‌کنند.'));
  const cancel=button('انصراف',()=>{abandonedConfirm=false;drawAbandoned();});
  const confirm=button('حذف عکس‌های رهاشده',async()=>{
   if(abandonedBusy||busy||closed||!actor||!media)return;abandonedBusy=true;confirm.disabled=true;cancel.disabled=true;
   try{for(const r of [...abandonedRows]){if(closed)break;await media.removeReserved(r.reservation_id,r.path.slice(37,-4),actor);}abandonedConfirm=false;const refreshed=await refreshAbandoned();showMessage(refreshed?'عکس‌های رهاشده پاک شدند.':'درخواست حذف انجام شد؛ برای بررسی فهرست دوباره متصل شو.',refreshed?'success':'error',nav,{focus:false});}
   catch(e){await refreshAbandoned();showMessage(e.message||'حذف انجام نشد. دوباره تلاش کن.','error',nav,{focus:false});}
   finally{abandonedBusy=false;drawAbandoned();}
  });
  confirm.disabled=abandonedBusy;cancel.disabled=abandonedBusy;
  abandonedBody.append(actions(confirm,cancel));
 }
 async function refreshAbandoned(){
  if(!actor||!reservationReady||closed||navigator.onLine===false)return false;
  try{const rows=await api.abandonedPhotos(actor);if(!closed){abandonedRows=rows;drawAbandoned();return true;}}catch{}return false;
 }

 province.setAttribute('aria-label','استان محل آگهی *');city.setAttribute('aria-label','شهر محل آگهی *');title.required=province.required=city.required=true;title.maxLength=100;
 const location=window.PelakLocation?.bindRegistrationSelect(province,city);
 if(!location){province.append(node('option','فهرست استان‌ها در دسترس نیست'));province.firstChild.value='';city.disabled=true;}
 status.setAttribute('role','status');status.className='pelak-ad-editor__message';
 form.setAttribute('aria-label','فرم ثبت آگهی');detailBox.className='pelak-ad-editor__fields';list.className='pelak-ad-editor__list';
 amountLabel.className='pelak-ad-editor__field';
 title.placeholder=({property:'مثلاً آپارتمان ۹۰ متری در رشت',motor:'مثلاً هوندا ۱۲۵ کم‌کار',parts:'مثلاً چراغ جلو پژو ۲۰۷',car_wanted:'مثلاً خریدار پژو ۲۰۷ دستی',services:'مثلاً تعمیر کولر در محل',jobs:'مثلاً استخدام فروشنده'})[k]||'عنوان کوتاه و روشن';

 function field(c,a){const l=node('label'),name=node('span',c.replace(/\s*\*\s*$/,''));l.className='pelak-ad-editor__field'+(a.tagName==='TEXTAREA'?' pelak-ad-editor__field--wide':'');if(!a.hasAttribute('aria-label'))a.setAttribute('aria-label',c);if(a.required){const star=node('span',' *');star.className='pelak-required-star';star.setAttribute('aria-hidden','true');name.append(star);}l.append(name,a);return l;}
 function section(n,label){const box=node('section'),h=node('h3'),i=node('span',String(n).toLocaleString('fa-IR'));i.className='pelak-ad-editor__num';i.setAttribute('aria-hidden','true');h.className='pelak-ad-editor__heading';h.append(i,node('span',label));box.className='pelak-ad-editor__section';box.append(h);return box;}
 function hint(text){const p=node('p',text);p.className='pelak-ad-editor__hint';return p;}
 function actions(...nodes){const bar=node('div');bar.className='pelak-ad-editor__actions';bar.append(...nodes);return bar;}
 function setBusy(value){busy=value;form.inert=value;if(master)master.inert=value;form.setAttribute('aria-busy',String(value));picture.disabled=value||photos.length+queued.length>=8;if(previewRetry)previewRetry.disabled=value;if(successActions)for(const b of successActions.querySelectorAll('button'))b.disabled=value;}
 

 const save=node('button','ذخیرهٔ پیش‌نویس');save.type='button';
  const preview=node('section'),success=node('section');preview.className='pelak-ad-editor__preview';preview.hidden=true;preview.setAttribute('aria-label','پیش‌نمایش آگهی');
 success.className='pelak-ad-editor__success';success.hidden=true;success.setAttribute('aria-label','نتیجهٔ ثبت آگهی');
 let previewGallery=null,previewCount=null,previewRetry=null,activePreviewActions=null,successActions=null;
 const previewTiles=new Map();
 function photoState(job){if(!job)return 'در حال خواندن عکس';return ({preparing:'در حال آماده‌سازی',ready:navigator.onLine===false?'منتظر اتصال':'آمادهٔ بارگذاری',uploading:'در حال بارگذاری',uploaded:'بارگذاری شد',failed:job.jpeg?'بارگذاری ناموفق':'آماده‌سازی ناموفق'})[job.state]??'در حال آماده‌سازی';}
 function imageTile(index){
  const item=node('figure'),frame=node('div'),placeholder=node('span','در حال آماده‌سازی عکس'),caption=node('figcaption');
  item.className='pelak-ad-editor__preview-tile';frame.className='pelak-ad-editor__preview-frame';placeholder.className='pelak-ad-editor__placeholder';frame.append(placeholder);item.append(frame,caption);
  return {item,frame,placeholder,caption,img:null,src:null,requested:false,previewError:false,index};
 }
 function refreshPreviewRetry(){if(previewRetry){previewRetry.hidden=!queued.some(f=>photoJobs.get(f)?.state==='failed')&&![...previewTiles.values()].some(t=>t.previewError);previewRetry.disabled=busy;}}
 function failedPreview(tile){if(!tile.item.isConnected)return;tile.previewError=true;tile.placeholder.hidden=false;tile.placeholder.textContent='پیش‌نمایش این عکس در دسترس نیست';refreshPreviewRetry();}
 function retryPreview(){if(busy||closed)return;for(const tile of previewTiles.values())if(tile.previewError){tile.previewError=false;tile.src=null;tile.requested=false;}retryPhotos();}
 function previewImage(tile,src){
  if(!src||!tile.item.isConnected||preview.hidden||tile.src===src)return;
  tile.src=src;const img=node('img');img.alt='عکس '+(tile.index+1).toLocaleString('fa-IR');img.hidden=true;tile.img?.remove();tile.img=img;
  tile.placeholder.hidden=false;tile.placeholder.textContent='در حال نمایش عکس…';
  img.addEventListener('load',()=>{if(tile.img===img&&tile.item.isConnected){tile.placeholder.hidden=true;img.hidden=false;tile.previewError=false;refreshPreviewRetry();}},{once:true});
  img.addEventListener('error',()=>{if(tile.img===img&&tile.item.isConnected){img.remove();tile.img=null;failedPreview(tile);}},{once:true});
  tile.frame.append(img);img.src=src;
 }
 function paintPreviewPhotos(){
  if(!previewGallery||preview.hidden||closed)return;
  const rows=[...photos.map(path=>({key:path,path})),...queued.map(file=>({key:file,file}))],keys=new Set(rows.map(r=>r.key));
  for(const [key,tile] of previewTiles)if(!keys.has(key)){tile.item.remove();previewTiles.delete(key);}
  rows.forEach((row,index)=>{
   let tile=previewTiles.get(row.key);if(!tile){tile=imageTile(index);previewTiles.set(row.key,tile);}
   tile.index=index;if(tile.img)tile.img.alt='عکس '+(index+1).toLocaleString('fa-IR');
   if(previewGallery.children[index]!==tile.item)previewGallery.insertBefore(tile.item,previewGallery.children[index]??null);
   if(row.file){
    const job=photoJobs.get(row.file);tile.caption.textContent=photoState(job);tile.caption.dataset.state=job?.state??'preparing';
    if(job?.jpeg)previewImage(tile,fileUrl(row.file));
    else{tile.placeholder.hidden=false;tile.placeholder.textContent=job?.state==='failed'?'آماده‌سازی ناموفق':'در حال آماده‌سازی عکس…';}
    if(job?.state==='failed'&&job.error)tile.caption.append(node('small',job.error));
   }else{
    tile.caption.textContent='ذخیره شده';tile.caption.dataset.state='uploaded';
    const local=previewLocalPaths.get(row.path);if(local){previewImage(tile,local);return;}
    if(!tile.requested){tile.requested=true;const id=edit;
     Promise.resolve().then(()=>media.preview(row.path,id)).then(src=>{if(src)previewImage(tile,src);else failedPreview(tile);}).catch(()=>failedPreview(tile));
    }
   }
  });
  if(previewCount)previewCount.textContent=rows.length.toLocaleString('fa-IR')+' عکس';previewGallery.hidden=!rows.length;
  refreshPreviewRetry();
 }
 const submissionCategories=new Set(['services','car_wanted','motor','parts','property','newspaper','other','jobs','lost_items','lost_documents','roommates']);
 const previewButton=button('پیش‌نمایش و ارسال',showPreview);previewButton.className='pelak-ad-editor__primary';
 status.tabIndex=-1;status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
 function clearMessage(){status.textContent='';status.removeAttribute('data-kind');}
 function showMessage(text,kind='error',anchor=nav,{focus=kind==='error'}={}){
  if(closed)return;
  // Put feedback next to the active controls, including inside the final preview and modal.
  // Never rely only on a native validation balloon or an off-screen message at the bottom.
  if(anchor===nav&&form.hidden)anchor=!success.hidden?successActions:activePreviewActions;
   if(anchor?.parentNode)anchor.before(status);
  status.dataset.kind=kind;status.textContent=text;
  if(focus){status.focus({preventScroll:true});status.scrollIntoView({block:'nearest'});}
 }
 function closePreview(){if(master&&preview.contains(master)){form.prepend(master);masterSummary.hidden=false;masterPanel.hidden=!!switchControl?.input.value;switchControl?.sync();}if(preview.contains(status)||success.contains(status))nav.before(status);preview.hidden=true;preview.replaceChildren();previewGallery=null;previewCount=null;previewRetry=null;activePreviewActions=null;previewTiles.clear();releasePreviewUrls();form.hidden=false;}
 function resetForm(){pointState=publicPointFields();pointKnown=false;pointDirty=false;pointPicker?.set(pointState);
  pendingInsert=null;pendingSubmit=null;reservation=null;edit=null;photos=[];previouslyShared=false;categoryLocked=false;switchHistory={};flushQueue();form.reset();location?.reset();intent.value=k==='car_wanted'||initialIntent==='wanted'?'wanted':'offer';
  closePreview();success.hidden=true;list.hidden=false;draftOptions.open=false;paintFields();paintPhotos();showStep(0);void persist();
 }
 const reset=button('فرم جدید',async()=>{if(!busy&&!uploadTask&&!reserveTask){if(pendingInsert||pendingSubmit||reservation?.materialized){showMessage('ابتدا وضعیت ثبت قبلی را با ارسال یا ذخیره دوباره بررسی کن.');return;}if(meaningfulDraft(snapshot())&&!window.confirm('فرم فعلی پاک شود؟ آگهی ذخیره‌شده در حساب حذف نمی‌شود.'))return;if(reservation?.id){try{const canceled=await api.cancelReservation(reservation.id,actor);if(canceled!==true){showMessage('وضعیت ثبت قبلی را با ذخیره دوباره بررسی کن.');return;}for(const f of queued){const job=photoJobs.get(f);if(job?.photoId)await media.removeReserved(reservation.id,job.photoId,actor).catch(()=>{});}}catch(e){showMessage(e.message);return;}}resetForm();}});
 function readFields(){
  const values=Object.fromEntries(Object.entries(details).filter(([,a])=>!a.closest('label')?.hidden).map(([name,a])=>[name,a.value.trim()]));
  if(k==='lost_documents'){const raw=title.value+' '+Object.values(values).join(' ');const latin=raw.replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.includes(d)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d)));if(/(?:[0-9][\s\p{P}‌]*){5}|[a-z0-9._%+-]+@[a-z0-9.-]+/iu.test(latin))throw Error('شمارهٔ شناسایی و ایمیل در آگهی مدارک مجاز نیست.');values['توضیحات']='وضعیت: '+values['وضعیت']+'\n'+values['توضیحات'];delete values['وضعیت'];}
  const body=JSON.stringify(values);if(body.length>1500)throw Error('مجموع جزئیات آگهی بیش از حد طولانی است.');
  if(!pointEnabled&&pointDirty)throw Error('موقعیت فعلاً قابل ذخیره نیست؛ دوباره تلاش کن.');
  return {...(pointEnabled&&(pointKnown||pointDirty)?publicPointFields(pointState):{}),title:title.value.trim(),city:city.value.trim(),shareVerifiedPhone:previouslyShared,intent:canWant?intent.value:'offer',amount:isPriced&&!amountLabel.hidden?parseAmount(amount.value):null,details:body};
 }
 function sameRow(r,f){return r.category===k&&r.title===f.title&&r.city===f.city&&r.details===f.details&&r.intent===f.intent&&(r.amount_toman==null?null:Number(r.amount_toman))===(f.amount??null)&&(!media||r.share_verified_phone===f.shareVerifiedPhone)&&(!Object.hasOwn(f,'public_latitude')||JSON.stringify(publicPointFields(r))===JSON.stringify(publicPointFields(f)));}
 async function recoverInsert(){const rows=await api.mine(k,actor);const found=rows.filter(r=>!pendingInsert.before.includes(r.id)&&sameRow(r,pendingInsert.fields));if(found.length!==1)throw Error('وضعیت ثبت قبلی نامشخص است. برای جلوگیری از ثبت تکراری، ثبت جدید انجام نشد. بعد از اتصال دوباره تلاش کن.');return found[0];}
 function firstPhotoFailure(){const job=queued.map(f=>photoJobs.get(f)).find(j=>j?.state==='failed'&&j.error);return Error(job?.error||'بارگذاری همهٔ عکس‌ها کامل نشد. عکس‌ها در همین فرم باقی مانده‌اند؛ دوباره تلاش کن.');}
 async function saveCurrent(fields){
  if(!actor)throw Error('ابتدا وارد حساب پلاک شو.');if(navigator.onLine===false)throw Error('اتصال اینترنت قطع است؛ اطلاعات و عکس‌ها در همین فرم هستند. دوباره تلاش کن.');
  categoryLocked=true;await persist();await uploadTask;let row;
  if(pendingSubmit){row=await api.get(pendingSubmit,k,actor);if(row&&['pending','approved','sold'].includes(row.status))return row;pendingSubmit=null;}
  if(pendingInsert){row=await recoverInsert();}
  else if(!edit&&reservationReady){
   await ensureReservation();retryPhotos();await prepareTask;await uploadTask;await pump();
   if(queued.some(f=>photoJobs.get(f)?.state!=='uploaded'))throw firstPhotoFailure();
   try{row=await api.materialize(reservation.id,k,fields,queued.map(f=>photoJobs.get(f).path),actor);}catch(e){if(e.code==='22023'&&/مهلت پیش‌نویس خصوصی/.test(e.message)){reservation.expiresAt='1970-01-01T00:00:00Z';await persist();}throw e;}
   if(!row?.id||row.id!==reservation.id)throw Error('نتیجهٔ ثبت آگهی نامشخص است؛ دوباره تلاش کن.');
   reservation.materialized=true;
   // A previous response may have been lost. Only drop local files that the DB confirms attached.
   for(const f of [...queued])if(row.photo_paths?.includes(photoJobs.get(f).path))unqueue(f,photoJobs.get(f).path);
  }else if(!edit){
   pendingInsert={before:(await api.mine(k,actor)).map(r=>r.id),fields};await persist();
   try{row=await api.save(k,fields,null,actor);}catch(e){
    if(/^(22|23|42)[0-9A-Z]{3}$/.test(e.code??'')){pendingInsert=null;await persist();throw e;}
    try{row=await recoverInsert();}catch(reconcileError){throw reconcileError;}
   }
  }else row=await api.save(k,fields,edit,actor);
  if(closed)throw Error('فرم بسته شد.');
  edit=row.id;pendingInsert=null;reservation=null;photos=row.photo_paths??[];for(const f of queued){const job=photoJobs.get(f);if(job?.state==='uploaded')job.state='ready';}previouslyShared=row.share_verified_phone===true;await persist();paintPhotos();
  if(!['draft','returned'].includes(row.status))return row;
  if(!sameRow(row,fields)){row=await api.save(k,fields,edit,actor);previouslyShared=row.share_verified_phone===true;}
  retryPhotos();await prepareTask;await uploadTask;await pump();
  if(queued.length)throw firstPhotoFailure();
  return row;
 }
 async function sendCurrent(row){
  if(['pending','approved','sold'].includes(row.status))return;
  pendingSubmit=row.id;await persist();
  try{await api.submit(row.id,actor);}catch(e){const r=await api.get(row.id,k,actor).catch(()=>null);if(!r||!['pending','approved','sold'].includes(r.status)){if(r&&['draft','returned'].includes(r.status)&&/^(22|23|42)[0-9A-Z]{3}$/.test(e.code??'')){pendingSubmit=null;await persist();}throw e;}}
 }
 function showSuccess(listingTitle,recovered=false){
  closePreview();form.hidden=true;list.hidden=true;success.hidden=false;
  const heading=node('h3',recovered?'ثبت قبلی پیدا شد':'ثبت آگهی انجام شد');heading.tabIndex=-1;
  const mine=button('مشاهدهٔ آگهی‌های من',()=>{if(busy||closed)return;const dialog=editor.closest('dialog[open]');if(dialog)dialog.close();if(typeof window.pelakNavigate==='function')window.pelakNavigate('mine');else window.location.assign('/?pelakView=mine');});mine.className='pelak-ad-editor__primary';
  const again=button('ثبت آگهی جدید',()=>{if(busy||closed)return;success.hidden=true;list.hidden=false;resetForm();});mine.disabled=again.disabled=busy;
  successActions=actions(mine,again);success.replaceChildren(heading,node('strong',listingTitle),successActions);
  showMessage(recovered?'آگهی قبلاً ثبت و ارسال شده است.':'آگهی برای بررسی ارسال شد. پس از تأیید منتشر خواهد شد.','success',successActions,{focus:false});
  heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest'});
 }
 function showPreview(){
  if(!media||!submissionCategories.has(k)||busy||closed||!validateAll())return;
  let fields;
  try{
   fields=readFields();
   if(!fields.title||!fields.city)throw Error('عنوان و شهر را وارد کن.');
   if(needsPhoto(fields.intent)&&photos.length+queued.length===0){showStep(0);showMessage('دست‌کم یک عکس اضافه کن.');return;}
  }catch(e){showMessage(e.message||'اطلاعات آگهی معتبر نیست.');return;}
  clearMessage();
  const send=button('ارسال برای بررسی',async()=>{
   if(busy||closed||preview.hidden||phoneControl?.isBusy())return;setBusy(true);send.disabled=true;back.disabled=true;save.disabled=true;previewButton.disabled=true;
   const original=send.textContent;send.textContent='در حال ارسال…';
   showMessage('در حال ذخیرهٔ آگهی و بارگذاری عکس‌ها…','busy',previewActions);
   try{
    // Email login alone is valid for drafts but not public listing submission.
    // Check the current account before reserving/uploading/materializing on Send;
    // the database still enforces this again when transitioning to pending.
    const auth=dataOrThrow(await db.auth.getUser())?.user;
    if(closed)return;
    if(!auth?.id||auth.id!==actor)throw Error('حساب کاربری تغییر کرده است.');
    if(!confirmedCategoryReviewPhone(auth)){await persist();requireReviewPhone();return;}
    const row=await saveCurrent({...fields,shareVerifiedPhone:true});
    if(closed)return;
    showMessage('در حال ارسال آگهی برای بررسی…','busy',previewActions);
    const recovered=['pending','approved','sold'].includes(row.status);
    await sendCurrent(row);if(closed)return;
    resetForm();showSuccess(fields.title,recovered);await persist();void sync();
   }catch(e){
    if(closed)return;void sync().catch(()=>{});
    if(e.message==='PELAK_VERIFIED_IR_PHONE_REQUIRED')requireReviewPhone();else showMessage(e.message||'ارسال آگهی انجام نشد. دوباره تلاش کن.','error',previewActions);
   }finally{
    setBusy(false);send.disabled=false;send.textContent=original;back.disabled=false;save.disabled=false;previewButton.disabled=false;
    if(!closed&&status.dataset.kind==='success'&&success.hidden){status.focus({preventScroll:true});status.scrollIntoView({block:'nearest'});}
   }
  });
  const back=button('برگشت به ویرایش',()=>{if(!busy){showStep(stepSections.length-1);const h=stepSections[currentStep].querySelector('h3');if(h){h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});}}});
  send.className='pelak-ad-editor__primary';
  const heading=node('h3','پیش‌نمایش آگهی');heading.tabIndex=-1;
  const finalStep=(stepSections.length+1).toLocaleString('fa-IR'),summary=node('p',fields.city+' · '+(fields.intent==='wanted'?'درخواست':'آگهی')+' · ');previewCount=node('span');summary.append(previewCount);
  const previewProgress=node('p','مرحله '+finalStep+' از '+finalStep+' · مرور و ارسال');previewProgress.className='pelak-ad-editor__progress';
  if(master&&preview.contains(master))form.prepend(master);
  preview.replaceChildren(previewProgress,heading,node('strong',fields.title),summary);
  if(master){masterSummary.hidden=true;masterPanel.hidden=false;preview.append(master);switchControl?.sync();}else preview.append(node('p','دسته: '+(k==='services'?(goods?'کالا و محصولات':'خدمات'):categoryLabels[k])));
  previewGallery=node('div');previewGallery.className='pelak-ad-editor__preview-gallery';previewRetry=button('تلاش دوباره برای عکس‌ها',retryPreview);previewRetry.hidden=true;preview.append(previewGallery,previewRetry);
  if(fields.amount!==null)preview.append(node('p',fields.amount.toLocaleString('fa-IR')+' تومان'));
  for(const [name,value] of Object.entries(JSON.parse(fields.details)))if(value&&!(master&&(name==='رستهٔ شغلی'&&unifiedTrade||name==='نوع ملک'&&unifiedProperty))){const label=goods&&name==='شرح خدمات'?'شرح کالا و محصول':goods&&name==='محدودهٔ خدمت'?'محدودهٔ عرضه':name;const shown=name==='رستهٔ شغلی'?(tradeById[value]?.label??'رسته نیازمند انتخاب مجدد'):value;preview.append(node('p',label+': '+shown));}
  const notice=hint('برای ارسال آگهی، شمارهٔ همراه ایران باید تأیید شده باشد. با ارسال آگهی برای بررسی، شمارهٔ تأییدشدهٔ حسابت پس از انتشار برای همه نمایش داده می‌شود.');notice.classList.add('pelak-contact-notice');const phoneBox=node('section');phoneBox.hidden=true;let phoneControl=null;function requireReviewPhone(){if(closed)return;const enrollmentEnabled=typeof PELAK_ACCOUNT_PHONE_ENROLLMENT!=='undefined'&&PELAK_ACCOUNT_PHONE_ENROLLMENT===true;if(!enrollmentEnabled){showMessage('ارسال این دسته نیاز به شمارهٔ همراه ایرانِ تأییدشده دارد. ثبت شماره روی حساب فعلاً فعال نیست؛ اطلاعات و عکس‌ها محفوظ‌اند.','error',previewActions);return;}if(!phoneControl)phoneControl=mountCategoryReviewPhone(phoneBox,db.auth,actor,{active:()=>!closed&&!preview.hidden,isBusy:()=>busy,onVerified:()=>showMessage('شماره تأیید شد. برای ارسال آگهی دوباره دکمهٔ ارسال برای بررسی را بزن.','success',previewActions,{focus:false})});phoneBox.hidden=false;showMessage('برای ارسال آگهی شمارهٔ همراه ایران را تأیید کن. اطلاعات و عکس‌ها در همین فرم محفوظ‌اند.','error',previewActions);phoneBox.scrollIntoView({block:'nearest'});}
  const previewActions=actions(send,back);activePreviewActions=previewActions;preview.append(notice,phoneBox,previewActions);form.hidden=true;list.hidden=true;preview.hidden=false;paintPreviewPhotos();heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest'});
 }
 const changed=e=>{if(busy||e.target===picture)return;closePreview();clearMessage();e.target?.removeAttribute?.('aria-invalid');void persist();};
 form.addEventListener('input',changed);
 form.addEventListener('change',changed);
 let step=0;
 if(mediaFields){const sectionPhotos=section(++step,'عکس‌های آگهی');sectionPhotos.append(photoPanel);form.append(sectionPhotos);}
 const basics=section(++step,'مشخصات اصلی'),basicsGrid=node('div');basicsGrid.className='pelak-ad-editor__grid';
 if(canWant&&k!=='car_wanted')basicsGrid.append(field('نوع آگهی',intent));
 basicsGrid.append(field(['newspaper','other'].includes(k)?'تیتر آگهی':k==='jobs'?'عنوان موقعیت شغلی':'عنوان آگهی',title),field('استان محل آگهی *',province),field('شهر محل آگهی *',city));
 const pointRoot=node('div');pointRoot.hidden=true;basicsGrid.append(pointRoot);
 let pointEnabled=false,pointPicker=null,pointState=publicPointFields(),pointKnown=false,pointDirty=false;
 function clearOnCityChange(){if(restoring)return;pointState=publicPointFields();pointKnown=pointEnabled;pointDirty=pointEnabled;pointPicker?.set(pointState);void persist();}
 province.addEventListener('change',clearOnCityChange);city.addEventListener('change',clearOnCityChange);
 basics.append(basicsGrid);form.append(basics);
 const specs=section(++step,'جزئیات آگهی');specs.append(detailBox,amountLabel);form.append(specs);
 intent.addEventListener('change',()=>{const values=Object.fromEntries(Object.entries(details).map(([field,input])=>[field,input.value]));paintFields(values);paintPhotos();});paintFields();

 if(k==='lost_documents')specs.append(hint('عکس مدرک، شمارهٔ شناسایی و نشانی دقیق را وارد نکن. این آگهی جایگزین اعلام رسمی نیست.'));
 if(k==='roommates')specs.append(hint('برای یافتن هم‌خانه؛ آگهی اجارهٔ مستقل در بخش املاک ثبت می‌شود.'));
 const stepSections=[...form.querySelectorAll(':scope > section')];let currentStep=0;
 const progress=node('p');progress.className='pelak-ad-editor__progress';progress.setAttribute('aria-live','polite');
 const prevStep=button('مرحلهٔ قبل',()=>showStep(currentStep-1));
 const nextStep=button('مرحلهٔ بعد',()=>{if(validateStep(currentStep))showStep(currentStep+1);});nextStep.className='pelak-ad-editor__primary';
 const canPreview=!!media&&submissionCategories.has(k),nav=actions(prevStep,nextStep,previewButton);nav.classList.add('pelak-ad-editor__wizard-actions');
 const draftOptions=node('details');draftOptions.className='pelak-ad-editor__draft-options';draftOptions.append(node('summary','گزینه‌های پیش‌نویس'),actions(...(canPreview?[save,reset]:[reset])));
 if(!canPreview){save.classList.add('pelak-ad-editor__primary');nav.append(save);}
 form.prepend(progress);form.append(nav,draftOptions);
 function showStep(index){currentStep=Math.max(0,Math.min(index,stepSections.length-1));stepSections.forEach((section,i)=>section.hidden=i!==currentStep);progress.textContent='مرحله '+(currentStep+1).toLocaleString('fa-IR')+' از '+(stepSections.length+(canPreview?1:0)).toLocaleString('fa-IR')+' · '+stepSections[currentStep].querySelector('h3 span:last-child').textContent;prevStep.hidden=currentStep===0;nextStep.hidden=currentStep===stepSections.length-1;previewButton.hidden=currentStep!==stepSections.length-1||!canPreview;save.hidden=canPreview?currentStep===0&&!!mediaFields:currentStep!==stepSections.length-1;draftOptions.open=false;closePreview();success.hidden=true;list.hidden=false;nav.before(status);clearMessage();void persist();}
 function invalidInput(i){return [...stepSections[i].querySelectorAll('input,select,textarea')].find(input=>!input.closest('label[hidden]')&&!input.disabled&&(!input.checkValidity()||(input.minLength>0&&input.value.trim()&&input.value.trim().length<input.minLength)));}
 function reportInvalid(input){
  const label=input.closest('label'),name=label?.querySelector('span')?.textContent?.replace(/\s*\*\s*$/,'')||'این فیلد';
  input.setAttribute('aria-invalid','true');
  showMessage('«'+name+'» را '+(input.validity?.valueMissing?'تکمیل کن.':'به شکل معتبر وارد کن.'),'error',label??nav,{focus:false});
  input.focus({preventScroll:true});status.scrollIntoView({block:'nearest'});input.reportValidity();
 }
 function validateMaster(){if((!unifiedTrade||Object.hasOwn(tradeById,details['رستهٔ شغلی']?.value))&&(!unifiedProperty||!!details['نوع ملک']?.value))return true;showMessage('لطفاً دسته دقیق آگهی را از فهرست انتخاب کن.');masterPanel.hidden=false;switchControl?.input.focus();switchControl?.input.click();return false;}
 function validateStep(i){if(!validateMaster())return false;const input=invalidInput(i);if(input){reportInvalid(input);return false;}clearMessage();return true;}
 function validateAll(){if(!validateMaster())return false;for(let i=0;i<stepSections.length;i++){const input=invalidInput(i);if(input){showStep(i);reportInvalid(input);return false;}}clearMessage();return true;}
 form.noValidate=true;showStep(0);
 function paintPhotos(){
  if(closed)return;paintPreviewPhotos();if(!mediaFields)return;
  const total=photos.length+queued.length;
  const help=hint((needsPhoto()?'حداقل یک عکس لازم است.':'افزودن عکس اختیاری است.')+' '+total.toLocaleString('fa-IR')+' از ۸ عکس انتخاب شده.');if(needsPhoto()){const star=node('span',' *');star.className='pelak-required-star';star.setAttribute('aria-hidden','true');help.prepend(star);}
  const choose=node('label');choose.className='pelak-ad-editor__file';choose.append(node('span','＋ انتخاب عکس'),picture);picture.setAttribute('aria-label','انتخاب عکس آگهی');
  const grid=node('div');grid.className='pelak-ad-editor__photos';
  function tile(index,remove){
   const item=node('div');item.className='pelak-ad-editor__photo';
   const placeholder=node('span','عکس '+(index+1).toLocaleString('fa-IR'));placeholder.className='pelak-ad-editor__placeholder';
   const clear=button('حذف',remove);clear.setAttribute('aria-label','حذف عکس '+(index+1).toLocaleString('fa-IR'));
   item.append(placeholder,clear);grid.append(item);
   return (src)=>{if(!src||!item.isConnected||closed)return;const img=node('img');img.alt='عکس '+(index+1).toLocaleString('fa-IR');img.hidden=true;img.addEventListener('load',()=>{if(item.isConnected){img.hidden=false;placeholder.hidden=true;}},{once:true});img.addEventListener('error',()=>{img.remove();if(item.isConnected)placeholder.textContent='پیش‌نمایش در دسترس نیست';},{once:true});item.insertBefore(img,clear);img.src=src;};
  }
  for(const [i,path] of photos.entries()){
   const id=edit;
   const show=tile(i,async()=>{if(busy||closed)return;closePreview();setBusy(true);
    try{await uploadTask;photos=await media.remove(id,path,{owner:actor});await persist();if(!closed){paintPhotos();await sync();}}catch(e){if(!closed)status.textContent=e.message;}finally{setBusy(false);}});
   Promise.resolve().then(()=>{if(!closed&&id===edit&&grid.isConnected)return media.preview(path,id);}).then(show).catch(()=>{});
  }
  for(const [i,file] of queued.entries()){
   const show=tile(photos.length+i,async()=>{
    if(busy||closed||photoJobs.get(file)?.state==='uploading')return;const job=photoJobs.get(file);
    if((edit||reservation?.id)&&job?.jpeg&&(job.path||job.state==='failed')){
     setBusy(true);try{await uploadTask;if(edit)photos=await media.discardCandidate(edit,job.photoId,actor);else await media.removeReserved(reservation.id,job.photoId,actor);}catch(e){showMessage(e.message);return;}finally{setBusy(false);}
    }
    closePreview();unqueue(file);paintPhotos();void persist();});
   queueMicrotask(()=>{if(!closed&&grid.isConnected&&queued.includes(file)&&photoJobs.get(file)?.jpeg)show(fileUrl(file));});
  }
  picture.disabled=busy||total>=8;photoPanel.replaceChildren(help,choose,grid,abandonedBox);
  if(queued.length){photoPanel.append(hint(!deferUpload()&&(edit||reservationReady)?'عکس‌های آماده در پس‌زمینه بارگذاری می‌شوند.':'آماده‌سازی عکس‌ها آغاز شد؛ بارگذاری پس از ایجاد پیش‌نویس معتبر انجام می‌شود.'));queued.forEach((file,index)=>{const job=photoJobs.get(file),line=node('p');line.className='pelak-ad-editor__photo-status';line.dataset.state=job?.state??'preparing';line.append(node('span','عکس '+(photos.length+index+1).toLocaleString('fa-IR')+' · '),node('span',photoState(job)));if(job?.state==='failed'&&job.error)line.append(node('small',' — '+job.error));photoPanel.append(line);});if(queued.some(f=>photoJobs.get(f)?.state==='failed'))photoPanel.append(button('تلاش دوباره برای عکس‌ها',retryPhotos));}
 }
 function queueIntakePhotos(incoming){
  if(!mediaFields||busy||closed||!incoming?.length)return;
  closePreview();let invalid=0,overflow=0;
  for(const file of Array.from(incoming)){
   if(!isListingImageCandidate(file,12*1024*1024)){invalid++;continue;}
   if(photos.length+queued.length>=8){overflow++;continue;}
   if(queued.some(f=>f.name===file.name&&f.size===file.size&&f.lastModified===file.lastModified))continue;queued.push(file);photoJobs.set(file,{photoId:crypto.randomUUID(),state:'preparing'});beginPrepare(file);
  }
  clearMessage();picture.value='';paintPhotos();void persist();if(!deferUpload()&&!edit&&reservationReady&&queued.length)void ensureReservation().catch(e=>showMessage(e.message,'error',nav,{focus:false}));
  if(invalid)showMessage('فقط عکس JPEG، PNG، WebP یا HEIC تا ۱۲ مگابایت انتخاب کن.','error',nav,{focus:false});
  else if(overflow)showMessage('برای هر آگهی حداکثر ۸ عکس می‌شود انتخاب کرد.','error',nav,{focus:false});
 }
 picture.addEventListener('change',()=>queueIntakePhotos(picture.files));
  paintPhotos();
 async function sync(){
  if(registrationOnly)return;
  const v=++epoch;
  try {const rows=(await api.mine(k,actor)).filter(row=>row.owner_id===actor);if(v!==epoch||closed)return;
   if(focusListingId&&!rows.some(x=>x.id===focusListingId)){const target=await api.get(focusListingId,k,actor);if(v!==epoch)return;if(target?.owner_id===actor)rows.unshift(target);}
   list.replaceChildren(...(rows.length?[listHeading]:[]),...rows.map(x=>{const row=node('article');row.dataset.ownerCategoryListing=x.id;row.append(node('p',x.title+' · '+(x.intent==='wanted'?'خریدار · ':'')+({draft:'پیش‌نویس',pending:'منتظر بررسی',returned:'برگشت برای اصلاح',approved:'منتشرشده',sold:'فروخته‌شده / تکمیل‌شده',rejected:'حذف توسط مدیریت'}[x.status]??'')));if(x.status==='approved'&&media){row.append(button(x.intent==='wanted'||k==='services'?'درخواست تکمیل شد':'فروخته شد',async()=>{if(busy)return;busy=true;try{await dataOrThrow(await db.rpc('pelak_category_mark_sold',{p_id:x.id}));window.dispatchEvent(new Event('pelak:listing-withdrawn'));status.textContent='آگهی از نمایش عمومی خارج شد.';await sync();}catch(e){status.textContent=e.message;}finally{busy=false;}}),button('حذف آگهی',async()=>{if(busy||!confirm('آگهی «'+x.title+'» از نمایش عمومی حذف شود؟ اطلاعات برای ویرایش یا ثبت دوباره محفوظ می‌ماند.'))return;busy=true;try{await media.withdraw(x.id);window.dispatchEvent(new Event('pelak:listing-withdrawn'));status.textContent='نمایش عمومی متوقف شد.';await sync();}catch(e){status.textContent=e.message;}finally{busy=false;}}));}
   if(['returned','rejected'].includes(x.status)&&typeof x.moderation_note==='string'&&x.moderation_note.trim())row.append(node('p','دلیل مدیریت: '+x.moderation_note));
   if(['draft','returned'].includes(x.status)||x.status==='approved'&&media){
    const editButton=button('ویرایش آگهی',async()=>{
     if(closed||busy||uploadTask||pendingInsert||pendingSubmit||reservation||x.owner_id!==actor)return;
     // A selected My Ads item cannot overwrite an unrelated recovered or in-progress draft.
     if(edit===x.id){form.scrollIntoView({block:'start'});return;}
     if(meaningfulDraft(snapshot())){showMessage('پیش‌نویس دیگری در این دسته باز است؛ ابتدا آن را تکمیل کن. اطلاعات و عکس‌ها محفوظ‌اند.','error',nav,{focus:false});return;}
     let target=x;
     if(x.status==='approved'){
      if(!window.confirm('برای ویرایش، آگهی موقتاً از نمایش عمومی خارج می‌شود و پس از ارسال دوباره نیاز به تأیید دارد. ادامه می‌دهی؟'))return;
      setBusy(true);editButton.disabled=true;
      try{const uid=await api.owner();if(closed||uid!==actor)return;await media.withdraw(x.id);window.dispatchEvent(new Event('pelak:listing-withdrawn'));target=await api.get(x.id,k,actor);if(closed||!target||target.owner_id!==actor||target.status!=='returned')throw Error('وضعیت آگهی تأیید نشد؛ فهرست را به‌روزرسانی کن.');}
      catch(e){if(!closed)showMessage(e.message||'ویرایش شروع نشد. دوباره تلاش کن.','error',nav,{focus:false});return;}
      finally{if(!closed){setBusy(false);editButton.disabled=false;}}
     }
     if(closed)return;
     closePreview();flushQueue();edit=target.id;photos=target.photo_paths??[];previouslyShared=target.share_verified_phone===true;intent.value=target.intent??'offer';amount.value=target.amount_toman??'';title.value=target.title;location?.setCity(target.city);pointState=publicPointFields(target);pointKnown=Object.hasOwn(target,'public_latitude');pointDirty=false;pointPicker?.set(pointState);let p={};try{p=JSON.parse(target.details);if(k==='lost_documents'){const match=/^وضعیت: (گمشده|پیداشده)\n/.exec(p['توضیحات']??'');if(match){p['وضعیت']=match[1];p['توضیحات']=p['توضیحات'].slice(match[0].length);}}}catch{}paintFields(p);paintPhotos();showStep(0);form.scrollIntoView({block:'start'});if(!mediaFields)title.focus();void persist();
    });editButton.dataset.pelakOwnerEdit='1';row.append(editButton);
   }return row;}));
   if(focusListingId){const target=[...list.querySelectorAll('[data-owner-category-listing]')].find(row=>row.dataset.ownerCategoryListing===focusListingId);focusListingId=null;if(target){target.scrollIntoView({block:'nearest'});const editAction=target.querySelector('[data-pelak-owner-edit]');if(editAction){editAction.focus({preventScroll:true});editAction.click();}else target.querySelector('button')?.focus({preventScroll:true});}}
  }catch(e){if(v===epoch&&!closed){list.replaceChildren();if(!list.hidden&&success.hidden&&!['busy','error','success'].includes(status.dataset.kind))status.textContent=e.message;}}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(busy||closed||form.hidden)return;if(currentStep<stepSections.length-1)nextStep.click();else if(canPreview)previewButton.click();else save.click();});
 save.addEventListener('click',async()=>{if(busy||closed||!validateAll())return;setBusy(true);save.disabled=true;showMessage('در حال ذخیرهٔ پیش‌نویس…','busy',nav);
  try{closePreview();await saveCurrent(readFields());if(closed)return;if(!media)resetForm();void sync().catch(()=>{});showMessage('پیش‌نویس ذخیره شد.','success',nav);}
  catch(e){if(!closed)showMessage(e.message||'ذخیره انجام نشد. دوباره تلاش کن.','error',nav,{focus:false});}finally{setBusy(false);save.disabled=false;if(!closed&&status.textContent){status.focus({preventScroll:true});status.scrollIntoView({block:'nearest'});}}
 });
 const titleHeading=node('h2',registrationOnly?('ثبت '+(/^(آگهی|درخواست)/.test(categoryLabels[k])?'':'آگهی ')+categoryLabels[k]):categoryLabels[k]),listHeading=node('h3','آگهی‌های همین دسته');listHeading.className='pelak-ad-editor__list-title';
 if(canSwitch||unifiedTrade){
  const base=intakeChoices.filter(c=>canSwitch?switchOptions.includes(c.category):c.category===k),choices=expandIntakeChoices(base).filter(isFinalIntakeChoice);
  const byId=new Map(choices.map(c=>[c.id,c]));
  const select=node('select');select.setAttribute('aria-label','دستهٔ آگهی');const empty=node('option','انتخاب دسته آگهی');empty.value='';empty.disabled=true;select.append(empty);
  for(const g of groupedIntakeChoices(choices)){const group=node('optgroup');group.label=g.label;for(const c of g.choices){const item=node('option',c.label);item.value=c.id;group.append(item);}select.append(group);}
  master=node('div');master.className='pelak-category-change-field';
  const summary=masterSummary=button('',()=>{if(busy||switching)return;masterPanel.hidden=!masterPanel.hidden;summary.setAttribute('aria-expanded',String(!masterPanel.hidden));if(!masterPanel.hidden)queueMicrotask(()=>{switchControl?.input.focus();switchControl?.input.click();});});summary.className='pelak-ad-editor__category-summary';
  masterPanel=node('div');masterPanel.hidden=true;masterPanel.append(field('دستهٔ آگهی',select));
  master.append(summary,masterPanel);form.prepend(master);
  function currentChoice(){if(unifiedProperty)return choices.find(c=>c.propertyType===details['نوع ملک']?.value)?.id??'';return unifiedTrade?(details['رستهٔ شغلی']?.value?(k==='jobs'?'job:':'trade:')+details['رستهٔ شغلی'].value:''):k;}
  function closeMaster(){masterPanel.hidden=true;summary.setAttribute('aria-expanded','false');}
  refreshMaster=()=>{const id=currentChoice();select.value=byId.has(id)?id:'';switchControl?.sync();summary.textContent=select.value?'دسته: '+byId.get(select.value).label+' · تغییر':'انتخاب دسته آگهی';summary.setAttribute('aria-label',select.value?'تغییر دسته آگهی':'انتخاب دسته آگهی');if(unifiedTrade&&k==='services')titleHeading.textContent=goods?'ثبت آگهی کالا و محصول':'ثبت آگهی خدماتی';if(!select.value){masterPanel.hidden=false;summary.setAttribute('aria-expanded','true');}};
  const descriptions={property:'توضیحات ملک',services:'شرح خدمات',newspaper:'متن آگهی',other:'متن آگهی'},maxDescription={property:700,services:1100,newspaper:1300,other:1300};
  const change=async(id)=>{
   const choice=byId.get(id),next=choice?.category;if(!choice){refreshMaster();return;}
   refreshMaster();
   if(!localLoaded||restoring||busy||switching||closed||!actor||!recovery)return;
   if(!intakeTransferReady){showMessage('ابتدا پیش‌نویس بازشده را تکمیل کن؛ اطلاعات اولیهٔ ثبت جدید هنوز جداگانه محفوظ است.');return;}
   if(next===k){
    const wasPreview=!preview.hidden;
    if(unifiedProperty&&choice.propertyType){const values=Object.fromEntries(Object.entries(details).map(([name,input])=>[name,input.value]));values['نوع ملک']=choice.propertyType;paintFields(values);closePreview();clearMessage();void persist();closeMaster();if(wasPreview)showPreview();return;}
    if(unifiedTrade&&choice.trade&&Object.hasOwn(tradeById,choice.trade)){
     const values=Object.fromEntries(Object.entries(details).map(([name,input])=>[name,input.value]));
     values['رستهٔ شغلی']=choice.trade;paintFields(values);closePreview();clearMessage();void persist();closeMaster();if(wasPreview)showPreview();
    }else closeMaster();
    return;
   }
   if(!canSwitch||!switchOptions.includes(next))return;
   if(edit||reservation||pendingInsert||pendingSubmit||categoryLocked||photos.length||uploadTask||reserveTask){showMessage('این آگهی قبلاً در سرور ذخیره شده است؛ دستهٔ آن را نمی‌توان تغییر داد. اطلاعات فعلی محفوظ است.');return;}
   const source=snapshot(),description=source.details[descriptions[k]]??'';
   if(description.length>maxDescription[next]){showMessage('متن فعلی برای دستهٔ جدید طولانی است؛ نخست متن را کوتاه کن. اطلاعات فعلی محفوظ است.');return;}
   switching=true;setBusy(true);
   try{
    const sourceActor=actor,guard=()=>!closed&&actor===sourceActor&&switching;
    await prepareTask;const auth=await db.auth.getUser();if(!guard()||auth.error||auth.data?.user?.id!==sourceActor||auth.data.user.is_anonymous)throw Error('حساب کاربری تغییر کرد.');
    const snapshotNow=snapshot(),history={...switchHistory,[k]:{details:snapshotNow.details,amount:snapshotNow.amount,intent:snapshotNow.intent}};
    const previous=history[next]??{},details={...(previous.details??{}),[descriptions[next]]:description};if(choice.trade)details['رستهٔ شغلی']=choice.trade;if(choice.propertyType)details['نوع ملک']=choice.propertyType;delete history[next];
    const moved={...snapshotNow,details,switchHistory:history,amount:previous.amount??snapshotNow.amount,intent:['property','services'].includes(next)?(previous.intent??snapshotNow.intent):'offer',step:1,categoryLocked:false};
    await recovery.save(snapshotNow);if(!guard())throw Error('حساب کاربری تغییر کرد.');
    await recovery.move('category:'+next,moved,guard);if(!guard())return;
    onCategoryChanged(next,sourceActor);
   }catch(e){if(!closed)showMessage(e.message||'تغییر دسته انجام نشد. اطلاعات فعلی محفوظ است.');}
   finally{if(!closed){switching=false;setBusy(false);refreshMaster();}}
  };
  select.addEventListener('change',e=>{e.stopPropagation();void change(select.value);});switchControl=mountSearchableSelect(select,{label:'دستهٔ آگهی',hierarchical:true,matches:q=>new Set(searchIntakeChoices(q,base).filter(isFinalIntakeChoice).map(c=>c.id))});refreshMaster();if(select.value)closeMaster();
 }
 nav.before(status);editor.append(titleHeading,form,preview,success);if(!registrationOnly)editor.append(list);root.replaceChildren(editor);form.inert=true;
 const online=()=>{if(!closed)retryPhotos();};window.addEventListener('online',online);
 const listener=db.auth.onAuthStateChange?.((_event,session)=>{if(actor&&session?.user?.id!==actor){closed=true;pointPicker?.dispose();flushQueue();releasePreviewUrls();root.replaceChildren();}});
 (async()=>{try{actor=await api.owner();if(closed)return;pointEnabled=!community&&k!=='stay'&&await publicPointReady(db,table);if(closed)return;
 if(pointEnabled){pointRoot.hidden=false;pointPicker=mountPublicPointPicker(pointRoot,{read:()=>({province:province.value,city:city.value}),onChange:next=>{pointState=next;pointKnown=true;pointDirty=true;closePreview();void persist();}});}
 reservationReady=!!media&&k!=='stay'&&await api.reservationReady().catch(()=>false);if(closed)return;recovery=createLocalDraftRecovery({owner:actor,kind:'category:'+k});const saved=await recovery.load();localLoaded=true;if(closed)return;
  if(meaningfulDraft(saved)){switchHistory=saved.switchHistory??{};categoryLocked=saved.categoryLocked===true;edit=saved.edit;reservation=saved.reservation??null;if(reservation&&!edit&&!reservationReady){showMessage('پیش‌نویس خصوصی قبلی هنوز در دسترس نیست؛ بعد از اتصال دوباره تلاش کن.');reservationReady=true;}photos=saved.photos??[];previouslyShared=saved.previouslyShared===true;pendingInsert=saved.pendingInsert;pendingSubmit=saved.pendingSubmit;
   pointState=publicPointFields(saved.publicPoint);pointKnown=saved.publicPointKnown===true||hasPublicPoint(saved.publicPoint);pointDirty=saved.publicPointDirty===true;title.value=saved.title??'';province.value=saved.province??'';province.dispatchEvent(new Event('change'));city.value=saved.city??'';pointPicker?.set(pointState);intent.value=saved.intent;amount.value=saved.amount??'';paintFields(saved.details);if(masterPanel&&switchControl?.input.value){masterPanel.hidden=true;masterPanel.previousElementSibling?.setAttribute('aria-expanded','false');}
   for(const q of saved.queued??[]){const {file,...job}=q;if(!file)continue;queued.push(file);photoJobs.set(file,{...job,state:job.path&&job.state==='uploaded'?'uploaded':job.jpeg?'ready':'preparing'});if(!job.jpeg)beginPrepare(file);}
   let recoveredSuccess=false;if(edit&&navigator.onLine!==false){const row=await api.get(edit,k,actor).catch(()=>null);if(row){if(row.status==='rejected'){resetForm();showMessage('این آگهی توسط مدیریت حذف شده و قابل ارسال مجدد نیست.','error',nav);recoveredSuccess=true;}else if(['pending','approved','sold'].includes(row.status)){resetForm();showSuccess(row.title??saved.title??'',true);recoveredSuccess=true;}else{if(!pointDirty&&Object.hasOwn(row,'public_latitude')){pointState=row.city===city.value?publicPointFields(row):publicPointFields();pointKnown=true;pointPicker?.set(pointState);}photos=row.photo_paths??[];for(const f of [...queued])if(photos.includes(edit+'/'+photoJobs.get(f).photoId+'.jpg'))unqueue(f);}}}
   if(!recoveredSuccess){showStep(saved.step??0);paintPhotos();}
   if(initialIntake){onIntakeBlocked?.('پیش‌نویس این دسته از قبل وجود دارد؛ اطلاعات جدید محفوظ است.');if(!recoveredSuccess)showMessage('پیش‌نویس قبلی بازیابی شد. عنوان و عکس‌های جدید در مرحله اولیه محفوظ‌اند؛ پس از تکمیل پیش‌نویس قبلی دوباره ثبت آگهی را بزن.','error',nav,{focus:false});}
  }else if(initialIntake&&registrationOnly&&initialIntake.owner===actor){
   const incoming=Array.isArray(initialIntake.files)?initialIntake.files:[];
   if(!mediaFields&&incoming.length){onIntakeBlocked?.('عکس برای این نوع آگهی مجاز نیست؛ اطلاعات اولیه حفظ شد.');showMessage('این نوع آگهی اجازه ثبت عکس ندارد. فرم را ببند، به مرحله اولیه برگرد و بدون عکس ادامه بده.','error',nav,{focus:false});}
   else{
    title.value=String(initialIntake.title??'').trim().slice(0,100);
    if(unifiedProperty&&[...details['نوع ملک'].options].some(o=>o.value&&o.value===initialIntake.propertyType)){paintFields({'نوع ملک':initialIntake.propertyType});masterPanel.hidden=true;masterSummary.setAttribute('aria-expanded','false');}
    const chosenTrade=initialIntake.trade,tradeSelect=details['رستهٔ شغلی'];
    // Only the allowed existing trade selector accepts the chosen canonical key; no arbitrary schema fields.
    if(tradeSelect?.tagName==='SELECT'&&Object.hasOwn(tradeById,chosenTrade)&&[...tradeSelect.options].some(o=>o.value===chosenTrade)){
     if(unifiedTrade){paintFields({...Object.fromEntries(Object.entries(details).map(([name,input])=>[name,input.value])),['رستهٔ شغلی']:chosenTrade});masterPanel.hidden=true;masterPanel.previousElementSibling?.setAttribute('aria-expanded','false');}else{tradeSelect.value=chosenTrade;tradeSelect.dispatchEvent(new Event('change'));}
    }
    restoring=false;form.inert=false;
    queueIntakePhotos(incoming);showStep(mediaFields?1:0);
    // Transfer is acknowledged only after the account-scoped category recovery is durable.
    try{await recovery.save(snapshot());if(!closed){intakeTransferReady=true;onIntakeApplied?.();}}catch(e){showMessage(e.message,'error',nav,{focus:false});onIntakeBlocked?.(e.message);}
   }
  }
 }catch(e){showMessage(e.message,'error',nav,{focus:false});if(initialIntake)onIntakeBlocked?.(e.message);}finally{restoring=false;if(!closed){form.inert=false;void persist();void sync();void pump();void refreshAbandoned();}}})();
 return ()=>{closed=true;++epoch;switchControl?.dispose();pointPicker?.dispose();window.removeEventListener('online',online);listener?.data?.subscription?.unsubscribe?.();flushQueue();releasePreviewUrls();root.replaceChildren();};
}
export function mountCategoryReview(root,db,{mediaEnabled=false}={}){
 const api=createCategoryDraftAPI(db,{mediaEnabled}),media=mediaEnabled?createCategoryMediaAPI(db):null,tabs=node('nav'),list=node('div'),status=node('p');status.setAttribute('role','status');
 let active='motor',epoch=0;
 const buttons=Object.fromEntries(Object.keys(categoryLabels).map(k=>[k,button(categoryLabels[k],()=>{active=k;void sync();})]));
 tabs.setAttribute('aria-label','صف‌های دسته‌های تازه');tabs.append(...Object.values(buttons));
 async function sync(){
  const v=++epoch,k=active;list.replaceChildren();
  try{
   const counts=await api.counts();if(v!==epoch)return;
   for(const [a,b] of Object.entries(buttons)){
    b.textContent=categoryLabels[a]+(counts[a]?' ('+counts[a].toLocaleString('fa-IR')+')':'');
    b.setAttribute('aria-pressed',String(a===k));
   }
   const rows=await api.pending(k);if(v!==epoch)return;
   status.textContent=rows.length===0?'آگهی جدیدی منتظر بررسی نیست.':counts[k]>rows.length?'۵۰ آگهی اول نمایش داده شده‌اند.':'';
   list.replaceChildren(...rows.map(x=>{const row=node('article');const review=node('pre',x.details);const a=button('برگرداندن برای اصلاح',async()=>{a.disabled=true;try{await api.returnForEdit(x.id);await sync();}catch(e){status.textContent=e.message;a.disabled=false;}});row.append(node('strong',x.title),node('p',x.city),review,a);
    if(media){
     const preview=node('div');row.append(preview);
     for(const path of (x.photo_paths??[]).slice(0,8))media.preview(path,x.id).then(url=>{if(v!==epoch)return;const img=node('img');img.src=url;img.alt='عکس پیوست';img.width=120;img.loading='lazy';preview.append(img);}).catch(()=>{});
     if(['services','car_wanted','motor','parts','property','newspaper','other','jobs','lost_items','lost_documents','roommates'].includes(x.category)){const publish=button('تأیید و انتشار',async()=>{publish.disabled=true;try{await media.approve(x.id);await sync();}catch(error){status.textContent=error.message;publish.disabled=false;}});row.append(publish);}
    }
    return row;}));
  }catch(e){if(v===epoch){for(const [a,b] of Object.entries(buttons))b.textContent=categoryLabels[a];status.textContent=e.message;}}
 }
 root.replaceChildren(node('h2','صف بررسی دسته‌های تازه'),tabs,status,list);
 const listener=db.auth.onAuthStateChange?.(()=>{++epoch;list.replaceChildren();for(const [k,b] of Object.entries(buttons))b.textContent=categoryLabels[k];setTimeout(()=>{if(root.contains(tabs))void sync();},0);});
 void sync();return ()=>{++epoch;listener?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
}
