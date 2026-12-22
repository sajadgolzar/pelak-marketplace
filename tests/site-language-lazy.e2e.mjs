import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
// Run from repository root; the test uses the real inline controller and exact published dictionary.
const source=await readFile('index.html','utf8');
const controller=source.match(/<script id="pelak-v546-site-i18n">([\s\S]*?)<\/script>/)[1];
const dictionary=await readFile('pelak-site-language-dictionary.json','utf8');
const server=createServer((req,res)=>{
 if(req.url.startsWith('/pelak-site-language-dictionary.json')){
   res.setHeader('content-type','application/json; charset=utf-8');res.end(dictionary);return;
 }
 res.setHeader('content-type','text/html; charset=utf-8');res.end('<html lang="fa" dir="rtl"><meta charset="utf-8"><select id="pelakSiteLang"><option>fa</option><option>en</option><option>ar</option><option>ka</option></select><p id="sample">منو</p><p id="user" data-pelak-user-text>منو</p><input id="query" placeholder="برند یا مدل"><div id="dynamic"></div></html>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
const u='http://127.0.0.1:'+server.address().port;
try{
 let p=await b.newPage();await p.goto(u);let fetches=0;p.on('request',r=>{if(r.url().includes('dictionary.json'))fetches++});
 await p.evaluate(()=>{window.walks=0;let orig=document.createTreeWalker.bind(document);document.createTreeWalker=(...a)=>{walks++;return orig(...a)};});
 await p.addScriptTag({content:controller});await p.waitForTimeout(100);
 for(let i=0;i<8;i++){await p.evaluate(()=>document.querySelector('#dynamic').append(document.createElement('span')));await p.waitForTimeout(30);}
 assert.equal(await p.evaluate(()=>walks),0);assert.equal(fetches,0);
 for(const l of ['en','ar','ka','fa']){
  await p.evaluate(l=>pelakSetSiteLanguage(l),l);await p.waitForTimeout(80);
  const r=await p.evaluate(()=>({lang:document.documentElement.lang,dir:document.documentElement.dir,label:document.getElementById('sample').textContent,user:document.getElementById('user').textContent,select:document.getElementById('pelakSiteLang').value,ph:document.getElementById('query').placeholder}));
  assert.equal(r.lang,l);assert.equal(r.select,l);assert.equal(r.dir,l==='fa'||l==='ar'?'rtl':'ltr');assert.equal(r.user,'منو');assert.equal(r.label==='منو',l==='fa');assert.equal(r.ph==='برند یا مدل',l==='fa');
 }
 assert.equal(fetches,1);console.log('Persian default: 0 scans and 0 dictionary requests. All three translations, placeholder, and return to Persian pass.');
 await p.close();let q=await b.newPage();await q.goto(u);await q.addScriptTag({content:controller});
 await q.route('**/pelak-site-language-dictionary.json*',async r=>{await new Promise(r=>setTimeout(r,150));await r.abort()});await q.evaluate(()=>{pelakSetSiteLanguage('ar');pelakSetSiteLanguage('fa')});await q.waitForTimeout(350);assert.equal(await q.evaluate(()=>pelakSiteLanguage()),'fa');await q.evaluate(()=>pelakSetSiteLanguage('en'));assert.equal(await q.evaluate(()=>pelakSiteLanguage()),'fa');console.log('Dictionary failure stays Persian; stale switch cannot overwrite latest language.');
}finally{await b.close();server.close();}
