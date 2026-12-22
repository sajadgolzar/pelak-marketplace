import {findTrades} from './pelak-trade-taxonomy.mjs';
import {categoryLabels} from './pelak-category-drafts.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const titleTerms=s=>String(s??'').normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
const activeSet=values=>new Set(Array.isArray(values)?values:[]);
const groups={auto:'خودرو',...categoryLabels,business:'فروشگاه و کسب‌وکار'};
const allowedPublic=new Set(['motor','parts','car_wanted','services','newspaper','jobs','lost_items','lost_documents','roommates']);
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,action)=>{const b=el('button',label);b.type='button';b.onclick=action;return b;};
export function buildAllCategoryQueries(db,{capabilities={},term=''}={}){
 const q=titleTerms(term),enabled=activeSet(capabilities.public),categories=new Set([...enabled].filter(k=>allowedPublic.has(k)));
 if(enabled.has('newspaper'))for(const k of ['jobs','lost_items','lost_documents','roommates'])categories.add(k);
 let car=db.rpc('pelak_search_public_v1',{p_filters:q?{q}:{}}).select('id,title,city,price,currency,price_negotiable,published_at,created_at,expires_at').or('expires_at.is.null,expires_at.gt.'+new Date().toISOString()).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(12);
 let catalog=null,shops=null;
 if(categories.size){
  catalog=db.from('pelak_category_public_listings').select('id,category,title,city,details,intent,amount_toman,contact_phone,published_at').in('category',[...categories]);
  if(q){const terms=['title.ilike.%'+q+'%','city.ilike.%'+q+'%','details.ilike.%'+q+'%'];for(const t of findTrades(q).slice(0,8))if(/^[a-z0-9-]+$/.test(t.id))terms.push('details.ilike.%'+t.id+'%');catalog=catalog.or(terms.join(','));}
  catalog=catalog.order('published_at',{ascending:false}).order('id',{ascending:false}).limit(30);
 }
 const storeCategories=['motor','parts','business'].filter(k=>enabled.has(k));
 if(storeCategories.length){
  shops=db.from('pelak_public_category_storefronts').select('id,category,name,city,description,contact_phone,published_at').in('category',storeCategories);
  if(q){const terms=['name.ilike.%'+q+'%','city.ilike.%'+q+'%','description.ilike.%'+q+'%'];for(const t of findTrades(q).slice(0,8))if(/^[a-z0-9-]+$/.test(t.id))terms.push('trade_key.eq.'+t.id);shops=shops.or(terms.join(','));}
  shops=shops.order('published_at',{ascending:false}).order('id',{ascending:false}).limit(12);
 }
 return {car,catalog,shops,categories,storeCategories};
}
export function mountAllCategorySearch(root,db,{capabilities={},onOpenCategory,onOpenStore}={}){
 let generation=0,dead=false,timer=null;
 const search=el('input');search.type='search';search.placeholder='جستجو در همه آگهی‌ها و فروشگاه‌ها';search.setAttribute('aria-label','جستجوی کلی پلاک');search.className='pelak-all-search-input';
 const clear=btn('پاک کردن',()=>{search.value='';void load();}),top=el('div'),status=el('p'),results=el('div');top.className='pelak-category-catalog-controls';top.append(search,clear);status.setAttribute('role','status');
 root.replaceChildren(top,status,results);
 async function load(){
  const v=++generation;status.textContent='در حال جستجو در دسته‌ها…';results.replaceChildren();let sources;
  try{sources=buildAllCategoryQueries(db,{capabilities,term:search.value});}catch{status.textContent='جستجو در دسترس نیست.';return;}
  const values=await Promise.allSettled([sources.car,sources.catalog,sources.shops]);if(dead||v!==generation)return;
  const rows=(r)=>r.status==='fulfilled'&&!r.value?.error&&Array.isArray(r.value?.data)?r.value.data:[];
  let total=0,errors=values.filter(r=>r.status==='rejected'||r.value?.error).length;
  function section(key,list,isStore=false){
   if(!list.length)return;const box=el('section');box.className='pelak-all-category-group';const head=el('div');head.className='pelak-category-catalog-controls';head.append(el('h3',isStore?'فروشگاه‌ها و کسب‌وکارها':groups[key]??key));if(onOpenCategory&&key!=='auto')head.append(btn('مشاهدهٔ این دسته',()=>onOpenCategory(key)));box.append(head);
   const grid=el('div');grid.className='pelak-category-catalog-grid';box.append(grid);
   for(const r of list){if(!uuid.test(String(r.id)))continue;total++;const article=el('article');article.className='pelak-category-catalog-card';article.append(el('h3',r.title??r.name??''),el('p',(r.city??'')+(r.intent==='wanted'?' · درخواست':'') ));
    if(isStore){article.append(el('p',r.description??''));if(onOpenStore)article.append(btn('صفحه فروشگاه',()=>onOpenStore(r.category,r.id)));}
    else if(key==='auto'){const a=el('a','مشاهدهٔ آگهی کامل');a.href='/ads/'+r.id.toLowerCase()+'/';article.append(a);}
    else{const amount=r.amount_toman==null?null:Number(r.amount_toman);if(Number.isFinite(amount))article.append(el('strong',amount.toLocaleString('fa-IR')+' تومان'));const details=el('details'),summary=el('summary','مشاهده آگهی کامل');details.append(summary);let obj={};try{obj=JSON.parse(r.details)}catch{}for(const [k,val] of Object.entries(obj).slice(0,12))if(typeof val==='string'&&val.trim())details.append(el('p',k+': '+val));article.append(details);}
    if(/^\+98[0-9]{10}$/.test(r.contact_phone??'')){const a=el('a','تماس');a.href='tel:'+r.contact_phone;article.append(a);}grid.append(article);
   }
   results.append(box);
  }
  section('auto',rows(values[0]));
  const catalog=rows(values[1]).filter(x=>sources.categories.has(x.category));
  for(const key of sources.categories)section(key,catalog.filter(r=>r.category===key));
  section('business',rows(values[2]).filter(x=>sources.storeCategories.includes(x.category)),true);
  status.textContent=errors?'برخی دسته‌ها پاسخ ندادند؛ نتایج قابل دریافت نمایش داده شد.':total?'نتایج به تفکیک دسته؛ برای آگهی‌های بیشتر وارد همان دسته شوید.':'آگهی مطابق جستجو پیدا نشد.';
 }
 search.addEventListener('input',()=>{clearTimeout(timer);generation++;timer=setTimeout(load,300);});
 void load();return ()=>{dead=true;generation++;clearTimeout(timer);root.replaceChildren();};
}
