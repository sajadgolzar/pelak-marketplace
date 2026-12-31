"""Generate dated weekly price articles from two provenance-pinned PELAK snapshots."""
from pelak_entry_bridge import ENTRY_STYLE, ENTRY_BRIDGE
from argparse import ArgumentParser
from datetime import date, datetime
from decimal import Decimal
from html import escape
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://pelakauto.ir'
ROUTE = '/prices/weekly/'
SOURCE = 'https://www.hamrah-mechanic.com/carprice/'
REPO = 'https://github.com/sajadgolzar/pelak-marketplace'
TEHRAN = ZoneInfo('Asia/Tehran')
SERIES = (
    ('peugeot-207', 'ایران خودرو', 'پژو 207', 'اتوماتیک - TU5P', 1405, 'پژو ۲۰۷ اتوماتیک TU5P'),
    ('dena-plus', 'ایران خودرو', 'دنا پلاس', '6 دنده', 1405, 'دنا پلاس ۶ دنده'),
    ('tara', 'ایران خودرو', 'تارا', 'اتومات V4', 1405, 'تارا اتوماتیک V4'),
    ('quick', 'سایپا', 'کوییک', 'S', 1405, 'کوییک S'),
    ('runna-plus', 'ایران خودرو', 'رانا', 'پلاس TU5P', 1405, 'رانا پلاس TU5P'),
    ('lamari-eama', 'لاماری', 'ایما', 'اتوماتیک', 1405, 'لاماری ایما اتوماتیک'),
    ('haima-s7', 'هایما', 'S7 توربو', 'پرو', 1405, 'هایما S7 توربو پرو'),
    ('toyota-corolla', 'تویوتا', 'کرولا', 'هیبرید موتور 1800 الیت', 2026, 'تویوتا کرولا هیبرید ۱۸۰۰ الیت'),
)
FA = str.maketrans('0123456789,.', '۰۱۲۳۴۵۶۷۸۹٬٫')
CSS = '.weekly-kicker{color:#487c86;font-weight:700}.weekly-title{margin-bottom:8px}.weekly-meta{color:#46596c}.weekly-summary{background:#edf4fb;border:1px solid #d5e4f2;border-radius:14px;padding:12px 16px}.weekly-table table{min-width:0;width:100%}.weekly-table td,.weekly-table th{vertical-align:top}.weekly-table th a{color:inherit}.weekly-money{white-space:nowrap;direction:ltr;unicode-bidi:isolate}.weekly-up{color:#9e2525}.weekly-down{color:#1c603e}@media(max-width:600px){.weekly-table table{font-size:12px}.weekly-table th,.weekly-table td{padding:7px 4px;overflow-wrap:anywhere}.weekly-money{white-space:normal}}'

def local_date(value):
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        raise ValueError('Snapshot time must have timezone')
    return dt.astimezone(TEHRAN).date()

def iso(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise ValueError('Expected ISO date')
    return date.fromisoformat(value)

def valid_series(rows, day):
    if rows.get('schema') != 1 or rows.get('currency') != 'TOMAN' or rows.get('source',{}).get('url') != SOURCE:
        raise ValueError('Unexpected currency, schema or source')
    if local_date(rows['fetchedAt']) != day:
        raise ValueError('Snapshot not fetched on comparison day')
    result = {}
    seen = set()
    for r in rows['rows']:
        key = tuple(r[k] for k in ('brand','model','trim','year'))
        if key in seen:
            raise ValueError('Ambiguous market identity')
        seen.add(key)
        if local_date(r['updatedAt']) == day and type(r['price']) is int and r['price'] > 0:
            result[key] = r['price']
    return result

def compare(left, right, start, end):
    d1, d2 = iso(start), iso(end)
    if (d2-d1).days != 7:
        raise ValueError('Exactly one week is required')
    left, right = valid_series(left,d1),valid_series(right,d2)
    result = []
    for slug,brand,model,trim,year,label in SERIES:
        key = brand,model,trim,year
        if key not in left or key not in right:
            continue
        a,b = left[key],right[key]
        if abs(b-a)*100 > 35*a:
            # Likely a relabel/correction; never promote an unchecked outlier.
            continue
        result.append({'slug':slug,'before':a,'after':b})
    if len(result) < 3:
        raise ValueError('Fewer than three exact fresh pairs; do not publish')
    return result

def fa(n):
    return str(n).translate(FA)

def amount(n):
    return fa(f'{n:,}')

def strong_amount(n):
    return f'<bdi class="weekly-money">{amount(n)}</bdi>'

def datetime_string(d,label):
    return f'<time datetime="{d}">{escape(label)}</time>'

def layout(title,desc,path,body):
    return f'''<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} | پلاک</title><meta name="description" content="{escape(desc)}">
<link rel="canonical" href="{BASE}{path}"><meta property="og:title" content="{escape(title)} | پلاک"><meta property="og:url" content="{BASE}{path}">
<link rel="stylesheet" href="/pelak-font.css?v=1"><link rel="stylesheet" href="/discovery.css?v=2"><style>{CSS}</style>{ENTRY_STYLE}</head>
<body><header><div><a class="brand" href="/">PEL<span>A</span>K | پلاک</a><nav class="topnav" aria-label="قیمت‌ها"><a href="/prices/">قیمت روز</a><a href="/car-price">تخمین کارکرده</a></nav></div></header>{ENTRY_BRIDGE}
<main><nav class="crumbs" aria-label="مسیر صفحه"><a href="/">پلاک</a> / <a href="/prices/">قیمت روز</a> / <a href="{ROUTE}">گزارش هفتگی</a></nav>{body}</main>
<footer><a href="/prices/">جدول قیمت روز</a> · <a href="/sell-car/">ثبت رایگان آگهی فروش خودرو</a></footer></body></html>
'''

def validate(edition):
    start,end=iso(edition['start']),iso(edition['end'])
    on=iso(edition['published'])
    if (end-start).days != 7 or on < end:
        raise ValueError('Invalid edition dates')
    for key in ('start_label','end_label'):
        if not isinstance(edition[key],str) or not edition[key].strip() or len(edition[key])>48:
            raise ValueError('Invalid date label')
    for key in ('start_commit','end_commit'):
        if not re.fullmatch('[a-f0-9]{40}',edition[key]):
            raise ValueError('Missing immutable snapshot reference')
    by_slug={}
    known={series[0] for series in SERIES}
    for r in edition['rows']:
        if r['slug'] not in known or r['slug'] in by_slug or any(type(r[k]) is not int or r[k]<=0 for k in ('before','after')) or abs(r['after']-r['before'])*100>35*r['before']:
            raise ValueError('Invalid weekly comparison row')
        by_slug[r['slug']]=r
    if len(by_slug)<3:
        raise ValueError('Insufficient exact comparable rows')
    return by_slug

def movement(delta):
    if not delta: return '<span>بدون تغییر</span>'
    cls='weekly-up' if delta>0 else 'weekly-down'
    return f'<span class="{cls}">{"افزایش" if delta>0 else "کاهش"} {strong_amount(abs(delta))}</span>'

def article(e):
    rows=validate(e)
    records=[]
    for slug,_,_,_,year,label in SERIES:
        r=rows.get(slug)
        if not r: continue
        delta=r['after']-r['before']
        pct=Decimal(abs(delta))*100/Decimal(r['before'])
        records.append((slug,label,year,r['before'],r['after'],delta,pct))
    rises=sum(x[5]>0 for x in records)
    drops=sum(x[5]<0 for x in records)
    flat=len(records)-rises-drops
    end,start=e['end_label'],e['start_label']
    title=f'گزارش هفتگی قیمت خودرو؛ {start} تا {end}'
    summary=f'از {fa(len(records))} تیپ بررسی‌شده، {fa(rises)} تیپ گران‌تر و {fa(drops)} تیپ ارزان‌تر شدند و قیمت {fa(flat)} تیپ ثابت ماند.'
    up=max(records,key=lambda z:z[5]); down=min(records,key=lambda z:z[5])
    notable=([up] if up[5]>0 else [])+([down] if down[5]<0 else [])
    lines=[]
    for _,label,year,_,_,delta,_ in notable:
        if delta and delta not in [x[0] for x in lines]:
            lines.append((delta,f'{escape(label)} مدل {fa(year)}: {movement(delta)} تومان'))
    changes=''.join('<li>'+label+'</li>' for _,label in lines)
    body=f'<p class="weekly-kicker">بازار خودرو؛ مقایسهٔ هفتگی</p><h1 class="weekly-title">{escape(title)}</h1><p class="lead">قیمت بازار خودروهای صفر، به تفکیک تیپ و سال ساخت.</p><p class="weekly-meta">دو نقطهٔ مقایسه: {datetime_string(e["start"],start)} و {datetime_string(e["end"],end)}</p><p class="weekly-summary">{summary} این نتیجه فقط دربارهٔ همین نمونه‌هاست، نه کل بازار.</p>'
    if changes:body+=f'<section><h2>بیشترین تغییر در همین نمونه‌ها</h2><ul>{changes}</ul></section>'
    body+='<section><h2>جدول تغییر قیمت‌ها</h2><p class="hint">مبالغ به تومان است. درصد تغییر نسبت به قیمت ابتدای بازه محاسبه شده است.</p><div class="table-wrap weekly-table" role="region" aria-label="جدول گزارش قیمت هفتگی" tabindex="0"><table><thead><tr><th scope="col">مدل و تیپ</th><th scope="col">ابتدای بازه</th><th scope="col">انتهای بازه</th><th scope="col">تغییر</th></tr></thead><tbody>'
    for slug,label,year,a,b,delta,pct in records:
        body+=f'<tr><th scope="row"><a href="/prices/{slug}/">{escape(label)}</a><br><small>مدل {fa(year)}</small></th><td>{strong_amount(a)}</td><td>{strong_amount(b)}</td><td>{movement(delta)}'+(f'<br><small>({fa(f"{pct:.1f}")}٪)</small>' if delta else '')+'</td></tr>'
    body+='</tbody></table></div></section>'
    if len(records)<len(SERIES):
        body+='<p class="hint">بعضی تیپ‌های ثابت گزارش به‌دلیل نبود دادهٔ دقیق در یکی از دو روز یا تغییر غیرعادی، این هفته از مقایسه کنار گذاشته شدند.</p>'
    body+=f'<section class="panel"><h2>روش محاسبه و منبع</h2><p>برای هر ردیف، فقط قیمت همان برند، مدل، تیپ و سال ساخت را در دو روز با فاصلهٔ هفت روز مقایسه کردیم. قیمت‌های مانده از روزهای قدیمی‌تر وارد مقایسه نمی‌شوند. این قیمت‌ها برآورد بازارند، نه فاکتور معامله یا نرخ کارخانه.</p><p>منبع پایه: <a href="{SOURCE}">همراه‌مکانیک</a>؛ دادهٔ ثبت‌شدهٔ پلاک: <a href="{REPO}/blob/{e["start_commit"]}/pelak-market-snapshot.json">نسخهٔ ابتدای بازه</a> و <a href="{REPO}/blob/{e["end_commit"]}/pelak-market-snapshot.json">نسخهٔ انتهای بازه</a>.</p></section><div class="actions"><a class="button" href="/prices/">دیدن قیمت‌های امروز</a><a class="button secondary" href="{ROUTE}">آرشیو گزارش‌ها</a></div>'
    return layout(title,summary,ROUTE+e['end']+'/',body)

def build(root=ROOT):
    data_path=root/'prices/weekly/editions.json'
    if not data_path.exists():
        return {}
    editions=json.loads(data_path.read_text(encoding='utf-8'))
    editions=sorted(editions,key=lambda e:e['end'],reverse=True)
    if not editions or len({e['end'] for e in editions}) != len(editions):
        raise ValueError('Empty or repeated edition')
    archive=[]
    lastmods={}
    for e in editions:
        html=article(e)
        path=ROUTE+e['end']+'/'
        folder=root/path.strip('/')
        folder.mkdir(parents=True,exist_ok=True)
        (folder/'index.html').write_text(html,encoding='utf-8')
        archive.append(f'<a class="card" href="{path}"><h2>{escape(e["start_label"])} تا {escape(e["end_label"])}</h2><p>مقایسهٔ {fa(len(e["rows"]))} تیپ هم‌سال در بازار خودروهای صفر</p></a>')
        lastmods[path]=e['published']
    title='گزارش هفتگی قیمت خودرو'
    lead='مقایسهٔ قیمت تیپ‌های هم‌سال در دو روز با فاصلهٔ یک هفته، با تاریخ و منبع مشخص.'
    index=layout(title,lead,ROUTE,f'<h1>{title}</h1><p class="lead">{lead}</p><div class="cards">{"".join(archive)}</div>')
    (root/'prices/weekly/index.html').write_text(index,encoding='utf-8')
    return {ROUTE:editions[0]['published'],**lastmods}

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--start');parser.add_argument('--end');parser.add_argument('--published')
    parser.add_argument('--start-snapshot',type=Path);parser.add_argument('--end-snapshot',type=Path)
    parser.add_argument('--start-label');parser.add_argument('--end-label')
    parser.add_argument('--start-commit');parser.add_argument('--end-commit')
    args=parser.parse_args()
    if any(v is not None for v in vars(args).values()):
        if not all(vars(args).values()): parser.error('All edition input arguments are required')
        e={k:getattr(args,k) for k in ('start','end','published','start_label','end_label','start_commit','end_commit')}
        read=lambda p: json.loads(p.read_text(encoding='utf-8'))
        e['rows']=compare(read(args.start_snapshot),read(args.end_snapshot),args.start,args.end)
        validate(e)
        path=ROOT/'prices/weekly/editions.json'
        old=read(path) if path.exists() else []
        if any(x['end']==args.end for x in old):
            if e not in old: raise ValueError('An edition already exists for that end day')
        else:
            path.write_text(json.dumps(sorted(old+[e],key=lambda x:x['end'],reverse=True),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(build())

if __name__=='__main__':
    main()
