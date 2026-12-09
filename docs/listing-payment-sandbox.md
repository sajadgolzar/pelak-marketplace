# PELAK listing payments: sandbox only

Ordinary listing drafts and publication continue under the existing free flow.
This isolated adapter is for optional listing products, not payment for a car.
Production prices have not been set. The migration does not expose customer
payment information, modify existing listings, or fulfil an entitlement.

- External adapter: [Zarinpal sandbox](https://www.zarinpal.com/docs/paymentGateway/sandBox)
  and its [server request and verify contract](https://www.zarinpal.com/docs/paymentGateway/connectToGateway).
- The backend verifies the signed-in seller using Supabase Auth and checks the
  draft/listing belongs to that seller. Amount is picked in the database in IRR.
- The browser is sent to the sandbox only after its single-use authority is
  bound to an order. The callback query string is not proof of payment.
  The server verifies the exact authority and amount, then records an
  idempotent sandbox receipt. The adapter cannot reach any live gateway.
- The database toggle and sandbox plan toggles all start off. Test amounts
  belong only in an isolated database, never on a production plan. No card
  details are collected.
- Run locally with `npm install --no-save --no-package-lock @electric-sql/pglite@0.6.3`
  and `node --test tests/listing-payment-sandbox.test.mjs`.
- On an isolated Supabase project, apply this migration and deploy the sandbox
  only after setting `PELAK_PAYMENT_SANDBOX=on`, a synthetic
  `PELAK_PAYMENT_SANDBOX_MERCHANT` UUID, and
  `PELAK_PAYMENT_SANDBOX_CALLBACK` (the exact HTTPS function callback URL).
  The provider cannot submit a Supabase JWT, so only this function's sandbox
  deployment needs gateway JWT verification off; the start route independently
  verifies caller identity, and callback verification is server-to-server.
  Do not disable auth on any other function. Test checkout from a private fixture.
- Before a *live* rollout: confirm provider/merchant account and its actual
  onboarding requirements, product prices and fulfilment terms, verify callback
  and reconciliation on the approved domain, and explicitly approve opening
  payments. Implement live reconciliation/refunds and entitlement handling
  separately; do not make test receipts fulfil an upgrade or make draft saving
  depend on the paid service.
