import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { reserveSms } from "./rate-guard.mjs";
import { createHandler } from "./handler.mjs";

Deno.serve(createHandler({
  getEnv: (name: string) => Deno.env.get(name),
  verify: (secret: string, raw: string, headers: Headers) =>
    new Webhook(secret.replace(/^v1,whsec_/, "")).verify(raw, Object.fromEntries(headers)),
  reserve: reserveSms,
  report: event => console.warn("pelak_ippanel_provider", JSON.stringify(event)),
}));
