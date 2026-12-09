import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { reserveSms } from "./rate-guard.mjs";
import { signedSmsDestination } from "./destination.mjs";
// Dedicated SMS.ir hook, independent of the existing send-sms provider.
// Only signed Supabase Auth webhook requests can send OTPs.
Deno.serve(async (req: Request) => {
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
  if(req.method!=="POST")return reply({error:{http_code:405,message:"Method not allowed"}},405);
  const secret=Deno.env.get("PELAK_SMSIR_HOOK_SECRET");
  const apiKey=Deno.env.get("SMSIR_API_KEY");
  const template=Number(Deno.env.get("SMSIR_TEMPLATE_ID"));
  const param=Deno.env.get("SMSIR_OTP_PARAMETER");
  if(!secret||!apiKey||!Number.isSafeInteger(template)||template<=0||!param||!/^[A-Za-z0-9_]{1,50}$/.test(param))
    return reply({error:{http_code:503,message:"SMS not configured"}},503);
  let event:{user?:{phone?:string;new_phone?:string};sms?:{otp?:string;phone?:string}};
  try {
    const raw=await req.text();
    if(raw.length>65536)return reply({error:{http_code:400,message:"Invalid request"}},400);
    event=new Webhook(secret.replace(/^v1,whsec_/,"")).verify(raw,Object.fromEntries(req.headers)) as typeof event;
  }catch{return reply({error:{http_code:401,message:"Invalid signature"}},401)}
  const phone=signedSmsDestination(event).trim();
  const match=phone.match(/^(?:\+98|98|0098|0)?(9\d{9})$/);
  const otp=String(event.sms?.otp??"");
  if(!match||!/^\d{6}$/.test(otp))return reply({error:{http_code:400,message:"Invalid phone or OTP"}},400);
  try {
    const allowed=await reserveSms({phone:"+98"+match[1],eventId:req.headers.get("webhook-id")||"",provider:"smsir",
      url:Deno.env.get("SUPABASE_URL"),serviceKey:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
      hashSecret:Deno.env.get("PELAK_SMSIR_HOOK_SECRET")||secret});
    if(!allowed)return reply({error:{http_code:429,message:"Too many SMS requests. Please try again later."}},429);
  }catch{return reply({error:{http_code:503,message:"SMS temporarily unavailable"}},503)}
  try{
    const response=await fetch("https://api.sms.ir/v1/send/verify",{
      method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json","X-API-KEY":apiKey},
      body:JSON.stringify({mobile:"0"+match[1],templateId:template,parameters:[{name:param,value:otp}]}),
      signal:AbortSignal.timeout(3500)
    });
    const data=await response.json();
    if(!response.ok||Number(data?.status)!==1)return reply({error:{http_code:502,message:"SMS provider rejected request"}},502);
    return reply({});
  }catch{return reply({error:{http_code:502,message:"SMS provider unavailable"}},502)}
});
