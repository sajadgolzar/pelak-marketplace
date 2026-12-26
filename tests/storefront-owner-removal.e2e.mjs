import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {createServer} from 'node:http';import path from 'node:path';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium';
const fixture=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><html dir=rtl lang=fa><section id="owner"></section><script type=module>
import {mountStorefrontOwner} from '/staging/category-listings/pelak-storefronts.mjs';
let actor='owner',published=true,fail=false,calls=0;
const row={id:'11111111-2222-4333-8444-555555555555',owner_id:'owner',category:'business',trade_key:'craftshop',name:'فروشگاه آزمایشی',city:'رشت',status:'returned',avatar_path:null,share_verified_phone:true};
const db={auth:{getUser:async()=>({data:{user:{id:actor,phone:'989999999999',phone_confirmed_at:'2025-01-01'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(table){let q={select:()=>q,eq:()=>q,limit:()=>q,maybeSingle:async()=>({data:table==='pelak_public_category_storefronts'?(published?{id:row.id,avatar_path:null}:null):table==='pelak_storefront_drafts'?{...row}:null}),then:(yes,no)=>Promise.resolve({data:[],error:null}).then(yes,no)};return q;},
rpc:async(name,p)=>{if(name==='pelak_owner_remove_storefront_v1'){calls++;if(fail||actor!==row.owner_id||!published||p.p_id!==row.id)return {error:{message:'fixture denied'}};published=false;row.status='returned';return {data:true,error:null};}return {data:name==='pelak_storefront_revision_ready_v1',error:null};},
storage:{from:()=>({})}};
mountStorefrontOwner(document.getElementById('owner'),db,{category:'business'});
window.fix={get calls(){return calls},get published(){return published},fail:v=>fail=v,actor:v=>actor=v};
</script>`;
const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/'){res.setHeader('content-type','text/html;charset=utf-8');return res.end(fixture);}
 try{const f=path.resolve(process.cwd(),'.'+u.pathname);if(!f.startsWith(process.cwd()+'/'))throw Error();res.setHeader('content-type',f.endsWith('.mjs')||f.endsWith('.js')?'text/javascript':'application/json');return res.end(await readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await PW[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
try{for(const width of [320,390,1365]){const p=await browser.newPage({viewport:{width,height:844}}),errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);const b=p.getByRole('button',{name:'حذف فروشگاه',exact:true});await b.waitFor();
 p.once('dialog',d=>d.dismiss());await b.click();assert.equal(await p.evaluate(()=>fix.calls),0);
 await p.evaluate(()=>fix.fail(true));p.once('dialog',d=>d.accept());await b.click();await p.getByText("حذف فروشگاه تأیید نشد؛ وضعیت را دوباره بررسی کن.",{exact:true}).waitFor();assert(await p.evaluate(()=>fix.published));
 await p.evaluate(()=>{fix.fail(false);fix.actor('other');});p.once('dialog',d=>d.accept());await b.click();await p.getByText('حساب کاربری تغییر کرده است.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fix.calls),1);
 await p.evaluate(()=>fix.actor('owner'));p.once('dialog',d=>d.accept());await b.click();await p.getByText('فروشگاه از نمایش عمومی خارج شد؛ درخواست حذف ثبت شد.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>fix.published),false);assert.equal(await b.count(),0);assert.deepEqual(errs,[]);await p.close();}console.log('PASS owner store withdrawal of live revision, confirmation, network failure, account check, three widths');
}finally{await browser.close();server.close();}
