import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const temp=await mkdtemp(resolve(tmpdir(),'pelak-qa-'));
const chrome=spawn(process.env.CHROME??'/tmp/pelak-pilot-chrome/chrome-headless-shell-linux64/chrome-headless-shell',['--no-sandbox','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+temp,'about:blank'],{stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let socket;
try{
 let file='';for(let i=0;i<100&&!file;i++){try{file=await readFile(resolve(temp,'DevToolsActivePort'),'utf8')}catch{await wait(30)}}
 assert.ok(file);const port=file.split('\n')[0];
 const [tab]=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 let serial=0;const waiting=new Map();const errors=[];
 socket.onmessage=event=>{const x=JSON.parse(event.data);if(x.id&&waiting.has(x.id)){const f=waiting.get(x.id);waiting.delete(x.id);f(x);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.exception?.description??x.params.exceptionDetails.text);};
 const c=(method,params={})=>new Promise(r=>{const id=++serial;waiting.set(id,r);socket.send(JSON.stringify({id,method,params}));});
 await c('Runtime.enable');
 for(const width of [390,1365]){
  await c('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await c('Page.navigate',{url:'http://127.0.0.1:18473/category-ticker-qa.html?width='+width});
  let result='';
  for(let i=0;i<100;i++){await wait(95);const x=await c('Runtime.evaluate',{expression:'document.body?.dataset.result',returnByValue:true});result=x.result?.result?.value;if(result)break;}
  assert.equal(result,'pass:12',errors.join(';'));
  console.log('PASS '+width+'px browser: category selection, one-item motion, swipe, safe fallback and stale-response guard');
 }
}finally{socket?.close();chrome.kill();await wait(200);await rm(temp,{recursive:true,force:true});}
