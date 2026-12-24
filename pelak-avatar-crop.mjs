// Shared local avatar preparation for web showroom/storefront editors. No uploads here.
import {prepareListingJpeg,LISTING_IMAGE_ACCEPT} from './pelak-listing-image.mjs';
export function avatarCropRect(width,height,zoom=1,x=50,y=50){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw Error('ابعاد عکس معتبر نیست.');
 const z=Math.max(1,Math.min(3,Number(zoom)||1)),side=Math.min(width,height)/z;
 const clamp=n=>Math.max(0,Math.min(100,Number(n)||0))/100;
 return {sx:(width-side)*clamp(x),sy:(height-side)*clamp(y),side};
}
export function mountAvatarCrop(input,host,{onPreview=()=>{},onError=()=>{},onState=()=>{},autoListen=true}={}){
 const doc=input.ownerDocument,element=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e;};
 input.accept=LISTING_IMAGE_ACCEPT;const controls=element('div');controls.className='pelak-avatar-crop';controls.hidden=true;
 const canvas=element('canvas');canvas.width=canvas.height=650;canvas.setAttribute('aria-label','پیش‌نمایش برش مربعی عکس');canvas.style.cssText='display:block;width:min(180px,100%);height:auto;aspect-ratio:1;border-radius:12px;margin:6px auto;object-fit:contain;background:#eef2f6';
 const label=element('p','برش عکس پروفایل');label.style.cssText='font-size:.85rem;margin:0;text-align:center';controls.append(label,canvas);
 const sliders={};for(const [key,name,min,max,value,step] of [['zoom','بزرگ‌نمایی',1,3,1,.05],['x','جابه‌جایی افقی',0,100,50,1],['y','جابه‌جایی عمودی',0,100,50,1]]){const l=element('label',name),r=element('input');r.type='range';r.min=min;r.max=max;r.value=value;r.step=step;r.setAttribute('aria-label',name);r.style.cssText='width:100%;min-height:0;height:22px;padding:0;margin:2px 0';l.style.cssText='display:block;font-size:.8rem;margin:4px 0';l.append(r);controls.append(l);sliders[key]=r;r.addEventListener('input',paint);}
 host.append(controls);let epoch=0,source=null,sourceURL='',pending=false;
 function release(){if(sourceURL)URL.revokeObjectURL(sourceURL);sourceURL='';source=null;controls.hidden=true;}
 function paint(){if(!source)return;const {sx,sy,side}=avatarCropRect(source.naturalWidth,source.naturalHeight,sliders.zoom.value,sliders.x.value,sliders.y.value);const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,650,650);c.drawImage(source,sx,sy,side,side,0,0,650,650);controls.hidden=false;onPreview(canvas.toDataURL('image/jpeg',.84));}
 async function select(file){const id=++epoch;release();if(!file){pending=false;onState();return;}pending=true;onState();try{const jpeg=await prepareListingJpeg(file,{maxEdge:1800,maxOutputBytes:3*1024*1024,quality:.88});if(id!==epoch)return;sourceURL=URL.createObjectURL(jpeg);const img=new Image();await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(Error('پیش‌نمایش عکس باز نشد.'));img.src=sourceURL;});if(id!==epoch)return;source=img;sliders.zoom.value='1';sliders.x.value=sliders.y.value='50';paint();}catch(e){if(id===epoch){release();input.value='';onError(e?.message||'عکس معتبر انتخاب کن.');}}finally{if(id===epoch){pending=false;onState();}}}
 function reset(){epoch++;pending=false;release();input.value='';onState();}
 const changed=()=>void select(input.files?.[0]);if(autoListen)input.addEventListener('change',changed);
 return {select,get pending(){return pending;},get ready(){return Boolean(source)&&!pending;},async file(){if(pending)throw Error('صبر کن تا تصویر آماده شود.');if(!source)return null;return new File([await new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('برش عکس ذخیره نشد.')),'image/jpeg',.86))],'avatar.jpg',{type:'image/jpeg'});},reset,dispose(){input.removeEventListener('change',changed);reset();controls.remove();}};
}
