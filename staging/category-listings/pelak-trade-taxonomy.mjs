const groups=[
 ['retail','فروشگاه و بازرگانی',[
  ['grocery','سوپرمارکت و خواربار'],['clothes','پوشاک، کیف و کفش'],['homegoods','لوازم خانه و آشپزخانه'],['furniture','مبلمان و دکوراسیون'],['jewelry','طلا، جواهر و ساعت',true],['electronics','موبایل و لوازم دیجیتال'],['stationery','کتاب و نوشت‌افزار'],['flowers','گل و گیاه'],['wholesale','عمده‌فروشی و پخش'],['onlineshop','فروشگاه اینترنتی']]],
 ['food','خوراک و پذیرایی',[
  ['restaurant','رستوران و کترینگ'],['cafe','کافه و نوشیدنی'],['bakery','نانوایی و شیرینی‌فروشی'],['localfood','محصولات غذایی و محلی'],['butcher','پروتئینی و قصابی'],['fruit','میوه و تره‌بار']]],
 ['building','ساختمان و خدمات منزل',[
  ['contractor','ساخت‌وساز و پیمانکاری'],['decor','نقاشی و دکوراسیون داخلی'],['plumber','لوله‌کشی و تأسیسات'],['electrician','برق‌کاری و روشنایی'],['hvac','سرمایش و گرمایش'],['locksmith','کلیدسازی'],['carpenter','نجاری و کابینت'],['cleaning','نظافت و شست‌وشو'],['appliance','تعمیر لوازم خانگی'],['gardening','باغبانی و فضای سبز']]],
 ['vehicle','حمل‌ونقل و خدمات خودرو',[
  ['autocare','تعمیرگاه و خدمات خودرو'],['inspection','کارشناسی خودرو'],['carwash','کارواش و دیتیلینگ'],['tire','لاستیک و سرویس چرخ'],['logistics','باربری و پیک'],['courier','حمل اثاث و بسته‌بندی'],['parking','پارکینگ و خدمات توقف'],['rental','اجاره خودرو و تجهیزات',true]]],
 ['personal','خدمات شخصی و روزمره',[
  ['salon','آرایشگاه و پیرایش'],['tailor','خیاطی و تعمیر پوشاک'],['laundry','خشکشویی و اتوشویی'],['petcare','نگهداری و خدمات حیوانات خانگی'],['personalcare','مراقبت و خدمات زیبایی',true],['homecare','مراقبت خانگی و سالمندان',true]]],
 ['training','آموزش و فرهنگ',[
  ['language','آموزش زبان'],['tutoring','تدریس خصوصی'],['skills','آموزش مهارتی و فنی'],['driving','آموزش رانندگی',true],['kids','آموزش کودک',true],['music','آموزش موسیقی'],['art','آموزش هنر و صنایع دستی']]],
 ['crafts','صنایع دستی و هنرهای سنتی',[
  ['handicrafts','تولید و فروش صنایع دستی'],['handwoven','قالیبافی، گلیم و بافته‌های حصیری'],['pottery','سفالگری و سرامیک هنری'],['woodcraft','منبت، معرق و صنایع چوبی هنری'],['localcraft','دوخت سنتی و هنرهای بومی'],['craftshop','فروشگاه محصولات هنری']]],
 ['digital','فناوری و رسانه',[
  ['web','طراحی سایت و نرم‌افزار'],['it','پشتیبانی رایانه و شبکه'],['graphic','طراحی گرافیک و تبلیغات'],['photography','عکاسی و فیلم‌برداری'],['print','چاپ و بسته‌بندی'],['content','تولید محتوا و تدوین']]],
 ['wellbeing','سلامت و ورزش',[
  ['clinic','پزشکی و درمانگاه',true],['dental','دندان‌پزشکی',true],['pharmacy','داروخانه',true],['rehab','فیزیوتراپی و توان‌بخشی',true],['therapy','روان‌شناسی و مشاوره',true],['vet','دام‌پزشکی',true],['gym','باشگاه و مربیگری ورزش',true]]],
 ['professional','خدمات تخصصی و اداری',[
  ['legal','وکالت و خدمات حقوقی',true],['accounting','حسابداری و مالیات'],['insurance','بیمه',true],['finance','خدمات مالی و صرافی',true],['translation','ترجمه و ویراستاری'],['consulting','مشاوره و خدمات کسب‌وکار'],['engineering','طراحی و مهندسی']]],
 ['tourism','سفر، گردشگری و مراسم',[
  ['agency','آژانس و خدمات سفر',true],['guide','راهنمای گردشگری',true],['event','برگزاری مراسم'],['venue','تالار و سالن پذیرایی',true],['recreation','تفریح و سرگرمی']]],
 ['industry','صنعت و تولید',[
  ['metal','فلزکاری و جوشکاری'],['machinery','ماشین‌آلات و ابزار صنعتی'],['manufacturing','تولید و ساخت سفارشی'],['textile','نساجی و تولید پوشاک'],['wood','صنایع چوب و مصنوعات']]],
 ['agri','کشاورزی و روستا',[
  ['agriculture','کشاورزی و باغداری'],['greenhouse','گلخانه و نهالستان'],['livestock','دام و طیور',true],['fishery','شیلات و آبزی‌پروری',true],['agritools','خدمات و تجهیزات کشاورزی']]],
 ['estate','ملک و ساختمان',[
  ['realestate','مشاور املاک',true],['propertymanage','مدیریت ساختمان و مجتمع'],['survey','نقشه‌برداری و خدمات ملک',true]]],
 ['homebusiness','مشاغل خانگی و آزاد',[
  ['homefood','تولید خوراکی خانگی'],['homecraft','تولید محصولات خانگی'],['freelance','فریلنسری و خدمات پروژه‌ای'],['repair-home','تعمیرات خانگی']]],
 ['community','خدمات عمومی و سایر',[
  ['cooperative','تعاونی و انجمن',true],['repair-other','تعمیرات سایر کالاها'],['other','سایر / درخواست افزودن رسته',true]]]
];
export const tradeGroups=Object.freeze(groups.map(([id,label,rows])=>Object.freeze({id,label,trades:Object.freeze(rows.map(([id,label,review=false])=>Object.freeze({id,label,review})))})));
export const tradeById=Object.freeze(Object.fromEntries(tradeGroups.flatMap(g=>g.trades.map(t=>[t.id,Object.freeze({...t,group:g.id})]))));
const alias=Object.freeze({
 'برقکار':'electrician','برقکاری':'electrician','لولهکش':'plumber','تاسیساتچی':'plumber','مکانیک':'autocare','موبایلفروشی':'electronics',
 'قنادی':'bakery','کافی‌شاپ':'cafe','کافیشاپ':'cafe','وکیل':'legal','پزشک':'clinic','روانشناس':'therapy','املاکی':'realestate',
 'بنکدار':'wholesale','خدماتکامپیوتر':'it','تورگردان':'guide','مامایی':'clinic','نجار':'carpenter'
});
export function normalizeTrade(v){return String(v??'').normalize('NFKC').replace(/ي|ى/g,'ی').replace(/ك/g,'ک').replace(/[آأإ]/g,'ا').replace(/[\u064b-\u065f]/g,'').replace(/[\s\u200c\u200d،./-]+/g,'').toLowerCase();}
const searchAliases=Object.freeze({craftshop:['نقاشی','نقاشی هنری','سیاه قلم','طراحی چهره','تابلو نقاشی'],art:['آموزش نقاشی','آموزش طراحی چهره'],decor:['نقاشی ساختمان','رنگ آمیزی دیوار']});
export function findTrades(value,group=''){
 const query=normalizeTrade(value);
 const picked=alias[query];
 return tradeGroups.filter(g=>!group||g.id===group).flatMap(g=>g.trades.filter(t=>!query||t.id===picked||normalizeTrade(g.label).includes(query)||normalizeTrade(t.label).includes(query)||(searchAliases[t.id]||[]).some(a=>normalizeTrade(a).includes(query))).map(t=>({...t,group:g.id})));
}
