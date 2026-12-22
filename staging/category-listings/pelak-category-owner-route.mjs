import { categoryLabels, mountCategorySeller } from './pelak-category-drafts.mjs';
import { mountStorefrontOwner } from './pelak-storefronts.mjs';

export const STOREFRONT_CATEGORIES = Object.freeze(['motor','parts','property','stay','business']);
const channels = new Set(['listing','store']);
export function readOwnerCategory(params) {
 const category=params.get('category'), panel=params.get('panel')??'listing';
 if(!channels.has(panel)||!category) return null;
 if(!(panel==='listing'?Object.hasOwn(categoryLabels,category):STOREFRONT_CATEGORIES.includes(category))) return null;
 return Object.freeze({category,panel});
}

// Existing authenticated client only. Server RLS is authoritative.
export function mountCategoryOwnerRoute(root,db,{params=new URLSearchParams(location.search),mediaEnabled=false,initialIntent='offer',mountSeller=mountCategorySeller,mountStore=mountStorefrontOwner,onSignIn}={}) {
 const node=(tag,text)=>{const a=root.ownerDocument.createElement(tag);if(text)a.textContent=text;return a;};
 const title=node('h1','مدیریت آگهی و فروشگاه'),status=node('p','در حال بررسی ورود…'),menu=node('nav'),view=node('section');
 status.setAttribute('role','status');menu.setAttribute('aria-label','دسته‌های قابل مدیریت');menu.className='pelak-category-tabs';
 root.replaceChildren(title,status,menu,view);
 let selected=readOwnerCategory(params)??{category:'motor',panel:'listing'},child=null,epoch=0,closed=false,actor=null;
 function reset(){child?.();child=null;view.replaceChildren();menu.replaceChildren();}
 function build(){
  const tabs=node('div');tabs.className='pelak-preview-actions';
  const options=selected.panel==='store'?STOREFRONT_CATEGORIES.map(k=>[k,categoryLabels[k]??'کسب‌وکار']):Object.entries(categoryLabels);
  for(const [panel,text] of [['listing','آگهی‌های من'],['store','فروشگاه من']]){
   const b=node('button',text);b.type='button';b.setAttribute('aria-pressed',String(selected.panel===panel));b.onclick=()=>{if(panel===selected.panel)return;const category=panel==='store'?(STOREFRONT_CATEGORIES.includes(selected.category)?selected.category:'motor'):(Object.hasOwn(categoryLabels,selected.category)?selected.category:'motor');selected={panel,category};void reload();};tabs.append(b);
  }
  const filter=node('select');filter.setAttribute('aria-label','انتخاب دسته');filter.className='pelak-category-owner-select';
  for(const [category,label] of options){const opt=node('option',label);opt.value=category;filter.append(opt);}
  filter.value=selected.category;filter.onchange=()=>{selected={...selected,category:filter.value};void reload();};
  menu.replaceChildren(tabs,filter);
 }
 async function reload(){
  const seq=++epoch;reset();status.textContent='در حال بررسی ورود…';
  let res;try{res=await db.auth.getUser();}catch{res=null;}
  if(closed||seq!==epoch)return;
  actor=res&&!res.error?res.data?.user?.id??null:null;
  if(!actor){status.textContent='برای مدیریت آگهی و فروشگاه وارد پلاک شو.';if(onSignIn){const b=node('button','ورود به پلاک');b.type='button';b.onclick=onSignIn;view.append(b);}return;}
  const mount=selected.panel==='store'?mountStore:mountSeller;
  const childRoot=node('div');view.replaceChildren(childRoot);status.textContent='';build();try{child=mount(childRoot,db,{category:selected.category,mediaEnabled,initialIntent});}catch{status.textContent='این بخش در دسترس نیست.';}
 }
 const listener=db.auth.onAuthStateChange?.((event,session)=>{
  const uid=session?.user?.id??null;
  if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&uid!==actor)){++epoch;actor=null;reset();queueMicrotask(()=>{if(!closed)void reload()});}
 });
 void reload();return ()=>{closed=true;++epoch;listener?.data?.subscription?.unsubscribe?.();reset();root.replaceChildren();};
}
