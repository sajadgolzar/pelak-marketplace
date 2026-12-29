from pelak_entry_bridge import ENTRY_STYLE, ENTRY_BRIDGE
import json, html, pathlib, urllib.parse, subprocess
ROOT=pathlib.Path(__file__).resolve().parents[1]
models=json.loads("[[\"ikco-rira\",\"ری‌را ایران خودرو\",\"ایران خودرو\",\"ری را\",\"در ری‌را، سال تولید، نسخه تجهیزات و شرایط گارانتی را از روی مدارک مشخص کنید؛ قیمت تحویل فوری را با حواله مقایسه نکنید.\",\"در بازدید، عملکرد گیربکس در حرکت آرام، دوربین‌ها و تجهیزات الکترونیکی، و سوابق سرویس را بررسی کنید.\",\"برای بودجه مشابه، قیمت تارا و دنا پلاس را هم ببینید.\",\"tara\",\"dena-plus\"],[\"haima-s7\",\"هایما S7 توربو\",\"هایما\",\"S7 توربو\",\"تیپ و سال تولید S7 توربو را با مشخصات سند و جدول تطبیق دهید؛ نسخه‌های متفاوت را با یک قیمت مشترک نسنجید.\",\"سابقه تعویض روغن، وضعیت سیستم خنک‌کننده و کارکرد گیربکس را با کارشناسی مستقل بررسی کنید.\",\"برای مقایسه کراس‌اوورهای مونتاژی، تیگو ۷ پرو و فیدلیتی را هم بررسی کنید.\",\"tiggo-7-pro\",\"fidelity\"],[\"mvm-x22\",\"ام‌وی‌ام X22\",\"مدیران خودرو\",\"ام وی ام x22\",\"نام دقیق تیپ و گیربکس را از مدارک استخراج کنید؛ مدل‌های X22 و دیگر خانواده‌های ام‌وی‌ام را یکی فرض نکنید.\",\"عملکرد گیربکس، وضعیت جلوبندی، صدای کابین و سابقه سرویس را در بازدید بررسی کنید.\",\"برای انتخاب کراس‌اوور جمع‌وجور، قیمت X55 پرو و تیگو ۷ پرو را مقایسه کنید.\",\"mvm-x55-pro\",\"tiggo-7-pro\"],[\"mvm-x55-pro\",\"ام‌وی‌ام X55 پرو\",\"مدیران خودرو\",\"ام وی ام x55 پرو\",\"سال ساخت و نام کامل تیپ X55 پرو را از روی سند مشخص کنید؛ شرایط گارانتی و تحویل روی مبلغ معامله اثر دارد.\",\"سوابق سرویس گیربکس، وضعیت ترمز و لاستیک، عملکرد نمایشگر و تجهیزات را بررسی کنید.\",\"X22 و تیگو ۷ پرو گزینه‌های دیگری برای مقایسه بودجه هستند.\",\"mvm-x22\",\"tiggo-7-pro\"],[\"lamari-eama\",\"لاماری ایما\",\"لاماری\",\"ایما\",\"ایما را با نام دقیق نسخه در جدول و مدارک مقایسه کنید؛ تیپ‌های دیگر لاماری را جایگزین این مدل نکنید.\",\"سابقه سرویس، رفتار گیربکس در ترافیک و وضعیت تجهیزات الکترونیکی را با کارشناسی مستقل بررسی کنید.\",\"برای مقایسه قیمت کراس‌اوورها، دیگنیتی و تیگو ۷ پرو را نیز ببینید.\",\"dignity\",\"tiggo-7-pro\"],[\"kmc-j7\",\"کی‌ام‌سی J7\",\"کرمان موتور\",\"J7\",\"در مقایسه قیمت، J7 و J7 EV را جدا در نظر بگیرید؛ این جدول فقط مدل J7 را پوشش می‌دهد.\",\"عملکرد گیربکس، تجهیزات کابین، وضعیت بدنه و سوابق سرویس را در بازدید کنترل کنید.\",\"قیمت را با جک J4 و تارا بر اساس بودجه و نیاز خود بسنجید.\",\"jac-j4\",\"tara\"],[\"toyota-rav4\",\"تویوتا راو ۴\",\"تویوتا\",\"راو 4\",\"نسخه بنزینی و هیبریدی را یکی فرض نکنید؛ این جدول فقط ردیف‌های راو ۴ با نام دقیق منبع را نمایش می‌دهد.\",\"سال میلادی، مدارک واردات، وضعیت خدمات و اصالت تجهیزات را بررسی کنید؛ برای نمونه کارکرده گزارش فنی مستقل بگیرید.\",\"قیمت توسان و اسپورتیج را نیز برای مقایسه بودجه بررسی کنید.\",\"hyundai-tucson\",\"kia-sportage\"],[\"hyundai-elantra\",\"هیوندای النترا\",\"هیوندای\",\"النترا\",\"سال میلادی، نسل و تیپ وارداتی النترا را از روی سند مشخص کنید؛ نمونه‌های وارداتی متفاوت ممکن است تجهیزات یکسان نداشته باشند.\",\"مدارک ورود، پوشش گارانتی، وضعیت بدنه و کارکرد واقعی را بررسی کنید و هزینه سرویس اولیه را در بودجه بگنجانید.\",\"کرولا و مزدا ۳ وارداتی را هم برای انتخاب سدان مقایسه کنید.\",\"toyota-corolla\",\"mazda-3\"],[\"kia-cerato\",\"کیا سراتو\",\"کیا\",\"سراتو\",\"نسل، سال میلادی و تیپ سراتو را از روی مدارک تعیین کنید؛ قیمت نمونه‌های مونتاژی قدیمی را با خودرو صفر وارداتی یکسان ندانید.\",\"مدارک واردات، شرایط خدمات، گیربکس و سابقه تعمیرات نمونه کارکرده را بررسی کنید.\",\"برای انتخاب سدان، النترا و کرولا را نیز مقایسه کنید.\",\"hyundai-elantra\",\"toyota-corolla\"]]")
E=lambda x:html.escape(str(x),quote=True)
P=lambda s: ROOT/s
read=lambda s:P(s).read_text(encoding="utf-8")
def write(s,v):
 p=P(s);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(v,encoding="utf-8")
def once(s,old,new):
 v=read(s);assert v.count(old)==1,(s,old);write(s,v.replace(old,new,1))
snapshot=json.loads(read("pelak-market-snapshot.json"))
for slug,name,brand,model,*_ in models:
 assert any(r["brand"]==brand and r["model"]==model and r["price"]>0 for r in snapshot["rows"]),slug
 assert not P("prices/"+slug+"/index.html").exists(),slug
mapping=read("pelak-market-view.mjs")
marker="];\nexport const BUDGETS="
assert mapping.count(marker)==1
write("pelak-market-view.mjs",mapping.replace(marker,","+json.dumps([r[:4] for r in models],ensure_ascii=False,separators=(",",":"))[1:-1]+marker,1))
for slug,name,brand,model,trim,inspect,decision,a,b in models:
 path="/prices/"+slug+"/"
 canonical="https://pelakauto.ir"+path
 title="قیمت روز "+name+" صفر و کارکرده | پلاک"
 desc="جدول قیمت بازار "+name+" به تفکیک تیپ و سال، تخمین قیمت کارکرده و نکات خرید و کارشناسی در پلاک."
 q=urllib.parse.quote(model)
 related_names=dict((r[0],r[1]) for r in models)
 def related(s):
  labels={"tara":"تارا","dena-plus":"دنا پلاس","tiggo-7-pro":"تیگو ۷ پرو","fidelity":"فیدلیتی","dignity":"دیگنیتی","jac-j4":"جک J4","hyundai-tucson":"توسان","kia-sportage":"اسپورتیج","toyota-corolla":"کرولا","mazda-3":"مزدا ۳"}
  return '<li><a href="/prices/'+s+'/">قیمت '+E(related_names.get(s,labels.get(s,s)))+'</a></li>'
 schema=json.dumps({"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"پلاک","item":"https://pelakauto.ir/"},{"@type":"ListItem","position":2,"name":"قیمت روز خودرو","item":"https://pelakauto.ir/prices/"},{"@type":"ListItem","position":3,"name":name,"item":canonical}]},ensure_ascii=False)
 page='<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+E(title)+'</title><meta name="description" content="'+E(desc)+'"><link rel="canonical" href="'+canonical+'"><meta property="og:title" content="'+E(title)+'"><meta property="og:description" content="'+E(desc)+'"><meta property="og:url" content="'+canonical+'"><link rel="stylesheet" href="/pelak-font.css?v=1"><link rel="stylesheet" href="/discovery.css?v=3"><script type="module" src="/discovery.mjs?v=4"></script><script type="application/ld+json">'+schema+'</script>'+ENTRY_STYLE+'</head><body><header><div><a class="brand" href="/">PEL<span>A</span>K | پلاک</a><nav class="topnav"><a href="/prices/">قیمت روز</a><a href="/car-guide/">راهنمای خرید</a></nav></div></header>'+ENTRY_BRIDGE+'<main><nav class="crumbs" aria-label="مسیر صفحه"><a href="/">پلاک</a> / <a href="/prices/">قیمت روز خودرو</a></nav><h1>قیمت روز '+E(name)+'</h1><p class="lead">'+E(desc)+'</p><div class="actions"><a class="button" href="/car-price?model='+q+'">تخمین قیمت کارکرده</a><a class="button secondary" href="/?q='+q+'">آگهی‌های همین مدل</a></div><section class="panel"><h2>جدول قیمت صفر به تفکیک تیپ و سال</h2><div id="market-content" data-kind="price" data-key="'+slug+'" aria-live="polite"><!--MARKET_START--><p>در حال دریافت داده معتبر بازار؛ اگر جدول نمایش داده نشد، دریافت مجدد را انتخاب کنید.</p><!--MARKET_END--></div><button id="market-refresh" type="button">دریافت مجدد قیمت‌ها</button><p class="hint">منبع داده بازار: <a href="https://www.hamrah-mechanic.com/carprice/">همراه‌مکانیک</a>؛ زمان داده کنار جدول نمایش داده می‌شود. قیمت معامله قطعی نیست.</p></section><section><h2>تفاوت تیپ‌ها و سال ساخت</h2><p>'+E(trim)+'</p><h2>چک‌لیست بازدید و کارشناسی</h2><p>'+E(inspect)+'</p><h2>قیمت '+E(name)+' کارکرده چگونه تعیین می‌شود؟</h2><p>تیپ دقیق، سال ساخت، کارکرد، وضعیت فنی و بدنه را در تخمین‌گر وارد کنید. برای خودرو دارای آسیب جدی، برآورد آنلاین جایگزین کارشناسی حضوری نیست. قیمت آگهی را نیز با نمونه‌های هم‌تیپ مقایسه کنید.</p></section><section class="panel"><h2>مقایسه گزینه‌های خرید</h2><p>'+E(decision)+'</p><ul>'+related(a)+related(b)+'</ul></section><nav aria-label="راهنماهای مرتبط"><a href="/guides/used-car-checklist/">چک‌لیست خرید خودرو</a> · <a href="/sell-car/">ثبت رایگان آگهی</a> · <a href="/prices/">همه قیمت‌ها</a></nav></main><footer><a href="/">پلاک</a></footer></body></html>'
 write("prices/"+slug+"/index.html",page)
slugs=[m[0] for m in models]
build=read("scripts/build_discovery.py")
old='"hyundai-tucson","kia-sportage"]'
assert build.count(old)==1
build=build.replace(old,old[:-1]+","+json.dumps(slugs,separators=(",",":"))[1:],1)
anchor="compcards=["
assert build.count(anchor)==1
more=[("/prices/"+m[0]+"/","قیمت "+m[1],m[4]) for m in models]
build=build.replace(anchor,"pricecards.extend("+repr(more)+")\n"+anchor,1).replace("قیمت ده مدل خودرو، پنج مقایسه","قیمت مدل‌های خودرو، پنج مقایسه",1)
write("scripts/build_discovery.py",build)
cards=''.join('<a class="card" href="/prices/'+m[0]+'/">'+E(m[1])+'</a>' for m in models)
once("prices/index.html",'<a class="card" href="/prices/kia-sportage/">کیا اسپورتیج</a>', '<a class="card" href="/prices/kia-sportage/">کیا اسپورتیج</a>'+cards)
subprocess.run(["python","scripts/build_discovery.py"],cwd=ROOT,check=True)
manifest=json.loads(read("discovery-manifest.json"))
assert manifest["pricePages"]==29
for s in slugs:
 assert read("sitemap.xml").count("https://pelakauto.ir/prices/"+s+"/")==1
