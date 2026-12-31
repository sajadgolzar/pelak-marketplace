"""Generate dated, model-specific year/trim summaries from the verified market snapshot.

Use the same exact brand/model registry as the existing market view. No new
queries, price estimates, pages, endpoints or provider calls are introduced.
"""
import ast
from datetime import date, datetime, timedelta
from html import escape
import re
from collections import defaultdict

from build_weekly_prices import SOURCE, amount, fa, local_date
from build_207_summary import persian_dates, capture_note

START = '<!--MODEL_YEAR_SUMMARY_START-->'
END = '<!--MODEL_YEAR_SUMMARY_END-->'
# Dena already has a complete, verified 1404/1405 table. Preserve its work.
EXCLUDED = {'dena-plus'}
# The 207's existing hand-reviewed title and comparison must remain intact.
KEEP_META = {'peugeot-207', 'dena-plus'}
CALC_BUTTON = re.compile(r'<button id="market-refresh"[^>]*>[^<]+</button>')


def registry(root):
    # This is a literal array of four strings, not executable JS. Fail closed
    # if its representation changes rather than silently mismatching models.
    source = (root / 'pelak-market-view.mjs').read_text(encoding='utf-8')
    match = re.search(r'^export const MODELS=(\[.*\]);$', source, re.M)
    if not match:
        raise ValueError('Missing canonical model registry')
    models = ast.literal_eval(match[1])
    if not isinstance(models, list) or not models or any(
        not isinstance(row, list) or len(row) != 4 or
        any(not isinstance(value, str) or not value.strip() for value in row) or
        not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', row[0])
        for row in models
    ):
        raise ValueError('Invalid model registry')
    if len({m[0] for m in models}) != len(models) or len({tuple(m[2:]) for m in models}) != len(models):
        raise ValueError('Duplicate model identity')
    return models


def observed(snapshot, day, models):
    if (snapshot.get('schema') != 1 or snapshot.get('currency') != 'TOMAN'
            or str(snapshot.get('source', {}).get('url', '')).rstrip('/') != SOURCE.rstrip('/')
            or not isinstance(snapshot.get('rows'), list) or not isinstance(day, date)):
        raise ValueError('Unexpected market snapshot source/schema/currency')
    fetched = datetime.fromisoformat(snapshot['fetchedAt'])
    if fetched.tzinfo is None or local_date(snapshot['fetchedAt']) < day:
        raise ValueError('Snapshot cannot predate the displayed date')
    identity = {tuple(m[2:]): m[0] for m in models}
    groups = {m[0]: defaultdict(list) for m in models}
    ids, seen = set(), set()
    for r in snapshot['rows']:
        slug = identity.get((r.get('brand'), r.get('model')))
        if slug is None:
            continue
        key, trim, year, price = (r.get(k) for k in ('id', 'trim', 'year', 'price'))
        if not isinstance(key, str) or not key or key in ids:
            raise ValueError('Ambiguous model quote ID')
        ids.add(key)
        if not isinstance(trim, str) or not trim.strip():
            continue
        # The source family name is wider than these two page names.
        if slug in {'runna-plus', 'soren-plus'} and not trim.strip().startswith('پلاس'):
            continue
        if type(year) is not int or not (1350 <= year <= 1499 or 1900 <= year <= 2099):
            continue
        if type(price) is not int or not 0 < price <= 10**13:
            continue
        dt = datetime.fromisoformat(r['updatedAt'])
        if dt.tzinfo is None:
            raise ValueError('Price timestamp lacks timezone')
        if dt > fetched + timedelta(minutes=5) or local_date(r['updatedAt']) != day:
            continue
        quote = (slug, trim, year)
        if quote in seen:
            raise ValueError('Ambiguous model/trim/year quote')
        seen.add(quote)
        groups[slug][year].append((trim, price))
    return groups


def year_text(years):
    # Imported and locally assembled variants may coexist in one source family.
    solar = [y for y in years if y < 1700]
    gregorian = [y for y in years if y >= 1700]
    if solar and gregorian:
        return year_text(solar) + ' شمسی، ' + year_text(gregorian) + ' میلادی'
    labels = [fa(y) for y in sorted(years)]
    return ' و '.join(('، '.join(labels[:-1]), labels[-1])) if len(labels) > 1 else (labels[0] if labels else '')


def render(name, groups, day, label, captured_note=None):
    stamp = f'<time datetime="{day}">{escape(label)}</time>'
    out = ('<section id="model-year-summary" aria-labelledby="model-year-heading">'
           f'<h3 id="model-year-heading">خلاصه قیمت بازار {escape(name)} بر اساس سال ساخت</h3>'
           f'<p class="hint">دادهٔ ثبت‌شده در {stamp}؛ فقط خودرو صفر و تیپ‌های دارای قیمت در همین تاریخ. '
           f'منبع: <a href="{SOURCE}">همراه‌مکانیک</a>؛ قیمت کارخانه یا معامله قطعی نیست.</p>')
    out += captured_note if captured_note is not None else capture_note(None, day)
    if not groups:
        return out + '<p>در دادهٔ این تاریخ، قیمت تأییدشدهٔ این مدل ثبت نشده است. جدول تازه را بررسی کن.</p></section>'
    out += '<ul>'
    for year, rows in sorted(groups.items(), reverse=True):
        prices = [v for _, v in rows]
        lo, hi = min(prices), max(prices)
        value = f'<bdi>{amount(lo)}</bdi>' + (f' تا <bdi>{amount(hi)}</bdi>' if hi != lo else '') + ' تومان'
        calendar = 'شمسی' if year < 1700 else 'میلادی'
        out += (f'<li id="price-year-{year}"><strong>قیمت {escape(name)} مدل {fa(year)} ({calendar}):</strong> '
                f'{value}')
        if len(rows) == 1:
            # The range above is already the exact price of this one trim.
            out += f'<br><small>تیپ‌های دارای قیمت: {escape(rows[0][0])}</small>'
        else:
            # Native disclosure keeps the year summary compact alongside the
            # interactive table. The exact prices remain in the initial HTML,
            # usable without JavaScript and tied to the same dated snapshot.
            out += (f'<details class="year-trim-prices"><summary>قیمت دقیق {fa(len(rows))} تیپ مدل {fa(year)}</summary>'
                    '<ul>')
            for trim, price in sorted(rows, key=lambda pair: (pair[1], pair[0])):
                out += f'<li data-price-trim>{escape(trim)}: <bdi>{amount(price)}</bdi> تومان</li>'
            out += '</ul></details>'
        out += '</li>'
    hint = ('بازه بین کمترین و بیشترین قیمت تیپ‌های ثبت‌شدهٔ همان سال است؛ قیمت دقیق هر تیپ را در فهرست زیر همان سال باز کن. '
            'برای تخمین کارکرده، جدول تازه بالای این بخش را بررسی کن.' if any(len(rows) > 1 for rows in groups.values()) else
            'بازه بین کمترین و بیشترین قیمت تیپ‌های ثبت‌شدهٔ همان سال است؛ قیمت دقیق هر تیپ در جدول بالا قرار دارد. برای کارکرده، تخمین همان تیپ را انتخاب کن.')
    return out + '</ul><p class="hint">' + hint + '</p></section>'


def metadata(name, groups):
    years = year_text(groups)
    title = f'قیمت روز {name} {years}؛ صفر و کارکرده' if years else f'قیمت روز {name}؛ صفر و کارکرده'
    trim_names = sorted({trim for rows in groups.values() for trim, _ in rows})
    selected = []
    # Keep search snippets compact; full exact trim coverage is visible in HTML.
    for trim in trim_names:
        if len('، '.join(selected + [trim])) <= 58:
            selected.append(trim)
        if len(selected) == 3:
            break
    desc = f'قیمت بازار {name} صفر' + (f' مدل {years}' if years else '')
    if selected:
        desc += '؛ ' + '، '.join(selected)
    return title, desc + '؛ جدول تیپ‌ها، تاریخ داده و تخمین قیمت کارکرده.'


def replace_one(doc, pattern, replacement):
    doc, count = re.subn(pattern, lambda _: replacement, doc)
    if count != 1:
        raise ValueError('Expected exactly one page marker or metadata tag')
    return doc


def refresh_207_year_jumps(doc, groups):
    """Keep the two reviewed quick links tied to year rows that actually exist."""
    marker = '<!--207_SUMMARY_END-->'
    if doc.count(marker) != 1:
        return doc
    before, _, after = doc.partition(marker)

    def hint(years):
        items = [f'<a href="#price-year-{year}">قیمت تیپ‌های مدل {fa(year)}</a>' for year in years]
        return '<p class="hint">' + ' · '.join(items) + '</p>' if items else ''

    for years in ((1404, 1405), (1404,), (1405,)):
        previous = hint(years)
        if after.startswith(previous):
            after = after[len(previous):]
            break
    years = [year for year in (1404, 1405) if groups.get(year)]
    return before + marker + hint(years) + after


def refresh(doc, model, groups, day, label, captured_note=None):
    slug, name, _, _ = model
    canonical = f'https://pelakauto.ir/prices/{slug}/'
    if doc.count(f'rel="canonical" href="{canonical}"') != 1 or doc.count(f'data-key="{slug}"') != 1:
        raise ValueError('Wrong canonical model page')
    block = START + render(name, groups, day, label, captured_note) + END
    if START in doc or END in doc:
        if doc.count(START) != 1 or doc.count(END) != 1:
            raise ValueError('Repeated summary markers')
        doc = replace_one(doc, re.escape(START) + r'[\s\S]*?' + re.escape(END), block)
    else:
        matches = list(CALC_BUTTON.finditer(doc))
        if len(matches) != 1:
            raise ValueError('Missing or repeated existing refresh control')
        pos = matches[0].end()
        doc = doc[:pos] + block + doc[pos:]
    if slug == 'peugeot-207':
        doc = refresh_207_year_jumps(doc, groups)
    if slug not in KEEP_META:
        title, desc = metadata(name, groups)
        title, desc = escape(title + ' | پلاک', quote=True), escape(desc, quote=True)
        for pattern, replacement in (
            (r'<title>[^<]+</title>', f'<title>{title}</title>'),
            (r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">'),
            (r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{title}">'),
            (r'<meta property="og:description" content="[^"]*">', f'<meta property="og:description" content="{desc}">'),
        ):
            doc = replace_one(doc, pattern, replacement)
    return doc


def prepare(root, snapshot, day, overrides=None):
    models = registry(root)
    groups = observed(snapshot, day, models)
    label = persian_dates(day)[0]
    captured_note = capture_note(snapshot.get("fetchedAt"), day)
    overrides = overrides or {}
    pages = {}
    for model in models:
        slug = model[0]
        if slug in EXCLUDED:
            continue
        path = root / 'prices' / slug / 'index.html'
        previous = overrides[slug] if slug in overrides else path.read_text(encoding='utf-8')
        pages[slug] = refresh(previous, model, groups[slug], day, label, captured_note)
    return pages


def update_sitemap(xml, day, slugs):
    for slug in slugs:
        loc = f'<loc>https://pelakauto.ir/prices/{slug}/</loc>'
        pattern = re.escape(loc) + r'(?:<lastmod>\d{4}-\d{2}-\d{2}</lastmod>)?'
        xml = replace_one(xml, pattern, loc + f'<lastmod>{day}</lastmod>')
    return xml
