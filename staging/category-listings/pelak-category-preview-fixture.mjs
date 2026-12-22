const owner='11111111-1111-4111-8111-111111111111';
const uid=n=>String(n).padStart(8,'0')+'-aaaa-4bbb-8ccc-dddddddddddd';
const pic=n=>uid(n)+'/00000000-aaaa-4bbb-8ccc-dddddddddddd.jpg';
const clone=x=>JSON.parse(JSON.stringify(x));
const now='2026-12-22T00:00:00Z';
const phone='+980000000000';
const listings=[
 [10,'motor','موتورسیکلت شهری ۱۵۰ سی‌سی','فومن',{'مدل':'شهری','سال ساخت':'۱۴۰۳','قیمت (تومان)':'توافقی'}],
 [11,'parts','رینگ و لاستیک پژو','رشت',{'نام قطعه':'رینگ چهار حلقه','سازگار با چه خودرویی؟':'پژو ۲۰۶ و ۲۰۷','وضعیت قطعه':'کارکرده سالم'}],
 [12,'newspaper','نمایشگاه صنایع دستی گیلان','رشت',{'متن آگهی':'نمایش و فروش محصولات محلی؛ اطلاعات کامل در متن آگهی.'}],
 [13,'jobs','طراح سایت برای تیم نمونه','بندر انزلی',{'نام کارفرما':'تیم نمونه','رستهٔ شغلی':'web','نوع همکاری':'تمام‌وقت','شیوهٔ کار':'دورکاری','شرح موقعیت':'همکاری در طراحی صفحات و نگهداری وب‌سایت.'}],
 [14,'lost_items','گم شدن کیف در مرکز شهر','فومن',{'وضعیت':'گمشده','نوع وسیله':'کیف','محدودهٔ تقریبی':'مرکز شهر','توضیحات':'برای نشانی دقیق وسیله با آگهی‌دهنده تماس بگیرید.'}],
 [15,'lost_documents','اطلاعیهٔ مفقودی یک مدرک','رشت',{'نوع مدرک':'مدرک تحصیلی','محدودهٔ تقریبی':'مرکز شهر','توضیحات':'اطلاعیهٔ نمونه، بدون شماره یا عکس مدرک.'}],
 [16,'roommates','دنبال هم‌خانه در رشت','رشت',{'نوع درخواست':'دنبال هم‌خانه‌ام','محلهٔ تقریبی':'مرکز شهر','توضیحات':'خانهٔ آرام و تمیز برای زندگی مشترک.'}]
];
const shopSeed=[
 [41,'motor',null,'موتورفروشی نمونه','فومن'],[42,'motor',null,'فروشگاه موتور نمونه','رشت'],
 [43,'parts',null,'فروشگاه قطعات نمونه','رشت'],[44,'business','plumber','تأسیسات نمونه','رشت'],
 [45,'business','grocery','فروشگاه غذای نمونه','بندر انزلی']
];
function art(path){
 const n=Number(String(path).slice(0,8));
 const name=({10:'موتورسیکلت',11:'قطعات و لوازم',12:'آگهی روزنامه',14:'گمشده و پیداشده'})[n]||'پلاک';
 const vector=n===10?'<circle cx="185" cy="197" r="44"/><circle cx="455" cy="197" r="44"/><path d="M185 197l80-88h106l84 88m-190-88 30 88h82l45-111h-60"/>':n===11?'<circle cx="320" cy="145" r="97"/><circle cx="320" cy="145" r="39"/><path d="M320 48v58m0 78v58m-97-97h58m78 0h58m-166-68 42 42m54 54 42 42m0-138-42 42m-54 54-42 42"/>':'<path d="M218 63h207v163H218zM251 103h141m-141 39h141m-141 39h95"/>';
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="380" viewBox="0 0 640 380"><rect width="640" height="380" fill="#e2ece9"/><rect x="34" y="24" width="572" height="278" rx="26" fill="#cfe0da"/><g fill="none" stroke="#1b4857" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">'+vector+'</g><text x="320" y="341" font-size="25" text-anchor="middle" fill="#19384a">'+name+' • نمونه</text></svg>');
}
export function createPreviewDB(){
 let serial=200,ended=false;
 const pub=listings.map(([n,category,title,city,details])=>({id:uid(n),category,title,city,details:JSON.stringify(details),photo_paths:[10,11,12,14].includes(n)?[pic(n)]:[],contact_phone:phone,published_at:now}));
 const pubStores=shopSeed.map(([n,category,trade_key,name,city])=>({id:uid(n),category,trade_key,name,city,neighborhood:'محدودهٔ نمونه',description:'توضیح نمونهٔ فروشگاه. این نام فقط برای نمایش ظاهر استفاده شده.',contact_phone:phone}));
 const initial=(category,title,city)=>({id:uid(++serial),owner_id:owner,category,title,city,details:'{}',status:'pending',photo_paths:[],created_at:now,share_verified_phone:true});
 const dbs={
  pelak_category_public_listings:pub,
  pelak_category_listing_drafts:[initial('motor','موتور نمونه برای بررسی','رشت'),initial('jobs','موقعیت شغلی نمونه برای بررسی','فومن'),initial('property','ملک نمونه برای بررسی','رشت')],
  pelak_public_category_storefronts:pubStores,
  pelak_storefront_drafts:[{id:uid(++serial),owner_id:owner,category:'property',name:'دفتر نمونه برای بررسی',city:'رشت',description:'درخواست آزمایشی',status:'pending',created_at:now}]
 };
 const owned=(table)=>table.includes('drafts');
 const error=message=>({data:null,error:{message}});
 return {
  auth:{getUser:async()=>({data:{user:ended?null:{id:owner}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  storage:{from:()=>({upload:async()=>({data:{}}),remove:async()=>({data:{}}),createSignedUrl:async path=>({data:{signedUrl:art(path)}})})},
  async rpc(name,params={}){
   if(ended)return error('closed');
   if(name==='pelak_my_admin_role')return {data:'super_admin'};
   if(name==='pelak_public_showroom_directory')return {data:[{slug:'showroom-demo-1',verified:true,name:'نمایشگاه نمونهٔ اول',city:'رشت'},{slug:'showroom-demo-2',verified:true,name:'اتوگالری نمونه',city:'فومن'}]};
   const isStore=name.startsWith('pelak_storefront_'),table=isStore?dbs.pelak_storefront_drafts:dbs.pelak_category_listing_drafts;
   const projected=isStore?pubStores:pub;
   if(/review_count/.test(name)) {
    const groups=isStore?['property','stay','motor','parts','business']:['motor','parts','property','stay','newspaper','jobs','lost_items','lost_documents','roommates'];
    return {data:groups.map(category=>({category,pending_count:table.filter(r=>r.category===category&&r.status==='pending').length}))};
   }
   const row=table.find(x=>x.id===params.p_id);if(!row)return error('missing');
   if(name==='pelak_category_draft_submit'||name==='pelak_storefront_review'&&!params.p_return){
    if(!['draft','returned'].includes(row.status))return error('status');row.status='pending';return {data:null};
   }
   if(name==='pelak_category_draft_return'||name==='pelak_storefront_review'&&params.p_return){
    if(row.status!=='pending')return error('status');row.status='returned';return {data:null};
   }
   if(name==='pelak_category_approve'||name==='pelak_storefront_publish'&&params.p_publish){
    if(row.status!=='pending'||(isStore?!['motor','parts','business'].includes(row.category):!['motor','parts','newspaper','jobs','lost_items','lost_documents','roommates'].includes(row.category)))return error('category locked');
    row.status='approved';const snapshot=clone(row);delete snapshot.owner_id;delete snapshot.status;snapshot.published_at=now;snapshot.contact_phone=phone;projected.push(snapshot);return {data:null};
   }
   if(name==='pelak_category_withdraw'||name==='pelak_storefront_publish'&&!params.p_publish){
    if(row.status!=='approved')return error('status');row.status='returned';const i=projected.findIndex(x=>x.id===row.id);if(i!==-1)projected.splice(i,1);return {data:null};
   }
   return error('unimplemented');
  },
  from(name){
   const filters=[];let payload=null,op='',limit=100,sort=null;
   const go=()=>{
    if(ended||!Object.hasOwn(dbs,name))return error('closed');
    const arr=dbs[name];
    const matches=r=>filters.every(([k,v,kind])=>kind==='in'?v.includes(r[k]):v===r[k]||(Array.isArray(r[k])&&v==='{'+r[k].join(',')+'}'));
    if(op==='insert'){
     if(!owned(name))return error('read only');
     const row={...payload,owner_id:owner,id:uid(++serial),status:'draft',created_at:now,photo_paths:[]};arr.push(row);return {data:[clone(row)]};
    }
    const rows=arr.filter(matches);
    if(op==='update'){
     if(!owned(name))return error('read only');
     rows.forEach(r=>Object.assign(r,payload));
    }
    if(sort){const [k,d]=sort;rows.sort((a,b)=>String(a[k]??'').localeCompare(String(b[k]??''),'fa')*(d?1:-1));}
    return {data:clone(rows.slice(0,limit))};
   };
   const f={select:()=>f,eq:(k,v)=>(filters.push([k,v]),f),in:(k,v)=>(filters.push([k,v,'in']),f),order:(k,o)=>(sort=[k,o?.ascending!==false],f),limit:n=>(limit=n,f),
    insert:v=>(op='insert',payload=v,f),update:v=>(op='update',payload=v,f),then:(ok,no)=>Promise.resolve(go()).then(ok,no),
    async maybeSingle(){const r=go();return r.error?r:{data:r.data[0]??null};},async single(){return this.maybeSingle();}};
   return f;
  },
  disconnect(){ended=true;},
 };
}
