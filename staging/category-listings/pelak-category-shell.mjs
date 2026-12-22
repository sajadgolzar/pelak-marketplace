const descriptors={
 all:['همه','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','/all/'],
 auto:['خودرو','M3 16v-4l2-5h14l2 5v4M3 12h18M5 16v3m14-3v3','/'],
 property:['املاک','M3 11l9-8 9 8M5 10v11h14V10M9 21v-7h6v7','/property/'],
 motor:['موتورسیکلت','M7 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0m15 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0M4 16l6-7h4l5 7','/motorcycles/'],
 parts:['لوازم یدکی','M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.2 2.2m8.4 8.4 2.2 2.2m0-12.8-2.2 2.2m-8.4 8.4-2.2 2.2M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10z','/parts/'],
 services:['خدمات','M14 6 18 2a6 6 0 0 1-7 9l-7 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 8-8l-4 4z','/services/'],
 business:['کسب‌وکار','M4 10l2-5h12l2 5v3h-2v7H6v-7H4Zm2 3h12m-8 7v-4h4v4','/businesses/'],
 newspaper:['روزنامه','M5 3h14v18H5zM8 7h8v4H8zM8 15h8m-8 3h5','/newspaper/'],
 payments:['خدمات پرداخت','M3 6h18v12H3zM3 10h18m-14 5h4','/#pelakPaymentServices']
};
export const categoryShellDescriptors=Object.freeze(descriptors);
const css=`
/* Same controls in the in-page and standalone category shells. */
.pelak-category-switch{direction:rtl;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:4px;margin:6px 0 10px;background:#edf2f7;border:1px solid #d5e0eb;border-radius:12px;box-sizing:border-box}.pelak-category-switch[hidden]{display:none!important}.pelak-category-switch :is(button,a){display:flex;align-items:center;justify-content:center;gap:6px;min-width:0;min-height:44px;margin:0!important;padding:5px 7px;border:1px solid #d5e0eb;border-radius:10px;background:#fff;color:#344a61;font:inherit;font-size:13px;font-weight:800;text-align:center;text-decoration:none;box-sizing:border-box;line-height:1.55;white-space:normal}.pelak-category-switch :is(button[aria-pressed=true],a[aria-current=page]){background:#e2f5e9;color:#14633a;border-color:#228351}.pelak-category-switch svg{flex:0 0 19px;width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.pelak-category-switch :is(button,a):focus-visible{outline:2px solid #228351;outline-offset:2px}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-subtabs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-subtabs button{box-sizing:border-box;flex:0 1 auto;padding:7px 12px;min-height:44px;background:white;border:1px solid #d6e0eb;color:#10233f;border-radius:10px;font:inherit;font-weight:700;line-height:1.55;white-space:normal;overflow-wrap:anywhere;cursor:pointer}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-subtabs button[aria-pressed=true]{color:#14633a;background:#e2f5e9;border-color:#228351}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>*{min-width:0;min-height:44px;padding:7px 10px;color:#10233f;background:white;border:1px solid #d6e0eb;border-radius:10px;font:inherit;line-height:1.5}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>h3{padding:0;background:transparent;border:0;margin:6px 0;min-height:0}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>select{min-width:148px}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>button{flex:0 1 auto;min-width:100px;font-weight:700}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>[data-category-register]{color:white;background:#10233f;border-color:#10233f}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>[hidden]{display:none!important}
:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>input[type=search]{flex:1 1 180px}
:is(#pelakRealCategoryHost,#category-content) :is(.pelak-category-subtabs button,.pelak-category-catalog-controls button,.pelak-category-catalog-controls a):focus-visible{outline:2px solid #228351;outline-offset:2px}
.pelak-standalone-shell>header.pelak-standalone-header{position:sticky;top:0;z-index:10;min-height:52px;padding:0 12px;display:grid;grid-template-columns:44px 1fr 44px;background:#10233f;color:#fff;gap:6px}
.pelak-standalone-header .pelak-standalone-brand{justify-self:center;display:grid;place-items:center}
.pelak-standalone-header .pelak-standalone-brand img{width:136px;height:auto;max-width:100%;display:block}
.pelak-standalone-header :is(summary,.pelak-standalone-account){display:grid;place-items:center;min-height:44px;color:white;text-decoration:none;cursor:pointer;list-style:none;padding:0}
.pelak-standalone-header summary::-webkit-details-marker{display:none}
.pelak-standalone-header details{position:relative}
.pelak-standalone-header details>div{position:absolute;top:100%;right:0;width:min(244px,84vw);background:white;box-shadow:0 6px 18px #10233f33;border:1px solid #d5dbe3;border-radius:10px;overflow:hidden;padding:4px}
.pelak-standalone-header details>div>a{display:block;color:#10233f;text-decoration:none;padding:10px;border-bottom:1px solid #eef0f3;font-size:13px;font-weight:700}
.pelak-standalone-header svg,.pelak-standalone-dock svg,.pelak-standalone-shell>.tabs svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
.pelak-standalone-shell>.tabs{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:6px auto;padding:0 10px}
.pelak-standalone-shell>.tabs a{min-height:44px;font:inherit;font-size:12px;font-weight:700;padding:4px 2px;gap:2px}
.pelak-standalone-shell>main{padding:8px 10px}
.pelak-standalone-shell>main>h1{font-size:clamp(17px,4vw,20px)}
.pelak-standalone-dock{display:none}
@media(min-width:761px){.pelak-standalone-shell>.tabs{grid-template-columns:repeat(9,minmax(0,1fr))}}
@media(max-width:760px){
 :is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 :is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>select{width:100%;min-width:0;font-size:13px}
 :is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>input[type=search],:is(#pelakRealCategoryHost,#category-content) .pelak-category-catalog-controls>[data-category-register]{grid-column:1/-1;width:100%}
 :is(#pelakRealCategoryHost,#category-content) .pelak-all-search-controls{grid-template-columns:minmax(0,1fr) auto}
 :is(#pelakRealCategoryHost,#category-content) .pelak-all-search-controls>input[type=search]{grid-column:auto}
 :is(#pelakRealCategoryHost,#category-content) .pelak-all-search-controls>button{min-width:0;font-size:13px}
 .pelak-standalone-shell{padding-bottom:calc(68px + env(safe-area-inset-bottom))}
 .pelak-standalone-dock{position:fixed;bottom:0;right:0;left:0;z-index:9;background:#fff;border-top:1px solid #d6e0eb;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:4px 4px calc(4px + env(safe-area-inset-bottom))}
 .pelak-standalone-dock a{display:grid;place-items:center;gap:3px;padding:4px 0;color:#42546a;font-size:11px;text-decoration:none;font-weight:700;min-height:50px}
 .pelak-standalone-dock a[aria-current]{color:#10233f}
 .pelak-standalone-dock a:nth-child(3) svg{background:#10233f;color:white;border-radius:8px;padding:5px;width:32px;height:32px}
}
`;
const el=(doc,tag,text)=>{const a=doc.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const icon=(doc,path)=>{const s=doc.createElementNS('http://www.w3.org/2000/svg','svg'),p=doc.createElementNS(s.namespaceURI,'path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',path);s.append(p);return s;};
export function installCategoryShellStyles(doc=document){if(doc.getElementById('pelak-category-shell-style')||doc.querySelector('link[data-pelak-category-shell]'))return;const style=el(doc,'style',css);style.id='pelak-category-shell-style';doc.head.append(style);}
export function mountStandaloneCategoryShell(doc=document,path=location.pathname){
 installCategoryShellStyles(doc);if(doc.body.classList.contains('pelak-standalone-shell'))return;
 const header=doc.querySelector('body>header'),tabs=doc.querySelector('body>.tabs');if(!header||!tabs)return;
 doc.body.classList.add('pelak-standalone-shell');header.classList.add('pelak-standalone-header');
 const link=(text,href,glyph)=>{const a=el(doc,'a');a.href=href;a.setAttribute('aria-label',text);if(glyph)a.append(icon(doc,glyph));else a.textContent=text;return a;};
 const menu=el(doc,'details'),summary=el(doc,'summary');summary.setAttribute('aria-label','منوی پلاک');summary.append(icon(doc,'M3 6h18M3 12h18M3 18h18'));const items=el(doc,'div');
 for(const [text,href] of [['آگهی‌ها','/'],['درخواست خرید خودرو','/wanted-cars/'],['قیمت روز','/prices/'],['تخمین قیمت','/car-price.html'],['نمایشگاه مجازی','/showrooms/'],['آخرین اخبار خودرویی','/news/'],['پشتیبانی','/?pelakView=support']])items.append(link(text,href));menu.append(summary,items);
 const brand=header.querySelector('a[href="/"]');if(!brand)return;brand.className='pelak-standalone-brand';
 const person='M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5 21v-2a7 7 0 0 1 14 0v2',account=link('پلاک من','/?pelakCategoryNav=account',person);account.className='pelak-standalone-account';header.replaceChildren(menu,brand,account);
 tabs.replaceChildren();for(const [k,[label,glyph,href]] of Object.entries(descriptors)){const a=link(label,href,glyph);a.append(el(doc,'span',label));if(path===href||(path==='/wanted-cars/'&&k==='auto'))a.setAttribute('aria-current','page');tabs.append(a);}
 const dock=el(doc,'nav');dock.className='pelak-standalone-dock';dock.setAttribute('aria-label','منوی اصلی پلاک');
 for(const [label,href,glyph] of [['آگهی‌ها','/',descriptors.auto[1]],['کشف','/explore.html','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM16 8l-2 6-6 2 2-6z'],['ثبت آگهی','/?pelakView=sell','M12 5v14M5 12h14'],['نشان‌ها','/?pelakCategoryNav=favorites','M6 3h12v18l-6-4-6 4z'],['پلاک من','/?pelakCategoryNav=account',person]]){const a=link(label,href,glyph);a.append(el(doc,'span',label));if(label==='آگهی‌ها')a.setAttribute('aria-current','page');dock.append(a);}doc.body.append(dock);
}
