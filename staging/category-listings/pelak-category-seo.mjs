// Public sitemap builder for the staged category rollout.
// Call only with public projections (never draft tables) and verified live routes.
const site='https://pelakauto.ir';
export const categorySEO=Object.freeze({
 services:{path:'/services/',title:'آگهی ارائه و درخواست خدمات | پلاک'},
 car_wanted:{path:'/wanted-cars/',title:'آگهی درخواست خرید خودرو | پلاک'},
 motor:{path:'/motorcycles/',title:'آگهی خرید و فروش موتورسیکلت | پلاک'},
 parts:{path:'/parts/',title:'خرید و فروش لوازم یدکی خودرو | پلاک'},
 property:{path:'/property/',title:'آگهی خرید، فروش و اجاره املاک | پلاک'},
 stay:{path:'/stays/',title:'آگهی اقامتگاه و ویلا | پلاک'},
 business:{path:'/businesses/',title:'فروشگاه‌ها و خدمات کسب‌وکار | پلاک'},
 newspaper:{path:'/newspaper/',title:'آگهی روزنامه‌ای | پلاک'},
 jobs:{path:'/newspaper/jobs/',title:'آگهی فرصت‌های شغلی | پلاک'},
 lost_items:{path:'/newspaper/lost-items/',title:'گمشده و پیداشده | پلاک'},
 lost_documents:{path:'/newspaper/lost-documents/',title:'مدارک مفقودی | پلاک'},
 roommates:{path:'/newspaper/roommates/',title:'آگهی هم‌خانه | پلاک'}
});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
export function publicCategoryURL(category,id){
 if(!Object.hasOwn(categorySEO,category))return null;
 const path=categorySEO[category].path;
 if(id===undefined)return site+path;
 return uuid.test(String(id))?site+path+'ads/'+String(id).toLowerCase()+'/':null;
}
// Explicit route attestation is required. Empty categories, expired or unapproved
// objects and all owner/admin/preview/search-filter URLs stay out of the sitemap.
export function categorySitemap({publicRows=[],publicStorefrontRows=[],liveCanonicalURLs=[],now=new Date()}={}){
 const trusted=new Set(liveCanonicalURLs),entries=new Set();
 const liveStores=new Map(publicStorefrontRows.filter(row=>uuid.test(String(row.id))).map(row=>[String(row.id),row]));
 for(const row of publicRows){
  const expires=Date.parse(row.expires_at),published=Date.parse(row.published_at);
  const store=liveStores.get(String(row.storefront_id));const permanent=row.expires_at===null&&row.intent==='offer'&&(store?.category===row.category||(row.category==='services'&&store?.category==='business'));
  if((!permanent&&(!Number.isFinite(expires)||expires<=now.getTime()))||!Number.isFinite(published)||published>now.getTime())continue;
  const detail=publicCategoryURL(row.category,row.id),category=publicCategoryURL(row.category);
  if(!detail||!trusted.has(detail)||!trusted.has(category))continue;
  entries.add(category);entries.add(detail);
 }
 for(const row of publicStorefrontRows){
  const published=Date.parse(row.published_at),category=publicCategoryURL(row.category);
  if(!['motor','parts','property','stay','business'].includes(row.category)||!category||!uuid.test(String(row.id))||!Number.isFinite(published)||published>now.getTime())continue;
  const detail=category+'shops/'+String(row.id).toLowerCase()+'/';
  if(trusted.has(category)&&trusted.has(detail)){entries.add(category);entries.add(detail);}
 }
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...entries].sort().map(url=>'  <url><loc>'+escape(url)+'</loc></url>').join('\n')+'\n</urlset>\n';
}
