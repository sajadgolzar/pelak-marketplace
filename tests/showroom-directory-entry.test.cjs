const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync('showrooms/directory.js','utf8');
const html=fs.readFileSync('showrooms/index.html','utf8');
const home=fs.readFileSync('index.html','utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function setup(responses){
  function node(tag){return {tag,hidden:true,children:[],events:{},attributes:{},
    append(n){this.children.push(n)},replaceChildren(n){this.children=n.children},
    addEventListener(k,f){this.events[k]=f},setAttribute(k,v){this.attributes[k]=v}}}
  const ids={'showroom-status':node('p'),'showroom-cards':node('div'),'showroom-retry':node('button')};
  const calls=[];
  vm.runInNewContext(code,{document:{getElementById:k=>ids[k],createElement:node,createDocumentFragment:()=>node('fragment')},
    AbortController,Intl,setTimeout,clearTimeout,fetch:async(url,options)=>{
      calls.push({url,options});const r=responses.shift();
      return {ok:r!==null,json:async()=>r}
    }});
  return {ids,calls};
}
test('Homepage opens the public directory and registration is a separate voluntary link',()=>{
  assert.match(home, /href="\/showrooms\/"[^>]*><svg[\s\S]*?<span>نمایشگاه مجازی<\/span>/);
  assert.match(html, /<h1 id="showroom-heading">نمایشگاه‌های آنلاین<\/h1><a[^>]+href="\/\?pelakView=dealer-register">ثبت نمایشگاه جدید<\/a>/);
  assert.doesNotMatch(html, /http-equiv="refresh"|<form/);
  assert.match(home, /view==='dealer-register'\|\|view==='dealer-manage'/);
});
test('Uses one anonymous request and makes each public entry a safe, working profile link',async()=>{
  const {ids,calls}=setup([[{slug:'valid-one',name:'<b>نمایشگاه</b>',city:'فومن',cars:2,verified:true},{slug:'valid-one',name:'duplicate'},{slug:'javascript:bad',name:'bad'},{slug:'pending-site',name:'دوم',verified:false}]]);
  await settle();
  assert.equal(calls.length,1);
  assert.match(calls[0].url,/\/rpc\/pelak_public_showroom_directory$/);
  assert.equal(calls[0].options.credentials,'omit');
  assert.match(calls[0].options.headers.apikey,/^sb_publishable_/);
  const links=ids['showroom-cards'].children.map(n=>n.children[0]);
  assert.deepEqual(links.map(l=>l.href),['/?showroom=valid-one','/?showroom=pending-site']);
  assert.equal(links[0].children[0].textContent,'<b>نمایشگاه</b>');
  assert.doesNotMatch(links[1].children.map(n=>n.textContent).join(' '),/تأییدشده/);
  assert.equal(ids['showroom-cards'].attributes['aria-busy'],'false');
});
test('Separates network error, explicit retry, and a valid empty result',async()=>{
  const {ids,calls}=setup([null,[]]);
  await settle();
  assert.equal(ids['showroom-retry'].hidden,false);
  assert.match(ids['showroom-status'].textContent,/ممکن نشد/);
  await ids['showroom-retry'].events.click();
  assert.equal(calls.length,2);
  assert.match(ids['showroom-status'].textContent,/فعلاً نمایشگاه عمومی/);
  assert.equal(ids['showroom-retry'].hidden,true);
});
