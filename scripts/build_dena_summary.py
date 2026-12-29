"""Dated Dena Plus zero-car price summary from the existing verified daily batch."""
from datetime import date
from html import escape
import re

from build_weekly_prices import SOURCE, amount, local_date
from build_207_summary import persian_dates, capture_note

PAGE = 'prices/dena-plus/index.html'
START, END = '<!--DENA_SUMMARY_START-->', '<!--DENA_SUMMARY_END-->'
# Exact IDs, year and source trim: never substitute nearby models or versions.
TRIMS = {
    '2735-1405': (1405, 'توربو اتوماتیک - آپشنال', 'توربو اتوماتیک آپشنال'),
    '2726-1405': (1405, '6 دنده', 'شش‌دنده'),
    '2735-1404': (1404, 'توربو اتوماتیک - آپشنال', 'توربو اتوماتیک آپشنال'),
    '2726-1404': (1404, '6 دنده', 'شش‌دنده'),
    '2646-1404': (1404, 'لو آپشن', 'لوآپشن'),
}

def observations(snapshot, day):
    if (snapshot.get('schema') != 1 or snapshot.get('currency') != 'TOMAN'
        or str(snapshot.get('source', {}).get('url', '')).rstrip('/') != SOURCE.rstrip('/')):
        raise ValueError('Unexpected market snapshot source/schema/currency')
    if not isinstance(day, date) or not isinstance(snapshot.get('rows'), list):
        raise ValueError('Invalid data/day')
    result, seen = {}, set()
    for row in snapshot['rows']:
        key = row.get('id')
        if key not in TRIMS:
            continue
        if key in seen:
            raise ValueError('Duplicate Dena Plus source identity')
        seen.add(key)
        year, trim, _ = TRIMS[key]
        if (row.get('brand'), row.get('model'), row.get('year'), row.get('trim')) != ('ایران خودرو', 'دنا پلاس', year, trim):
            continue
        price = row.get('price')
        if type(price) is int and 0 < price <= 10**13 and local_date(row['updatedAt']) == day:
            result[key] = price
    return result

def render(snapshot, day):
    rows = observations(snapshot, day)
    if not rows:
        return ''
    stamp = escape(persian_dates(day)[0])
    items = []
    for key, (year, _, label) in TRIMS.items():
        if key in rows:
            items.append(f'<tr><th scope="row">{escape(label)}</th><td>{year}</td><td><bdi>{amount(rows[key])}</bdi> تومان</td></tr>')
    return ('<section class="panel" aria-labelledby="dena-summary-title">'
            '<h2 id="dena-summary-title">قیمت دنا پلاس صفر مدل ۱۴۰۴ و ۱۴۰۵</h2>'
            f'<p class="hint">آخرین جدول تأییدشدهٔ این بخش: <time datetime="{day}">{stamp}</time>؛ قیمت برآوردی بازار خودرو صفر.</p>'
            f'{capture_note(snapshot.get("fetchedAt"), day)}'
            '<div class="table-wrap" tabindex="0" role="region" aria-label="قیمت ثبت‌شدهٔ دنا پلاس">'
            '<table><thead><tr><th scope="col">تیپ</th><th scope="col">سال ساخت</th><th scope="col">قیمت بازار</th></tr></thead><tbody>'
            + ''.join(items) + '</tbody></table></div>'
            '<p class="hint">منبع: <a href="https://www.hamrah-mechanic.com/carprice/">همراه‌مکانیک</a>. '
            'این ارقام مربوط به تاریخ مشخص‌شده‌اند، نه قیمت کارخانه یا معامله قطعی. '
            '<a href="#market-heading">جدول قیمت تازه و تخمین کارکرده</a> را برای تصمیم به‌روز بررسی کنید.</p></section>')

def span(snapshot, day):
    return START + render(snapshot, day) + END

def refresh(page, snapshot, day):
    if page.count(START) != 1 or page.count(END) != 1 or page.index(START) >= page.index(END):
        raise ValueError('Missing or unordered Dena summary markers')
    pattern = re.escape(START) + r'.*?' + re.escape(END)
    markup = span(snapshot, day)
    return re.sub(pattern, lambda _: markup, page, count=1, flags=re.S)
