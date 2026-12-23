import {detail} from './pelak-public-ads.mjs';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

// Reuse the production app shell on a canonical vehicle link, but only after
// the existing public SEO handler proves this exact listing is still public.
// Keep the original, safe SSR response if the hosting adapter lacks static assets.
export async function vehicleSharedDetail(request,id,assets,fetcher,now){
 const seo=await detail(request,id,fetcher,now);
 if(seo.status!==200||!UUID.test(String(id))||typeof assets?.fetch!=='function')return seo;
 try{
  const path=new URL(request.url).pathname;
  if(path.toLowerCase()!=='/ads/'+id.toLowerCase()+'/'&&path.toLowerCase()!=='/ads/'+id.toLowerCase())return seo;
  const asset=await assets.fetch(new Request(new URL('/index.html',request.url),{method:'GET'}));
  if(!asset.ok||!asset.headers.get('Content-Type')?.includes('text/html'))return seo;
  const app=await asset.text(),source=await seo.clone().text();
  const head=source.match(/<head>([\s\S]*?)<\/head>/i)?.[1],main=source.match(/<main>([\s\S]*?)<\/main>/i)?.[1];
  if(!head||!main||!app.includes('id="pelak-shared-entry-gate"')||!app.includes('id="pelakSharedEntry"')||!app.includes('window.pelakCanonicalListingId'))return seo;
  const tags=[...head.matchAll(/<title>[\s\S]*?<\/title>|<meta\s+name="description"[^>]*>|<meta\s+property="og:(?:site_name|title|description|url|image)"[^>]*>|<link\s+rel="canonical"[^>]*>/gi)].map(m=>m[0]);
  if(tags.length!==8)return seo;
  const split=app.indexOf('</head>');if(split<0)return seo;
  let appHead=app.slice(0,split),body=app.slice(split);
  if(!appHead.includes('<head>')||!body.includes('<body>')||/<base\b/i.test(appHead))return seo;
  appHead=appHead.replace(/<title>[\s\S]*?<\/title>|<meta\b(?=[^>]*\bname="description")[^>]*>|<meta\b(?=[^>]*\bproperty="og:(?:site_name|title|description|url|image)")[^>]*>|<link\b(?=[^>]*\brel="canonical")[^>]*>/gi,'');
  // Relative resources in the app still resolve from the root at /ads/{id}/.
  appHead=appHead.replace('<head>',()=>'<head><base href="/">'+tags.join('')+'<script id="pelak-canonical-listing">window.pelakCanonicalListingId='+JSON.stringify(id.toLowerCase())+';</script>');
  // Meaningful HTML, same title/image/canonical and an available manual path for
  // clients without JS. JS-enabled clients retain the normal shared-entry gate.
  body=body.replace('<body>',()=>'<body><noscript id="pelak-canonical-noscript"><style>body>:not(#pelak-canonical-noscript){display:none!important}</style><main style="max-width:760px;margin:auto;padding:16px">'+main+'</main></noscript>');
  const headers=new Headers(seo.headers);headers.set('Cache-Control','no-store');
  for(const name of ['Content-Length','Content-Encoding','ETag','Last-Modified'])headers.delete(name);
  return new Response(appHead+body,{status:200,headers});
 }catch{return seo;}
}
