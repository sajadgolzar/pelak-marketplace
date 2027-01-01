"""Build crawlable PELAK discovery pages. No external dependencies or price snapshots in HTML."""
from pelak_entry_bridge import ENTRY_STYLE, ENTRY_BRIDGE
import build_price_model_directory as price_directory
import json,pathlib,html,urllib.parse
from build_news import build as build_news
from build_registration import build as build_registration
from build_weekly_prices import build as build_weekly_prices
import build_207_summary as summary207
import build_dena_summary as dena_summary
import build_model_year_summaries as model_year_summaries
import build_brand_price_hubs as brand_hubs
import seo_brand_model_links as brand_model_links
import build_decision_price_summaries as decision_prices
from datetime import datetime
ROOT=pathlib.Path(__file__).resolve().parents[1]
DATA=json.loads((ROOT/'discovery-content.json').read_text())
BASE='https://pelakauto.ir'
E=lambda s:html.escape(str(s),quote=True)
MODELS={m['slug']:m for m in DATA['models']}
COMPS={c['slug']:c for c in DATA['comparisons']}
paths=[]
model_lastmods={}
snapshot=json.loads((ROOT/'pelak-market-snapshot.json').read_text(encoding='utf-8'))
if not isinstance(snapshot.get('rows'),list) or not snapshot['rows']: raise ValueError('Missing market snapshot rows')
# The summary is a dated view of official daily snapshots, not the live API.
summary_day=summary207.local_date(max(snapshot['rows'],key=lambda r:datetime.fromisoformat(r['updatedAt']))['updatedAt'])
decision_blocks=decision_prices.blocks(ROOT,snapshot,summary_day)
summary_prices=summary207.observations(snapshot,summary_day)[1]
summary_markup=summary207.span(summary207.render(summary_day,summary_prices,summary207.read_history(ROOT),snapshot.get("fetchedAt")))
def link(path,text,cls=''):
 return f'<a href="{E(path)}"'+(f' class="{cls}"' if cls else '')+f'>{E(text)}</a>'
def actions(query=None,ref=None):
 qs='?model='+urllib.parse.quote(query) if query else ''
 find='?q='+urllib.parse.quote(query) if query else ''
 estimator_path='/car-price' if query else '/car-price.html'
 estimator_label='تخمین قیمت کارکردهٔ همین مدل' if query else 'تخمین قیمت خودرو'
 return '<div class="actions">'+link(estimator_path+qs,estimator_label,'button')+link('/'+find,'مشاهده آگهی‌ها در پلاک','button secondary')+'</div>'
def seller_link(slug):
 name=MODELS[slug]['name']
 short='۲۰۷' if slug=='peugeot-207' else name
 return f'<p class="hint">می‌خوای {E(short)} خودت رو بفروشی؟ '+link('/sell-car/','ثبت رایگان آگهی فروش '+name)+'</p>'
def cards(items,heading='h3'):
 return '<div class="cards">'+''.join(f'<a class="card" href="{E(p)}"><{heading}>{E(t)}</{heading}><p>{E(d)}</p></a>' for p,t,d in items)+'</div>'
# Keep reviewed search-snippet copy distinct from the visible title and structured article.
SEARCH_META={
 '/prices/dena-plus/':('قیمت دنا پلاس ۱۴۰۴ و ۱۴۰۵؛ دنده‌ای و توربو اتوماتیک','قیمت بازار دنا پلاس صفر مدل ۱۴۰۴ و ۱۴۰۵؛ شش‌دنده، لوآپشن و توربو اتوماتیک آپشنال با تاریخ داده و تخمین قیمت کارکرده.'),
 '/comparisons/tara-vs-shahin/':('تارا یا شاهین اتوماتیک؛ مقایسه و انتخاب',None),
}
def write(path,title,description,body,parent=None,article=False,article_date=None):
 search_title,search_description=SEARCH_META.get(path,(title,None))
 search_description=description if search_description is None else search_description
 style=f'<style>{summary207.STYLE}</style>' if path=='/prices/peugeot-207/' else ''
 script_version=10 if any(path=='/buying-guides/'+b['slug']+'/' and b.get('minimum') for b in DATA['budgets']) else 3
 url=BASE+path;crumb=[('پلاک','/'),('قیمت و راهنمای خرید','/car-guide/')]
 if path=='/car-guide/':crumb=[('پلاک','/')]
 if parent:crumb.append(parent)
 trail='<nav class="crumbs" aria-label="مسیر صفحه"><ol>'+''.join('<li>'+link(p,t)+'</li>' for t,p in crumb)+f'<li aria-current="page">{E(title)}</li></ol></nav>'
 graph=[{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':i+1,'name':t,'item':BASE+p} for i,(t,p) in enumerate(crumb+[(title,path)])]}]
 if article:graph.append({'@type':'Article','headline':title,'description':description,'inLanguage':'fa-IR','datePublished':article_date or DATA['reviewed'],'dateModified':article_date or DATA['reviewed'],'author':{'@type':'Organization','name':'پلاک'},'publisher':{'@type':'Organization','name':'پلاک'},'mainEntityOfPage':{'@type':'WebPage','@id':url}})
 structured=json.dumps({'@context':'https://schema.org','@graph':graph},ensure_ascii=False).replace('</','<\\/')
 doc=f'''<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{E(search_title)} | پلاک</title><meta name="description" content="{E(search_description)}"><link rel="canonical" href="{url}"><meta property="og:type" content="{'article' if article else 'website'}"><meta property="og:title" content="{E(search_title)} | پلاک"><meta property="og:description" content="{E(description)}"><meta property="og:url" content="{url}"><meta name="theme-color" content="#184e5a"><link rel="stylesheet" href="/pelak-font.css?v=1"><link rel="stylesheet" href="/discovery.css?v=2">{style}<script type="module" src="/discovery.mjs?v={script_version}"></script><script type="application/ld+json">{structured}</script>{ENTRY_STYLE}</head><body><header><div>{link('/','PEL<span>A</span>K | پلاک','brand').replace('PEL&lt;span&gt;A&lt;/span&gt;K','PEL<span>A</span>K')}<nav class="topnav" aria-label="منوی راهنما">{link('/prices/','قیمت روز')}{link('/comparisons/','مقایسه خودرو')}{link('/buying-guides/','خرید با بودجه')}{link('/car-price.html','تخمین قیمت')}</nav></div></header>{ENTRY_BRIDGE}<main>{trail}{body}</main><footer>{link('/','بازگشت به پلاک')} · {link('/car-guide/','قیمت و راهنمای خرید خودرو')}</footer></body></html>'''
 target=ROOT/path.strip('/')/'index.html';target.parent.mkdir(parents=True,exist_ok=True);target.write_text(doc);paths.append(path)
def price_model_notes(config):
 if not config: return ''
 return ('<section class="panel" aria-labelledby="price-model-notes"><h2 id="price-model-notes">کدام ردیف قیمت برای خودروی توست؟</h2><ul>'
         +''.join(f'<li><strong>{E(label)}:</strong> {E(copy)}</li>' for label,copy in config['rows'])
         +'</ul></section>')
def compare_207():
 return """<section class="panel" aria-labelledby="compare-207">
<h2 id="compare-207">مقایسه سه تیپ پژو ۲۰۷ مدل ۱۴۰۵؛ TU3 یا TU5P؟</h2>
<p>اگر بودجه برات اولویته، از TU3 شروع کن. اگر سقف شیشه‌ای یا گیربکس اتوماتیک برات مهمه، این دو تیپ TU5P رو جدا ببین. قیمت‌های موجود رو با تاریخ درج‌شده در بخش بالای صفحه مقایسه کن.</p>
<div class="cards">
<article class="card"><h3>دنده‌ای TU3 با ESP</h3><p>موتور ۱٫۴ لیتری، گیربکس دستی. اگر سقف شیشه‌ای و اتوماتیک جزو اولویت‌هات نیست، قیمت این تیپ رو مبنا بگیر و اختلافش رو با دو تیپ TU5P بسنج.</p></article>
<article class="card"><h3>دنده‌ای TU5P سقف شیشه‌ای</h3><p>موتور ۱٫۶ لیتری، گیربکس دستی و سقف شیشه‌ای. اگر سقف شیشه‌ای رو می‌خوای ولی با دندهٔ دستی مشکلی نداری، این ردیف رو ببین. در نمونهٔ کارکرده، شیشه و آب‌بندی اطرافش رو بررسی کن.</p></article>
<article class="card"><h3>اتوماتیک TU5P بدون سقف شیشه‌ای</h3><p>موتور ۱٫۶ لیتری، گیربکس اتوماتیک، بدون سقف شیشه‌ای. اگر اولویتت رانندگی بدون تعویض دنده‌ست، این تیپ رو مقایسه کن. در نمونهٔ کارکرده، کارکرد گیربکس و سابقهٔ سرویسش رو بررسی کن.</p></article>
</div>
<p class="hint">فرق قیمت دو تیپ TU5P فقط قیمتِ گیربکس یا سقف نیست؛ این دو ویژگی هم‌زمان فرق دارند. قبل از خرید، کد کلاس و تجهیزات همون خودرو رو از مدارکش بررسی کن.</p>
<p class="hint">منبع حجم موتور: <a href="https://padidehkhodro.com/wp-content/uploads/2024/04/Peugeot-207i-car-manual.pdf#page=134">راهنمای محصول ایران‌خودرو، اطلاعات فنی موتور</a>. این دفترچه چند نسخه را پوشش می‌دهد و فهرست تجهیزات قطعی مدل ۱۴۰۵ نیست.</p>
</section>"""
def market(kind,key,show_source=False):
 source='<p class="hint">منبع قیمت‌های پایه: <a href="https://www.hamrah-mechanic.com/carprice/">همراه‌مکانیک</a>. زمان داده کنار جدول می‌آید؛ عددها قیمت فروش قطعی نیستند.</p>' if show_source else ''

 return f'<section class="panel" aria-labelledby="market-heading"><h2 id="market-heading">'+('قیمت روز تیپ‌ها' if kind=='price' else 'کدام خودروهای صفر داخل این بودجه‌اند؟')+f'</h2><div id="market-content" data-kind="{kind}" data-key="{key}" aria-live="polite"><!--MARKET_START--><p>جدول قیمت تازه در حال دریافت است. اگر جدول نمایش داده نشد، دریافت مجدد قیمت را بزن یا محاسبه‌گر را باز کن.</p><!--MARKET_END--></div><button id="market-refresh" type="button">دریافت مجدد قیمت‌ها</button>{source}<noscript><p>برای تازه‌سازی خودکار جدول و استفاده از محاسبه‌گر، جاوااسکریپت را فعال کن. راهنمای متنی این صفحه بدون آن هم قابل خواندن است.</p></noscript></section>'
def sections(items):return ''.join(f'<section><h2>{E(h)}</h2><p>{E(p)}</p></section>' for h,p in items)
for m in DATA['models']:
 config=m.get('pricePage')
 title=config['title'] if config else 'قیمت روز '+m['name']+'؛ صفر و راهنمای قیمت کارکرده'
 model_lastmods['/prices/'+m['slug']+'/']='2026-12-25'
 cta=actions(m['query'])+seller_link(m['slug'])
 overview=''
 if m['slug']=='peugeot-207':
  overview=summary_markup+cta+compare_207()
  cta=''
 if m['slug']=='dena-plus':
  overview=dena_summary.span(snapshot,summary_day)+cta
  cta=''
  if dena_summary.observations(snapshot,summary_day): model_lastmods['/prices/dena-plus/']=summary_day.isoformat()
 body=f'<p class="kicker">قیمت خودرو</p><h1>{E(title)}</h1>'+overview+f'<p class="lead">{E(m["intro"])}</p>'+cta+market('price',m['slug'],True)+price_model_notes(config)
 body+='<section class="panel" aria-label="تاریخچه قیمت خودرو"><h2>نمودار تاریخچه قیمت '+E(m['name'])+'</h2><p>روند قیمت پیشنهادی خودروهای صفر را به تفکیک تیپ و سال ساخت دقیق، با تاریخ منبع و بازه‌های دارای داده کافی مشاهده کن. نمودار، قیمت معامله قطعی نیست.</p>'+link('/prices/history/?q='+urllib.parse.quote(m['query']),'مشاهده نمودار همین مدل','button secondary')+'</section>'
 body+=sections([('قبل از مقایسه قیمت، تیپ را مشخص کن',m['trim']),('در بازدید چه چیزهایی را بررسی کنیم؟',m['inspect']),('چطور از قیمت روز به تصمیم خرید برسیم؟',m['decision'])])
 body+='<section class="panel"><h2>قیمت '+E(m['name'])+' کارکرده چگونه برآورد می‌شود؟</h2><p>در جدول، «تخمین همین تیپ» را انتخاب کن. مدل و تیپ به محاسبه‌گر منتقل می‌شود؛ سپس سال ساخت، کارکرد و وضعیت بدنه را تکمیل کن. قیمت صفرِ جدول، قیمت یک خودروی کارکرده با شرایط نامعلوم نیست. برای آسیب شاسی، سقف، ستون یا ایراد فنی جدی، ارزیابی حضوری لازم است.</p><p>اگر تیپ یا نسل خودروی تو در داده‌های موجود نیست، از نام نزدیک به جای آن استفاده نکن. در این حالت آگهی‌های واقعاً مشابه و گزارش کارشناسی، مبنای بهتری برای مذاکره‌اند.</p></section>'
 body+='<section><h2>پرسش‌های قیمت '+E(m['name'])+'</h2><details><summary>آیا این مبلغ، قیمت فروش قطعی یا موجودی پلاک است؟</summary><p>خیر. جدول، قیمت برآوردی بازار برای خودرو صفر است. مبلغ نهایی، تحویل و موجودی باید در معامله واقعی تأیید شود.</p></details><details><summary>چرا دو خودروی هم‌سال قیمت متفاوت دارند؟</summary><p>تیپ، موتور، گیربکس، کارکرد، رنگ، سابقه تعمیر و شرایط معامله می‌توانند متفاوت باشند. ابتدا مشخصات دو نمونه را یکسان و روشن کن.</p></details><details><summary>آیا قیمت فردا یا نمودار گذشته هم وجود دارد؟</summary><p>پیش‌بینی قیمت فردا ارائه نمی‌شود. برای بررسی تغییرات گذشته، <a href="/prices/history/?q='+urllib.parse.quote(m['query'])+'">نمودار تاریخچه همین مدل</a> را باز کن. فقط بازه‌های دارای داده کافی نمایش داده می‌شوند. زمان و منبع داده را بررسی کن.</p></details></section>'
 if m['compare']:body+='<section><h2>مقایسه‌های مرتبط</h2>'+cards([('/comparisons/'+s+'/',COMPS[s]['title'],COMPS[s]['scope']) for s in m['compare']])+'</section>'
 body+='<section><h2>انتخاب بر اساس بودجه</h2>'+cards([('/buying-guides/'+b['slug']+'/', 'با '+b['label']+' چه ماشینی بخریم؟','گزینه‌های صفر داخل بودجه و راهنمای بررسی کارکرده') for b in DATA['budgets'][:3]])+link('/buying-guides/','همه راهنماهای خرید بر اساس بودجه')+'</section>'
 description=config['description'] if config else 'قیمت روز '+m['name']+' به تفکیک تیپ و سال، تخمین کارکرده و نکات مقایسه آگهی‌ها در پلاک.'
 write('/prices/'+m['slug']+'/',title,description,body,('قیمت روز خودرو','/prices/'))
USED_REPORT='https://social.khodro45.com/annualreport/downloads/khodro45-annual-report-1404.pdf#page=37'
USED_SECTION=[]
for m in DATA['usedMarketModels']:
 name=m['name']; slug=m['slug']; path='/prices/'+slug+'/'
 if slug in MODELS or path in paths: raise ValueError('Duplicate used model: '+slug)
 title='قیمت '+name+' کارکرده؛ راهنمای مقایسه آگهی‌ها'
 desc='راهنمای بررسی قیمت '+name+' کارکرده به تفکیک تیپ، سال و وضعیت خودرو؛ مقایسه آگهی‌های مشابه و بررسی پوشش تخمین‌گر پلاک.'
 listing_query='/?q='+urllib.parse.quote(m['query'])
 estimator_query='/car-price?model='+urllib.parse.quote(m['query'])
 body=f'<p class="kicker">بازار کارکرده</p><h1>{E(title)}</h1><p class="lead">{E(m["intro"])}</p>'
 body+='<div class="actions">'+link(listing_query,'جست‌وجوی آگهی‌های '+name,'button')+link(estimator_query,'بررسی پوشش تخمین‌گر برای '+name,'button secondary')+'</div>'
 body+='<p class="hint">اگر تیپ دقیق در تخمین‌گر پایهٔ معتبر ندارد، برای آن تخمین عددی نمی‌دهیم. قیمت خودروی صفرِ مدل دیگر را جایگزین نکن. عدد درج‌شده در آگهی، قیمت پیشنهادی فروشنده است؛ نه مبلغ معامله.</p>'
 body+=sections([('چه تیپی را مقایسه کنیم؟',m['trim']),('پیش از خرید چه چیزهایی را بررسی کنیم؟',m['inspect']),('مثال مقایسهٔ دو آگهی',m['example'])])
 related={'peugeot-206':('/prices/peugeot-207/','قیمت روز پژو ۲۰۷'),'peugeot-pars':('/guides/used-car-checklist/','چک‌لیست خرید خودرو کارکرده'),'samand':('/prices/soren-plus/','قیمت روز سورن پلاس')}[slug]
 body+='<p>'+link(related[0],related[1])+' · '+link('/sell-car/','ثبت رایگان آگهی فروش')+'</p>'
 body+='<p class="hint">مبنای انتخاب مدل: '+link(USED_REPORT,'گزارش سالانهٔ خودرو۴۵، ۱۴۰۴، بخش معاملات')+'؛ این گزارش آمار رسمی کل بازار ایران نیست.</p>'
 model_lastmods[path]='2026-12-19'
 write(path,title,desc,body,('قیمت روز خودرو','/prices/'))
 USED_SECTION.append((path,'بررسی قیمت '+name+' کارکرده',m['trim']))
used_links='<section id="used-market-models"><h2>مدل‌های پرمعامله در داده‌های بازار کارکرده</h2><p>این انتخاب از گزارش معاملات خودرو۴۵ در سال ۱۴۰۴ آمده، نه از رتبه‌بندی کل معاملات ایران. برای مدل‌هایی که قیمت پایهٔ معتبر ندارند، راهنمای مقایسهٔ آگهی‌ها را ببین.</p>'+cards(USED_SECTION+[
 ('/prices/peugeot-207/','قیمت روز پژو ۲۰۷','تفکیک دنده‌ای، اتوماتیک و تیپ‌های موتور.'),
 ('/prices/dena-plus/','قیمت روز دنا پلاس','ابتدا تیپ، موتور و گیربکس را با سند تطبیق بده.'),
 ('/prices/mvm-x22/','قیمت روز ام‌وی‌ام X22','نسخهٔ دقیق، گیربکس و سال را جدا مقایسه کن.')
 ])+'</section>'
for c in DATA['comparisons']:
 body=f'<p class="kicker">مقایسه برای تصمیم خرید</p><h1>{E(c["title"])}</h1><p class="lead">{E(c["intro"])}</p><p class="note">دامنه مقایسه: {E(c["scope"])}</p><section class="panel"><h2>تفاوت‌های مشخص و قابل بررسی</h2><div class="table-wrap" tabindex="0" role="region" aria-label="جدول مقایسه"><table><thead><tr><th scope="col">معیار</th>'+''.join('<th scope="col">'+E(v)+'</th>' for v in c['columns'])+'</tr></thead><tbody>'+''.join('<tr><th scope="row">'+E(r[0])+'</th>'+''.join('<td>'+E(v)+'</td>' for v in r[1:])+'</tr>' for r in c['facts'])+'</tbody></table></div><p class="hint">اعداد و مشخصات این جدول مربوط به نسخه‌های ذکرشده در اسناد مبنا هستند؛ تجهیزات سال و کد کلاس دیگر را جدا بررسی کن.</p></section>'
 body=body.replace('<section class="panel"><h2>تفاوت‌های مشخص و قابل بررسی',decision_blocks['/comparisons/'+c['slug']+'/']+'<section class="panel"><h2>تفاوت‌های مشخص و قابل بررسی',1)
 if c.get('priceOnly'):
  body=body.replace('اعداد و مشخصات این جدول مربوط به نسخه‌های ذکرشده در اسناد مبنا هستند؛ تجهیزات سال و کد کلاس دیگر را جدا بررسی کن.','این جدول راهنمای انتخاب و بررسی نسخه است، نه جدول مشخصات فنی یا نتیجه تست رانندگی.')
 body+=sections(c['sections'])
 body+='<section class="panel"><h2>قبل از تصمیم، این چهار پاسخ را ثبت کن</h2><ul><li>نسخه دقیق و سال هر دو گزینه چیست؟</li><li>بعد از خرید، چقدر بودجه سرویس و تعمیر باقی می‌ماند؟</li><li>کدام تجهیزات برای استفاده خودت ضروری‌اند؟</li><li>گزارش مستقل بدنه و فنی چه تفاوتی بین دو نمونه نشان می‌دهد؟</li></ul><p>این راهنما تجربه تست رانندگی یا رتبه‌بندی ایمنی آزمایشگاهی ارائه نمی‌کند. نتیجه انتخاب به نیاز تو و وضعیت همان دو خودروی مورد معامله وابسته است.</p></section>'
 body+='<section><h2>قیمت روز و آگهی‌های مرتبط</h2>'+cards([('/prices/'+s+'/', 'قیمت روز '+MODELS[s]['name'],'جدول تیپ‌ها و اتصال به تخمین قیمت کارکرده') for s in c['models']])+actions()+'</section>'
 body+='<details class="sources"><summary>'+('منبع داده قیمت' if c.get('priceOnly') else 'اسناد فنی این مقایسه')+'</summary><ul>'+''.join('<li>'+link(url,title)+'</li>' for title,url in c['sources'])+'</ul>'+('' if c.get('priceOnly') else '<p>بازبینی محتوای راهنما: ۳۰ آبان ۱۴۰۵. نسخه‌های قدیمی اسناد، جای مشخصات همان کد محصول مورد معامله را نمی‌گیرند.</p>')+'</details>'
 write('/comparisons/'+c['slug']+'/',c['title'],c['scope']+'؛ بررسی تفاوت‌ها، نیاز خریدار و قیمت روز در پلاک.',body,('مقایسه خودرو','/comparisons/'),True,c.get('reviewed'))
for b in DATA['budgets']:
 title='با '+b['label']+' چه ماشینی بخریم؟'
 body='<p class="kicker">راهنمای خرید بر اساس بودجه</p><h1>'+E(title)+'</h1><p class="lead">'+E(b['intro'])+'</p>'+decision_blocks['/buying-guides/'+b['slug']+'/']+market('budget',b['slug'],True)+sections(b['sections'])
 body+=f'''<section class="panel"><h2>سقف واقعی خرید خودت را حساب کن</h2><p>هزینه‌ها را با مبلغ واقعی یا برآورد خودت وارد کن؛ هیچ نرخ قانونی یا هزینه ثابتی در این فرم فرض نشده است.</p><form id="ownership-form" class="filter"><label>کل بودجه (تومان)<input id="total-budget" inputmode="numeric" value="{b['cap']}" required></label><label>جمع هزینه‌های کنارگذاشته‌شده (تومان)<input id="ownership-costs" inputmode="numeric" value="0" required></label><button type="submit">محاسبه سقف خرید</button></form><p class="hint">کارشناسی، بیمه، هزینه‌های معامله و سرویس اولیه را طبق وضعیت واقعی خودت جمع کن. این محاسبه، قیمت خودرو یا مبلغ الزامی هزینه‌ها را تعیین نمی‌کند.</p><p id="ownership-result" role="status"></p></section>'''
 body+='<section><h2>مسیر بررسی آگهی کارکرده</h2><ol><li>تیپ، سال، کارکرد و وضعیت بدنه را از فروشنده بخواه.</li><li>چند آگهی واقعاً مشابه را کنار هم بگذار؛ قیمت درخواستی را با قیمت معامله قطعی یکی ندان.</li><li>قبل از تصمیم نهایی، گزارش کارشناسی مستقل و هزینه رفع ایرادها را بگیر.</li></ol>'+actions()+'</section><section><h2>مقایسه‌هایی که به انتخاب کمک می‌کنند</h2>'+cards([('/comparisons/'+c['slug']+'/',c['title'],'مقایسه کاربرد و نسخه مشخص؛ قرارگرفتن در بودجه را با جدول تازه بررسی کن') for c in DATA['comparisons'][:4]])+'</section>'
 if b.get('minimum'):
  body=body.replace('کدام خودروهای صفر داخل این بودجه‌اند؟','قیمت تازه خودروهای صفر در این محدوده')
  body+='<p>'+link('/buying-guides/','مشاهده سایر بازه‌های بودجه')+'</p>'
  if b['cap']>=7000000000:
   body+='<section><h2>قیمت برندها را جدا بررسی کن</h2>'+cards([('/prices/brands/mvm/','قیمت ام‌وی‌ام','مدل، تیپ و سال ساخت'),('/prices/brands/fownix/','قیمت فونیکس','نسخه‌های دارای قیمت'),('/prices/brands/toyota/','قیمت تویوتا','سال میلادی و نام دقیق نسخه')])+'</section>'
 desc=('گزینه‌های صفر بیش از '+b['lowerLabel']+' تا '+b['label'] if b.get('minimum') else 'گزینه‌های صفر تا '+b['label'])+' بر اساس قیمت تازه، راهنمای بررسی کارکرده و محاسبه سقف هزینه خرید.'
 write('/buying-guides/'+b['slug']+'/',title,desc,body,('راهنمای خرید با بودجه','/buying-guides/'),True,b.get('reviewed'))
for item, prefix in [(c,'/comparisons/') for c in DATA['comparisons']]+[(b,'/buying-guides/') for b in DATA['budgets']]:
 model_lastmods[prefix+item['slug']+'/']=max(summary_day.isoformat(),item.get('reviewed',''))
# Curated new price guides use the same exact market registry and current daily
# source. Keep model-specific guidance separate from the verified year data.
expanded_models=json.loads((ROOT/'price-model-expansion.json').read_text(encoding='utf-8'))
registered_models={m[0]:m for m in model_year_summaries.registry(ROOT)}
if len({m['slug'] for m in expanded_models})!=len(expanded_models):
 raise ValueError('Duplicate expanded model')
for m in expanded_models:
 slug,name,brand,model=(m[k] for k in ('slug','name','brand','model'))
 path='/prices/'+slug+'/'
 if registered_models.get(slug)!=[slug,name,brand,model] or path in paths or slug in m['related'] or not all(r in registered_models for r in m['related']):
  raise ValueError('Invalid expanded price model: '+slug)
 title='قیمت روز '+name+'؛ صفر و کارکرده'
 # Exact row links carry immutable quote refs. A short/shared source code
 # must not preselect an unrelated model in the estimator.
 brand_query_models={'X5','C','X2','7x','L7','T8','BZ4','ID4','LX(SX)','VX(QX)','HR-V','Q5 E-tron','K3','H6','T9','T5','C3-XR','ZR-V','cx50','ID.UNYX','EZ6','X3','A','U5 پلاس','BZ3','X35','VS5','511','SX5','SR3','SR6','EV5','GS8','DL5','6HEV','ENS1','H5','کاپراB','سری 3','سری 2','CR-V','CX30','آریزو 6 پرو','پارس\u200c نوا'}
 cta=actions(model) if model not in brand_query_models else '<div class="actions">'+link('/car-price','تخمین قیمت کارکرده','button')+link('/?q='+urllib.parse.quote(brand+' '+model),'مشاهده آگهی‌های همین مدل','button secondary')+'</div>'
 body='<p class="kicker">قیمت خودرو</p><h1>'+E(title)+'</h1><p class="lead">'+E(m['intro'])+'</p>'+cta
 body+='<p class="hint">'+link('/sell-car/','ثبت رایگان آگهی فروش '+name)+'</p>'+market('price',slug,True)
 body+='<section><h2>قبل از مقایسه قیمت '+E(name)+'، تیپ و سال را بررسی کن</h2><p>'+E(m['guide'])+'</p></section>'
 body+='<section class="panel"><h2>تخمین قیمت '+E(name)+' کارکرده</h2><p>در جدول «تخمین همین تیپ» را انتخاب کن تا مرجع دقیق قیمت خودرو صفر به تخمین‌گر منتقل شود. سال، کارکرد، وضعیت بدنه و تعمیرات را تکمیل کن؛ مبلغ نهایی به کارشناسی و شرایط معامله بستگی دارد.</p></section>'
 body+='<section class="panel" aria-label="تاریخچه قیمت خودرو"><h2>نمودار تاریخچه قیمت '+E(name)+'</h2><p>تغییر قیمت بازار را برای همان تیپ و سال، فقط در بازه‌هایی که داده کافی دارند، بررسی کن.</p>'+link('/prices/history/?q='+urllib.parse.quote(brand+' '+model),'مشاهده نمودار همین مدل','button secondary')+'</section>'
 body+='<section><h2>قیمت خودروهای دیگر برای مقایسه</h2><ul>'+''.join('<li>'+link('/prices/'+r+'/','قیمت روز '+registered_models[r][1])+'</li>' for r in m['related'])+'</ul></section>'
 body+='<nav class="actions" aria-label="ادامه در پلاک">'+link('/','مشاهده همه آگهی‌های پلاک','button')+link('/prices/','همه قیمت‌های خودرو','button secondary')+'</nav>'
 write(path,title,'قیمت روز '+name+' به تفکیک تیپ و سال ساخت، جدول قیمت صفر و تخمین کارکرده.',body,('قیمت روز خودرو','/prices/'))
 # New URLs must also load the updated registry in previously cached browsers.
 page=ROOT/path.strip('/')/'index.html'
 page.write_text(page.read_text(encoding='utf-8').replace('/discovery.mjs?v=3','/discovery.mjs?v='+str(m.get('scriptVersion',5))),encoding='utf-8')
expansion_cards=[('/prices/'+m['slug']+'/','قیمت '+m['name'],m['intro']) for m in expanded_models]
pricecards=[('/prices/'+m['slug']+'/', 'قیمت '+m['name'],m['intro']) for m in DATA['models']]
pricecards.extend([('/prices/ikco-rira/', 'قیمت ری\u200cرا ایران خودرو', 'در ری\u200cرا، سال تولید، نسخه تجهیزات و شرایط گارانتی را از روی مدارک مشخص کنید؛ قیمت تحویل فوری را با حواله مقایسه نکنید.'), ('/prices/haima-s7/', 'قیمت هایما S7 توربو', 'تیپ و سال تولید S7 توربو را با مشخصات سند و جدول تطبیق دهید؛ نسخه\u200cهای متفاوت را با یک قیمت مشترک نسنجید.'), ('/prices/mvm-x22/', 'قیمت ام\u200cوی\u200cام X22', 'نام دقیق تیپ و گیربکس را از مدارک استخراج کنید؛ مدل\u200cهای X22 و دیگر خانواده\u200cهای ام\u200cوی\u200cام را یکی فرض نکنید.'), ('/prices/mvm-x55-pro/', 'قیمت ام\u200cوی\u200cام X55 پرو', 'سال ساخت و نام کامل تیپ X55 پرو را از روی سند مشخص کنید؛ شرایط گارانتی و تحویل روی مبلغ معامله اثر دارد.'), ('/prices/lamari-eama/', 'قیمت لاماری ایما', 'ایما را با نام دقیق نسخه در جدول و مدارک مقایسه کنید؛ تیپ\u200cهای دیگر لاماری را جایگزین این مدل نکنید.'), ('/prices/kmc-j7/', 'قیمت کی\u200cام\u200cسی J7', 'در مقایسه قیمت، J7 و J7 EV را جدا در نظر بگیرید؛ این جدول فقط مدل J7 را پوشش می\u200cدهد.'), ('/prices/toyota-rav4/', 'قیمت تویوتا راو ۴', 'نسخه بنزینی و هیبریدی را یکی فرض نکنید؛ این جدول فقط ردیف\u200cهای راو ۴ با نام دقیق منبع را نمایش می\u200cدهد.'), ('/prices/hyundai-elantra/', 'قیمت هیوندای النترا', 'سال میلادی، نسل و تیپ وارداتی النترا را از روی سند مشخص کنید؛ نمونه\u200cهای وارداتی متفاوت ممکن است تجهیزات یکسان نداشته باشند.'), ('/prices/kia-cerato/', 'قیمت کیا سراتو', 'نسل، سال میلادی و تیپ سراتو را از روی مدارک تعیین کنید؛ قیمت نمونه\u200cهای مونتاژی قدیمی را با خودرو صفر وارداتی یکسان ندانید.')])
pricecards.extend(card for card,m in zip(expansion_cards,expanded_models) if m.get("scriptVersion",5)<7)
compcards=[('/comparisons/'+c['slug']+'/',c['title'],c['scope']) for c in DATA['comparisons']]
budgetcards=[('/buying-guides/'+b['slug']+'/', 'خرید خودرو با '+b['label'],'گزینه‌های صفر داخل بودجه، راهنمای کارکرده و سقف هزینه خرید') for b in DATA['budgets']]
# The daily market updater owns the full price index (snapshot, search and tables).
# Preserve it rather than replacing it with the older model-only directory.
daily_price_page=ROOT/'prices/index.html'
daily_html=daily_price_page.read_text(encoding='utf-8')
for marker in ('id="daily-prices"','id="daily-search"','href="https://pelakauto.ir/prices/"','id="daily-guides"'):
 if marker not in daily_html: raise ValueError('Daily price page missing '+marker)
# Move the expansion block into the complete, compact, crawlable directory.
daily_html=brand_hubs.install_navigation(price_directory.install_daily(daily_html, list(registered_models.values())))
daily_price_page.write_text(daily_html,encoding='utf-8')
price_date=datetime.fromisoformat(snapshot['fetchedAt'].replace('Z','+00:00')).date().isoformat()
paths.append('/prices/')
write('/comparisons/','مقایسه خودرو؛ انتخاب مناسب نیاز و بودجه','مقایسه خودروها با قیمت تاریخ‌دار بازار، تفکیک نسخه و راهنمای انتخاب و تخمین قیمت در پلاک.','<h1>مقایسه خودرو</h1><p class="lead">ابتدا نسخه دقیق را مشخص کن، بعد تفاوت‌ها را با نیاز واقعی خودت بسنج.</p>'+cards(compcards,'h2'))
write('/buying-guides/','راهنمای خرید خودرو بر اساس بودجه','راهنمای خرید خودرو با بودجه یک، دو، سه، چهار، پنج، هفت و ده میلیارد تومان؛ قیمت تاریخ‌دار و هزینه کل خرید.','<h1>با بودجه تو چه خودرویی مناسب است؟</h1><p class="lead">بودجه را انتخاب کن؛ گزینه‌های صفر و مسیر بررسی کارکرده جدا نشان داده می‌شوند.</p>'+cards(budgetcards,'h2')+'<section aria-labelledby="budget-guide-method"><h2 id="budget-guide-method">قبل از انتخاب خودرو، بودجه واقعی را مشخص کنید</h2><p>قیمت درج\u200cشده در آگهی تمام هزینه خرید نیست. پیش از انتخاب، مبلغی را برای کارشناسی فنی و بدنه، انتقال مالکیت، بیمه، سرویس\u200cهای اولیه و هزینه\u200cهای احتمالی کنار بگذارید. بهتر است سقف قیمت خودرو را کمی پایین\u200cتر از کل بودجه خود تعیین کنید تا پس از معامله تحت فشار مالی قرار نگیرید.</p><h2>خودروی صفر بخریم یا کارکرده؟</h2><p>در خودروی صفر، وضعیت گارانتی، زمان تحویل، تیپ دقیق و هزینه\u200cهای جانبی را بررسی کنید. در خودروی کارکرده، فقط به سال ساخت و کیلومترشمار اکتفا نکنید؛ سوابق سرویس، سلامت شاسی، رنگ\u200cشدگی، وضعیت موتور و گیربکس و مدارک خودرو باید بررسی شوند. کارشناسی مستقل پیش از پرداخت وجه می\u200cتواند ریسک معامله را کاهش دهد.</p><h2>قیمت\u200cها را با آگهی\u200cهای واقعی مقایسه کنید</h2><p>برای مقایسه منصفانه، خودروهایی را کنار هم بگذارید که از نظر تیپ، سال ساخت، کارکرد و وضعیت بدنه و فنی مشابه باشند. قیمت پیشنهادی فروشنده لزوماً قیمت نهایی معامله نیست. می\u200cتوانید از <a href="/prices/">جدول قیمت روز خودرو</a> برای شناخت بازه بازار و از <a href="/car-price">ابزار تخمین قیمت خودرو</a> برای برآورد اولیه استفاده کنید؛ سپس آگهی\u200cهای مشابه را بررسی کنید.</p><h2>راهنماهای خرید بر اساس بودجه</h2><p>برای دیدن گزینه\u200cها و نکات هر بازه، یکی از راهنماهای زیر را انتخاب کنید:</p><ul>'+''.join('<li>'+link('/buying-guides/'+b['slug']+'/','خرید خودرو با بودجه '+b['label'])+'</li>' for b in DATA['budgets'])+'</ul><p>اگر قصد فروش خودرو دارید، <a href="/sell-car/">راهنمای ثبت رایگان آگهی فروش خودرو</a> را ببینید.</p></section>')
write('/car-guide/','قیمت روز، مقایسه و راهنمای خرید خودرو','قیمت مدل‌های خودرو، مقایسه کاربردی و راهنماهای خرید تا ده میلیارد تومان؛ از بررسی قیمت تا مشاهده آگهی در پلاک.','<p class="kicker">پیش از خرید، انتخابت را روشن کن</p><h1>از قیمت امروز تا انتخاب خودروی بعدی</h1><p class="lead">قیمت تیپ دقیق را ببین، دو گزینه را مقایسه کن و هزینه خرید را با بودجه‌ات بسنج.</p><nav class="toc" aria-label="بخش‌های راهنما"><a href="/prices/">جدول قیمت روز خودروها</a><a href="#compare-models">مقایسه خودرو</a><a href="#budget-guides">انتخاب با بودجه</a></nav><section id="price-models"><h2>قیمت روز خودروها</h2><div class="actions"><a class="button" href="/prices/">مشاهده جدول قیمت روز داخلی، مونتاژی و وارداتی</a></div>'+price_directory.markup(list(registered_models.values()),opened=True)+cards(pricecards)+'</section>'+used_links+'<section id="compare-models"><h2>کدام خودرو برای تو مناسب‌تر است؟</h2>'+cards(compcards)+'</section><section id="budget-guides"><h2>بودجه تو، فهرست انتخاب تو</h2>'+cards(budgetcards)+'</section>'+actions()+'<section><h2>بودجه واردات خودرو</h2>'+cards([('/import-cost/','محاسبه هزینه واردات خودرو','قیمت خرید خارجی، نرخ ارز و هزینه‌های جانبی را با مبالغ استعلام‌شده جمع کن.')])+'</section>'+'<section><h2>راهنمای معامله خودرو</h2>'+cards([('/guides/used-car-checklist/','راهنمای خرید خودرو کارکرده','چک‌لیست بازدید، کارشناسی و بررسی قیمت'),('/guides/sell-car-checklist/','چک‌لیست فروش خودرو','آماده‌سازی عکس، قیمت و هماهنگی بازدید'),('/sell-car/','ثبت رایگان آگهی فروش خودرو','برای فروش ماشین، ثبت آگهی را شروع کن')])+'</section>')
guide_path=ROOT/'car-guide/index.html'
guide_path.write_text(brand_hubs.install_navigation(price_directory.assets(guide_path.read_text(encoding='utf-8'))),encoding='utf-8')
# Additional model pages are maintained separately; never overwrite their HTML.
extra_slugs=["tiggo-7-pro","tiggo-8-pro","fidelity","dignity","jac-j4","toyota-corolla","toyota-camry","mazda-3","hyundai-tucson","kia-sportage","ikco-rira","haima-s7","mvm-x22","mvm-x55-pro","lamari-eama","kmc-j7","toyota-rav4","hyundai-elantra","kia-cerato"]
extra_paths=[]
for slug in extra_slugs:
 path='/prices/'+slug+'/'
 doc=(ROOT/path.strip('/')/'index.html').read_text(encoding='utf-8')
 if f'href="{BASE+path}"' not in doc or f'data-key="{slug}"' not in doc:
  raise ValueError('Additional model page invalid: '+path)
 if path not in paths: extra_paths.append(path)
 if slug in {'tiggo-7-pro','tiggo-8-pro','fidelity','dignity','jac-j4','toyota-corolla','toyota-camry','mazda-3','hyundai-tucson','kia-sportage'}: model_lastmods[path]='2026-12-25'
# All existing market-model pages get a deterministic dated year overview.
for slug, page in model_year_summaries.prepare(ROOT,snapshot,summary_day).items():
 (ROOT/'prices'/slug/'index.html').write_text(page,encoding='utf-8')
 model_lastmods['/prices/'+slug+'/']=summary_day.isoformat()
brand_hubs.write_pages(ROOT,snapshot,summary_day,write)
brand_model_links.install(ROOT)
for slug,_,_,_ in brand_hubs.BRANDS: model_lastmods[brand_hubs.path(slug)]=summary_day.isoformat()
news_date=build_news(ROOT)
build_registration(ROOT)
weekly_prices=build_weekly_prices(ROOT)
seller_lastmods={p:'2026-12-17' for p in ['/guides/sell-car-checklist/','/car-guide/']}
seller_lastmods.update({'/sell-car/':'2027-01-01','/car-price':'2027-01-01','/guides/iran-navigation/':'2027-01-01'})
urls=['/','/brands/','/car-price','/about/','/import-cost/','/ads/','/guides/used-car-checklist/','/guides/sell-car-checklist/','/guides/iran-navigation/']+sorted(paths)+['/ios.html','/sell-car/','/showrooms/','/showrooms/fuman/']+extra_paths+['/legal/','/social/','/news/','/registration/']+list(weekly_prices)
# Generated tool pages are independent of discovery; retain them on every sitemap rebuild.
if (ROOT/'tools/routes.json').is_file():
    urls += json.loads((ROOT/'tools/routes.json').read_text(encoding='utf-8'))
if (ROOT/'prices/history/index.html').is_file(): urls += ['/prices/history/']
if (ROOT/'garage/index.html').is_file(): urls += ['/garage/']
if len(urls)!=len(set(urls)): raise ValueError('Duplicate sitemap URL')
paths.extend(extra_paths)
(ROOT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+BASE+p+'</loc>'+('<lastmod>'+price_date+'</lastmod>' if p=='/prices/' else '<lastmod>'+news_date+'</lastmod>' if p=='/news/' else '<lastmod>2026-12-09</lastmod>' if p=='/legal/' else '<lastmod>2027-01-01</lastmod>' if p=='/about/' else '<lastmod>2026-12-12</lastmod>' if p=='/brands/' else '<lastmod>'+model_lastmods[p]+'</lastmod>' if p in model_lastmods else '<lastmod>'+seller_lastmods[p]+'</lastmod>' if p in seller_lastmods else '<lastmod>'+weekly_prices[p]+'</lastmod>' if p in weekly_prices else '')+'</url>' for p in urls)+'</urlset>\n')
(ROOT/'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://pelakauto.ir/sitemap.xml\nSitemap: https://pelakauto.ir/sitemap-listings.xml\nSitemap: https://pelakauto.ir/sitemap-categories.xml\n')
(ROOT/'discovery-manifest.json').write_text(json.dumps({'pages':paths,'pricePages':sum(p.startswith('/prices/') and p!='/prices/' for p in paths),'comparisonPages':len(DATA['comparisons']),'budgetPages':len(DATA['budgets'])},ensure_ascii=False,indent=2))
print('Built',len(paths),'pages and',len(urls),'sitemap entries')
