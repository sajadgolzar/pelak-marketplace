"""Dated comparison and budget examples from the same verified market batch.

All values use exact registered identities and the same-day price validation.
No network calls, additional provider, or estimates. The daily sync owns only
the marked summaries; the live price tables remain independent.
"""
import json
import re
from html import escape

from build_207_summary import capture_note, persian_dates
from build_model_year_summaries import observed, registry
from build_weekly_prices import SOURCE, amount, fa

START = '<!--DECISION_PRICE_SUMMARY_START-->'
END = '<!--DECISION_PRICE_SUMMARY_END-->'
# Cargo and commercial vans are not passenger-car budget examples.
EXCLUDED = {'zamyad-pickup','saipa-pride-151','ikco-arisan-2','jac-t8','kmc-t9',
            'toyota-hiace','saipa-padra-plus','foton-tunland-g7','bahman-inroads','bahman-capra-b'}

def dated_note(snapshot, day, label):
    return (f'<p class="hint">داده ثبت‌شده در <time datetime="{day}">{escape(label)}</time>؛ '
            f'قیمت برآوردی بازار خودرو صفر، نه قیمت کارخانه یا معامله قطعی. منبع: '
            f'<a href="{SOURCE}">همراه‌مکانیک</a>.</p>' + capture_note(snapshot.get('fetchedAt'), day))

def year_label(y):
    return f'{fa(y)} ({ "شمسی" if y < 1700 else "میلادی" })'

def price_value(n):
    return f'<bdi>{amount(n)}</bdi> تومان'

def comparison(c, groups, names, note):
    body = ('<section class="panel" id="decision-price-summary" aria-labelledby="decision-price-heading">'
            '<h2 id="decision-price-heading">مقایسه قیمت بازار بر اساس سال ساخت</h2>'+note+
            '<p>بازه هر مدل مربوط به تمام تیپ‌های دارای داده در همان سال است؛ بازه‌ها الزاماً قیمت نسخه فنی مورد مقایسه در بخش دیگر نیستند.</p>')
    for slug in c['models']:
        body += f'<h3><a href="/prices/{slug}/">قیمت {escape(names[slug])}</a></h3>'
        if not groups[slug]:
            body += '<p>در این تاریخ قیمت تأییدشده برای این مدل ثبت نشده است.</p>'
            continue
        body += '<ul>'
        for y, rows in sorted(groups[slug].items(), reverse=True):
            ps = [p for _, p in rows]
            lo,hi = min(ps),max(ps)
            rng = price_value(lo) if lo == hi else f'<bdi>{amount(lo)}</bdi> تا {price_value(hi)}'
            body += (f'<li data-comp-model="{slug}" data-year="{y}"><strong>مدل {year_label(y)}:</strong> '
                     f'{rng} <small>({fa(len(rows))} تیپ دارای قیمت)</small></li>')
        body += '</ul>'
    return body + '<p>برای قیمت دقیق و تخمین کارکرده، تیپ را در صفحه همان مدل انتخاب کن.</p></section>'

def latest_band(groups, low, cap):
    """One exact model example per family, after newest same-calendar trim selection."""
    examples = []
    for slug, years in groups.items():
        if slug in EXCLUDED:
            continue
        latest = {}
        for year, rows in years.items():
            for trim, price in rows:
                key = (trim, year < 1700)
                if key not in latest or year > latest[key][0]:
                    latest[key] = (year, price)
        eligible = [(price,year,trim) for (trim,_),(year,price) in latest.items()
                    if low < price <= cap]
        if eligible:
            price,year,trim = min(eligible, key=lambda r:(r[0],-r[1],r[2]))
            examples.append((price,slug,year,trim))
    return sorted(examples)

def shortlist(rows, size=6):
    if len(rows) <= size:
        return rows
    return [rows[round(i*(len(rows)-1)/(size-1))] for i in range(size)]

def budget(b, groups, names, note, budgets):
    low, cap = b.get('minimum',0), b['cap']
    rows = latest_band(groups,low,cap)
    body = ('<section class="panel" id="decision-price-summary" aria-labelledby="decision-price-heading">'
            '<h2 id="decision-price-heading">نمونه خودروهای صفر در محدوده بودجه</h2>'+note)
    body += (f'<p>بین مدل‌های سواری دارای صفحه قیمت در پلاک، {fa(len(rows))} مدل با حداقل یک تیپ '
             'واجد این محدوده در داده همان تاریخ یافت شد. از تازه‌ترین سال هر تیپ در تقویم خودش استفاده شده است.</p>')
    if not rows:
        body += '<p>در این محدوده و در داده ثبت‌شده، نمونه صفر واجد شرایط پیدا نشد. برای کارکرده، آگهی‌های واقعی را بررسی کن.</p>'
    else:
        body += '<p>نمونه‌ها از ارزان‌تر تا نزدیک سقف بودجه انتخاب شده‌اند. این فهرست نمونه است، نه همه قیمت‌های بازار.</p><ul>'
        for price,slug,year,trim in shortlist(rows):
            body += (f'<li data-budget-model="{slug}" data-price="{price}"><h3><a href="/prices/{slug}/">{escape(names[slug])}</a></h3>'
                     f'<p>مدل {year_label(year)}؛ {escape(trim)} — {price_value(price)}</p>'
                     f'<p class="hint">مانده از سقف بودجه پیش از سایر هزینه‌ها: {price_value(cap-price)}</p></li>')
        body += '</ul>'
    previous = next((p for p in budgets if p['cap'] == low), None)
    if previous:
        body += (f'<p><a href="/buying-guides/{previous["slug"]}/">گزینه‌های ارزان‌تر: بودجه {escape(previous["label"])}</a></p>')
    return body + '<p><a href="/buying-guides/">همه راهنماهای بودجه</a> · <a href="/car-price">تخمین قیمت کارکرده</a></p></section>'

def blocks(root,snapshot,day):
    cfg=json.loads((root/'discovery-content.json').read_text(encoding='utf-8'))
    models=registry(root)
    groups=observed(snapshot,day,models)
    names={m[0]:m[1] for m in models}
    note=dated_note(snapshot,day,persian_dates(day)[0])
    out={}
    for c in cfg['comparisons']:
        out['/comparisons/'+c['slug']+'/']=START+comparison(c,groups,names,note)+END
    for b in cfg['budgets']:
        out['/buying-guides/'+b['slug']+'/']=START+budget(b,groups,names,note,cfg['budgets'])+END
    if len(out)!=len(cfg['comparisons'])+len(cfg['budgets']):
        raise ValueError('Duplicate decision page')
    return out

def install(doc, block):
    if doc.count(START)!=1 or doc.count(END)!=1 or doc.index(END)<doc.index(START):
        raise ValueError('Missing or repeated decision summary markers')
    return doc[:doc.index(START)]+block+doc[doc.index(END)+len(END):]

def prepare(root,snapshot,day):
    return {path:install((root/path.strip('/')/'index.html').read_text(encoding='utf-8'),block)
            for path,block in blocks(root,snapshot,day).items()}

def update_sitemap(xml,day,paths):
    for path in paths:
        loc='<loc>https://pelakauto.ir'+path+'</loc>'
        xml,count=re.subn(re.escape(loc)+r'(?:<lastmod>\d{4}-\d{2}-\d{2}</lastmod>)?',
                          lambda _:loc+f'<lastmod>{day}</lastmod>',xml)
        if count!=1:
            raise ValueError('Missing or duplicate decision page: '+path)
    return xml
