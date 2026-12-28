import {marketSubgroups,marketGroupForRow,marketGroupFromRoute} from './pelak-market-groups.mjs';
import {mountCategoryCatalog} from './pelak-category-catalog.mjs';
import {mountStorefrontDirectory} from './pelak-storefronts.mjs';

export function mountMarketEntry(root,db,{category,params,capabilities,initialFilters,geography,onOpenOwner,onOpenStore,onMarketSectionChange}){
 const d=root.ownerDocument,nav=d.createElement('nav'),partNav=d.createElement('nav'),pane=d.createElement('section');
 nav.className='pelak-category-switch pelak-market-subgroups';nav.setAttribute('aria-label','زیرمجموعه‌های خدمات و کسب‌وکارها');
 partNav.className='pelak-category-switch';partNav.setAttribute('aria-label','نوع نمایش لوازم یدکی');
 root.append(nav,partNav,pane);
 let current=null,closed=false,group=null,mode=null,initial=true,token=0;
 const choose=(next,view='ads')=>{
  ++token;group=next;mode=next==='business'?'stores':view;current?.();pane.replaceChildren();
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.marketSubgroup===group));
  partNav.hidden=group!=='parts';for(const b of partNav.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  const options={location:geography,initialFilters:initial?initialFilters:{},initialId:initial?params?.get?.('ad')??null:null,initialStoreId:initial?params?.get?.('store')??null:null};
  if(group==='business'){nav.hidden=true;partNav.hidden=true;current=mountStorefrontDirectory(pane,db,{...options,category:'business',heading:'کسب‌وکارهای ثبت‌شده',unified:true});}
  else if(mode==='stores')current=mountStorefrontDirectory(pane,db,{...options,category:'parts',heading:'فروشگاه‌های لوازم یدکی'});
  else current=mountCategoryCatalog(pane,db,{...options,category:group==='parts'?'parts':'services',marketGroup:group==='parts'?'':group,onRegister:capabilities.owner===true&&group!=='all'?onOpenOwner:undefined});
  initial=false;onMarketSectionChange?.(group,mode);
 };
 const make=(parent,label,key,value,fn)=>{const b=d.createElement('button');b.type='button';b.textContent=label;b.dataset[key]=value;b.onclick=fn;parent.append(b);};
 for(const [key,label] of Object.entries(marketSubgroups).filter(([k])=>k!=='business'))make(nav,label,'marketSubgroup',key,()=>choose(key));
 make(partNav,'آگهی‌های لوازم یدکی','mode','ads',()=>choose('parts','ads'));
 make(partNav,'فروشگاه‌های لوازم یدکی','mode','stores',()=>choose('parts','stores'));
 const first=marketGroupFromRoute(category,params),view=first==='parts'&&(params?.get?.('store')||params?.get?.('stores')==='1'||params?.get?.('mode')==='stores')?'stores':'ads';
 const id=params?.get?.('ad');
 if(category!=='parts'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id??'')){
  const seq=++token;Promise.resolve(db.from('pelak_category_public_listings').select('id,category,details').eq('id',id).eq('category','services').maybeSingle()).then(r=>{if(!closed&&seq===token)choose(r.data?marketGroupForRow(r.data):'services');},()=>{if(!closed&&seq===token)choose('services');});
 }else choose(first,view);
 return ()=>{closed=true;++token;current?.();root.replaceChildren();};
}
