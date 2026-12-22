// One conversion per worker, created only after native HEIF decoding fails.
// The self-hosted, replaceable LGPL decoder is pinned; see vendor/LIBHEIF-SOURCE.md.
import buildLibheif from './vendor/libheif-1.23.7.mjs';

const MAX_FILE_BYTES=12*1024*1024;
const MAX_PIXELS=50_000_000;
const MAX_SIDE=12000;

// Check image property extents before the decoder allocates its RGBA output.
// Keep the parser restricted to the known ISO BMFF metadata containers;
// the decoder performs the actual codec/container validation.
export function checkHeifExtents(buffer,maxPixels) {
  const view=new DataView(buffer);
  let boxes=0;
  const scan=(start,end,depth)=>{
    if(depth>4)throw Error('format');
    let offset=start;
    while(offset<end){
      if(++boxes>4096||end-offset<8)throw Error('format');
      const type=String.fromCharCode(...new Uint8Array(buffer,offset+4,4));
      let size=view.getUint32(offset),header=8;
      if(size===1){
        if(end-offset<16)throw Error('format');
        const hi=view.getUint32(offset+8),lo=view.getUint32(offset+12);
        if(hi!==0)throw Error('format');
        size=lo;header=16;
      }else if(size===0){size=end-offset;}
      if(size<header||size>end-offset)throw Error('format');
      const body=offset+header,next=offset+size;
      if(type==='meta'){
        if(next-body<4)throw Error('format');
        scan(body+4,next,depth+1);
      }else if(type==='iprp'||type==='ipco'){
        scan(body,next,depth+1);
      }else if(type==='ispe'){
        if(next-body<12)throw Error('format');
        const w=view.getUint32(body+4),h=view.getUint32(body+8);
        if(!w||!h||w>MAX_SIDE||h>MAX_SIDE||w*h>maxPixels)throw Error('dimensions');
      }
      offset=next;
    }
  };
  scan(0,buffer.byteLength,0);
}

self.onmessage=async({data})=>{
  let decoder,images,libheif;
  try{
    const {buffer,maxPixels,maxEdge}=data??{};
    if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<16||buffer.byteLength>MAX_FILE_BYTES)throw Error('format');
    if(!Number.isSafeInteger(maxPixels)||maxPixels<1||maxPixels>MAX_PIXELS||!Number.isSafeInteger(maxEdge)||maxEdge<1||maxEdge>4096)throw Error('format');
    checkHeifExtents(buffer,maxPixels);
    libheif=await buildLibheif();
    decoder=new libheif.HeifDecoder();
    images=decoder.decode(new Uint8Array(buffer));
    if(!Array.isArray(images)||!images.length||images.length>64)throw Error('format');
    const image=images.find(x=>x.is_primary())??images[0];
    const width=image.get_width(),height=image.get_height();
    if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>MAX_SIDE||height>MAX_SIDE||width*height>maxPixels)throw Error('dimensions');
    const rgba={width,height,data:new Uint8ClampedArray(width*height*4)};
    const decoded=await new Promise((resolve,reject)=>image.display(rgba,x=>x?resolve(x):reject(Error('decode'))));
    if(typeof createImageBitmap==='function'&&typeof ImageData==='function'){
      try{
        const scale=Math.min(1,maxEdge/Math.max(width,height));
        const bitmap=await createImageBitmap(new ImageData(decoded.data,width,height),{resizeWidth:Math.max(1,Math.round(width*scale)),resizeHeight:Math.max(1,Math.round(height*scale)),resizeQuality:'high'});
        self.postMessage({bitmap},[bitmap]);return;
      }catch{/* fallback to transferred RGBA where resizing bitmaps is unavailable */}
    }
    self.postMessage({width,height,rgba:decoded.data.buffer},[decoded.data.buffer]);
  }catch(error){
    const reason=error?.message;
    self.postMessage({error:reason==='dimensions'?'dimensions':reason==='format'?'format':'decode'});
  }finally{
    try{for(const image of images??[])image.free();}catch{}
    try{if(decoder?.decoder)libheif.heif_context_free(decoder.decoder);}catch{}
  }
};
