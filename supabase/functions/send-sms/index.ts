
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { reserveSms } from "./rate-guard.mjs";
import { signedSmsDestination } from "./destination.mjs";

Deno.serve(async (req) => {
  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  if (req.method !== "POST") {
    return reply({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("KAVENEGAR_API_KEY");
  const hookSecret = Deno.env.get("SEND_SMS_HOOK_SECRET");

  if (!apiKey || !hookSecret) {
    return reply({ error: "SMS not configured" }, 500);
  }

  let event: {
    user?: { phone?: string; new_phone?: string };
    sms?: { otp?: string; phone?: string };
  };

  try {
    const payload = await req.text();
    const webhook = new Webhook(
      hookSecret.replace(/^v1,whsec_/, "")
    );

    event = webhook.verify(
      payload,
      Object.fromEntries(req.headers)
    ) as typeof event;
  } catch {
    return reply({ error: "Invalid signature" }, 401);
  }

  const rawPhone = signedSmsDestination(event).trim().replace(/[\s()-]/g, "");
  const phone = rawPhone.startsWith("0098")
    ? "+98" + rawPhone.slice(4)
    : rawPhone.startsWith("98")
    ? "+" + rawPhone
    : rawPhone.startsWith("09")
    ? "+98" + rawPhone.slice(1)
    : rawPhone.startsWith("9")
    ? "+98" + rawPhone
    : rawPhone;
  const otp = String(event.sms?.otp ?? "");

  if (!/^\+989\d{9}$/.test(phone)) {
    console.error("SMS hook: invalid phone format", { phoneLength: rawPhone.length });
    return reply({ error: "Invalid phone format" }, 400);
  }
  if (!/^\d{4,8}$/.test(otp)) {
    console.error("SMS hook: invalid OTP format", { otpPresent: Boolean(otp), otpLength: otp.length });
    return reply({ error: "Invalid OTP format" }, 400);
  }

  try {
    const allowed=await reserveSms({phone:phone,eventId:req.headers.get("webhook-id")||"",provider:"kavenegar",
      url:Deno.env.get("SUPABASE_URL"),serviceKey:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
      hashSecret:Deno.env.get("PELAK_SMSIR_HOOK_SECRET")||hookSecret});
    if(!allowed)return reply({error:{http_code:429,message:"Too many SMS requests. Please try again later."}},429);
  }catch{return reply({error:{http_code:503,message:"SMS temporarily unavailable"}},503)}
  const params = new URLSearchParams({
    receptor: "0" + phone.slice(3),
    token: otp,
    template: "pelaklogin",
    type: "sms",
  });

  try {
    const response = await fetch(
      `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params,
        signal: AbortSignal.timeout(3500),
      }
    );

    const result = await response.json();

    if (!response.ok || result?.return?.status !== 200) {
      return reply({ error: "SMS provider failed" }, 502);
    }

    return reply({});
  } catch {
    return reply({ error: "SMS unavailable" }, 502);
  }
});
  
