// Private draft alternative: existing authorized signed 320/400 transformation, no new encoder.
// Never enable on hosted Free plan merely because existing public relay works; billing approval required.
const ALLOWED=new Set(['car-images','pelak-category-photos']);
const ascii=(b,o,n)=>String.fromCharCode(...b.subarray(o,o+n));
const validPath=p=>typeof p==='string'&&p.length>0&&p.length<=512&&p.split('/').every(s=>s.trim()&&s!=='.'&&s!=='..'&&!/[\\\\?#\u0000-\u001f]/.test(s));
function checkWebp(b,max){
 if(!(b instanceof Uint8Array)||b.length<20||ascii(b,0,4)!=='RIFF'||ascii(b,8,4)!=='WEBP')return false;
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);if(d.getUint32(4,true)+8!==b.length)return false;
 let size=null,canvas=null,images=0;
 const dim=(w,h)=>w>0&&h>0&&w<=max&&h<=max;
 for(let p=12;p<b.length;){
  if(p+8>b.length)return false;const tag=ascii(b,p,4),n=d.getUint32(p+4,true),o=p+8,end=o+n;
  if(end>b.length||end+(n%2)>b.length)return false;
  // Metadata, animation or unsupported chunks are intentionally rejected rather than preserved.
  if(['EXIF','XMP ','ICCP','ANIM','ANMF'].includes(tag))return false;
  if(tag==='VP8X'){if(n!==10||canvas||b[o]&~16)return false;
   canvas=[1+b[o+4]+256*b[o+5]+65536*b[o+6],1+b[o+7]+256*b[o+8]+65536*b[o+9]];}
  else if(tag==='VP8 '){if(n<10||b[o]&1||b[o+3]!==157||b[o+4]!==1||b[o+5]!==42)return false;
   size=[d.getUint16(o+6,true)&16383,d.getUint16(o+8,true)&16383];images++;}
  else if(tag==='VP8L'){if(n<5||b[o]!==47)return false;const v=d.getUint32(o+1,true);if(v>>>29)return false;size=[1+(v&16383),1+((v>>>14)&16383)];images++;}
  else if(tag!=='ALPH')return false;
  p=end+(n%2);
 }
 return images===1&&size&&dim(...size)&&(!canvas||canvas[0]===size[0]&&canvas[1]===size[1]);
}
async function bounded(response,limit){
 const ct=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(!response.ok||ct!=='image/webp'||Number(response.headers.get('content-length'))>limit||!response.body)throw Error('transform unavailable');
 const reader=response.body.getReader(),out=new Uint8Array(limit);let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(length+value.length>limit){await reader.cancel();throw Error('transform size');}out.set(value,length);length+=value.length}}
 finally{reader.releaseLock()}
 return out.slice(0,length);
}
export function makeSignedTransform({origin,key,fetcher=fetch}={}){
 const trusted=new URL(origin);
 if(trusted.protocol!=='https:'||trusted.username||trusted.password||trusted.pathname!=='/'||trusted.search||trusted.hash||typeof key!=='string'||!key)throw Error('invalid private transform config');
 return async(source,width,deadlineMs=8000)=>{
  if(!ALLOWED.has(source?.source_bucket)||!validPath(source.source_path)||![320,400].includes(width))throw Error('invalid private transform source');
  const obj=source.source_path.split('/').map(encodeURIComponent).join('/'),base=trusted.origin+'/storage/v1',path='/render/image/sign/'+source.source_bucket+'/'+obj;
  const signal=AbortSignal.timeout(Math.max(1,Math.min(8000,deadlineMs)));
  const response=await fetcher(base+'/object/sign/'+source.source_bucket+'/'+obj,{method:'POST',redirect:'error',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),'Content-Type':'application/json'},body:JSON.stringify({expiresIn:120,transform:{width,height:width,quality:68,resize:'contain'}}),signal});
  if(!response.ok||!response.body)throw Error('sign unavailable');
  const rr=response.body.getReader(),buf=new Uint8Array(4096);let total=0;try{for(;;){const {done,value}=await rr.read();if(done)break;if(total+value.length>buf.length){await rr.cancel();throw Error('invalid sign reply');}buf.set(value,total);total+=value.length}}finally{rr.releaseLock()}
  const signed=JSON.parse(new TextDecoder().decode(buf.subarray(0,total))).signedURL;
  if(typeof signed!=='string'||!signed.startsWith(path+'?'))throw Error('invalid signed route');
  const url=new URL(base+signed);
  if(url.origin!==trusted.origin||url.pathname!=='/storage/v1'+path||url.hash||!url.searchParams.get('token')||[...url.searchParams.keys()].some(k=>k!=='token')||url.searchParams.getAll('token').length!==1)throw Error('invalid signed route');
  // The token is short-lived and opaque; never return it or attach service credentials to media GET.
  const media=await fetcher(url.href,{method:'GET',redirect:'error',headers:{Accept:'image/webp'},signal});
  const bytes=await bounded(media,width===320?65536:98304);
  if(!checkWebp(bytes,width))throw Error('unverified thumbnail dimensions or metadata');
  return bytes;
 }
}
export {checkWebp};
