// Local, private seller-side image preparation. No network upload, OCR,
// plate editing, account state or external image conversion service.
const MIB=1024*1024;
const HEIF_BRANDS=new Set(['heic','heix','hevc','hevx','heim','heis','hevm','hevs','mif1','msf1','miaf']);
const TYPES=new Set(['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif','image/heic-sequence','image/heif-sequence']);
const HEIF_MESSAGE='تبدیل عکس HEIC/HEIF انجام نشد. عکس دیگری انتخاب کن یا پس از اتصال دوباره تلاش کن.';
const SIZE_MESSAGE='ابعاد عکس بیش از حد بزرگ است.';
const FORMAT_MESSAGE='عکس JPEG، PNG، WebP یا HEIC/HEIF معتبر انتخاب کن.';
export const LISTING_IMAGE_ACCEPT='image/jpeg,image/png,image/webp,image/heic,image/heif,image/heic-sequence,image/heif-sequence,.jpg,.jpeg,.png,.webp,.heic,.heif';

export function isListingImageCandidate(file,maxBytes=12*MIB){
  if(!file||!Number.isFinite(file.size)||file.size<1||file.size>maxBytes)return false;
  const mime=String(file.type??'').toLowerCase();
  return TYPES.has(mime)||((!mime||mime==='application/octet-stream'||mime==='image/*')&&/\.(?:jpe?g|png|webp|heic|heif)$/i.test(String(file.name??'')));
}

// Confirm the actual bytes rather than trusting a user-controlled MIME/name.
export async function detectListingImageType(file){
  const b=new Uint8Array(await file.slice(0,4096).arrayBuffer());
  const text=(offset,count)=>String.fromCharCode(...b.subarray(offset,offset+count));
  if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'jpeg';
  if(b.length>=8&&b[0]===137&&text(1,3)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10)return 'png';
  if(b.length>=12&&text(0,4)==='RIFF'&&text(8,4)==='WEBP')return 'webp';
  if(b.length>=16&&text(4,4)==='ftyp'){
    const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
    let size=view.getUint32(0),majorOffset=8;
    if(size===1){
      if(b.length<24||view.getUint32(8)!==0)return null;
      size=view.getUint32(12);majorOffset=16;
    }
    if(size<majorOffset+8||size>file.size||size>4096||size>b.length)return null;
    // AVIF is distinct; this helper does not promise conversion of unrelated formats.
    const brands=[text(majorOffset,4)];
    for(let i=majorOffset+8;i+4<=size;i+=4)brands.push(text(i,4));
    if(brands.some(x=>x==='avif'||x==='avis'))return null;
    if(brands.some(x=>HEIF_BRANDS.has(x)))return 'heif';
  }
  return null;
}

function dimensionCheck(width,height,maxPixels){
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>12000||height>12000||width*height>maxPixels)throw Error(SIZE_MESSAGE);
}

async function nativeImage(file){
  if(typeof createImageBitmap==='function'){
    try{return await createImageBitmap(file,{imageOrientation:'from-image'});}catch{}
  }
  const url=URL.createObjectURL(file);
  try{
    return await new Promise((resolve,reject)=>{
      const img=new Image();
      const finish=()=>{clearTimeout(timer);img.onload=img.onerror=null;};
      const timer=setTimeout(()=>{finish();img.src='';reject(Error('decode timeout'));},15000);
      img.onload=()=>{finish();resolve(img);};
      img.onerror=()=>{finish();reject(Error('decode'));};
      img.src=url;
    });
  }finally{URL.revokeObjectURL(url);}
}

let heifQueue=Promise.resolve();
async function decodeHeif(file,maxPixels,maxEdge){
  // Serialise rare software fallbacks; each worker is terminated after its
  // result so WASM memory cannot accumulate across the photo selection queue.
  const next=heifQueue.catch(()=>{}).then(async()=>{
    const buffer=await file.arrayBuffer();
    let worker;
    try{
      worker=new Worker('/pelak-heic-worker.mjs?v=1',{type:'module',name:'pelak-heic'});
      const result=await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error(HEIF_MESSAGE)),45000);
        const finish=()=>{clearTimeout(timeout);worker.onmessage=worker.onerror=worker.onmessageerror=null;};
        worker.onmessage=({data})=>{
          finish();
          if(data?.error){reject(Error(data.error==='dimensions'?SIZE_MESSAGE:HEIF_MESSAGE));return;}
          if(data?.bitmap){resolve(data.bitmap);return;}
          if(!(data?.rgba instanceof ArrayBuffer)){reject(Error(HEIF_MESSAGE));return;}
          try{
            dimensionCheck(data.width,data.height,maxPixels);
            if(data.rgba.byteLength!==data.width*data.height*4)throw Error(HEIF_MESSAGE);
            resolve(new ImageData(new Uint8ClampedArray(data.rgba),data.width,data.height));
          }catch(error){reject(error);}
        };
        worker.onerror=event=>{event.preventDefault?.();finish();reject(Error(HEIF_MESSAGE));};
        worker.onmessageerror=()=>{finish();reject(Error(HEIF_MESSAGE));};
        worker.postMessage({buffer,maxPixels,maxEdge},[buffer]);
      });
      return result;
    }finally{worker?.terminate();}
  });
  heifQueue=next.then(()=>undefined,()=>undefined);
  return next;
}

function validatedOptions(options){
  const o={maxBytes:12*MIB,maxEdge:1440,quality:.84,maxPixels:50_000_000,maxOutputBytes:5*MIB,compactThreshold:0,compactQuality:.76,compactMinEdge:1280,...options};
  if(!Number.isSafeInteger(o.maxBytes)||o.maxBytes<1||o.maxBytes>12*MIB||
     !Number.isSafeInteger(o.maxEdge)||o.maxEdge<1||o.maxEdge>4096||
     !Number.isSafeInteger(o.maxPixels)||o.maxPixels<1||o.maxPixels>50_000_000||
     !Number.isSafeInteger(o.maxOutputBytes)||o.maxOutputBytes<1||o.maxOutputBytes>12*MIB||
     !Number.isFinite(o.quality)||o.quality<=0||o.quality>1||
     !Number.isSafeInteger(o.compactThreshold)||o.compactThreshold<0||
     !Number.isFinite(o.compactQuality)||o.compactQuality<=0||o.compactQuality>1||
     !Number.isSafeInteger(o.compactMinEdge)||o.compactMinEdge<1)throw Error(FORMAT_MESSAGE);
  return o;
}

export async function prepareListingJpeg(file,options={}){
  const o=validatedOptions(options);
  if(!isListingImageCandidate(file,o.maxBytes))throw Error(file?.size>o.maxBytes?'حجم هر عکس باید حداکثر '+Math.floor(o.maxBytes/MIB)+' مگابایت باشد.':FORMAT_MESSAGE);
  const type=await detectListingImageType(file);
  if(!type)throw Error(FORMAT_MESSAGE);
  let image,sourceCanvas,canvas;
  try{
    // Use browser-native decoding first, including modern iOS.
    try{image=await nativeImage(file);}catch{
      if(type!=='heif')throw Error('عکس قابل خواندن نیست؛ عکس دیگری انتخاب کن.');
      image=await decodeHeif(file,o.maxPixels,o.maxEdge);
    }
    let width=image.naturalWidth??image.width,height=image.naturalHeight??image.height;
    dimensionCheck(width,height,o.maxPixels);
    if(typeof ImageData==='function'&&image instanceof ImageData){
      const scale=Math.min(1,o.maxEdge/Math.max(width,height));
      if(typeof createImageBitmap==='function'){
        try{image=await createImageBitmap(image,{resizeWidth:Math.max(1,Math.round(width*scale)),resizeHeight:Math.max(1,Math.round(height*scale)),resizeQuality:'high'});}catch{}
      }
      if(image instanceof ImageData){
        sourceCanvas=document.createElement('canvas');sourceCanvas.width=width;sourceCanvas.height=height;
        const ctx=sourceCanvas.getContext('2d');if(!ctx)throw Error('مرورگر امکان تبدیل عکس را ندارد.');
        ctx.putImageData(image,0,0);image=sourceCanvas;
      }
      width=image.naturalWidth??image.width;height=image.naturalHeight??image.height;
    }
    canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw Error('مرورگر امکان تبدیل عکس را ندارد.');
    const draw=edge=>{
      const scale=Math.min(1,edge/Math.max(width,height));
      canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    };
    const encode=quality=>new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    draw(o.maxEdge);
    let jpeg=await encode(o.quality);
    if(o.compactThreshold&&jpeg?.size>o.compactThreshold){
      const initialEdge=Math.max(canvas.width,canvas.height);
      const compactEdge=Math.min(initialEdge,Math.max(o.compactMinEdge,Math.round(initialEdge*Math.sqrt(o.compactThreshold/jpeg.size)*1.12)));
      if(compactEdge<initialEdge)draw(compactEdge);
      const compact=await encode(o.compactQuality);if(compact&&compact.size<jpeg.size)jpeg=compact;
    }
    if(!jpeg||jpeg.type!=='image/jpeg'||jpeg.size<1||jpeg.size>o.maxOutputBytes)throw Error('عکس آماده نشد؛ عکس سبک‌تری انتخاب کن.');
    return jpeg;
  }finally{
    image?.close?.();
    if(sourceCanvas)sourceCanvas.width=sourceCanvas.height=0;
    if(canvas)canvas.width=canvas.height=0;
  }
}
