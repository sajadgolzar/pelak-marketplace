import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const pw=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium';
const html=readFileSync('index.html','utf8');
const code=html.slice(html.indexOf('/* PELAK admin extension.'),html.indexOf('</script>',html.indexOf('/* PELAK admin extension.')));
const markup=html.slice(html.indexOf('<section aria-label="پنل مدیریت پلاک"'),html.indexOf('<section class="section hidden" id="pelakSupport"'));
const css=html.match(/<style id="pelak-admin-sections-v1">([\s\S]*?)<\/style>/)[1];
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<html lang="fa" dir="rtl"><head><style>.hidden{display:none!important}'+css+'</style></head><body>'+markup.replace('class="section hidden" id="adminPanel"','class="section" id="adminPanel"')+'</body></html>');
 await page.evaluate(()=>{
  window.user={id:'fixture-owner'};window.fixtureRole='super_admin';window.errors=[];window.apiCalls=[];
  window.pelakSyncOwnerHealth=()=>{};
  const car=(id,status)=>({id,title:'خودرو '+id,listing_status:status,image_paths:[]});
  const cars=[...Array.from({length:15},(_,i)=>car('car-'+i,'published')),car('old-car','archived'),car('sold-car','sold'),car('pending-car','draft')];
  const cat=(id,category,status,publication=false)=>({id,title:'آگهی '+id,category,status,publication:publication?{id}:null,details:'{"متن آگهی":"نمونه خصوصی"}',photo_paths:[],created_at:'2026-12-29',city:'رشت'});
  const cats=[...Array.from({length:17},(_,i)=>cat('category-'+i,i%2?'services':'property','approved',true)),cat('pending-property','property','pending'),cat('draft-motor','motor','draft'),cat('returned','services','returned'),cat('expired','property','approved'),cat('sold-service','services','sold'),cat('removed-by-admin','property','rejected')];
  const filtered=(status)=>cars.filter(x=>status==='pending'?x.id==='pending-car':x.listing_status===status);
  window.db={auth:{onAuthStateChange(){return{};}},storage:{from:()=>({})},
   rpc:async(name,args)=>{
    apiCalls.push({name,args});
    if(name==='pelak_my_admin_role')return {data:fixtureRole};
    if(name==='pelak_admin_review_page_v1'){const rows=filtered(args.p_status);return {data:{rows:rows.slice(args.p_offset,args.p_offset+args.p_limit),matching:rows.length,counts:{total:cars.length,draft:1,published:15}}};}
    if(name==='pelak_category_review_counts')return {data:Object.keys(PelakCategories.adminQueue.queueLabels).map(category=>({category,pending_count:cats.filter(r=>r.category===category&&r.status==='pending').length}))};
    if(name==='pelak_admin_showrooms_list')return {data:[]};
    return {error:{message:'unneeded fixture RPC'}};
   },
   from:table=>{
    if(table==='listings'||table==='pelak_listing_rejections')return {select:()=>({in:async(_,ids)=>({data:table==='listings'?cars.filter(c=>ids.includes(c.id)):[]})})};
    if(table!=='pelak_category_listing_drafts')throw Error('unexpected '+table);
    if(fixtureRole!=='super_admin')throw Error('category data requested by unauthorized fixture');
    let head=false,rows=cats.slice(),select='';
    const q={select:(s,o)=>(select=s,head=!!o?.head,q),
     in:(k,v)=>(rows=rows.filter(x=>v.includes(x[k])),q),eq:(k,v)=>(rows=rows.filter(x=>x[k]===v),q),
     not:(k,op,value)=>{if(!select.includes('publication:')||op!=='is'||value!==null)throw Error('invalid publication filter');rows=rows.filter(x=>x[k]!==null);return q;},
     or:s=>{if(s!=='status.in.(sold,rejected),and(status.eq.approved,publication.is.null)'||!select.includes('publication:'))throw Error('invalid archive filter');rows=rows.filter(x=>['sold','rejected'].includes(x.status)||x.status==='approved'&&!x.publication);return q;},
     order:()=>q,range:async(a,b)=>({data:rows.slice(a,b+1)}),then(resolve){if(!head)throw Error('unexpected unbounded scan');resolve({count:rows.length});}};
    return q;
   }
  };
 });
 await page.addScriptTag({content:readFileSync('staging/category-listings/pelak-searchable-select.mjs','utf8').replace('export function mountSearchableSelect','function mountSearchableSelect')+'\nwindow.PelakSearchableSelect=mountSearchableSelect;'});
 await page.addScriptTag({content:readFileSync('pelak-category-live.js','utf8')});
 await page.addScriptTag({content:code});
 await page.addScriptTag({content:readFileSync('pelak-admin-sections.js','utf8')});
 await page.evaluate(()=>pelakMountAdminSections());
 await page.locator('#pelakAdminButton-listings').click();
 const list=page.locator('#adminListings'),select=page.locator('#adminReviewPagination select');
 const waitCount=async n=>page.waitForFunction(n=>document.querySelectorAll('#adminListings article').length===n,n);
 await waitCount(2);
 assert.match(await list.innerText(),/pending-property/);
 await page.locator('[data-status=published]').click();await waitCount(30);
 await page.waitForFunction(()=>document.querySelector('#adminPublished').textContent==='منتشرشده: ۳۲');
 assert.match(await page.locator('#adminTotal').innerText(),/۴۱/); // 18 cars + 23 category rows
 assert.match(await list.innerText(),/category-0/);assert.match(await list.innerText(),/car-0/);
 assert.equal(await list.locator('article').nth(1).getAttribute('data-queue-category'),'property');
 const search=page.getByRole('combobox',{name:'جست‌وجو در دستهٔ آگهی'});assert.equal(await search.isVisible(),true);assert.equal(await select.inputValue(),'all');
 await page.locator('#adminPageNext').click();await waitCount(2);
 assert.match(await list.innerText(),/category-16/);assert.equal(await page.locator('#adminPageNext').isDisabled(),true);
 await search.click();await search.fill('املاک');await page.getByRole('option',{name:'املاک',exact:true}).click();await waitCount(9);
 assert.equal(await list.locator('[data-queue-category=property]').count(),9);
 assert.doesNotMatch(await list.innerText(),/خودرو car/);
 await search.click();await page.getByRole('option',{name:'همهٔ دسته‌ها',exact:true}).click();await waitCount(30);
 await page.locator('[data-status=archived]').click();await waitCount(5);
 assert.match(await list.innerText(),/old-car/);assert.match(await list.innerText(),/sold-car/);
 assert.match(await list.innerText(),/expired/);assert.match(await list.innerText(),/sold-service/);assert.match(await list.innerText(),/removed-by-admin/);
 await page.locator('[data-status=draft]').click();await waitCount(3);
 assert.match(await list.innerText(),/draft-motor/);assert.match(await list.innerText(),/returned/);
 await page.evaluate(()=>{window.user=null;window.fixtureRole=null;window.pelakCheckAdminAgain();});
 await waitCount(0);assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS '+engine+' combined listing queues, all status filters, exact counts, pagination, account switch');
}finally{await browser.close();}
