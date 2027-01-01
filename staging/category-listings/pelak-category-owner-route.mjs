import {installCategoryFormStyle} from './pelak-category-form-style.mjs';
import { categoryLabels, mountCategorySeller } from './pelak-category-drafts.mjs';
import { mountStorefrontOwner } from './pelak-storefronts.mjs';

export const STOREFRONT_CATEGORIES = Object.freeze(['motor','parts','business','property']);
const channels = new Set(['listing','store']);
const listingOptions=Object.entries(categoryLabels).filter(([key])=>key!=='stay'&&key!=='lost_documents');
const publicListings=new Set([...listingOptions.map(([key])=>key),'lost_documents']);
const ownerListings=publicListings;const ownerStores=STOREFRONT_CATEGORIES;
export function readOwnerCategory(params) {
 const category=params.get('category'), panel=params.get('panel')??'listing';
 if(!channels.has(panel)||!category) return null;
 if(!(panel==='listing'?ownerListings.has(category):ownerStores.includes(category))) return null;
 return Object.freeze({category,panel});
}

// Existing authenticated client only. Server RLS is authoritative.
export function mountCategoryOwnerRoute(root,db,{params=new URLSearchParams(location.search),mediaEnabled=false,initialIntent='offer',mountSeller=mountCategorySeller,mountStore=mountStorefrontOwner,onSignIn,initialIntake=null,onIntakeApplied,onIntakeBlocked,focusListingId=null,onOpenShowroom,switchCapabilities=null}={}) {
 const node=(tag,text)=>{const a=root.ownerDocument.createElement(tag);if(text)a.textContent=text;return a;};
 installCategoryFormStyle(root.ownerDocument);
 const shell=node('div'),head=node('div');
 shell.className='pelak-owner-shell';head.className='pelak-owner-shell__head';
 const registrationOnly=params.get('mode')==='register';let marketGroup=registrationOnly?params.get('marketGroup'):'';
 // Only the fresh photo-first flow is switchable; existing stored edits and
 // category-bound reservation records retain their original category.
 const switchEnabled=registrationOnly&&!!initialIntake&&params.get('panel')==='listing';
 const switchOptions=['property','services','newspaper','other'].filter(k=>switchCapabilities?.public?.includes(k)||switchCapabilities?.privateDrafts?.includes(k));
 const storeRegistration=registrationOnly&&params.get('panel')==='store'&&params.get('category')==='business';
 const title=node('h1',storeRegistration?'ثبت کسب‌وکار مجازی':registrationOnly?'ثبت آگهی':params.get('panel')==='store'?'کسب‌وکارهای من':'ثبت و مدیریت آگهی'),status=node('p','در حال بررسی ورود…'),menu=node('nav'),view=node('section');
 status.className='pelak-owner-shell__status';status.setAttribute('role','status');menu.setAttribute('aria-label','دسته‌های قابل مدیریت');menu.className='pelak-owner-shell__nav';
 head.append(title);if(!registrationOnly)head.append(menu);head.append(status);shell.append(head,view);root.replaceChildren(shell);
 let selected=readOwnerCategory(params)??{category:'motor',panel:'listing'},child=null,epoch=0,closed=false,actor=null;
 function reset(){child?.();child=null;view.replaceChildren();menu.replaceChildren();}
 function writeInProgress(){return !!view.querySelector('form[aria-busy=true]');}
 function build(){
  const tabs=node('div');tabs.className='pelak-owner-shell__tabs';
  const options=selected.panel==='store'?ownerStores.map(k=>[k,k==='property'?'مشاور املاک':categoryLabels[k]??'کسب‌وکار']):listingOptions;
  for(const [panel,text] of [['listing','آگهی‌های من'],['store','فروشگاه من']]){
   const b=node('button',text);b.type='button';b.setAttribute('aria-pressed',String(selected.panel===panel));b.onclick=()=>{if(panel===selected.panel||writeInProgress())return;const category=panel==='store'?(ownerStores.includes(selected.category)?selected.category:'motor'):(ownerListings.has(selected.category)?selected.category:'motor');selected={panel,category};void reload();};tabs.append(b);
  }
  const filter=node('select');filter.setAttribute('aria-label','انتخاب دسته');filter.className='pelak-category-owner-select';
  for(const [category,label] of options){const opt=node('option',label);opt.value=category;filter.append(opt);}
  if(selected.panel==='store'&&onOpenShowroom){const opt=node('option','نمایشگاه خودرو');opt.value='showroom';filter.append(opt);}
  filter.value=selected.category==='lost_documents'?'lost_items':selected.category;filter.onchange=()=>{if(writeInProgress()){filter.value=selected.category==='lost_documents'?'lost_items':selected.category;return;}if(filter.value==='showroom'&&onOpenShowroom){onOpenShowroom();return;}selected={...selected,category:filter.value};void reload();};
  const label=node('label');label.className='pelak-owner-shell__category';label.append(node('span','دسته‌بندی'),filter);menu.replaceChildren(tabs,label);
 }
 async function reload(){
  const seq=++epoch;reset();head.hidden=false;status.textContent='در حال بررسی ورود…';
  let res;try{res=await db.auth.getUser();}catch{res=null;}
  if(closed||seq!==epoch)return;
  actor=res&&!res.error&&!res.data?.user?.is_anonymous?res.data?.user?.id??null:null;
  if(!actor){status.textContent=storeRegistration?'برای ثبت کسب‌وکار مجازی وارد حساب پلاک شو.':registrationOnly?'برای ثبت آگهی وارد پلاک شو.':'برای مدیریت آگهی و فروشگاه وارد پلاک شو.';if(onSignIn){const b=node('button','ورود به پلاک');b.type='button';b.className='pelak-owner-shell__signin';b.onclick=onSignIn;view.append(b);}return;}
  const mount=selected.panel==='store'?mountStore:mountSeller;const intakeArgs=registrationOnly&&selected.panel==='listing'?{initialIntake,onIntakeApplied:()=>{initialIntake=null;intakeArgs.initialIntake=null;onIntakeApplied?.();},onIntakeBlocked}:{};
  const switchArgs=switchEnabled&&switchOptions.includes(selected.category)?{switchOptions,onCategoryChanged:(next,owner)=>{
   if(closed||seq!==epoch||owner!==actor||!switchOptions.includes(next))return;selected={panel:'listing',category:next};initialIntake=null;marketGroup='';void reload();
  }}:{};
  const childRoot=node('div');view.replaceChildren(childRoot);status.textContent='';head.hidden=registrationOnly;if(!registrationOnly)build();
  if(selected.panel==='listing'&&['lost_items','lost_documents'].includes(selected.category)){
   const select=node('select'),label=node('label'),legend=node('span','نوع مورد'),panes=new Map();let type=registrationOnly&&selected.category==='lost_items'?'':selected.category;
   select.setAttribute('aria-label','نوع مورد گمشده یا پیداشده');select.required=true;label.className='pelak-ad-editor__field pelak-lost-kind-field';const required=node('span',' *');required.className='pelak-required-star';required.setAttribute('aria-hidden','true');legend.append(required);label.append(legend,select);
   for(const [key,text] of [['','انتخاب نوع مورد'],['lost_items','وسیله'],['lost_documents','مدرک']]){const opt=node('option',text);opt.value=key;select.append(opt);}
   const box=node('div');box.className='pelak-ad-editor pelak-lost-kind';const header=node('section');header.className='pelak-ad-editor__section';header.append(node('h3','گمشده و پیداشده'),label);box.append(header);childRoot.append(box);
   function chooseType(next){if(writeInProgress()){select.value=type;return;}type=next;select.value=type;for(const [k,p] of panes)p.root.hidden=k!==type;if(!type)return;selected.category=type;
    if(!panes.has(type)){const pane=node('div');pane.className='pelak-lost-kind-pane';childRoot.append(pane);try{const cleanup=mountSeller(pane,db,{category:type,mediaEnabled,initialIntent,registrationOnly,focusListingId,...intakeArgs});panes.set(type,{root:pane,cleanup});}catch{pane.remove();head.hidden=false;status.textContent='این بخش در دسترس نیست.';}}
   }
   select.onchange=()=>chooseType(select.value);chooseType(type);child=()=>{for(const p of panes.values())p.cleanup?.();panes.clear();childRoot.replaceChildren();};
  }else try{child=mount(childRoot,db,{category:selected.category,mediaEnabled,initialIntent,registrationOnly,marketGroup,focusListingId,...intakeArgs,...switchArgs});}catch{head.hidden=false;status.textContent='این بخش در دسترس نیست.';}
 }
 const listener=db.auth.onAuthStateChange?.((event,session)=>{
  const uid=session?.user?.id??null;
  if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&uid!==actor)){++epoch;actor=null;reset();queueMicrotask(()=>{if(!closed)void reload()});}
 });
 void reload();return ()=>{closed=true;++epoch;listener?.data?.subscription?.unsubscribe?.();reset();root.replaceChildren();};
}
