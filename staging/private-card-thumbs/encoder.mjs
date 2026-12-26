// Runtime-agnostic, exact pinned magick-wasm dependency injected after initialization.
export function makeEncoder({ImageMagick,MagickImage,MagickReadSettings,MagickFormat,MagickGeometry,ResourceLimits}){
 ResourceLimits.width=4096n;ResourceLimits.height=4096n;ResourceLimits.area=6000000n;ResourceLimits.memory=100663296n;ResourceLimits.maxMemoryRequest=67108864n;ResourceLimits.disk=0n;ResourceLimits.listLength=2n;ResourceLimits.maxProfileSize=1048576n;
 return (bytes,width)=>{
  if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>5*1024*1024||![320,400].includes(width))throw Error('unsupported source');
  const str=(i,n)=>String.fromCharCode(...bytes.slice(i,i+n));
  // Restrict to actual JPEG/PNG/WEBP magic and force decoder; reject animated formats.
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const png=bytes[0]===137&&str(1,3)==='PNG'&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10;
  const webp=str(0,4)==='RIFF'&&str(8,4)==='WEBP';
  if(!jpeg&&!png&&!webp)throw Error('unsupported source');
  // No animation/multiframe. For WebP the VP8X flag bit 1 denotes animation.
  if(webp&&str(12,4)==='VP8X'&&(bytes[20]&2))throw Error('animated image');
  if(png){for(let p=8;p+12<=bytes.length;){const n=new DataView(bytes.buffer,bytes.byteOffset+p,4).getUint32(0);if(n>bytes.length-p-12)throw Error('invalid PNG');const type=str(p+4,4);if(type==='acTL')throw Error('animated image');p+=12+n;if(type==='IEND')break;}}
  const settings=new MagickReadSettings({format:jpeg?MagickFormat.Jpeg:png?MagickFormat.Png:MagickFormat.WebP,frameCount:1});
  const probe=MagickImage.create();try{probe.ping(bytes,settings);if(probe.width<1||probe.height<1||probe.width>4096||probe.height>4096||probe.width*probe.height>6000000)throw Error('source dimensions');}finally{probe.dispose()}
  return ImageMagick.read(bytes,settings,img=>{
   img.autoOrient();if(Math.max(img.width,img.height)>width)img.resize(new MagickGeometry(width,width));
   img.strip();img.quality=68;
   const out=img.write(MagickFormat.WebP,b=>Uint8Array.from(b));
   if(out.byteLength<20||out.byteLength>(width===320?65536:98304))throw Error('preview size');
   return out;
  })
 }
}
