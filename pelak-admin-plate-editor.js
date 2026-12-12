(function(){'use strict';
let busy=false;
window.pelakAdminEditPlate=async function({listingId,photoPath},afterSave){
 if(busy)throw Error('یک ویرایش دیگر باز است.');
 if(!user?.id||!db)throw Error('برای ویرایش عکس، با حساب مدیر وارد شو.');
 busy=true;
 let overlay=null,url=null;
 try{
  const {data,error}=await db.storage.from('car-images').download(photoPath);
  if(error||!data)throw Error('دریافت عکس اصلی ناموفق: '+(error?.message||'داده‌ای دریافت نشد'));
  url=URL.createObjectURL(data);
  overlay=document.createElement('div');overlay.className='pelak-admin-editor-backdrop';
  overlay.innerHTML=`<section class="pelak-admin-editor" role="dialog" aria-modal="true" aria-label="اصلاح پوشش پلاک خودرو" dir="rtl">
   <div class="pelak-admin-editor-title"><strong>اصلاح پلاک پیش از انتشار</strong><button type="button" data-do="cancel" aria-label="بستن">×</button></div>
   <p>🤖 تشخیص پلاک فقط اکنون، پس از ثبت پیش‌نویس و ورود مدیر به ابزار بررسی، اجرا می‌شود. پیشنهادها ممکن است اشتباه باشند؛ کادرها را با انگشت اصلاح کن تا <b>PELAK MARKET</b> روی تمام پلاک‌های خوانا قرار گیرد. برای حذف کادر اشتباه یک‌بار لمسش کن و دکمه حذف کادر انتخاب‌شده را بزن. برای جابه‌جایی روی کادر بکش، برای کوچک و بزرگ کردن گوشه‌های طلایی را بگیر.</p>
   <div class="pelak-admin-editor-image"><canvas aria-label="برای پوشاندن پلاک، انگشت خود را روی عکس بکش"></canvas></div>
   <div class="pelak-admin-editor-footer"><button type="button" data-do="detect">🤖 تشخیص مجدد</button><button type="button" data-do="undo" aria-label="حذف کادر انتخاب‌شده">✕ حذف کادر انتخاب‌شده</button><span data-counter>۰ کادر</span><button type="button" data-do="cancel">انصراف</button></div>
   <label class="pelak-admin-review-confirm"><input type="checkbox" data-do="reviewed"/> تصویر نهایی را بررسی کردم و هیچ پلاک خوانایی باقی نمانده است.</label>
   <div class="pelak-admin-editor-footer"><button class="btn primary" type="button" data-do="save" disabled>ذخیره عکس اصلاح‌شده</button></div><p class="pelak-editor-error" role="status" aria-live="polite"></p>
  </section>`;
  document.body.append(overlay);
  const canvas=overlay.querySelector('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('ابزار ویرایش در این مرورگر در دسترس نیست.');
  const note=overlay.querySelector('.pelak-editor-error');
  const counter=overlay.querySelector('[data-counter]');
  const undo=overlay.querySelector('[data-do="undo"]');
  const detect=overlay.querySelector('[data-do="detect"]');
  const reviewed=overlay.querySelector('[data-do="reviewed"]');
  const save=overlay.querySelector('[data-do="save"]');
  const image=new Image();
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('عکس در ابزار ویرایش باز نشد.'));image.src=url;});
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  if(!canvas.width||!canvas.height)throw Error('ابعاد تصویر نامعتبر است.');
  const boxes=[];let current=null,start=null,pointer=null,ocrBusy=false,editorClosed=false;
  let selected=-1,gesture='draw',gestureStart=null,originalBox=null,manualVersion=0;
  reviewed.addEventListener('change',()=>{save.disabled=ocrBusy||!boxes.length||!reviewed.checked;});
  const rect=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)});
  const coords=e=>{const b=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-b.left)*canvas.width/b.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-b.top)*canvas.height/b.height))};};
  function drawBox(r,outCtx=ctx){
   const pad=Math.max(3,Math.round(Math.min(canvas.width,canvas.height)*.004));
   const x=Math.max(0,Math.floor(r.x-pad)),y=Math.max(0,Math.floor(r.y-pad));
   const w=Math.min(canvas.width-x,Math.ceil(r.w+pad*2)),h=Math.min(canvas.height-y,Math.ceil(r.h+pad*2));
   // Full opacity: original plate pixels do not remain in the exported JPEG.
   outCtx.fillStyle='#10233f';outCtx.fillRect(x,y,w,h);
   outCtx.strokeStyle='#d8ad62';outCtx.lineWidth=Math.max(2,canvas.width*.0014);outCtx.strokeRect(x+1,y+1,Math.max(0,w-2),Math.max(0,h-2));
   outCtx.fillStyle='#fff';outCtx.textAlign='center';outCtx.textBaseline='middle';
   const label='PELAK MARKET';outCtx.font='bold '+Math.round(Math.max(9,Math.min(h*.39,w*.095,45)))+'px Arial, sans-serif';
   if(w>55&&h>18)outCtx.fillText(label,x+w/2,y+h/2,Math.max(4,w-8));
  }
  function redraw(){
   ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   boxes.forEach(r=>drawBox(r));
   const scale=canvas.width/Math.max(1,canvas.getBoundingClientRect().width);
   const hs=Math.max(canvas.width*.007,Math.min(24*scale,Math.min(canvas.width,canvas.height)*.033));
   if(selected>=0&&boxes[selected]){
    const r=boxes[selected];ctx.save();ctx.strokeStyle='#f7b93e';ctx.lineWidth=Math.max(2,scale*2);ctx.setLineDash([10*scale,5*scale]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);
    for(const [hx,hy] of [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]]){
     ctx.fillStyle='#f7b93e';ctx.fillRect(hx-hs/2,hy-hs/2,hs,hs);ctx.strokeStyle='#122944';ctx.strokeRect(hx-hs/2,hy-hs/2,hs,hs);
    }ctx.restore();
   }
   if(pointer!==null&&gesture==='draw'&&start&&current){const r=rect(start,current);ctx.strokeStyle='#f28b24';ctx.lineWidth=Math.max(3,canvas.width*.002);ctx.setLineDash([10,8]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);}
   counter.textContent=boxes.length.toLocaleString('fa-IR')+' کادر'+(selected>=0?' • انتخاب: '+(selected+1).toLocaleString('fa-IR'):' • کادر مورد نظر را لمس کن');undo.disabled=selected<0||ocrBusy;save.disabled=ocrBusy||boxes.length===0||!reviewed.checked;
  }
  const clamp=(v,lo,hi)=>Math.min(Math.max(v,lo),hi);
  const hitTest=p=>{
   const b=canvas.getBoundingClientRect(),hit=Math.max(15*canvas.width/Math.max(1,b.width),canvas.width*.009);
   for(let i=boxes.length-1;i>=0;i--){const r=boxes[i];
    for(const [name,x,y] of [['nw',r.x,r.y],['ne',r.x+r.w,r.y],['sw',r.x,r.y+r.h],['se',r.x+r.w,r.y+r.h]]){
     if(Math.abs(p.x-x)<=hit&&Math.abs(p.y-y)<=hit)return {index:i,mode:name};
    }
    if(p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h)return {index:i,mode:'move'};
   }return null;
  };
  canvas.addEventListener('pointerdown',e=>{
   if(pointer!==null||(e.pointerType==='mouse'&&e.button!==0))return;
   e.preventDefault();pointer=e.pointerId;const pt=coords(e),hit=hitTest(pt);
   if(hit){selected=hit.index;gesture=hit.mode;gestureStart=pt;originalBox={...boxes[selected]};start=current=null;note.textContent='کادر شماره '+(selected+1).toLocaleString('fa-IR')+' انتخاب شد. برای حذف روی دکمه «حذف کادر انتخاب‌شده» بزن.';}
   else{selected=-1;gesture='draw';start=current=pt;gestureStart=pt;originalBox=null;}
   manualVersion++;canvas.setPointerCapture?.(e.pointerId);redraw();
  });
  canvas.addEventListener('pointermove',e=>{
   if(e.pointerId!==pointer)return;e.preventDefault();const pt=coords(e);
   if(gesture==='draw'){current=pt;redraw();return;}
   if(selected<0||!originalBox)return;
   const dx=pt.x-gestureStart.x,dy=pt.y-gestureStart.y,r=originalBox;
   if(gesture==='move'){
    boxes[selected]={x:clamp(r.x+dx,0,canvas.width-r.w),y:clamp(r.y+dy,0,canvas.height-r.h),w:r.w,h:r.h};
   }else{
    const minW=Math.max(8,canvas.width*.009),minH=Math.max(8,canvas.height*.009);
    let left=r.x,right=r.x+r.w,top=r.y,bottom=r.y+r.h;
    if(gesture.includes('w'))left=clamp(r.x+dx,0,right-minW);
    if(gesture.includes('e'))right=clamp(r.x+r.w+dx,left+minW,canvas.width);
    if(gesture.includes('n'))top=clamp(r.y+dy,0,bottom-minH);
    if(gesture.includes('s'))bottom=clamp(r.y+r.h+dy,top+minH,canvas.height);
    boxes[selected]={x:left,y:top,w:right-left,h:bottom-top};
   }
   reviewed.checked=false;redraw();
  });
  function end(e){if(e.pointerId!==pointer)return;e.preventDefault();
   if(gesture==='draw'){
    current=coords(e);const r=rect(start,current);
    if(r.w>=Math.max(6,canvas.width*.008)&&r.h>=Math.max(6,canvas.height*.008)){
     boxes.push(r);selected=boxes.length-1;reviewed.checked=false;
     note.textContent='کادر انتخاب شد. با کشیدن وسط آن جابه‌جا و با گرفتن چهار گوشه، اندازه را تنظیم کن.';
    }else note.textContent='برای ایجاد کادر، انگشتت را روی محدوده پلاک بکش.';
   }else{reviewed.checked=false;note.textContent='اندازه و محل کادر تغییر کرد؛ تصویر را دوباره بررسی و تأیید کن.';}
   pointer=null;start=current=null;gestureStart=null;originalBox=null;redraw();
  }
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
  undo.onclick=()=>{if(selected<0||selected>=boxes.length)return;boxes.splice(selected,1);selected=-1;manualVersion++;reviewed.checked=false;note.textContent='کادر انتخاب‌شده حذف شد. تصویر را دوباره بررسی کن و کادر درست را نگه دار.';redraw();};redraw();
  // OCR is triggered only AFTER a manager opens this specific private draft photo.
  // It proposes opaque masks but NEVER uploads or publishes without explicit review.
  async function suggestAdminPlateBoxes(){
   if(ocrBusy||editorClosed)return;
   ocrBusy=true;const scanManualVersion=manualVersion;detect.disabled=true;detect.textContent='⏳ در حال تشخیص…';
   note.textContent='در حال تحلیل عکس برای پیشنهاد کادر پلاک؛ در صورت خطا می‌توانی دستی کادر بکشی.';
   redraw();let worker=null;
   try{
    if(typeof loadOCR!=='function'||typeof pelakOCRBounded!=='function')throw Error('ابزار تشخیص در دسترس نیست');
    const OCR=await pelakOCRBounded(loadOCR(),12000);
    if(editorClosed)return;
    worker=await pelakOCRBounded(OCR.createWorker('eng'),16000);
    const sample=document.createElement('canvas');
    const ratio=Math.min(1,1400/Math.max(canvas.width,canvas.height));
    sample.width=Math.max(1,Math.round(canvas.width*ratio));
    sample.height=Math.max(1,Math.round(canvas.height*ratio));
    sample.getContext('2d').drawImage(image,0,0,sample.width,sample.height);
    const recognition=await pelakOCRBounded(worker.recognize(sample,{}, {text:true,blocks:true}),20000);
    if(editorClosed)return;
    let lines=[...(recognition.data?.lines||[])],words=[...(recognition.data?.words||[])];
    for(const block of recognition.data?.blocks||[]){
     for(const para of block.paragraphs||[]){
      for(const line of para.lines||[]){lines.push(line);words.push(...(line.words||[]));}
     }
    }
    const candidates=[];
    function put(item){
     const v=String(item?.text||'').replace(/[^A-Za-z0-9\u06F0-\u06F9\u0660-\u0669]/g,'');
     if(v.length<4||!/[0-9\u06F0-\u06F9\u0660-\u0669]{2}/.test(v))return;
     const b=item.bbox;if(!b)return;
     const x0=Number(b.x0),y0=Number(b.y0),x1=Number(b.x1),y1=Number(b.y1);
     if(![x0,y0,x1,y1].every(Number.isFinite)||x1<=x0||y1<=y0)return;
     const cx=(x0+x1)/2,cy=(y0+y1)/2,w=x1-x0,h=y1-y0;
     if(cx<sample.width*.08||cx>sample.width*.92||cy<sample.height*.32||cy>sample.height*.95||w>sample.width*.75||h>sample.height*.19)return;
     const wide=Math.min(sample.width*.26,Math.max(w*1.2,h*3.9,sample.width*.08));
     const tall=Math.min(sample.height*.095,Math.max(h*1.55,wide*.18,sample.height*.018));
     const x=Math.max(0,Math.min(sample.width-wide,cx-wide/2));
     const y=Math.max(0,Math.min(sample.height-tall,cy-tall/2));
     candidates.push({x:x/ratio,y:y/ratio,w:wide/ratio,h:tall/ratio});
    }
    lines.forEach(put);words.forEach(put);
    const merged=[];
    for(const r of candidates){
     const near=merged.find(z=>r.x<=z.x+z.w&&z.x<=r.x+r.w&&r.y<=z.y+z.h&&z.y<=r.y+r.h);
     if(near){const x=Math.min(near.x,r.x),y=Math.min(near.y,r.y);near.w=Math.max(near.x+near.w,r.x+r.w)-x;near.h=Math.max(near.y+near.h,r.y+r.h)-y;near.x=x;near.y=y;}
     else merged.push({...r});
    }
    // Limit false-positive coverage; leave the final decision to the manager.
    if(manualVersion!==scanManualVersion){note.textContent='کادرها به‌صورت دستی تغییر کرده‌اند؛ پیشنهاد تشخیص خودکار اعمال نشد.';return;}
     if(merged.length>4){note.textContent='تشخیص چند ناحیه نامطمئن پیدا کرد؛ برای جلوگیری از پوشاندن اشتباه، دستی کادر بکش.';return;}
    for(const r of merged){
     if(!boxes.some(z=>r.x<=z.x+z.w&&z.x<=r.x+r.w&&r.y<=z.y+z.h&&z.y<=r.y+r.h))boxes.push(r);
    }
    reviewed.checked=false;selected=-1;
    note.textContent=merged.length?`🤖 ${merged.length} ناحیه پیشنهادی مشخص شد. کادرها را بازبینی و در صورت نیاز با انگشت اصلاح کن.`:'🤖 پلاک قابل تشخیص نبود؛ اگر پلاک خواناست، حتماً با انگشت روی آن کادر بکش.';
   }catch(e){
    if(!editorClosed)note.textContent='تشخیص خودکار در دسترس نبود. برای پوشاندن پلاک با انگشت کادر بکش؛ ثبت پیش‌نویس کاربر مستقل از این ابزار است.';
   }finally{
    try{await worker?.terminate();}catch(_ignored){}
    ocrBusy=false;
    if(!editorClosed){detect.disabled=false;detect.textContent='🤖 تشخیص مجدد';redraw();}
   }
  }
  detect.onclick=()=>{reviewed.checked=false;suggestAdminPlateBoxes();};
  // The assistant wakes ONLY in the admin review dialog, never on seller upload.
  void suggestAdminPlateBoxes();
  let settled=false,resolveClose;
  const closed=new Promise(resolve=>{resolveClose=resolve;});
  const close=()=>{if(settled)return;settled=true;editorClosed=true;resolveClose();};
  overlay.querySelectorAll('[data-do="cancel"]').forEach(b=>b.onclick=close);
  save.onclick=async()=>{
   if(!boxes.length||pointer!==null||ocrBusy||!reviewed.checked)return;
   save.disabled=true;note.textContent='در حال آپلود عکس اصلاح‌شده…';
   try{
    const exportCanvas=document.createElement('canvas');exportCanvas.width=canvas.width;exportCanvas.height=canvas.height;
    const exportCtx=exportCanvas.getContext('2d');if(!exportCtx)throw Error('ساخت تصویر نهایی ممکن نشد.');
    exportCtx.drawImage(image,0,0,exportCanvas.width,exportCanvas.height);
    boxes.forEach(r=>drawBox(r,exportCtx));
    const blob=await new Promise(resolve=>exportCanvas.toBlob(resolve,'image/jpeg',.84));
    if(!blob)throw Error('ساخت عکس پوشیده‌شده ناموفق بود.');
    if(blob.size>10485760)throw Error('عکس نهایی بیشتر از ۱۰ مگابایت است.');
    const newPath=`${user.id}/${listingId}/${crypto.randomUUID()}.jpg`;
    const {error:uploadError}=await db.storage.from('car-images').upload(newPath,blob,{contentType:'image/jpeg',upsert:false});
    if(uploadError)throw Error('ذخیره عکس پوشیده‌شده: '+uploadError.message);
     const {data:verifyBlob,error:verifyError}=await db.storage.from('car-images').download(newPath);
     if(verifyError||!verifyBlob||!verifyBlob.size)throw Error('فایل پوشیده‌شده پس از آپلود قابل دریافت نیست؛ عکس قبلی در آگهی باقی می‌ماند. '+(verifyError?.message||''));
    const {data:ok,error:rpcError}=await db.rpc('pelak_admin_replace_listing_photo',{p_listing_id:listingId,p_old_path:photoPath,p_new_path:newPath});
    if(rpcError||ok!==true)throw Error('اتصال عکس به آگهی ناموفق شد: '+(rpcError?.message||'پاسخ نامعتبر')+'. عکس قبلی در آگهی باقی مانده است.');
    note.textContent='عکس اصلاح و جایگزین شد. بازبینی همه عکس‌ها هنوز لازم است.';
    close();
    await afterSave?.();
   }catch(e){note.textContent=e.message||String(e);save.disabled=false;}
  };
  await closed;
 }finally{overlay?.remove();if(url)URL.revokeObjectURL(url);busy=false;}
};
})();
