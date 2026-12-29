"""Render three exact 1405 Peugeot 207 zero-car market quotes from vetted snapshots."""
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from html import escape
import json
import re
import subprocess

from build_weekly_prices import SOURCE, amount, local_date

PAGE = 'prices/peugeot-207/index.html'
HISTORY = 'prices/peugeot-207/verified-history.json'
START, END = '<!--207_SUMMARY_START-->', '<!--207_SUMMARY_END-->'
TRIMS = {
    '2700-1405': ('دنده‌ای TU3 با ESP', 'دنده ای با موتور ESP - TU3'),
    '2873-1405': ('دنده‌ای TU5P سقف شیشه‌ای', 'دنده ای سقف شیشه ای - TU5P'),
    '2883-1405': ('اتوماتیک TU5P (بدون سقف شیشه‌ای)', 'اتوماتیک - TU5P'),
}
STYLE = '.summary207 h2{margin:0}.summary207 ul{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:0;list-style:none}.summary207 li{margin:0;border:1px solid var(--line);border-radius:12px;background:#f5f7fa;padding:12px;line-height:1.75}.summary207 strong,.summary207 small{display:block}.summary207 .quote207{font-size:1.12rem;font-weight:bold}.summary207 .gain207{color:#932b2b}.summary207 .loss207{color:#205d40}.summary207 .hint{margin:6px 0 12px}@media(max-width:640px){.summary207 ul{grid-template-columns:1fr}}'


def read_history(root):
    data = json.loads((root / HISTORY).read_text(encoding='utf-8'))
    for key, quotes in data.items():
        if date.fromisoformat(key).isoformat() != key or any(
            key_id not in TRIMS or type(value) is not int or value <= 0
            for key_id, value in quotes.items()
        ):
            raise ValueError('Invalid verified 207 history')
    return data


def observations(snapshot, day=None):
    if snapshot.get('schema') != 1 or snapshot.get('currency') != 'TOMAN' or str(snapshot.get('source', {}).get('url', '')).rstrip('/') != SOURCE.rstrip('/'):
        raise ValueError('Unexpected market snapshot source/schema/currency')
    rows = {}
    seen = set()
    for r in snapshot['rows']:
        identifier = r.get('id')
        if identifier in TRIMS and (r.get('brand'), r.get('model'), r.get('year'), r.get('trim')) == (
            'ایران خودرو', 'پژو 207', 1405, TRIMS[identifier][1]
        ):
            if identifier in seen:
                raise ValueError('Duplicate 207 quote')
            seen.add(identifier)
            if type(r.get('price')) is int and r['price'] > 0:
                rows[identifier] = (local_date(r['updatedAt']), r['price'])
    if day is None:
        day = max((d for d, _ in rows.values()), default=None)
    return day, {k: value for k, (d, value) in rows.items() if d == day}


def retain(history, day, prices):
    cutoff = day - timedelta(days=14)
    out = {k: v for k, v in history.items() if cutoff <= date.fromisoformat(k) < day}
    if prices:
        out[day.isoformat()] = prices
    return out


def persian_dates(*dates):
    if not dates:
        return []
    raw = subprocess.check_output([
        'node', '-e',
        """const fmt=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
process.stdout.write(JSON.stringify(process.argv.slice(1).map(d=>fmt.format(new Date(d+'T12:00:00Z')))));""",
        *(x.isoformat() for x in dates),
    ], text=True, timeout=10)
    return json.loads(raw)


def capture_note(fetched_at, day):
    """Distinguish the saved batch from intraday quotes, without claiming their exact update times."""
    captured = None
    if isinstance(fetched_at, str):
        try:
            parsed = datetime.fromisoformat(fetched_at)
            if parsed.tzinfo is not None:
                captured = parsed.astimezone(ZoneInfo('Asia/Tehran'))
        except ValueError:
            pass
    note = 'خلاصهٔ نوبت روزانه؛ جدول قیمت تازه ممکن است در طول روز به‌روزتر باشد.'
    if captured is None:
        return f'<p class="hint">{note}</p>'
    clock = captured.strftime('%H:%M').translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹'))
    capture_date = escape(persian_dates(captured.date())[0]) + '، ' if captured.date() != day else ''
    return (f'<p class="hint">زمان ثبت بستهٔ داده: <time datetime="{captured.isoformat()}">'
            f'{capture_date}{clock}</time> به وقت تهران. {note}</p>')


def render(day, prices, history, fetched_at=None):
    if not day or not prices:
        return ''
    before = day - timedelta(days=7)
    previous = history.get(before.isoformat(), {})
    items = []
    compared = False
    for key, (label, _) in TRIMS.items():
        if key not in prices:
            continue
        price, old = prices[key], previous.get(key)
        badge = '<small>مقایسهٔ هفتگی در دسترس نیست</small>'
        if old is not None and abs(price - old)*100 <= 35*old:
            delta = price - old
            compared = True
            if delta:
                cls, word = ('gain207', 'افزایش') if delta > 0 else ('loss207', 'کاهش')
                badge = f'<small class="{cls}">{word} <bdi>{amount(abs(delta))}</bdi> تومان</small>'
            else:
                badge = '<small>بدون تغییر</small>'
        items.append(f'<li><strong>{escape(label)}</strong><span class="quote207"><bdi>{amount(price)}</bdi> تومان</span>{badge}</li>')
    labels = persian_dates(day, before) if compared else persian_dates(day)
    dates = f'تاریخ جدول تأییدشده: <time datetime="{day}">{escape(labels[0])}</time>'
    if compared:
        dates += f' · تغییر نسبت به <time datetime="{before}">{escape(labels[1])}</time> (۷ روز قبل)'
    return ('<section class="panel summary207" aria-labelledby="summary207-title">'
            '<h2 id="summary207-title">قیمت بازار پژو ۲۰۷ مدل ۱۴۰۵</h2>'
            f'<p class="hint">{dates} · خودرو صفر</p>{capture_note(fetched_at, day)}<ul>{"".join(items)}</ul>'
            '<p class="hint">بر اساس دادهٔ همراه‌مکانیک؛ نه قیمت کارخانه یا معاملهٔ قطعی.</p>'
            '<a href="#market-heading">جدول کامل تیپ‌ها</a> · <a href="/prices/weekly/">گزارش هفتگی بازار</a></section>')


def span(summary):
    return START + summary + END


def refresh(page, history, snapshot, day):
    _, prices = observations(snapshot, day)
    history = retain(history, day, prices)
    if page.count(START) != 1 or page.count(END) != 1 or page.index(START) >= page.index(END):
        raise ValueError('Missing or unordered 207 summary markers')
    pattern = re.escape(START) + r'.*?' + re.escape(END)
    updated = re.sub(pattern, lambda _: span(render(day, prices, history, snapshot.get('fetchedAt'))), page, count=1, flags=re.S)
    return updated, history, bool(prices)


def serialize(history):
    return json.dumps(history, ensure_ascii=False, indent=2, sort_keys=True) + '\n'
