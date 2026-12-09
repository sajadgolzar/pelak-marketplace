const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const AUTHORITY = /^S[A-Za-z0-9]{35}$/;
const SANDBOX = 'https://sandbox.zarinpal.com';
const response = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const validAmount = (value) => Number.isSafeInteger(value) && value >= 10000 && value <= 2147483647;
const checkoutURL = (authority) => {
  if (typeof authority !== 'string' || !AUTHORITY.test(authority)) throw Error('invalid_authority');
  return SANDBOX + '/pg/StartPay/' + authority;
};

export function createSandboxGateway({ merchantId, callback, fetcher = fetch }) {
  if (!UUID.test(merchantId || '')) throw Error('sandbox_merchant_invalid');
  const callbackUrl = new URL(callback);
  if (callbackUrl.protocol !== 'https:' || callbackUrl.username || callbackUrl.password ||
      callbackUrl.search || callbackUrl.hash ||
      !callbackUrl.pathname.endsWith('/pelak-listing-payment/callback')) throw Error('sandbox_callback_invalid');
  const paymentCall = async (action, data) => {
    const reply = await fetcher(SANDBOX + '/pg/v4/payment/' + action + '.json', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ merchant_id: merchantId, ...data })
    });
    if (!reply.ok) throw Error('sandbox_http_error');
    return (await reply.json())?.data;
  };
  return {
    async start(amount) {
      if (!validAmount(amount)) throw Error('invalid_amount');
      const payload = await paymentCall('request', { amount, currency: 'IRR', callback_url: callbackUrl.href,
        description: 'آزمایش درگاه پلاک — بدون پرداخت واقعی' });
      if (payload?.code !== 100) throw Error('sandbox_request_rejected');
      checkoutURL(payload.authority);
      return payload.authority;
    },
    async verify(authority, amount) {
      checkoutURL(authority);
      if (!validAmount(amount)) throw Error('invalid_amount');
      const payload = await paymentCall('verify', { authority, amount });
      // Code 101 alone is not proof of a reference. Record only a verified receipt
      // actually returned for this authority and amount.
      const ref = payload?.ref_id;
      const reference = typeof ref === 'number' && Number.isSafeInteger(ref) ? String(ref)
        : typeof ref === 'string' ? ref : '';
      return [100, 101].includes(payload?.code) && /^[0-9]{1,24}$/.test(reference) ? reference : null;
    }
  };
}

export function createHandler({ enabled, identify, rpc, gateway }) {
  return async (request) => {
    if (!enabled) return response({ error: 'sandbox_disabled' }, 503);
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname.endsWith('/start')) {
      const owner = await identify(request.headers.get('authorization')).catch(() => null);
      if (!owner || !UUID.test(owner)) return response({ error: 'auth_required' }, 401);
      const data = await request.json().catch(() => null);
      if (!data || !UUID.test(data.listing_id || '') || !UUID.test(data.request_id || '') ||
          !['vip', 'pro'].includes(data.plan)) return response({ error: 'invalid_request' }, 400);
      let order;
      try {
        order = await rpc('start', { p_owner: owner, p_listing: data.listing_id,
          p_plan: data.plan, p_request: data.request_id });
      } catch {
        return response({ error: 'checkout_unavailable' }, 409);
      }
      if (!order?.id) return response({ error: 'checkout_unavailable' }, 409);
      if (order.state === 'checkout_ready') return response({ checkout_url: checkoutURL(order.authority), sandbox: true });
      if (!order.created) return response({ state: order.state, sandbox: true }, order.state === 'verified' ? 200 : 409);
      try {
        const authority = await gateway.start(order.amount_irr);
        const redirect = checkoutURL(authority);
        if (!await rpc('bind', { p_id: order.id, p_authority: authority })) throw Error('bind_failed');
        return response({ checkout_url: redirect, sandbox: true });
      } catch {
        // An authority is never shown to the user until its order binding is persisted.
        await rpc('fail_start', { p_id: order.id }).catch(() => {});
        return response({ error: 'sandbox_gateway_unavailable', sandbox: true }, 502);
      }
    }
    if (request.method === 'GET' && url.pathname.endsWith('/callback')) {
      const authority = url.searchParams.get('Authority');
      if (!AUTHORITY.test(authority || '') || url.searchParams.get('Status') !== 'OK')
        return response({ state: 'not_verified', sandbox: true });
      try {
        const order = await rpc('lookup', { p_authority: authority });
        if (!order) return response({ state: 'not_verified', sandbox: true });
        if (order.state === 'verified') return response({ state: 'verified', sandbox: true });
        if (order.state !== 'checkout_ready') return response({ state: 'not_verified', sandbox: true });
        const reference = await gateway.verify(authority, order.amount_irr);
        if (!reference) return response({ state: 'not_verified', sandbox: true });
        const accepted = await rpc('record_verification', { p_id: order.id, p_authority: authority,
          p_amount: order.amount_irr, p_reference: reference });
        return response({ state: accepted ? 'verified' : 'not_verified', sandbox: true });
      } catch {
        return response({ state: 'verification_pending', sandbox: true }, 502);
      }
    }
    return response({ error: 'not_found' }, 404);
  };
}
