// Staged only. Do not copy/deploy or set either feature flag before approval and isolated hosted-runtime QA.
import {createClient} from 'npm:@supabase/supabase-js@2.49.4';
import * as M from 'npm:@imagemagick/magick-wasm@0.0.47';
import {makeServiceAdapter} from './service-adapter.mjs';
import {readThumb,generateOne,cleanupOld} from './core.mjs';
import {makeEncoder} from './encoder.mjs';
const json=(status:number,result:unknown)=>new Response(JSON.stringify(result),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
let init:Promise<ReturnType<typeof makeEncoder>>|null=null;
function workerEncoder(){
 if(!init)init=(async()=>{const wasm=await Deno.readFile(new URL(import.meta.resolve('npm:@imagemagick/magick-wasm@0.0.47/magick.wasm')));await M.initializeImageMagick(wasm);return makeEncoder(M)})();
 return init;
}
function serviceKey(){try{return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||''}catch{return ''}}
Deno.serve(async req=>{
 if(Deno.env.get('PELAK_CARD_THUMBS_ENABLED')!=='1')return json(503,{result:'disabled'});
 const url=Deno.env.get('SUPABASE_URL'),key=serviceKey();if(!url||!key)return json(503,{result:'disabled'});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}),api=makeServiceAdapter(db);
 const path=new URL(req.url).pathname;
 if(path.endsWith('/read'))return readThumb(req,{...api,enabled:true,token:Deno.env.get('PELAK_CARD_THUMB_READ_TOKEN')});
 if(!path.endsWith('/maintenance')||req.method!=='POST'||Deno.env.get('PELAK_CARD_THUMBS_GENERATE')!=='1')return json(404,{result:'not-found'});
 const token=req.headers.get('x-pelak-maintenance-token')||'';
 try{
  if(!/^[a-f0-9]{64}$/.test(token)||!(await api.maintenanceAuthorized(token)))return json(404,{result:'not-found'});
  // One derivative per isolated invocation (hosted runtime CPU quota). Existing hourly retention only invokes once.
  await api.pruneBookkeeping();
  const removed=await cleanupOld({...api,enabled:true});
  const encode=await workerEncoder(),result=await generateOne({...api,enabled:true,encode});
  return json(200,{...result,removed});
 }catch{return json(503,{result:'unavailable'})}
});
