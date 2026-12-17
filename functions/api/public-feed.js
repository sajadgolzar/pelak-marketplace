const ORIGIN = 'https://wzhnkciopeqdbnbknwun.supabase.co';
const KEY = 'sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d';
const PAGE = 9;
const PUBLIC_ORIGINS = new Set(['https://pelakauto.ir','https://pelakauto.com']);
const FIELDS = (
 'id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,' +
 'engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent,expires_at'
).split(',');
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function publicFeed(request, upstream = (url, opts) => fetch(url, opts), now = new Date(), clock = () => performance.now()) {
  const started = clock();
  let upstreamStarted = null;
  let upstreamElapsed = null;
  const requestOrigin = request.headers.get('Origin');
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
    'Vary': 'Origin',
  };
  if (PUBLIC_ORIGINS.has(requestOrigin)) headers['Access-Control-Allow-Origin'] = requestOrigin;
  const reply = (data,status=200)=>{
    // Coarse public latency only. No account, URL, upstream status or payload in diagnostics.
    if(upstreamElapsed !== null){
      const rounded = value => Math.round(Math.max(0, Math.min(60000, value))/10)*10;
      headers['Server-Timing'] = `pelak_feed;dur=${rounded(clock()-started)}, pelak_data;dur=${rounded(upstreamElapsed)}`;
    }
    return new Response(JSON.stringify(data),{status,headers});
  };
  if(request.method!=='GET')return reply({error:'method'},405);
  const snapshot = now.toISOString();
  const endpoint = new URL('/rest/v1/listings', ORIGIN);
  endpoint.search = new URLSearchParams({
    select:FIELDS.join(','), listing_status:'eq.published', order:'created_at.desc,id.desc', limit:String(PAGE+1),
    or:'(expires_at.is.null,expires_at.gt.'+snapshot+')',
  });
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),3400);
  try {
    // Deliberately anonymous. Never forward a caller cookie, token, filters, or arbitrary path.
    upstreamStarted = clock();
    const res = await upstream(endpoint.toString(),{
      method:'GET', redirect:'manual', signal:controller.signal,
      headers:{apikey:KEY,Accept:'application/json'},
    });
    if(!res.ok){upstreamElapsed=clock()-upstreamStarted;return reply({error:'unavailable',reason:'upstream_http'},503);}
    const rows = await res.json();
    upstreamElapsed=clock()-upstreamStarted;
    if(!Array.isArray(rows)||rows.length>PAGE+1||rows.some(row=>!row||!UUID.test(String(row.id))||row.listing_status!=='published'||
      (row.expires_at!=null&&(!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=now.getTime())))) {
      return reply({error:'bad_source'},503);
    }
    const clean = rows.slice(0,PAGE).map(row=>Object.fromEntries(FIELDS.filter(f=>Object.hasOwn(row,f)).map(f=>[f,row[f]])));
    return reply({v:1,snapshot,hasMore:rows.length>PAGE,rows:clean});
  }catch{
    if(upstreamStarted !== null) upstreamElapsed=clock()-upstreamStarted;
    return reply({error:'unavailable',reason:controller.signal.aborted?'timeout':'network'},503);
  }
  finally{clearTimeout(timer);}
}
export const onRequestGet = ({request})=>publicFeed(request);
