// PELAK — native Android FCM worker; server-side only.
// Deploy with Supabase Edge Functions. Scheduled by pg_cron using a Vault header token.
// Requires only PELAK_FIREBASE_SERVICE_ACCOUNT_JSON from the Firebase owner.
// NO secrets belong in website JS, Android APK or GitHub commits.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const enc=new TextEncoder();
function base64url(bytes:Uint8Array):string{
  let input="";
  for(const b of bytes)input+=String.fromCharCode(b);
  return btoa(input).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function encodePayload(value:unknown):string{return base64url(enc.encode(JSON.stringify(value)));}
async function getGoogleAccessToken(account:{client_email:string;private_key:string}):Promise<string>{
  const now=Math.floor(Date.now()/1000);
  const jwtHead=encodePayload({alg:"RS256",typ:"JWT"});
  const jwtBody=encodePayload({
    iss:account.client_email,
    scope:"https://www.googleapis.com/auth/firebase.messaging",
    aud:"https://oauth2.googleapis.com/token",
    iat:now,exp:now+3500,
  });
  const unsigned=jwtHead+"."+jwtBody;
  const pem=account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");
  const data=Uint8Array.from(atob(pem),char=>char.charCodeAt(0));
  const key=await crypto.subtle.importKey("pkcs8",data,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const signature=new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(unsigned)));
  const jwt=unsigned+"."+base64url(signature);
  const response=await fetch("https://oauth2.googleapis.com/token",{
    method:"POST",
    headers:{"content-type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({
      grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion:jwt,
    }),
  });
  if(!response.ok)throw Error("Firebase OAuth token request failed");
  const result=await response.json();
  if(!result.access_token)throw Error("Firebase OAuth response had no access token");
  return String(result.access_token);
}

function label(kind:string):{title:string;body:string}{
  const messages:Record<string,{title:string;body:string}>={
    listing_needs_revision:{title:"آگهی نیازمند اصلاح است",body:"دلیل برگشت را در بخش آگهی‌های من ببینید."},
    listing_published:{title:"آگهی شما منتشر شد",body:"خودروی شما در فهرست آگهی‌های پلاک قرار گرفت."},
    listing_report:{title:"گزارش جدید آگهی",body:"گزارش تازه‌ای در پنل مدیریت پلاک دریافت شد."},
    support_message:{title:"پیام جدید پشتیبانی",body:"برای مشاهده پیام وارد پلاک شوید."},
    listing_message:{title:"پیام جدید درباره خودرو",body:"برای پاسخ وارد پیام‌های پلاک شوید."},
    radar_new_listing:{title:"خودروی موردنظر پیدا شد",body:"برای مشاهده جزئیات به رادار من مراجعه کنید."},
    radar_price_drop:{title:"کاهش قیمت خودرو",body:"خودروی منطبق با رادار شما ارزان‌تر شده است."},
    new_draft:{title:"آگهی جدید برای بررسی",body:"پیش‌نویس جدیدی در پنل مدیریت ثبت شد."},
    listing_revision_request:{title:"درخواست ویرایش آگهی",body:"یک آگهی منتشرشده برای بررسی ویرایش ارسال کرده است."},
  };
  return messages[kind]||{title:"اعلان جدید پلاک",body:"برای مشاهده جزئیات وارد حساب پلاک شوید."};
}
function json(status:number,body:unknown){
  return new Response(JSON.stringify(body),{
    status,headers:{"content-type":"application/json;charset=utf-8","cache-control":"no-store"}
  });
}

Deno.serve(async request=>{
  if(request.method!=="POST")return json(405,{error:"Method not allowed"});
  // This secret is generated inside Supabase Vault and is never stored in source.
  const tokenHeader=request.headers.get("x-pelak-fcm-token")||"";
  if(!/^[a-f0-9]{64}$/.test(tokenHeader))
    return json(401,{error:"Unauthorized"});
  const apiUrl=Deno.env.get("SUPABASE_URL");
  let serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  if(!serviceKey){
    try{serviceKey=String(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||"")}
    catch(_){serviceKey=""}
  }
  if(!apiUrl||!serviceKey)return json(503,{error:"Native push backend unavailable"});
  const client=createClient(apiUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const gate=await client.rpc("pelak_android_dispatch_authorized",{p_token:tokenHeader});
  if(gate.error||gate.data!==true)return json(401,{error:"Unauthorized"});
  const rawAccount=Deno.env.get("PELAK_FIREBASE_SERVICE_ACCOUNT_JSON");
  if(!rawAccount)return json(503,{error:"Firebase service account not configured"});
  let account:{client_email:string;private_key:string;project_id:string};
  try{account=JSON.parse(rawAccount)}catch(_){return json(503,{error:"Invalid Firebase service configuration"})}
  if(account.project_id!=="pelak-ae9f3"||!account.client_email||!account.private_key)
    return json(503,{error:"Firebase project mismatch or incomplete service account"});
  const projectId=account.project_id;
  try{
    const token=await getGoogleAccessToken(account);
    const input=await request.json().catch(()=>({}));
    if(input?.health_only===true)return json(200,{ok:true,firebase_oauth:true,queue_untouched:true});
    const {data:jobs,error:claimError}=await client.rpc("pelak_android_push_claim",{p_limit:25});
    if(claimError)throw Error("Could not claim notification queue");
    let processed=0,failed=0;
    for(const job of jobs||[]){
      let errorText="";
      try{
        const {data:devices,error:deviceError}=await client.from("pelak_android_push_tokens")
          .select("token").eq("user_id",job.recipient_id).limit(15);
        if(deviceError)throw Error("Device lookup failed");
        if(!devices?.length){
          errorText="No registered Android device";
        }
        let accepted=0;
        for(const device of devices||[]){
          const notification=label(String(job.kind||"general"));
          const fcm=await fetch(
            "https://fcm.googleapis.com/v1/projects/"+encodeURIComponent(projectId)+"/messages:send",{
              method:"POST",
              headers:{"authorization":"Bearer "+token,"content-type":"application/json"},
              body:JSON.stringify({
                message:{
                  token:device.token,
                  notification,
                  android:{notification:{channel_id:"pelak_native_alerts"}},
                  data:{kind:String(job.kind||"general"),source_id:String(job.source_id||"")}
                }
              })
            }
          );
          if(!fcm.ok){
            const body=await fcm.text();
            // Remove tokens that Firebase confirms are no longer valid.
            if(fcm.status===404||body.includes("UNREGISTERED")){
              await client.from("pelak_android_push_tokens").delete().eq("token",device.token);
            }else{
              errorText="FCM HTTP "+fcm.status; // Never log or return token data.
            }
          }else{accepted++;}
        }
        if(accepted===0&&!errorText)errorText="No valid Android device";
      }catch(_){errorText="Native push worker delivery error"}
      if(errorText){
        failed++;
        await client.from("pelak_android_push_outbox").update({
          claimed_at:null,last_error:errorText.slice(0,180)
        }).eq("id",job.id);
      }else{
        processed++;
        await client.from("pelak_android_push_outbox").update({
          sent_at:new Date().toISOString(),claimed_at:null,last_error:null
        }).eq("id",job.id);
      }
    }
    return json(200,{ok:true,processed,failed});
  }catch(_){
    return json(502,{error:"FCM dispatch is unavailable; queue will retry"});
  }
});
