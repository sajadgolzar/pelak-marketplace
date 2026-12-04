import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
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
  let event:{user?:{phone?:string};sms?:{otp?:string}};
  try {
    const raw=await req.text();
    if(raw.length>65536)return reply({error:{http_code:400,message:"Invalid request"}},400);
    event=new Webhook(secret.replace(/^v1,whsec_/,"")).verify(raw,Object.fromEntries(req.headers)) as typeof event;
  }catch{return reply({error:{http_code:401,message:"Invalid signature"}},401)}
  const phone=String(event.user?.phone??"").trim();
  const match=phone.match(/^(?:\+98|98|0098|0)?(9\d{9})$/);
  const otp=String(event.sms?.otp??"");
  if(!match||!/^\d{6}$/.test(otp))return reply({error:{http_code:400,message:"Invalid phone or OTP"}},400);
  try{
    const response=await fetch("https://api.sms.ir/v1/send/verify",{
      method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json","X-API-KEY":apiKey},
      body:JSON.stringify({mobile:"0"+match[1],templateId:template,parameters:[{name:param,value:otp}]}),
      signal:AbortSignal.timeout(3500)
    });
    let data: {status?:unknown}|null=null;
    try{data=await response.json();}catch{console.warn("smsir_non_json",JSON.stringify({httpStatus:response.status}));return reply({error:{http_code:502,message:"SMS provider invalid response"}},502);}
    const providerStatus=Number(data?.status);
    if(!response.ok||providerStatus!==1){console.warn("smsir_rejected",JSON.stringify({httpStatus:response.status,providerStatus:Number.isSafeInteger(providerStatus)&&providerStatus>=0&&providerStatus<=9999?providerStatus:null}));return reply({error:{http_code:502,message:"SMS provider rejected request"}},502);}
    console.info("smsir_accepted",JSON.stringify({httpStatus:response.status}));
    return reply({});
  }catch(e){const name=e instanceof Error?e.name:"Unknown";console.warn("smsir_transport_failed",JSON.stringify({kind:["TimeoutError","AbortError","TypeError","SyntaxError"].includes(name)?name:"Other"}));return reply({error:{http_code:502,message:"SMS provider unavailable"}},502)}
});
