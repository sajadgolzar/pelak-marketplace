import { createHandler, createSandboxGateway } from "./core.mjs";

const enabled = Deno.env.get("PELAK_PAYMENT_SANDBOX") === "on";
const base = Deno.env.get("SUPABASE_URL");
const anon = Deno.env.get("SUPABASE_ANON_KEY");
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const gateway = enabled && base && anon && service ? createSandboxGateway({
  merchantId: Deno.env.get("PELAK_PAYMENT_SANDBOX_MERCHANT"),
  callback: Deno.env.get("PELAK_PAYMENT_SANDBOX_CALLBACK"),
}) : null;

Deno.serve(createHandler({
  enabled: Boolean(gateway),
  gateway,
  async identify(authorization: string | null) {
    if (!authorization?.startsWith("Bearer ")) return null;
    const r = await fetch(base + "/auth/v1/user", {
      headers: { apikey: anon ?? "", Authorization: authorization },
      signal: AbortSignal.timeout(5000),
    });
    return r.ok ? (await r.json())?.id : null;
  },
  async rpc(method: string, data: Record<string, unknown>) {
    const r = await fetch(base + "/rest/v1/rpc/pelak_sandbox_checkout_" + method, {
      method: "POST",
      headers: { apikey: service ?? "", Authorization: "Bearer " + service, "Content-Type": "application/json" },
      body: JSON.stringify(data), signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error("checkout_store_unavailable");
    return await r.json();
  },
}));
