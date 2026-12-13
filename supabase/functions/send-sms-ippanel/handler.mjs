const IPPANEL_URL = "https://edge.ippanel.com/v1/api/send";
const MAX_BODY_BYTES = 65536;
const PHONE_RE = /^(?:\+98|98|0098|0)?(9\d{9})$/;
const SENDER_RE = /^\+98\d{4,15}$/;
const PATTERN_RE = /^[0-9A-Za-z_-]{4,80}$/;
const OTP_RE = /^\d{6}$/;
const answer = (status, message) =>
  new Response(JSON.stringify(message ? { error: { http_code: status, message } } : {}), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function readCapped(req) {
  if (!req.body || Number(req.headers.get("content-length")) > MAX_BODY_BYTES) throw Error();
  const rdr = req.body.getReader();
  const buf = new Uint8Array(MAX_BODY_BYTES);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await rdr.read();
      if (done) break;
      if (length + value.byteLength > MAX_BODY_BYTES) {
        void rdr.cancel().catch(() => {});
        throw Error();
      }
      buf.set(value, length);
      length += value.byteLength;
    }
  } finally { rdr.releaseLock(); }
  return new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(0, length));
}

export function createHandler({getEnv, verify, reserve, fetcher = fetch, report = () => {}}) {
  return async (req) => {
    if (req.method !== "POST") return answer(405, "Method not allowed");
    // Both routes authenticate the same Supabase Auth hook, so changing only the
    // hook URL is reversible without rotating or exposing the current signing key.
    const secret = getEnv("PELAK_SMSIR_HOOK_SECRET");
    const hashSecret = secret;
    const apiKey = getEnv("IPPANEL_API_KEY")?.trim();
    const pattern = getEnv("IPPANEL_PATTERN_CODE")?.trim() ?? "";
    const from = getEnv("IPPANEL_FROM_NUMBER")?.trim() ?? "";
    if (!secret || !apiKey || !PATTERN_RE.test(pattern) || !SENDER_RE.test(from)) {
      return answer(503, "SMS not configured");
    }
    const eventId = req.headers.get("webhook-id");
    if (!eventId || eventId.length > 256 || !req.headers.get("webhook-signature") ||
        !req.headers.get("webhook-timestamp")) {
      return answer(401, "Invalid signature");
    }
    let raw;
    try { raw = await readCapped(req); } catch { return answer(400, "Invalid request"); }
    let event;
    try { event = await verify(secret, raw, req.headers); } catch { return answer(401, "Invalid signature"); }
    if (getEnv("IPPANEL_SEND_ENABLED") !== "true") return answer(503, "SMS not enabled");
    const match = PHONE_RE.exec(String(event?.user?.phone ?? "").trim());
    // This rollout is for sign-in only. Do not send phone-change or ambiguous OTPs.
    if (event?.user?.new_phone) return answer(400, "Phone change is not enabled");
    if (event?.sms && Object.hasOwn(event.sms, "phone")) {
      const explicit = typeof event.sms.phone === "string" ? PHONE_RE.exec(event.sms.phone.trim()) : null;
      if (!match || !explicit || explicit[1] !== match[1]) return answer(400, "Invalid destination");
    }
    const otp = event?.sms?.otp;
    if (!match || typeof otp !== "string" || !OTP_RE.test(otp)) return answer(400, "Invalid phone or OTP");
    const phone = "+98" + match[1];
    try {
      const allowed = await reserve({
        phone, eventId, provider: "ippanel", hashSecret,
        url: getEnv("SUPABASE_URL"), serviceKey: getEnv("SUPABASE_SERVICE_ROLE_KEY"),
      });
      if (!allowed) return answer(429, "Too many SMS requests. Please try again later.");
    } catch { return answer(503, "SMS temporarily unavailable"); }
    try {
      const upstream = await fetcher(IPPANEL_URL, {
        method: "POST",
        headers: { "Authorization": apiKey, "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ sending_type: "pattern", from_number: from, code: pattern, recipients: [phone], params: { CODE: otp } }),
        redirect: "error",
        signal: AbortSignal.timeout(2600),
      });
      let result;
      try { result = await upstream.json(); }
      catch { report({kind:"non_json", status:upstream.status}); return answer(502, "SMS provider unavailable"); }
      const ids = result?.data?.message_outbox_ids;
      if (!upstream.ok || result?.meta?.status !== true || !Array.isArray(ids) || !ids.length ||
          !ids.every((id) => typeof id === "number" && Number.isSafeInteger(id) && id > 0 ||
                             typeof id === "string" && /^[0-9]+$/.test(id) && !/^0+$/.test(id))) {
        const candidate = result?.meta?.message_code;
        const code = typeof candidate === "string" && /^\d{3}-\d{1,4}$/.test(candidate) ? candidate : null;
        report({kind:"rejected_or_unrecognized", status:upstream.status, code});
        return answer(502, "SMS provider did not accept the request");
      }
      // Provider acknowledgement is not proof of handset delivery. Never log the payload.
      return answer(200);
    } catch (e) {
      report({kind:e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : "transport"});
      return answer(502, "SMS provider unavailable");
    }
  };
}
