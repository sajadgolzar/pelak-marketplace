// Optional strict card only, after the existing car/category publication query succeeds.
// Use fixed existing origin only; env secrets are server-side and MUST NOT be bundled.
const url='https://wzhnkciopeqdbnbknwun.supabase.co/functions/v1/pelak-card-thumbs/read';
export async function tryPrebuiltThumb({enabled=false,token,kind,id,slot,width,fetcher=globalThis.fetch}){
 if(!enabled||typeof token!=='string'||token.length<32||!['car','category'].includes(kind)||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||!Number.isInteger(slot)||slot<1||slot>8||![320,400].includes(width))return null;
 const limit=width===320?65536:98304;
 try{
  const r=await fetcher(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(1500),headers:{'Content-Type':'application/json','x-pelak-card-read-token':token},body:JSON.stringify({kind,id,slot,width})});
  if(r.status===404)return new Response(null,{status:404,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(!r.ok||r.headers.get('Content-Type')!=='image/webp'||Number(r.headers.get('Content-Length'))>limit||!r.body)return null;
  const reader=r.body.getReader(),parts=[];let n=0;try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();return null;}parts.push(value)}}finally{reader.releaseLock()}
  if(n<20)return null;const bytes=new Uint8Array(n);let p=0;for(const b of parts){bytes.set(b,p);p+=b.length;}
  if(String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP'||new DataView(bytes.buffer,4,4).getUint32(0,true)+8!==n)return null;
  return new Response(bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'cross-origin','X-Pelak-Preview-Source':'prebuilt'}});
 }catch{return null}
}
