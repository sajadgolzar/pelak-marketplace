(()=>{'use strict';
const q=id=>document.getElementById(id);
const panel=q('pelakVipAI'), gate=q('pelakVipAIGate'), flow=q('pelakVipAIFlow'), voiceButton=q('pelakVipRecord'), feedback=q('pelakVipFeedback'), result=q('pelakVipResult');
const state={images:[],audio:null,stream:null,rec:null,chunks:[],running:false,busy:false,vip:false,context:null,stopped:false,lastPreview:null};
function say(t,bad=false,ok=false){feedback.textContent=t;feedback.className='pvai-feedback'+(bad?' is-error':ok?' is-ok':'');}
function escapeHTML(s){return String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));}
async function session(){if(typeof db==='undefined'||!db)throw Error('ارتباط با Supabase برقرار نیست.');const r=await db.auth.getUser();if(r.error||!r.data?.user)throw Error('ابتدا وارد حساب پلاک شو.');return r.data.user;}
async function verify(){
 state.vip=false;state.context=null;flow.hidden=true;gate.hidden=false;gate.textContent='در حال بررسی اشتراک…';
 try{const me=await session();const {data,error}=await db.rpc('pelak_pro_my_context');if(error)throw error;
 state.context=data;state.vip=!!(data?.paid===true&&data?.subscription?.plan==='vip'&&data?.role==='owner'&&data?.dealer_id===me.id);
 if(state.vip){gate.hidden=true;flow.hidden=false;return true;}
 gate.textContent=data?.dealer_id?'🔒 این دستیار فقط برای مالک نمایشگاه با اشتراک VIP فعال است. برای ارتقا، وارد بخش اشتراک‌های نمایشگاه شو.':'🔒 ابتدا با حساب نمایشگاه‌دار تأییدشده وارد شو و اشتراک VIP بگیر.';return false;
 }catch(e){gate.textContent='برای دسترسی به دستیار VIP، با حساب نمایشگاه‌دار وارد شو. '+(e?.message||'');return false;}
}
async function openVIP(){
 q('pelakDrawer')?.classList.remove('open');
 if(!await verify()){window.pelakNavigate?.('dealer');return;}
 window.pelakNavigate?.('sell');
 panel.hidden=false;
 panel.scrollIntoView({behavior:'smooth',block:'center'});
}
const entry=document.createElement('button');entry.type='button';entry.className='btn gold';entry.textContent='✨ دستیار هوشمند VIP: عکس + صوت';entry.style.cssText='margin:10px 0 15px;display:block';entry.addEventListener('click',openVIP);
// VIP assistant is deliberately not inserted into the manual listing form.
window.pelakOpenVipAssistant=openVIP;

function stopResources(){if(state.rec?.state==='recording')try{state.rec.stop();}catch(e){}if(state.stream){state.stream.getTracks().forEach(t=>t.stop());state.stream=null;}state.running=false;voiceButton.classList.remove('is-recording');voiceButton.textContent='🎙️ شروع توضیح صوتی';}
window.addEventListener('pagehide',stopResources);
async function toJpeg(file,max=1440){
 let url=URL.createObjectURL(file);let img=new Image();
 try{await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.8));if(!blob)throw Error('تبدیل عکس ناموفق بود.');return new File([blob], 'pelak-vip-'+crypto.randomUUID()+'.jpg',{type:'image/jpeg'});
 }finally{URL.revokeObjectURL(url);}
}
q('pelakVipPhotos').addEventListener('change',async e=>{
 const originals=[...e.target.files].slice(0,6);
 state.images=[];state.audio=null;result.hidden=true;
 if(!originals.length)return;
 try{
  say('در حال آماده‌سازی '+originals.length+' عکس…');
  for(const f of originals){if(f.size>12*1024*1024)throw Error('هر عکس باید کمتر از ۱۲ مگابایت باشد.');state.images.push(await toJpeg(f));}
  const wrap=q('pelakVipThumbs');wrap.replaceChildren();
  for(const f of state.images){const img=document.createElement('img');img.alt='عکس انتخابی خودرو';img.src=URL.createObjectURL(f);img.onload=()=>URL.revokeObjectURL(img.src);wrap.append(img);}
  say(state.images.length+' عکس آماده شد. حالا روی میکروفن بزن و مشخصات را بگو. در پایان بگو «ثبت پیش‌نویس».',false,true);
 }catch(ex){state.images=[];say('آماده‌سازی عکس ناموفق بود: '+ex.message,true);}
});
function chooseMime(){if(typeof MediaRecorder==='undefined')return '';return ['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(m=>MediaRecorder.isTypeSupported(m))||'';}
voiceButton.addEventListener('click',async()=>{
 if(state.busy)return;
 if(state.running){if(state.rec?.state==='recording')state.rec.stop();return;}
 if(!state.vip&&!await verify()){say('اشتراک VIP معتبر لازم است.',true);return;}
 if(!q('pelakVipConsent').checked){say('برای پردازش عکس و صدا ابتدا موافقت ارسال به سرویس AI را علامت بزن.',true);return;}
 if(!state.images.length){say('اول حداقل یک عکس از خودرو انتخاب کن.',true);return;}
 if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){say('ضبط صدا در این مرورگر فعال نیست. Safari را به‌روز کن و اجازه میکروفن بده. این قابلیت به سرویس امن تشخیص گفتار نیاز دارد.',true);return;}
 try{
  state.stream=await navigator.mediaDevices.getUserMedia({audio:true});
  const mime=chooseMime();state.chunks=[];state.rec=mime?new MediaRecorder(state.stream,{mimeType:mime}):new MediaRecorder(state.stream);state.running=true;
  const rec=state.rec;
  rec.ondataavailable=e=>{if(e.data.size)state.chunks.push(e.data);};
  rec.onerror=e=>{say('مشکل ضبط صدا: '+(e.error?.message||'نامشخص'),true);stopResources();};
  rec.onstop=async()=>{const blob=new Blob(state.chunks,{type:rec.mimeType||'audio/mp4'});state.running=false;if(state.stream){state.stream.getTracks().forEach(t=>t.stop());state.stream=null;}voiceButton.classList.remove('is-recording');voiceButton.textContent='🎙️ ضبط دوباره توضیح';if(blob.size<1600){say('صدا خیلی کوتاه بود؛ دوباره ضبط کن.',true);return;}await analyze(blob);};
  rec.start(1000);voiceButton.classList.add('is-recording');voiceButton.textContent='⏹ پایان توضیح صوتی';say('در حال ضبط… برند، مدل، تیپ، سال، کارکرد، قیمت و شهر را بگو. در پایان «ثبت پیش‌نویس» بگو و ضبط را متوقف کن.');
  setTimeout(()=>{if(state.rec===rec&&rec.state==='recording')rec.stop();},65000);
 }catch(ex){stopResources();say('اجازه میکروفن داده نشد یا ضبط ممکن نیست: '+ex.message,true);}
});
async function analyze(audio){
 if(state.busy)return;state.busy=true;voiceButton.disabled=true;result.hidden=true;
 try{
  if(!await verify())throw Error('اشتراک VIP معتبر یافت نشد.');
  if(!q('pelakVipConsent').checked)throw Error('رضایت تحلیل عکس و صوت لازم است.');
  const body=new FormData();body.append('consent','yes');for(const img of state.images)body.append('photos',img,img.name);
  const ext=(audio.type.includes('mp4')?'m4a':'webm');body.append('audio',new File([audio],'voice.'+ext,{type:audio.type||'audio/mp4'}));
  say('در حال تبدیل صدا به متن و استخراج مشخصات از عکس‌ها… لطفاً صفحه را نبند.');
  const {data,error}=await db.functions.invoke('pelak-vip-ai',{body});if(error)throw error;
  if(data?.error)throw Error(data.error);if(!data?.fields)throw Error('پاسخ معتبر از سرویس AI دریافت نشد.');
  state.lastPreview=data;
  const f=data.fields;
  const display=['title','make','model','trim','year','mileage','price','currency','country','city','vehicle_status'].map(k=>f[k]!=null&&f[k]!==''?k+': '+f[k]:null).filter(Boolean).join(' | ');
  result.hidden=false;result.textContent='متن صدای شما: '+(data.transcript||'')+'\n\nمشخصات پیشنهادی: '+display;
  if(data.missing?.length){say('برای حفظ دقت، این مشخصات هنوز قطعی نیست: '+data.missing.join('، ')+' . لطفاً دوباره عکس یا صوت کامل بفرست. آگهی ذخیره نشد.',true);return;}
  if(!data.voice_save){say('مشخصات استخراج شد. برای ذخیره خودکار، توضیحات را دوباره بگو و در پایان دقیقاً بگو «ثبت پیش‌نویس».',false,true);return;}
  await saveDraft(f);
 }catch(ex){say('تحلیل/ثبت انجام نشد: '+ex.message+' . ممکن است تابع pelak-vip-ai هنوز در Supabase نصب نشده باشد.',true);}
 finally{state.busy=false;voiceButton.disabled=false;}
}
async function saveDraft(f){
 const allowed=['IRR','USD','AED','OMR','GEL','EUR'];
 const rawMake=String(f.make||'').trim(),model=String(f.model||'').trim();
 const aliases={'toyota':'تویوتا','kia':'کیا','mazda':'مزدا','hyundai':'هیوندای','honda':'هوندا','nissan':'نیسان','bmw':'بی‌ام‌و','mercedes':'مرسدس بنز','mercedes-benz':'مرسدس بنز','benz':'مرسدس بنز','peugeot':'پژو','renault':'رنو','lexus':'لکسوس','audi':'آئودی','volkswagen':'فولکس‌واگن','ford':'فورد','chevrolet':'شورولت','porsche':'پورشه','tesla':'تسلا','byd':'بی‌وای‌دی','iran khodro':'ایران خودرو','saipa':'سایپا','chery':'چری','jeep':'جیپ'};
 const make=aliases[rawMake.toLowerCase()]||rawMake;
 const year=Number(f.year),currency=allowed.includes(f.currency)?f.currency:'IRR';
 const price=Number(f.price),neg=!!f.price_negotiable;
 if(!f.title||!make||!model||!Number.isInteger(year)||!window.pelakValidListingYear(year)||(!neg&&(!Number.isFinite(price)||price<=0)))throw Error('مشخصات اجباری ناقص است؛ با صوت دوباره تکمیل کن.');
 if(typeof window.pelakSavingListing!=='undefined'&&window.pelakSavingListing)throw Error('ثبت قبلی هنوز در حال انجام است.');
 if(typeof clearForm!=='function'||typeof window.pelakSellerLoadListing!=='function')throw Error('فرم ثبت آگهی آماده نیست.');
 clearForm();
 q('currency').value=currency;q('country').value=['ایران','امارات','گرجستان','عمان'].includes(f.country)?f.country:'ایران';
 q('priceEntryUnit').value=currency==='IRR'?'toman':'rial';
 window.pelakSellerLoadListing({make,model,trim:f.trim||'',price_negotiable:neg,price:price});
 for(const [id,val] of Object.entries({title:f.title,year:String(year),mileage:f.mileage??'',city:f.city??'',description:f.description??''}))q(id).value=String(val);
 if(f.vehicle_status&&['abroad','in_transit','customs','ready'].includes(f.vehicle_status))q('vehicleStatus').value=f.vehicle_status;
 q('priceNegotiable').checked=neg;q('price').value=neg?'':String(price);
 q('priceNegotiable').dispatchEvent(new Event('change',{bubbles:true}));
 try{const dt=new DataTransfer();for(const im of state.images)dt.items.add(im);q('photos').files=dt.files;}
 catch(_e){ // Old Safari fallback: feed the already compressed images to the existing guided uploader.
   if(typeof smartShots==='undefined')throw Error('Safari امکان افزودن عکس‌ها را ندارد؛ مرورگر را به‌روزرسانی کن.');
   smartShots=await Promise.all(state.images.map(file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);}))); 
 }
 if(!q('listingForm').checkValidity()||!window.pelakSellerValidate())throw Error('برند/مدل/قیمت یا فیلدی معتبر نیست؛ با صوت دوباره مشخصات را اعلام کن.');
 say('مشخصات با دستور صوتی تأیید شد. در حال ذخیره پیش‌نویس؛ عکس‌ها را از نظر پلاک بازبینی و در صورت نیاز دستی بپوشان…');
 q('listingForm').requestSubmit();
 // Existing save handler is single-flight. UI progress is driven by that handler.
 const wait=()=>new Promise(r=>setTimeout(r,400));
 for(let i=0;i<180;i++){await wait();if(!window.pelakSavingListing){const status=q('sellerMessage');if(status?.classList.contains('success')){say('پیش‌نویس با عکس‌ها ذخیره شد. پس از بررسی تصاویر و تأیید مدیر قابل انتشار خواهد بود.',false,true);state.images=[];return;}throw Error(status?.textContent||'ذخیره آگهی نیاز به بررسی دارد.');}}
 throw Error('ذخیره زمان‌بر شده؛ قبل از تلاش دوباره بخش آگهی‌های من را بررسی کن.');
}
// Check access after auth/login changes; keep the feature closed by default.
window.addEventListener('pelakProOpen',()=>{if(!panel.hidden)verify();});
panel.hidden=true; // Assistant stays closed until the user explicitly chooses VIP in the menu.
})();
