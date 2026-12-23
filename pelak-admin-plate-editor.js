(function(){'use strict';
// Geometry and local plate proposal helpers. No OCR text or image data leaves the browser.
const clamp=(v,lo,hi)=>Math.min(Math.max(v,lo),hi);
const cp=([x,y])=>[x,y];
function area(q){return Math.abs(q.reduce((n,a,i)=>{const b=q[(i+1)%q.length];return n+a[0]*b[1]-b[0]*a[1]},0))/2;}
function convex(q){
 if(!Array.isArray(q)||q.length!==4||!q.flat().every(Number.isFinite)||area(q)<12)return false;
 const s=q.map((a,i)=>{const b=q[(i+1)%4],c=q[(i+2)%4];return(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);});
 return s.every(x=>x>0.1)||s.every(x=>x<-.1);
}
function rectQuad(a,b){const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),X=Math.max(a[0],b[0]),Y=Math.max(a[1],b[1]);return[[x,y],[X,y],[X,Y],[x,Y]];}
function pointIn(q,p){
 let pos=false,neg=false;
 for(let i=0;i<q.length;i++){let a=q[i],b=q[(i+1)%q.length],v=(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);pos=pos||v>0.1;neg=neg||v<-.1;if(pos&&neg)return false;}
 return true;
}
function center(q){return q.reduce((a,p)=>[a[0]+p[0]/q.length,a[1]+p[1]/q.length],[0,0]);}
function bounds(q){const x=q.map(p=>p[0]),y=q.map(p=>p[1]);return {x:Math.min(...x),y:Math.min(...y),X:Math.max(...x),Y:Math.max(...y)};}
function overlaps(a,b){let A=bounds(a),B=bounds(b);let intersection=Math.max(0,Math.min(A.X,B.X)-Math.max(A.x,B.x))*Math.max(0,Math.min(A.Y,B.Y)-Math.max(A.y,B.y));return intersection/Math.max(1,Math.min((A.X-A.x)*(A.Y-A.y),(B.X-B.x)*(B.Y-B.y)))>.50;}
function bilinear(q,u,v){return [q[0][0]*(1-u)*(1-v)+q[1][0]*u*(1-v)+q[2][0]*u*v+q[3][0]*(1-u)*v,q[0][1]*(1-u)*(1-v)+q[1][1]*u*(1-v)+q[2][1]*u*v+q[3][1]*(1-u)*v]}
function expand(q,px=.10,py=.18){return [bilinear(q,-px,-py),bilinear(q,1+px,-py),bilinear(q,1+px,1+py),bilinear(q,-px,1+py)];}
function polygon(c,q){c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();}
function triangle(c,img,s0,s1,s2,d0,d1,d2){
 const [x0,y0]=s0,[x1,y1]=s1,[x2,y2]=s2,[u0,v0]=d0,[u1,v1]=d1,[u2,v2]=d2,det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);if(!det)return;
 const a=((u1-u0)*(y2-y0)-(u2-u0)*(y1-y0))/det,b=((v1-v0)*(y2-y0)-(v2-v0)*(y1-y0))/det,k=((u2-u0)*(x1-x0)-(u1-u0)*(x2-x0))/det,d=((v2-v0)*(x1-x0)-(v1-v0)*(x2-x0))/det;
 c.save();polygon(c,[d0,d1,d2]);c.clip();c.transform(a,b,k,d,u0-a*x0-k*y0,v0-b*x0-d*y0);c.drawImage(img,0,0);c.restore();
}
function drawMask(c,q,brand){
 if(!convex(q))return;
 // Independent fully opaque underlay, including the corners of transparent artwork.
 c.save();c.globalAlpha=1;c.globalCompositeOperation='source-over';polygon(c,q);c.fillStyle='#0c1118';c.fill();c.strokeStyle='#0c1118';c.lineJoin='round';c.lineWidth=4;c.stroke();
 let W=brand?.naturalWidth||brand?.width,H=brand?.naturalHeight||brand?.height;
 if(W&&H){
  const a=(Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1])+Math.hypot(q[2][0]-q[3][0],q[2][1]-q[3][1]))*.5,b=(Math.hypot(q[3][0]-q[0][0],q[3][1]-q[0][1])+Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]))*.5;
  let u0=.03,v0=.04,u1=.97,v1=.96,target=a/Math.max(1,b),aspect=W/H;
  if(target<aspect){let r=.92*target/aspect;v0=(1-r)/2;v1=1-v0}else{let r=.92*aspect/target;u0=(1-r)/2;u1=1-u0}
  const k=[bilinear(q,u0,v0),bilinear(q,u1,v0),bilinear(q,u1,v1),bilinear(q,u0,v1)];
  polygon(c,q);c.clip();triangle(c,brand,[0,0],[W,0],[W,H],k[0],k[1],k[2]);triangle(c,brand,[0,0],[W,H],[0,H],k[0],k[2],k[3]);
 }else{
  c.strokeStyle='#c0c5cc';c.lineWidth=2;polygon(c,q);c.stroke();
  const a=q[0],b=q[1],p=center(q),w=Math.hypot(b[0]-a[0],b[1]-a[1]),h=Math.hypot(q[3][0]-a[0],q[3][1]-a[1]);
  if(w>35&&h>10){polygon(c,q);c.clip();c.translate(...p);c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));c.font='bold '+Math.max(7,Math.min(h*.45,w*.12,72))+'px Arial';c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.fillText('PELAK',0,0,w*.85);}
 }
 c.restore();
}

function proposals(data,w,h){
 const m=new Uint8Array(w*h), q=new Int32Array(w*h), out=[];
 for(let i=0,j=0;i<m.length;i++,j+=3){let r=data[j],g=data[j+1],b=data[j+2];m[i]=b-r>=24&&b>=68&&g-r>=7&&b>=g*0.98&&b>=r*1.25?1:0;}
 // bridge 2px across small white/flag gaps; no full dilation needed
 for(let i=0;i<m.length;i++){
 if(m[i]!==1)continue;
 let top=0,n=0,minx=w,maxx=0,miny=h,maxy=0,sx=0,sy=0,sxx=0,syy=0,sxy=0;
 m[i]=2;q[top++]=i;
 while(n<top){let z=q[n++],x=z%w,y=(z-x)/w;minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y);sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;let k=z+dy*w+dx;if(m[k]===1){m[k]=2;q[top++]=k;}}
 }
 if(top<15||top>4000||maxx-minx>100||maxy-miny>150)continue;
 let cx=sx/top,cy=sy/top,theta=.5*Math.atan2(2*(sxy/top-cx*cy),sxx/top-cx*cx-(syy/top-cy*cy));let ux=Math.sin(theta),uy=-Math.cos(theta);if(ux<0){ux=-ux;uy=-uy;}let vx=-uy,vy=ux; // horizontal right, vertical down
 let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
 for(let t=0;t<top;t++){let z=q[t],x=z%w-cx,y=(z-z%w)/w-cy,u=x*ux+y*uy,v=x*vx+y*vy;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);}
 let a=u1-u0+1,b=v1-v0+1;
 if(b<5||b/a<1.3||b/a>10||a<2||Math.abs(uy)>.87)continue;
 out.push({cx,cy,a,b,ux,uy,vx,vy,u0,u1,v0,v1,area:top,fill:top/(a*b)});
 }
 return out;
}
function fit(data,w,h,p){
 function lum(x,y){x=Math.round(x);y=Math.round(y);if(x<0||x>=w||y<0||y>=h)return -1;let i=(y*w+x)*3;return (data[i]*.299+data[i+1]*.587+data[i+2]*.114);}
 let best=null,refined=null,angle0=Math.atan2(p.uy,p.ux);
 for(let da=-24;da<=24;da+=6){
  const angle=angle0+da*Math.PI/180,ux=Math.cos(angle),uy=Math.sin(angle),vx=-uy,vy=ux;
  // left edge of blue stripe with modest padding
  const x0=-p.a*.60;
  for(let hh of [1.05,1.22,1.42].map(v=>Math.max(7,p.b*v)))for(let rat of [1.65,2,2.4,2.8,3.2,3.7,4.2,4.7,5.2,5.8]){
    const ww=hh*rat,x1=x0+ww;let px=(u,v)=>lum(p.cx+u*ux+v*vx,p.cy+u*uy+v*vy);
    for(let shift of [-.12,0,.12]){
     const cy=shift*hh,y0=cy-hh*.5,y1=cy+hh*.5;
     let arr=[],total=0,bright=0,dark=0,edges=0,valid=0,contrast=0,above=0,below=0,oc=0,edgeCount=0,edgeContrast=0,leftWhite=0,rightWhite=0;
     for(let j=0;j<9;j++){let v=y0+(j+.5)/9*hh,last=null;
       for(let i=0;i<32;i++){let u=x0+(i+.5)/32*ww,l=px(u,v);if(l<0){last=null;continue;}valid++;if(u>p.a*.65){arr.push(l);total+=l;bright+=l>130;dark+=l<95;if(last!==null){edges+=Math.abs(l-last)>45;edgeCount++;}last=l;}}
     }
     if(valid<80||arr.length<55)continue;
     arr.sort((a,b)=>a-b);let q10=arr[Math.round(arr.length*.1)],q80=arr[Math.round(arr.length*.8)],mean=total/arr.length;
     for(let i=0;i<24;i++){let u=x0+(i+.5)/24*ww;if(u<p.a*.6)continue;let a=px(u,y0+hh*.13),b=px(u,y0-hh*.09),c=px(u,y1-hh*.13),d=px(u,y1+hh*.09);if(b>=0&&a>=0){edgeContrast+=Math.max(-25,Math.min(90,a-b));oc++;}if(d>=0&&c>=0){edgeContrast+=Math.max(-25,Math.min(90,c-d));oc++;}}
     for(let j=0;j<7;j++){let v=y0+(j+.5)/7*hh,a=px(x1-ww*.05,v),b=px(x1+hh*.12,v);if(a>=0&&b>=0){edgeContrast+=Math.max(-25,Math.min(90,a-b))*2;oc+=2;}}
     let inner=0,outer=0,nr=0;
     for(let j=0;j<9;j++){let v=y0+(j+.5)/9*hh;
      for(let k=0;k<4;k++){let a=px(x1-hh*(.07+k*.08),v),b=px(x1+hh*(.07+k*.1),v);if(a>=0&&b>=0){inner+=a;outer+=b;nr++;}}
     }
     let rightContrast=nr?(inner-outer)/nr:0,continuing=nr?Math.max(0,outer/nr-(q80+q10)*.5):0;
     let e=edges/Math.max(1,edgeCount),bf=bright/arr.length,df=dark/arr.length;
     let score= (q80-q10)*.35 + Math.min(e,.33)*125 + Math.min(bf,.65)*40 + Math.min(df,.25)*55 + (oc?edgeContrast/oc:0)*.62 - Math.max(0,.35-bf)*65 - Math.max(0,.08-df)*90 - Math.abs(da)*.12;
     // Visible character-like contrast is more useful than just a blue block.
     let pt=(u,v)=>[p.cx+u*ux+v*vx,p.cy+u*uy+v*vy];
     let edgeScore=score+Math.max(-35,Math.min(85,rightContrast))*.75-continuing*.8+Math.min(rat,5)*2;
     let candidate={score,edgeScore,rat,hh,ww,angle,quad:[pt(x0,y0),pt(x1,y0),pt(x1,y1),pt(x0,y1)],bf,df,e};
     if(!best||score>best.score)best=candidate;
     if(!refined||edgeScore>refined.edgeScore)refined=candidate;
    }
  }
 }
 if(!best)return null;
 // Right-boundary refinement may fix undercoverage of long national plates; avoid replacing a
 // larger plausible footprint with a narrow substring of the same plate.
 const chosen=refined&&refined.ww>=best.ww*.78&&Math.abs(refined.angle-best.angle)<.5&&refined.score>=best.score-24?refined:best;
 return {...chosen,score:best.score};
}

function mergeBlueBands(ps){
 const extra=[];
 for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
  const p=ps[i],q=ps[j];if(p.b>35||q.b>35||Math.abs(p.a-q.a)>Math.max(p.a,q.a)*.75)continue;
  const dx=q.cx-p.cx,dy=q.cy-p.cy,du=dx*p.ux+dy*p.uy,dv=dx*p.vx+dy*p.vy;
  const gap=Math.abs(dv)-(p.b+q.b)/2;
  if(Math.abs(du)>Math.max(p.a,q.a)*.6||gap<-2||gap>5||Math.abs(dv)<4)continue;
  const h=(p.b+q.b)/2+Math.abs(dv),width=Math.max(p.a,q.a)+Math.abs(du);
  if(h/width<1.4||h>70)continue;
  const cx=(p.cx+q.cx)/2,cy=(p.cy+q.cy)/2;
  extra.push({...p,cx,cy,a:width,b:h,area:p.area+q.area,fill:(p.area+q.area)/(h*width)});
 }
 return ps.concat(extra);
}
function detectLocal(imageData,{includeUncertain=false}={}){
 const {width:w,height:h,data}=imageData;
 const rgb=new Uint8Array(w*h*3);
 for(let i=0,j=0;i<data.length;i+=4,j+=3){rgb[j]=data[i];rgb[j+1]=data[i+1];rgb[j+2]=data[i+2];}
 let p=proposals(rgb,w,h).filter(p=>p.fill>.4&&p.area>=20);
 // Bound worst-case work on highly textured photos. No hard y-position restriction.
 p=mergeBlueBands(p.sort((a,b)=>b.area-a.area).slice(0,44)).filter(p=>p.fill>.33).slice(0,60);
 let all=p.map(p=>{const f=fit(rgb,w,h,p);return f&&{...p,...f};}).filter(v=>v&&v.quad&&convex(v.quad)&&v.score>=120);
 // Discard blue patches located on the text area of an already accepted plate.
 // Rank local candidates; low confidence is optional, never automatically saved.
 all.sort((a,b)=>b.score-a.score);
 let accepted=[];
 for(let p of all){
  if(accepted.some(q=>pointIn(q.quad,[p.cx,p.cy])||overlaps(q.quad,p.quad)||Math.hypot(q.cx-p.cx,q.cy-p.cy)<Math.max(q.hh,p.hh)*.50))continue;
  let confident=p.score>=155 && (p.area>=38 || p.score>=170);
  if(!confident&&!includeUncertain)continue;
  const small=p.hh<50;const q=expand(p.quad,small?.16:.11,small?.43:.20);
  if(!convex(q))continue;
  accepted.push({...p,quad:q,confident});
  if(accepted.length>=12)break;
 }
 return accepted.map(p=>({q:p.quad,source:'local',confidence:p.confident?'likely':'uncertain',score:Math.round(p.score),anchor:[p.cx,p.cy]}));
}

const BRAND_SRC='data:image/webp;base64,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';
if(typeof module!=='undefined'&&module.exports){
 module.exports={detectLocal,convex,pointIn,rectQuad,expand,drawMask,overlaps,area,bilinear};return;
}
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
   <div class="pelak-admin-editor-title"><strong>محافظ پلاک خودرو</strong><button type="button" data-do="cancel" aria-label="بستن">×</button></div>
   <p>پلاک ملی و منطقه آزاد به‌صورت محلی پیشنهاد می‌شوند. روی کادر بکش تا جابه‌جا شود یا هر گوشه را جدا تنظیم کن. می‌توانی روی پلاک جاافتاده کادر بکشی یا چهار گوشه‌اش را لمس کنی.</p>
   <div class="pelak-admin-editor-image"><canvas aria-label="ویرایش پوشش پلاک‌ها؛ کادر یا چهار گوشه"></canvas></div>
   <div class="pelak-admin-editor-footer"><button type="button" data-do="detect">تشخیص مجدد</button><button type="button" data-do="more">جست‌وجوی تکمیلی</button><button type="button" data-do="corners" aria-pressed="false">+ چهار گوشه</button><button type="button" data-do="undo" aria-label="حذف کادر انتخاب‌شده">حذف انتخاب‌شده</button><span data-counter>۰ کادر</span></div>
   <p class="pelak-editor-error" role="status" aria-live="polite"></p>
   <label class="pelak-admin-review-confirm"><input type="checkbox" data-do="reviewed"/> همه پلاک‌های خوانا، حتی پلاک خودروهای پس‌زمینه، کاملاً پوشیده شده‌اند. تصویر نهایی را بررسی کردم.</label>
   <div class="pelak-admin-editor-footer"><button class="btn primary" type="button" data-do="save" disabled>ذخیره عکس اصلاح‌شده</button><button type="button" data-do="cancel">انصراف</button></div>
  </section>`;
  document.body.append(overlay);
  const canvas=overlay.querySelector('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('ابزار ویرایش در این مرورگر در دسترس نیست.');
  const find=name=>overlay.querySelector('[data-do="'+name+'"]');
  const note=overlay.querySelector('.pelak-editor-error'),counter=overlay.querySelector('[data-counter]'),undo=find('undo'),detect=find('detect'),more=find('more'),corners=find('corners'),reviewed=find('reviewed'),save=find('save');
  const image=new Image(),brand=new Image();
  let art=null;
  const brandLoading=new Promise(resolve=>{brand.onload=()=>{art=brand;resolve();};brand.onerror=resolve;brand.src=BRAND_SRC;});
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('عکس در ابزار ویرایش باز نشد.'));image.src=url;});
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  if(!canvas.width||!canvas.height)throw Error('ابعاد تصویر نامعتبر است.');
  await Promise.race([brandLoading,new Promise(resolve=>setTimeout(resolve,250))]);
  let boxes=[],selected=-1,pointer=null,gesture=null,taps=null,scanning=false,saving=false,editorClosed=false,manualVersion=0;
  let scanCache=null;
  const coords=e=>{let b=canvas.getBoundingClientRect();return[clamp((e.clientX-b.left)*canvas.width/Math.max(1,b.width),0,canvas.width),clamp((e.clientY-b.top)*canvas.height/Math.max(1,b.height),0,canvas.height)];};
  const visible=p=>[clamp(p[0],0,canvas.width),clamp(p[1],0,canvas.height)];
  const setNote=t=>{note.textContent=t;};
  function markChanged(){manualVersion++;reviewed.checked=false;}
  function redraw(){
   if(editorClosed)return;
   ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   boxes.forEach(b=>drawMask(ctx,b.q,art));
   const b=canvas.getBoundingClientRect(),scale=canvas.width/Math.max(1,b.width),radius=Math.max(3,scale*6);
   if(selected>=0&&boxes[selected]){
    const q=boxes[selected].q;ctx.save();ctx.strokeStyle='#ff394e';ctx.lineWidth=Math.max(2,scale*2);ctx.setLineDash([6*scale,3*scale]);polygon(ctx,q);ctx.stroke();ctx.setLineDash([]);
    for(let p of q.map(visible)){ctx.beginPath();ctx.arc(...p,radius,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#e9233a';ctx.stroke();}
    ctx.restore();
   }
   if(gesture?.mode==='draw'&&gesture.current){ctx.save();polygon(ctx,rectQuad(gesture.start,gesture.current));ctx.strokeStyle='#f28b24';ctx.lineWidth=Math.max(2,scale*2);ctx.setLineDash([6*scale,3*scale]);ctx.stroke();ctx.restore();}
   if(taps){ctx.save();ctx.strokeStyle='#ff394e';ctx.fillStyle='#fff';ctx.lineWidth=Math.max(2,scale*2);if(taps.length){ctx.beginPath();taps.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();}taps.forEach(p=>{ctx.beginPath();ctx.arc(...p,radius,0,Math.PI*2);ctx.fill();ctx.stroke();});ctx.restore();}
   counter.textContent=boxes.length.toLocaleString('fa-IR')+' کادر'+(selected>=0?' • '+(selected+1).toLocaleString('fa-IR')+' انتخاب شد':'');
   undo.disabled=selected<0||saving;detect.disabled=scanning||saving;more.disabled=scanning||saving;corners.disabled=saving||pointer!==null;
   corners.setAttribute('aria-pressed',String(taps!==null));corners.textContent=taps?'لغو چهار گوشه':'+ چهار گوشه';
   reviewed.disabled=saving||scanning||!boxes.length||pointer!==null||taps!==null;
   save.disabled=saving||scanning||pointer!==null||taps!==null||!boxes.length||!reviewed.checked;
   overlay.querySelectorAll('[data-do="cancel"]').forEach(x=>x.disabled=saving);
  }
  reviewed.addEventListener('change',redraw);
  brandLoading.then(()=>{if(!saving&&!editorClosed)redraw();});
  function pick(p){
   const b=canvas.getBoundingClientRect(),hit=Math.max(12*canvas.width/Math.max(1,b.width),canvas.width*.006);
   const ordered=boxes.map((_,i)=>i).reverse();if(selected>=0){ordered.splice(ordered.indexOf(selected),1);ordered.unshift(selected);}
   // Nearest corner of the selected mask first, not the first overlapping touch target.
   for(const i of ordered){const q=boxes[i].q;let best=null;
    for(let k=0;k<4;k++){const a=visible(q[k]),d=Math.hypot(a[0]-p[0],a[1]-p[1]);if(d<=hit&&(!best||d<best.d))best={i,k,d};}
    if(best&&(i===selected||pointIn(q,p)))return{index:i,mode:'corner',corner:best.k};
    if(pointIn(q,p))return{index:i,mode:'move'};
   }return null;
  }
  corners.onclick=()=>{if(saving)return;gesture=null;pointer=null;taps=taps?null:[];selected=-1;markChanged();setNote(taps?'چهار گوشه پلاک را به‌ترتیب: بالا چپ، بالا راست، پایین راست، پایین چپ لمس کن.':'حالت چهار گوشه لغو شد؛ می‌توانی روی عکس کادر بکشی.');redraw();};
  canvas.addEventListener('pointerdown',e=>{
   if(saving||pointer!==null||(e.pointerType==='mouse'&&e.button!==0))return;
   e.preventDefault();const p=coords(e);
   if(taps){taps.push(p);markChanged();if(taps.length===4){if(convex(taps)){boxes.push({q:taps.map(cp),source:'manual'});selected=boxes.length-1;setNote('پوشش انتخاب شد؛ هر گوشه را جداگانه تنظیم کن.');taps=null;}else{taps=[];setNote('ترتیب گوشه‌ها درست نبود. دوباره به‌ترتیب چهار گوشه را لمس کن.');}}else setNote('گوشه '+taps.length.toLocaleString('fa-IR')+' از ۴ ثبت شد.');redraw();return;}
   pointer=e.pointerId;const hit=pick(p);
   if(hit){selected=hit.index;gesture={...hit,start:p,original:boxes[selected].q.map(cp),source:boxes[selected].source,moved:false};setNote('کادر انتخاب شد؛ هر گوشه یا وسط آن را بکش.');}
   else{selected=-1;gesture={mode:'draw',start:p,current:p};}
   // An in-flight scan must not override a manual gesture.
   manualVersion++;reviewed.checked=false;
   canvas.setPointerCapture?.(e.pointerId);redraw();
  });
  canvas.addEventListener('pointermove',e=>{
   if(saving||e.pointerId!==pointer||!gesture)return;e.preventDefault();const p=coords(e),g=gesture;
   if(g.mode==='draw'){g.current=p;redraw();return;}
   if(selected<0||!boxes[selected])return;
   let dx=p[0]-g.start[0],dy=p[1]-g.start[1],q;
   if(g.mode==='move'){
    // Keep at least the center in the photo; clipped edge masks may extend outside it.
    let c=center(g.original);dx=clamp(dx,-c[0],canvas.width-c[0]);dy=clamp(dy,-c[1],canvas.height-c[1]);
    q=g.original.map(([x,y])=>[x+dx,y+dy]);
   }else{q=g.original.map((a,i)=>i===g.corner?p:cp(a));}
   if(convex(q)){boxes[selected]={q,source:'manual'};g.moved=true;reviewed.checked=false;redraw();}
  });
  function end(e,cancel=false){
   if(e.pointerId!==pointer)return;e.preventDefault();let g=gesture;
   if(!cancel&&g?.mode==='draw'){let p=coords(e),q=rectQuad(g.start,p),b=bounds(q);if(b.X-b.x>=6&&b.Y-b.y>=6&&convex(q)){boxes.push({q,source:'manual'});selected=boxes.length-1;setNote('پوشش اضافه شد. چهار گوشه برای عکس‌های مورب مستقل هستند.');}else setNote('برای افزودن پوشش، روی پلاک بکش یا «چهار گوشه» را انتخاب کن.');}
   else if(cancel&&g?.original&&selected>=0&&boxes[selected])boxes[selected]={q:g.original,source:g.source};
   else if(g?.moved)setNote('پوشش تغییر کرد؛ همه پلاک‌ها را دوباره بررسی کن.');
   pointer=null;gesture=null;reviewed.checked=false;redraw();
  }
  canvas.addEventListener('pointerup',e=>end(e));canvas.addEventListener('pointercancel',e=>end(e,true));canvas.addEventListener('lostpointercapture',e=>{if(pointer===e.pointerId)end(e,true)});
  undo.onclick=()=>{if(saving||selected<0||selected>=boxes.length)return;boxes.splice(selected,1);selected=-1;markChanged();setNote('کادر حذف شد؛ عکس را دوباره بررسی کن.');redraw();};
  function sampleImage(maxSize=1536){
   const sample=document.createElement('canvas'),ratio=Math.min(1,maxSize/Math.max(canvas.width,canvas.height));
   sample.width=Math.max(1,Math.round(canvas.width*ratio));sample.height=Math.max(1,Math.round(canvas.height*ratio));
   const sctx=sample.getContext('2d',{willReadFrequently:true});if(!sctx)throw Error('خواندن عکس ممکن نیست.');
   sctx.drawImage(image,0,0,sample.width,sample.height);
   return{sample,sctx,ratio};
  }
  function applyProposals(incoming){
   let count=0;
   for(let p of incoming){if(!convex(p.q)||boxes.some(b=>overlaps(b.q,p.q)))continue;boxes.push(p);count++;}
   if(count){selected=-1;reviewed.checked=false;}return count;
  }
  async function localScan(includeUncertain=false){
   if(editorClosed||saving||scanning)return;
   scanning=true;reviewed.checked=false;const version=manualVersion;setNote('در حال بررسی شکل پلاک ملی و منطقه آزاد روی همین دستگاه…');redraw();
   try{
    await new Promise(resolve=>setTimeout(resolve,20));if(editorClosed)return;
    if(!scanCache){const {sample,sctx,ratio}=sampleImage();scanCache=detectLocal(sctx.getImageData(0,0,sample.width,sample.height),{includeUncertain:true}).map(p=>({...p,q:p.q.map(([x,y])=>[x/ratio,y/ratio])}));}
    if(editorClosed||manualVersion!==version){if(!editorClosed)setNote('ویرایش دستی حفظ شد؛ پیشنهاد جدید اعمال نشد.');return;}
    const incoming=scanCache.filter(p=>includeUncertain||p.confidence==='likely');
    const count=applyProposals(incoming);
    setNote(count?count.toLocaleString('fa-IR')+' پوشش پیشنهادی اضافه شد. همه پلاک‌ها را بازبینی کن.':'پوشش جدید مطمئنی پیدا نشد. «جست‌وجوی تکمیلی» یا کادر دستی را امتحان کن.');
   }catch(_err){if(!editorClosed)setNote('تشخیص محلی در این عکس ممکن نشد؛ چهار گوشه یا جست‌وجوی تکمیلی را استفاده کن.');}
   finally{scanning=false;redraw();}
  }
  async function extraScan(){
   if(editorClosed||saving||scanning)return;
   await localScan(true);if(editorClosed||saving||scanning)return;
   // Optional complementary OCR for clipped/different plates; existing local OCR loader,
   // no plate text is retained or transmitted to a recognition service.
   if(typeof loadOCR!=='function'||typeof pelakOCRBounded!=='function'){setNote('پیشنهادهای محلی بررسی شدند؛ سایر پلاک‌ها را دستی بپوشان.');return;}
   scanning=true;reviewed.checked=false;const version=manualVersion;setNote('در حال جست‌وجوی تکمیلی برای پلاک‌های جاافتاده…');redraw();let worker=null;
   try{
    const OCR=await pelakOCRBounded(loadOCR(),12000);if(editorClosed)return;
    worker=await pelakOCRBounded(OCR.createWorker('eng'),16000);if(editorClosed)return;
    const {sample,ratio}=sampleImage(1400);
    const recognition=await pelakOCRBounded(worker.recognize(sample,{},{text:true,blocks:true}),20000);if(editorClosed)return;
    const lines=[...(recognition.data?.lines||[])],words=[...(recognition.data?.words||[])];
    for(const block of recognition.data?.blocks||[])for(const para of block.paragraphs||[])for(const line of para.lines||[]){lines.push(line);words.push(...(line.words||[]));}
    const groups=[];
    function candidate(item){
     const val=String(item?.text||'').replace(/[^A-Za-z0-9\u06F0-\u06F9\u0660-\u0669]/g,'');
     if(val.length<4||!/[0-9\u06F0-\u06F9\u0660-\u0669]{2}/.test(val)||!item.bbox)return;
     const {x0,y0,x1,y1}=item.bbox,w=x1-x0,h=y1-y0;if(![x0,y0,x1,y1].every(Number.isFinite)||w<5||h<3||w>sample.width*.65||h>sample.height*.18)return;
     const cx=(x0+x1)/2,cy=(y0+y1)/2,wide=Math.max(w*1.28,h*2.7),high=Math.max(h*1.8,wide*.20);
     const q=rectQuad([(cx-wide/2)/ratio,(cy-high/2)/ratio],[(cx+wide/2)/ratio,(cy+high/2)/ratio]);
     if(!convex(q)||boxes.some(b=>overlaps(b.q,q)))return;
     const near=groups.find(g=>overlaps(g.q,q));
     if(near){const a=bounds(near.q),b=bounds(q);near.q=rectQuad([Math.min(a.x,b.x),Math.min(a.y,b.y)],[Math.max(a.X,b.X),Math.max(a.Y,b.Y)]);}
     else groups.push({q,source:'ocr',confidence:'uncertain'});
    }
    lines.forEach(candidate);words.forEach(candidate);
    if(editorClosed||manualVersion!==version){if(!editorClosed)setNote('ویرایش دستی حفظ شد؛ پیشنهاد تکمیلی اعمال نشد.');return;}
    // Do not discard all results in a multi-car picture; bound the list instead.
    const count=applyProposals(groups.sort((a,b)=>area(b.q)-area(a.q)).slice(0,12));
    setNote(count?count.toLocaleString('fa-IR')+' پوشش تکمیلی پیشنهاد شد؛ کادرهای اشتباه را حذف کن.':'جست‌وجوی تکمیلی پایان یافت؛ اگر پلاکی دیده می‌شود دستی بپوشان.');
   }catch(_err){if(!editorClosed)setNote('جست‌وجوی تکمیلی در دسترس نبود؛ پیشنهادهای محلی و ویرایش دستی آماده‌اند.');}
   finally{try{await worker?.terminate();}catch(_ignored){}scanning=false;redraw();}
  }
  detect.onclick=()=>{void localScan(false);};more.onclick=()=>{void extraScan();};
  let settled=false,resolveClose;
  const closed=new Promise(resolve=>{resolveClose=resolve;});
  const close=(force=false)=>{if(settled||(saving&&!force))return;settled=true;editorClosed=true;resolveClose();};
  overlay.querySelectorAll('[data-do="cancel"]').forEach(b=>b.onclick=()=>close());
  save.onclick=async()=>{
   if(saving||!boxes.length||pointer!==null||taps!==null||scanning||!reviewed.checked)return;
   saving=true;const snapshot=boxes.map(b=>b.q.map(cp));setNote('در حال ذخیره عکس اصلاح‌شده…');redraw();
   try{
    if(!snapshot.every(convex))throw Error('یکی از کادرها نامعتبر است؛ دوباره بررسی کن.');
    const exportCanvas=document.createElement('canvas');exportCanvas.width=canvas.width;exportCanvas.height=canvas.height;
    const exportCtx=exportCanvas.getContext('2d');if(!exportCtx)throw Error('ساخت تصویر نهایی ممکن نشد.');
    exportCtx.drawImage(image,0,0,exportCanvas.width,exportCanvas.height);
    snapshot.forEach(q=>drawMask(exportCtx,q,art));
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
    setNote('عکس اصلاح و جایگزین شد. بازبینی همه عکس‌ها هنوز لازم است.');
    close(true);await afterSave?.();
   }catch(e){if(!editorClosed){setNote(e.message||String(e));reviewed.checked=false;}}finally{saving=false;redraw();}
  };
  redraw();
  // Detection runs only in the administrator's review modal, never on a seller's upload.
  void localScan(false);
  await closed;
 }finally{overlay?.remove();if(url)URL.revokeObjectURL(url);busy=false;}
};
})();
