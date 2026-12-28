import {createStorefrontProfile,storefrontIcon,shareStorefront} from './staging/category-listings/pelak-storefront-profile.mjs';
const labels={
 fa:['نمایشگاه خودرو','آگهی فعال','مشاهده نمایشگاه','✓ تأییدشده توسط پلاک','اشتراک','تماس','موقعیت','محدودهٔ اعلام‌شده (نه موقعیت دقیق): ','بیشتر','کمتر','تصویر نمایشگاه','آدرس: ','عکس پروفایل','لینک کپی شد'],
 en:['Car showroom','active listings','View showroom','✓ Verified by PELAK','Share','Call','Location','Declared area (not an exact location): ','More','Less','Showroom image','Address: ','Profile photo','Link copied'],
 ar:['معرض سيارات','إعلانات نشطة','عرض المعرض','✓ موثق من بلاك','مشاركة','اتصال','الموقع','المنطقة المعلنة (ليس موقعاً دقيقاً): ','المزيد','أقل','صورة المعرض','العنوان: ','صورة الملف','تم نسخ الرابط'],
 ka:['ავტოსალონი','აქტიური განცხადება','ავტოსალონის ნახვა','✓ დადასტურებულია PELAK-ის მიერ','გაზიარება','დარეკვა','მდებარეობა','მითითებული ტერიტორია (არა ზუსტი მდებარეობა): ','მეტი','ნაკლები','ავტოსალონის ფოტო','მისამართი: ','პროფილის ფოტო','ბმული დაკოპირდა']
};
const locale=doc=>labels[doc.documentElement.lang]||labels.en;
const el=(doc,tag,cls,txt)=>{const a=doc.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;};
const validSlug=v=>typeof v==='string'&&/^[a-z0-9-]{4,100}$/i.test(v);
const https=v=>typeof v==='string'&&/^https:\/\//i.test(v);
const phoneValid=v=>/^\+?\d{3,15}$/.test(v);
const published={fa:'آگهی منتشرشده',en:'published listings',ar:'إعلانات منشورة',ka:'გამოქვეყნებული განცხადება'};
function countLabel(doc,n,active=true){return Number.isSafeInteger(n)&&n>=0?n.toLocaleString(doc.documentElement.lang==='fa'?'fa-IR':doc.documentElement.lang||'en')+' '+(active?locale(doc)[1]:(published[doc.documentElement.lang]||published.en)):'';}
function url(slug){return 'https://pelakauto.ir/?showroom='+encodeURIComponent(slug)+'&src=share';}
function relabel(node,label){const svg=node.querySelector('svg');node.replaceChildren(...(svg?[svg]:[]),node.ownerDocument.createTextNode(label));}
async function share(row,feedback){await shareStorefront(row,url(row.slug),feedback);if(feedback.textContent==='لینک کپی شد')feedback.textContent=locale(feedback.ownerDocument)[13];}
function style(doc){
 if(doc.getElementById('pelak-showroom-profile-style'))return;const s=el(doc,'style');s.id='pelak-showroom-profile-style';s.textContent=`
.pelak-vehicle-store-card{display:grid!important;grid-template-columns:40% minmax(0,1fr);align-content:start;min-width:0;padding:0!important;margin:0!important;border:1px solid #e1e7ee!important;background:#fff!important;border-radius:16px!important;overflow:hidden;color:#10233f;box-sizing:border-box}
.pelak-vehicle-store-card[hidden]{display:none!important}.pelak-vehicle-store-media{display:grid;place-items:center;min-height:110px;position:relative;background:#eaf0f6;overflow:hidden}.pelak-vehicle-store-media img{position:absolute;inset:7px;width:calc(100% - 14px);height:calc(100% - 14px);object-fit:contain;background:#fff;border-radius:11px}.pelak-vehicle-store-media .showroom-avatar{width:100%;height:100%;border:0;border-radius:0;background:#eaf0f6;font-size:30px}
.pelak-vehicle-store-copy{padding:10px 10px 6px;min-width:0}.pelak-vehicle-store-copy h3{margin:0 0 2px;font-size:16px;line-height:1.55;overflow-wrap:anywhere;text-align:start}.pelak-vehicle-store-copy p{margin:3px 0;font-size:12px;line-height:1.5}.pelak-vehicle-store-trade{font-weight:650;color:#36516d}.pelak-vehicle-store-location{color:#51657e;display:flex;align-items:center;gap:4px;overflow-wrap:anywhere}.pelak-vehicle-store-count{color:#10496b;font-weight:750}.pelak-vehicle-store-count:empty{display:none}.pelak-store-verified{display:inline-block;background:#e7f5ef;color:#176044;border-radius:12px;padding:1px 5px;font-weight:650;font-size:11px;line-height:1.6}
.pelak-vehicle-store-actions{grid-column:1/-1;display:flex;gap:6px;align-items:center;padding:5px 7px;border-top:1px solid #e1e7ee;flex-wrap:wrap}.pelak-vehicle-store-actions>:is(a,button){min-height:44px;min-width:44px;border:0;border-radius:9px;font:inherit;font-weight:750;font-size:13px;text-decoration:none;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:4px 8px;box-sizing:border-box}.pelak-vehicle-store-actions>.pelak-vehicle-store-open{flex:1;background:#e2f5e9;color:#11673f}.pelak-vehicle-store-actions>.pelak-store-share{flex:0 0 44px;background:transparent;color:#10233f}.pelak-vehicle-store-actions .pelak-vehicle-store-feedback{flex-basis:100%;font-size:11px;color:#51657e;overflow-wrap:anywhere}.pelak-vehicle-store-feedback:empty{display:none}.pelak-vehicle-store-card svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;flex:none}.pelak-vehicle-store-location svg{width:15px;height:15px}.pelak-vehicle-store-media>svg{width:40px;height:40px}
.pelak-showroom-cover{margin:5px 0;padding:0;border:0}.pelak-showroom-cover summary{font-size:12px;cursor:pointer;color:#11673f;min-height:36px}.pelak-showroom-cover img{display:block;width:100%;max-height:220px;object-fit:contain;border-radius:10px;background:#edf2f7}.pelak-showroom-profile .pelak-store-profile-copy h3{text-align:start}
`;doc.head.append(s);
}
export function createVehicleStoreCard(row,{doc=document,avatarNode,avatarURL,onOpen}={}){
 if(!validSlug(row.slug))return null;
 style(doc);const t=locale(doc),card=el(doc,'article','card pelak-vehicle-store-card'),media=el(doc,'div','pelak-vehicle-store-media'),body=el(doc,'div','pelak-vehicle-store-copy'),title=el(doc,'h3','',row.name),place=el(doc,'p','pelak-vehicle-store-location'),count=el(doc,'p','pelak-vehicle-store-count',countLabel(doc,row.cars==null?null:Number(row.cars),false)),actions=el(doc,'div','pelak-vehicle-store-actions'),feedback=el(doc,'div','pelak-vehicle-store-feedback'),open=el(doc,onOpen?'button':'a','showroom-card-link pelak-vehicle-store-open',t[2]),shareBtn=el(doc,'button','pelak-store-share');
 title.dir='auto';if(avatarNode)media.append(avatarNode);else{media.append(storefrontIcon(doc,'store'));if(https(avatarURL)){const img=el(doc,'img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.hidden=true;img.onload=()=>{img.hidden=false;};img.onerror=()=>img.remove();img.src=avatarURL;media.append(img);}}
 body.append(title,el(doc,'p','pelak-vehicle-store-trade',t[0]));if(row.city){place.append(storefrontIcon(doc,'pin'),doc.createTextNode(row.city));body.append(place);}body.append(count);if(row.verified===true)body.append(el(doc,'span','pelak-store-verified',t[3]));if(onOpen){open.type='button';open.onclick=onOpen;}else open.href='/?showroom='+encodeURIComponent(row.slug);
 shareBtn.type='button';shareBtn.setAttribute('aria-label',t[4]);shareBtn.title=t[4];shareBtn.append(storefrontIcon(doc,'share'));feedback.setAttribute('role','status');shareBtn.onclick=()=>void share(row,feedback);actions.append(open,shareBtn,feedback);card.append(media,body,actions);card.dataset.showroomSlug=row.slug;return card;
}
export function mountVehicleStoreProfile(row,{doc=document,avatarURL,coverURL,db}={}){
 if(!validSlug(row.slug))return null;style(doc);const t=locale(doc),description=[row.bio,row.address?t[11]+row.address:''].filter(Boolean).join('\n');
 const phone=String(row.phone||'').replace(/[^0-9+]/g,'');const map=https(row.map)?row.map:null;
 const loc=(feedback)=>{if(map){window.open(map,'_blank','noopener,noreferrer');}else feedback.textContent=t[7]+row.city;};
 const helper=createStorefrontProfile({...row,category:'auto',description,contact_phone:phone},{doc,tradeLabel:t[0],count:row.cars==null?undefined:Number(row.cars),avatarURL:https(avatarURL)?()=>avatarURL:null,contactPhone:phone,db,kind:'showroom',key:row.slug,onShare:feedback=>share(row,feedback),onLocation:(map||row.city)?loc:null});
 helper.node.classList.add('pelak-showroom-profile');helper.node.style.direction=doc.documentElement.dir||'rtl';
 const copy=helper.node.querySelector('.pelak-store-profile-copy'),count=helper.node.querySelector('.pelak-store-count'),actions=helper.node.querySelector('.pelak-store-profile-actions'),feedback=helper.node.querySelector('.pelak-store-profile-feedback');
 if(row.verified===true)copy.append(el(doc,'span','pelak-store-verified',t[3]));
 const originalCall=actions.querySelector('.pelak-store-call');if(originalCall)relabel(originalCall,t[5]);else if(phoneValid(phone)){const a=el(doc,'a','pelak-store-call');a.href='tel:'+phone;a.append(storefrontIcon(doc,'call'),doc.createTextNode(t[5]));actions.prepend(a);}
 const sms=actions.querySelector('.pelak-store-sms');if(sms)relabel(sms,({fa:'پیامک',en:'SMS',ar:'رسالة',ka:'SMS'})[doc.documentElement.lang]||'SMS');const buttons=[...actions.querySelectorAll('button')];if(buttons[0])relabel(buttons[0],t[4]);if(buttons[1])relabel(buttons[1],t[6]);else if(map){const a=el(doc,'a');a.href=map;a.target='_blank';a.rel='noopener noreferrer';a.append(storefrontIcon(doc,'pin'),doc.createTextNode(t[6]));actions.append(a);}
 const more=helper.node.querySelector('.pelak-store-description-more');if(more){more.textContent=t[8];more.addEventListener('click',()=>more.textContent=more.getAttribute('aria-expanded')==='true'?t[9]:t[8]);}
 if(https(coverURL)){const details=el(doc,'details','pelak-showroom-cover'),summary=el(doc,'summary','',t[10]),img=el(doc,'img');img.alt=t[10];img.loading='lazy';img.decoding='async';img.onerror=()=>details.remove();details.append(summary,img);details.addEventListener('toggle',()=>{if(details.open&&!img.hasAttribute('src'))img.src=coverURL;});helper.node.append(details);}
 const update=n=>{count.textContent=countLabel(doc,n);};count.textContent=countLabel(doc,row.cars==null?undefined:Number(row.cars),false);
 return {...helper,count:update};
}

// Directory batches use the bounded public RPC, never private showroom owner IDs.
export async function refreshVehicleStoreCounts(cards,rpc){
 const entries=[...cards].filter(card=>validSlug(card.dataset.showroomSlug));for(let i=0;i<entries.length;i+=25){const batch=entries.slice(i,i+25);try{const {data,error}=await rpc('pelak_storefront_social_api_v1',{p_action:'showroom_counts',p_data:{slugs:batch.map(c=>c.dataset.showroomSlug)}});if(error||!data)break;for(const c of batch){const n=data[c.dataset.showroomSlug],label=c.querySelector('.pelak-vehicle-store-count');if(c.isConnected&&label&&Number.isSafeInteger(n)&&n>=0)label.textContent=countLabel(c.ownerDocument,n);}}catch{break;}}
}
