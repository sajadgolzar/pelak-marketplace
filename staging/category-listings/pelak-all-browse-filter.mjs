import {listingSections,listingSection} from './pelak-listing-taxonomy.mjs';
import {tradeById} from './pelak-trade-taxonomy.mjs';
import {marketGroupForRow} from './pelak-market-groups.mjs';

// Only map existing published categories and canonical trade IDs, never invent
// a database category. The visible hierarchy is the same as listing intake.
const ids=['auto','property','digital','home','personal','leisure','food','services','industry','jobs','newspaper','other'];
const sectionIds=new Map(listingSections.map((label,i)=>[label,ids[i]]));
const properties=['آپارتمان','خانه و ویلا','زمین','مغازه و تجاری','اداری','سایر'];
function nativeChoice(id,label,category,extras={}){return {id,label,category,...extras};}
export function browseFilterGroups(capabilities={},scope='all'){
 const enabled=new Set(capabilities.public??[]),has=k=>k==='auto'||enabled.has(k)||enabled.has('newspaper')&&['jobs','lost_items','lost_documents','roommates'].includes(k);
 const choices=[nativeChoice('car','خودرو','auto'),nativeChoice('motor','موتورسیکلت','motor'),nativeChoice('parts','لوازم یدکی خودرو','parts'),nativeChoice('car_wanted','درخواست خرید خودرو','car_wanted'),...properties.map((v,i)=>nativeChoice('property:'+i,v==='سایر'?'سایر املاک':v,'property',{propertyType:v})),nativeChoice('newspaper','آگهی‌های روزنامه‌ای','newspaper'),nativeChoice('lost_items','گمشده و پیداشده','lost_items',{categories:['lost_items','lost_documents']}),nativeChoice('roommates','هم‌خانه','roommates'),nativeChoice('other','سایر','other')].filter(c=>has(c.category));
 if(scope==='vehicles')choices.splice(0,choices.length,...choices.filter(c=>['auto','motor'].includes(c.category)));
 else for(const t of Object.values(tradeById)){
  if(has('services')||has('business'))choices.push(nativeChoice('trade:'+t.id,t.label,'services',{trade:t.id,marketGroup:marketGroupForRow({category:'services',details:{'رستهٔ شغلی':t.id}})}));
  if(has('jobs'))choices.push(nativeChoice('job:'+t.id,t.label,'jobs',{trade:t.id}));
 }
 const groups=[{id:'all',label:scope==='vehicles'?'همه وسایل نقلیه':'همهٔ آگهی‌ها',children:[]}];
 for(const label of listingSections){const children=choices.filter(c=>listingSection(c)===label);if(!children.length)continue;groups.push({id:sectionIds.get(label),label,children});}
 return groups;
}
function digits(value){
 const t=String(value??'').trim().replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)-(c>='۰'?0x6f0:0x660))).replace(/[٬,\s]/g,'');
 if(!t)return '';
 if(!/^\d{1,17}$/.test(t)||BigInt(t)>10000000000000000n)throw Error('بازهٔ قیمت را به تومان وارد کن.');
 return String(BigInt(t));
}
export function normalizeAllBrowseFilter(raw={},capabilities={},scope='all'){
 const groups=browseFilterGroups(capabilities,scope),group=groups.find(g=>g.id===raw.group)||groups[0],leaf=group.children.find(c=>c.id===raw.leaf);
 const pool=leaf?[leaf]:group.children,categories=group.id==='all'?null:[...new Set(pool.flatMap(c=>c.categories??[c.category]))],trades=pool.filter(c=>c.trade).map(c=>c.trade);
 // A service-only group must use the actual canonical trade keys, not a
 // free-text group label or a new category token in a query.
 const tradeIds=categories?.length===1&&(['services'].includes(categories[0])||categories[0]==='jobs'&&leaf)?trades:[];
 const propertyDeal=group.id==='property'&&['sale','rent','buy'].includes(raw.propertyDeal)?raw.propertyDeal:'';
 const priceAllowed=!!categories?.length&&categories.every(c=>['auto','motor','parts','car_wanted','services'].includes(c))||group.id==='property'&&['sale','buy'].includes(propertyDeal);
 const min=priceAllowed?digits(raw.min):'',max=priceAllowed?digits(raw.max):'';
 if(min&&max&&BigInt(min)>BigInt(max))throw Error('حداقل قیمت نباید بیشتر از حداکثر باشد.');
 const days=[1,7,30].includes(Number(raw.days))?Number(raw.days):0,photoOnly=raw.photoOnly===true;
 const state={group:group.id,leaf:leaf?.id??'',propertyDeal,min,max,days,photoOnly};
 const active=group.id!=='all'||!!(min||max||days||photoOnly||propertyDeal);
 return {state,active,groups,group,leaf,categories,tradeIds,propertyType:leaf?.propertyType??'',priceAllowed};
}
export function applyAllBrowseRowFilters(q,selection,source,now=Date.now()){
 const {state,tradeIds,propertyType}=selection;
 if(state.days)q=q.gte('published_at',new Date(now-state.days*86400000).toISOString());
 if(state.photoOnly){const col=source==='car'?'image_paths':'photo_paths';q=q.not(col,'is',null).neq(col,'{}');}
 if(source==='catalog'){
  if(tradeIds.length){const patterns=tradeIds.flatMap(id=>[':',': '].map(separator=>'details.ilike.'+JSON.stringify('%"رستهٔ شغلی"'+separator+'"'+id+'"%')));q=q.or(patterns.join(','));}
  if(propertyType)q=q.ilike('details','%"نوع ملک":"'+propertyType+'"%');
  if(state.propertyDeal==='sale')q=q.eq('intent','offer').ilike('details','%"نوع معامله":"فروش"%');
  else if(state.propertyDeal==='buy')q=q.eq('intent','wanted').ilike('details','%"نوع درخواست خرید یا اجاره":"خرید"%');
  else if(state.propertyDeal==='rent')q=q.or(['نوع معامله','نوع درخواست خرید یا اجاره'].map(key=>'details.ilike.'+JSON.stringify('%"'+key+'":"رهن و اجاره"%')).join(','));
 }
 if(state.min!==''||state.max!==''){
  if(source==='car')q=q.eq('currency','IRR'); // Do not silently compare foreign currency to toman.
  const col=source==='car'?'price':'amount_toman';
  if(state.min!=='')q=q.gte(col,state.min);if(state.max!=='')q=q.lte(col,state.max);
 }
 return q;
}
const states=new WeakMap();
export function registerAllBrowseFilter(root,capabilities,scope,value,onChange){
 const make=raw=>normalizeAllBrowseFilter(raw,capabilities,scope);
 let current;try{current=make(value);}catch{current=make({});}
 const controller={get:()=>current,normalize:make,apply(raw){const next=make(raw);if(JSON.stringify(next.state)===JSON.stringify(current.state))return false;current=next;onChange(next);return true;}};
 states.set(root,controller);return {controller,dispose(){if(states.get(root)===controller)states.delete(root);}};
}
export function allBrowseFilterController(root){return states.get(root);}
