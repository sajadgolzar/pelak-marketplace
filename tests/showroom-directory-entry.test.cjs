const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync('showrooms/directory.js','utf8');
const html=fs.readFileSync('showrooms/index.html','utf8');
const home=fs.readFileSync('index.html','utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function setup(responses){
  function node(tag){return {tag,hidden:false,children:[],events:{},attributes:{},value:'',clientHeight:1000,scrollHeight:1000,clientWidth:1000,scrollWidth:1000,
    append(...ns){for(const n of ns){if(n.tag==='fragment')this.append(...n.children);else this.children.push(n)}},replaceChildren(...ns){this.children=[];this.append(...ns)},
    addEventListener(k,f){this.events[k]=f},setAttribute(k,v){this.attributes[k]=v},scrollTo(){},contains(n){return n===this}}}
  const ids={'showroom-status':node('p'),'showroom-cards':node('div'),'showroom-retry':node('button'),
    'showroom-rail':node('div'),'showroom-search':node('input'),'showroom-search-wrap':node('label')};
  const doc=node('document');Object.assign(doc,{getElementById:k=>ids[k],createElement:node,createDocumentFragment:()=>node('fragment'),activeElement:null});
  const win=node('window');const Observer=class{observe(){}};win.IntersectionObserver=Observer;
  const calls=[];
  vm.runInNewContext(code,{document:doc,window:win,navigator:{},IntersectionObserver:Observer,matchMedia:()=>({matches:false}),
    AbortController,Intl,setTimeout,clearTimeout,fetch:async(url,options)=>{
      calls.push({url,options});const r=responses.shift();
      return {ok:r!==null,json:async()=>r}
    }});
  return {ids,calls};
}
test('Home opens a separate unified registration; public browse is in the menu',()=>{
  assert.match(home, /href="\/businesses\/\?register=1" id="pelakHomeBusinessRegister"[^>]*><svg[\s\S]*?<span>ثبت کسب‌وکار مجازی<\/span>/);
  assert.match(home, /'business-directory':'\/businesses\/'/);
  const hub=fs.readFileSync("businesses/index.html","utf8");assert.doesNotMatch(hub,/id="pelak-business-register-choice"|id="pelak-business-showrooms"|id="pelak-showroom-hub"/);assert.match(hub,/href="\/businesses\/\?register=1"/);assert.match(hub,/کسب‌وکارهای ثبت‌شده/);
  assert.match(html,/location.replace\("\/businesses\/\?kind=showroom"\)/);
  assert.match(html, /<h1 id="showroom-heading">نمایشگاه‌های آنلاین<\/h1>[\s\S]*?<a[^>]+href="\/\?pelakView=dealer-register">ثبت نمایشگاه جدید<\/a>/);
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
  assert.equal(links[0].children[1].children[0].textContent,'<b>نمایشگاه</b>');
  assert.doesNotMatch(links[1].children[1].children[1].children.map(n=>n.textContent).join(' '),/تأییدشده/);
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
