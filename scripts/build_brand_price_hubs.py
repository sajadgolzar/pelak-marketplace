"""Generate dated, crawlable brand price comparisons from existing verified model data.

A brand page links to each exact model; it does not invent an aggregate brand
price or duplicate the live trim table. The daily sync owns the dated block.
"""
import re
from html import escape
from build_207_summary import capture_note, persian_dates
from build_model_year_summaries import observed, registry
from build_weekly_prices import SOURCE, amount, fa

START='<!--BRAND_PRICE_SUMMARY_START-->'
END='<!--BRAND_PRICE_SUMMARY_END-->'
NAV_START='<!--BRAND_PRICE_DIRECTORY_START-->'
NAV_END='<!--BRAND_PRICE_DIRECTORY_END-->'
BRANDS=[
 ('ikco','ایران خودرو',('ایران خودرو',),'خانواده‌های پژو، دنا، تارا، رانا و دیگر مدل‌های ثبت‌شده با نام ایران خودرو را با سال و تیپ دقیق مقایسه کن. این فهرست به خودروهایی محدود است که صفحه قیمت اختصاصی دارند.'),
 ('saipa','سایپا',('سایپا',),'قیمت محصولات سایپا مثل شاهین، کوییک، ساینا و اطلس را جداگانه بررسی کن. وانت‌ها و خودروهای سواری در مدل‌های جدا معرفی شده‌اند.'),
 ('toyota','تویوتا',('تویوتا',),'کرولا، کمری، انواع راو ۴ و سایر مدل‌های تویوتا را با توجه به سال میلادی و نوع قوای محرکه مقایسه کن. مدل هیبریدی و بنزینی را یکی ندان.'),
 ('hyundai','هیوندای',('هیوندای',),'برای انتخاب میان سدان‌ها و کراس‌اوورهای هیوندای، سال میلادی و تیپ وارداتی دقیق را کنار قیمت ببین. نسل‌های قدیمی با خودرو صفر وارداتی یکسان نیستند.'),
 ('kia','کیا',('کیا',),'قیمت سدان، کراس‌اوور و مدل‌های برقی کیا را با نام دقیق مدل، سال میلادی و تیپ مقایسه کن. سال و قوای محرکه متفاوت می‌تواند قیمت را تغییر دهد.'),
 ('fownix','فونیکس',('فونیکس',),'قیمت خانواده تیگو، آریزو و FX را به تفکیک مدل، تیپ و سال ببین. آریزو ۶ پرو، GT و آریزو ۸ در مسیرهای مستقل قرار دارند.'),
 ('mvm','ام‌وی‌ام',('مدیران خودرو','ام وی ام'),'خانواده‌های X22، X33، X55، X5 و X77 را جدا بررسی کن. داده برند با دو نام MVM و مدیران خودرو ثبت می‌شود و فقط مدل‌های اختصاصی ام‌وی‌ام اینجا آمده‌اند.'),
 ('kmc','کی‌ام‌سی',('کرمان موتور','کی ام سی'),'مدل‌های J7، X5، ایگل، SR و پیکاپ‌های کی‌ام‌سی را جداگانه ببین. نام منبع برای برخی مدل‌ها کی‌ام‌سی و برای برخی کرمان موتور است.'),
 ('bmw','بی‌ام‌و',('بی ام و',),'سری ۲، سری ۳ و مدل‌های X2 و X3 بی‌ام‌و را با تیپ و سال میلادی مقایسه کن. X3 بک در این فهرست قرار نمی‌گیرد.'),
 ('honda','هوندا',('هوندا',),'وزل، سیویک، CR-V، ZR-V، HR-V و دیگر مدل‌های ثبت‌شده هوندا، از جمله نسخه‌های برقی و هیبریدی، قیمت جداگانه دارند.'),
]

def path(slug): return '/prices/brands/'+slug+'/'

def navigation():
    return (NAV_START+'<details id="brand-price-directory"><summary>قیمت خودرو بر اساس برند</summary>'
            '<ul>'+''.join(f'<li><a href="{path(slug)}">قیمت روز {escape(name)}</a></li>' for slug,name,_,_ in BRANDS)
            +'</ul></details>'+NAV_END)

def install_navigation(doc):
    block=navigation()
    if NAV_START in doc or NAV_END in doc:
        if doc.count(NAV_START)!=1 or doc.count(NAV_END)!=1 or doc.index(NAV_START)>=doc.index(NAV_END):
            raise ValueError('Invalid brand directory markers')
        return re.sub(re.escape(NAV_START)+r'[\s\S]*?'+re.escape(NAV_END),lambda _:block,doc,count=1)
    anchor='<!--MODEL_PRICE_DIRECTORY_END-->'
    if doc.count(anchor)!=1:
        raise ValueError('Missing model price directory')
    return doc.replace(anchor,anchor+block,1)

def entries(root,snapshot,day):
    models=registry(root)
    groups=observed(snapshot,day,models)
    label=persian_dates(day)[0]
    note=capture_note(snapshot.get('fetchedAt'),day).replace('جدول قیمت تازه','جدول تازه هر مدل')
    results={}
    for slug,name,brands,intro in BRANDS:
        members=[m for m in models if m[2] in brands]
        if len(members)<2:
            raise ValueError('Brand hub needs multiple distinct model guides: '+slug)
        covered=sum(bool(groups[m[0]]) for m in members)
        quotes=sum(sum(map(len,groups[m[0]].values())) for m in members)
        body=(f'<section id="brand-price-summary" aria-labelledby="brand-price-heading">'
              f'<h2 id="brand-price-heading">قیمت بازار {escape(name)} بر اساس مدل و سال ساخت</h2>'
              f'<p class="hint">داده‌های ثبت‌شده در <time datetime="{day}">{escape(label)}</time>؛ '
              f'{fa(covered)} مدل دارای قیمت، {fa(quotes)} ردیف تیپ و سال. فقط خودرو صفر و قیمت برآوردی بازار، نه قیمت کارخانه یا معامله قطعی.</p>'
              +note+f'<p class="hint">منبع: <a href="{SOURCE}">همراه‌مکانیک</a>. '
              'بازه هر سال بر اساس کمترین و بیشترین قیمت تیپ‌های ثبت‌شده همان سال است. برای قیمت دقیق تیپ‌ها، جدول تازه و تخمین کارکرده، نام مدل را باز کن.</p>')
        body+='<ul class="brand-model-prices">'
        for mid,mname,_,_ in members:
            body+=f'<li id="brand-model-{mid}"><h3><a href="/prices/{mid}/">قیمت {escape(mname)}</a></h3>'
            if not groups[mid]:
                body+='<p>در این نوبت قیمت تأییدشده‌ای ثبت نشده است؛ صفحه مدل را بررسی کن.</p>'
            else:
                body+='<ul>'
                for year,rows in sorted(groups[mid].items(),reverse=True):
                    lo,hi=min(v for _,v in rows),max(v for _,v in rows)
                    value=f'<bdi>{amount(lo)}</bdi>'+ (f' تا <bdi>{amount(hi)}</bdi>' if lo!=hi else '')+' تومان'
                    calendar='شمسی' if year<1700 else 'میلادی'
                    body+=f'<li data-brand-year="{year}"><strong>مدل {fa(year)} ({calendar}):</strong> {value}'
                    if len(rows)==1: body+=f' <small>({escape(rows[0][0])})</small>'
                    else: body+=f' <small>({fa(len(rows))} تیپ دارای قیمت)</small>'
                    body+='</li>'
                body+='</ul>'
            body+='</li>'
        body+='</ul></section>'
        results[slug]=START+body+END
    return results

def write_pages(root,snapshot,day,write):
    generated=entries(root,snapshot,day)
    for slug,name,_,intro in BRANDS:
        body=(f'<p class="kicker">قیمت خودرو بر اساس برند</p><h1>قیمت روز خودروهای {escape(name)}</h1>'
              f'<p class="lead">{escape(intro)}</p>'+generated[slug]
              +'<section><h2>قیمت کارکرده را چطور بررسی کنیم؟</h2><p>نام مدل و سال دقیق را انتخاب کن. '
              'در صفحه مدل، از تخمین همان تیپ استفاده کن و کارکرد و وضعیت بدنه را وارد کن. مبلغ نهایی به شرایط واقعی خودرو و معامله بستگی دارد.</p>'
              '<div class="actions"><a class="button" href="/car-price">تخمین قیمت خودرو</a>'
              '<a class="button secondary" href="/prices/">جدول همه قیمت‌ها</a>'
              '<a class="button secondary" href="/sell-car/">ثبت رایگان آگهی فروش خودرو</a></div></section>'
              +'<nav aria-label="برندهای دیگر"><h2>قیمت خودروهای برندهای دیگر</h2><ul>'
              +''.join(f'<li><a href="{path(other)}">قیمت روز {escape(n)}</a></li>' for other,n,_,_ in BRANDS if other!=slug)
              +'</ul></nav>')
        write(path(slug),f'قیمت روز خودروهای {name}؛ مدل‌ها و سال ساخت',f'قیمت بازار خودروهای صفر {name} به تفکیک مدل و سال ساخت، بازه تیپ‌های دارای داده، زمان ثبت و پیوند جدول تازه و تخمین کارکرده.',body,('قیمت روز خودرو','/prices/'))

def prepare(root,snapshot,day):
    blocks=entries(root,snapshot,day)
    result={}
    for slug,block in blocks.items():
        doc=(root/'prices'/'brands'/slug/'index.html').read_text(encoding='utf-8')
        if doc.count(START)!=1 or doc.count(END)!=1 or doc.index(START)>=doc.index(END):
            raise ValueError('Invalid brand summary markers: '+slug)
        result[slug]=re.sub(re.escape(START)+r'[\s\S]*?'+re.escape(END),lambda _:block,doc,count=1)
    return result

def update_sitemap(xml,day,slugs):
    for slug in slugs:
        loc='<loc>https://pelakauto.ir'+path(slug)+'</loc>'
        xml,count=re.subn(re.escape(loc)+r'(?:<lastmod>\d{4}-\d{2}-\d{2}</lastmod>)?',
                          lambda _:loc+f'<lastmod>{day}</lastmod>',xml)
        if count!=1: raise ValueError('Missing or duplicate brand sitemap URL: '+slug)
    return xml
