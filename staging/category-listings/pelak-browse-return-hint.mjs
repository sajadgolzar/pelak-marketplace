// Public-only resume hint. No rows, URLs, credentials, query text or account identifiers.
export const RESUME_HINT_KEY='pelak_public_all_return_v1';
const MAX_AGE=120000,MAX_OFFSET=2000;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PUBLIC_KINDS=new Set(['auto','motor','parts','services','property','car_wanted']);
export function validPublicResumeAnchor({key,kind,offset}={}){
 const m=/^(car|catalog):(.+)$/i.exec(String(key??''));return Boolean(m&&UUID.test(m[2])&&PUBLIC_KINDS.has(kind)&&(kind==='auto'?(m[1]==='car'):(m[1]==='catalog'))&&Number.isInteger(offset)&&Math.abs(offset)<=MAX_OFFSET);
}
export function makePublicResumeHint(anchor,now=Date.now()){
 if(!Number.isFinite(now)||!validPublicResumeAnchor(anchor))return null;
 return {v:1,t:now,key:anchor.key,kind:anchor.kind,offset:anchor.offset};
}
export function decodePublicResumeHint(raw,navigationType,now=Date.now()){
 if(navigationType!=='back_forward'||typeof raw!=='string'||raw.length>300)return null;
 try{const h=JSON.parse(raw);if(h?.v!==1||!Number.isFinite(h.t)||h.t>now||now-h.t>MAX_AGE||!validPublicResumeAnchor(h))return null;
 return {v:1,t:h.t,key:h.key,kind:h.kind,offset:h.offset};}catch{return null;}
}
