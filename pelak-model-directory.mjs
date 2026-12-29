// Progressive enhancement: every canonical link is in the HTML even without JS.
export function normalizeDirectory(value){
 return String(value??'').normalize('NFKC').toLowerCase()
 .replace(/[\u06f0-\u06f9\u0660-\u0669]/g,c=>String(c.charCodeAt(0)%16))
 .replace(/[يى]/g,'ی').replace(/ك/g,'ک')
 .replace(/[\u064b-\u065f\u0670]/g,'')
 .replace(/[^\p{L}\p{N}]+/gu,'');
}
export function matchesDirectory(value,query){
 const haystack=normalizeDirectory(value);
 const whole=normalizeDirectory(query);
 if(!whole||haystack.includes(whole))return true;
 return String(query).trim().split(/\s+/).every(word=>haystack.includes(normalizeDirectory(word)));
}
export function mountDirectory(root){
 const controls=root.querySelector('[data-directory-controls]');
 const input=root.querySelector('[data-directory-input]');
 const status=root.querySelector('[data-directory-status]');
 const empty=root.querySelector('[data-directory-empty]');
 const items=[...root.querySelectorAll('[data-directory-item]')];
 if(!controls||!input||!status||!empty||!items.length)return;
 const update=()=>{
  let count=0;
  for(const item of items){
   item.hidden=!matchesDirectory(item.dataset.directorySearch,input.value);
   if(!item.hidden)count++;
  }
  empty.hidden=count!==0;
  status.textContent=new Intl.NumberFormat('fa-IR').format(count)+' مدل';
 };
 controls.hidden=false;
 input.addEventListener('input',update);
 update();
}
if(typeof document!=='undefined') document.querySelectorAll('[data-price-directory]').forEach(mountDirectory);
