// Run only after authenticating the signed Auth webhook.
// Return false on quota denial; throw on infrastructure failure. Never log inputs.
export async function reserveSms({phone,eventId,provider,url,serviceKey,hashSecret,fetcher=fetch}) {
  if(!/^\+989\d{9}$/.test(phone)||typeof eventId!=="string"||!eventId||eventId.length>256||!url||!serviceKey||!hashSecret)throw new Error("SMS guard unavailable");
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(hashSecret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
  const p_phone_key=await hash("pelak-sms-phone:"+phone);
  const p_event_key=await hash("pelak-sms-event:"+provider+":"+eventId);
  const endpoint=new URL("/rest/v1/rpc/pelak_reserve_sms_send",url);
  if(endpoint.protocol!=="https:")throw new Error("SMS guard unavailable");
  const result=await fetcher(endpoint,{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({p_phone_key,p_event_key}),signal:AbortSignal.timeout(1400)});
  if(!result.ok)throw new Error("SMS guard unavailable");
  const allowed=await result.json();
  if(typeof allowed!=="boolean")throw new Error("SMS guard unavailable");
  return allowed;
}

