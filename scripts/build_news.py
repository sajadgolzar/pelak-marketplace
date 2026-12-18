"""Render the news archive and homepage banner from reviewed news/entries.json."""
import html
import json
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
START, END = '<!--PELAK_NEWS_START-->', '<!--PELAK_NEWS_END-->'
TITLE = 'آخرین اخبار خودرویی'
e = html.escape

RELATED = re.compile(r'(?:/prices/[a-z0-9]+(?:-[a-z0-9]+)*/|/registration/#[a-z0-9]+(?:-[a-z0-9]+)*)')

def reviewed_links(item):
    links = item.get('related', [])
    if not isinstance(links, list) or len(links) > 3:
        raise ValueError('Related news links must be a short list')
    seen = set()
    for link in links:
        if not isinstance(link, dict) or set(link) != {'url', 'label'}:
            raise ValueError('Related news link requires URL and label')
        target, label = link['url'], link['label']
        if not isinstance(target, str) or not RELATED.fullmatch(target) or target in seen:
            raise ValueError('Invalid or duplicate related news target')
        if not isinstance(label, str) or not 1 <= len(label.strip()) <= 100:
            raise ValueError('Invalid related news label')
        seen.add(target)
    return links

def related_html(item):
    links = reviewed_links(item)
    return ('<ul aria-label="راهنمای مرتبط">' + ''.join(
        f'<li><a href="{e(link["url"])}">{e(link["label"])}</a></li>' for link in links
    ) + '</ul>') if links else ''

def summary_html(item):
    return ''.join(f'<p>{e(part)}</p>' for part in item['summary'].splitlines() if part.strip())

def source_label(item):
    label = item.get('linkLabel')
    return e(label if label else 'منبع: ' + item['source'])

def render(raw):
    entries = json.loads(raw)
    if not isinstance(entries,list) or not entries:
        raise ValueError('News requires at least one reviewed entry')
    by_slug = set()
    for item in entries:
        if any(not isinstance(item.get(k),str) or not item[k].strip() for k in ('slug','date','faDate','category','title','summary','source','url')):
            raise ValueError('Missing news details')
        if 'linkLabel' in item and (
            not isinstance(item['linkLabel'], str) or not 1 <= len(item['linkLabel'].strip()) <= 100
        ):
            raise ValueError('Invalid news link label')
        slug = item['slug']
        source = urlparse(item['url'])
        if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',slug) or slug in by_slug:
            raise ValueError('Invalid or duplicate news slug')
        if source.scheme != 'https' or not source.hostname or source.username or source.password:
            raise ValueError('News source must be a public HTTPS URL')
        if datetime.fromisoformat(item['date']).utcoffset() is None:
            raise ValueError('News date requires a timezone')
        by_slug.add(slug)
    entries.sort(key=lambda i:datetime.fromisoformat(i['date']), reverse=True)
    date, fa_date = entries[0]['date'], e(entries[0]['faDate'])
    newest = [i for i in entries if i['date'][:10] == date[:10]][:3]
    links = ''.join(f'<li><a href="/news/#{e(i["slug"])}">{e(i["title"])}</a></li>' for i in newest)
    banner = f'<aside class="pelak-news-banner" aria-labelledby="pelak-news-label" dir="rtl" lang="fa"><div><h2 id="pelak-news-label">مرور خبرهای خودرو</h2><time datetime="{e(date[:10])}">{fa_date}</time></div><ul>{links}</ul><a class="pelak-news-all" href="/news/">{TITLE} <span aria-hidden="true">←</span></a></aside>'
    cards = ''.join(f'<article class="news-card" id="{e(i["slug"])}"><p class="news-meta">{e(i["category"])} · <time datetime="{e(i["date"])}">{e(i["faDate"])}</time></p><h2>{e(i["title"])}</h2>{summary_html(i)}<a href="{e(i["url"])}">{source_label(i)}</a>{related_html(i)}</article>' for i in entries)
    archive = f'''<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{TITLE} | پلاک</title>
<meta name="description" content="خلاصهٔ خبرهای بازار خودرو ایران، طرح‌های فروش و واردات، با تاریخ انتشار و لینک منبع.">
<link rel="canonical" href="https://pelakauto.ir/news/">
<link rel="icon" href="/pelak-icon-192.png"><link rel="stylesheet" href="/pelak-font.css?v=1"><link rel="stylesheet" href="/news/news.css">
</head>
<body class="pelak-news-page"><header><a href="/">پلاک</a><nav aria-label="دسترسی سریع"><a href="/">صفحه اصلی</a><a href="/prices/">قیمت روز خودرو</a><a href="/registration/">تقویم ثبت‌نام خودرو</a></nav></header>
<main><p class="news-meta">پلاک / اخبار بازار خودرو</p><h1>{TITLE}</h1>
<p>خلاصهٔ خبرهای فروش، واردات و بازار خودرو در ایران، همراه با تاریخ و منبع.</p><p class="news-meta">تازه‌ترین خبر: <time datetime="{e(date[:10])}">{fa_date}</time></p>
{cards}</main><footer><a href="/">بازگشت به پلاک</a></footer></body>
</html>
'''
    return banner, archive, date[:10]

def build(root=ROOT):
    raw = (root/'news/entries.json').read_text(encoding='utf-8')
    banner, archive, lastmod = render(raw)
    items = json.loads(raw)
    targets = {link['url'] for item in items for link in reviewed_links(item)}
    if targets:
        reg = json.loads((root/'registration/entries.json').read_text(encoding='utf-8'))
        campaigns = {entry['slug'] for entry in reg}
        for target in targets:
            path, _, fragment = target.partition('#')
            if fragment and fragment not in campaigns:
                raise ValueError('Unknown related registration campaign: ' + fragment)
            if path.startswith('/prices/') and not (root/path.strip('/')/'index.html').is_file():
                raise ValueError('Missing related price page: ' + path)
    home = root/'index.html'
    old = home.read_text(encoding='utf-8')
    if old.count(START)!=1 or old.count(END)!=1:
        raise ValueError('Missing or duplicated news banner markers')
    before, remainder = old.split(START)
    _, after = remainder.split(END)
    new = before+START+banner+END+after
    if new!=old:
        home.write_text(new,encoding='utf-8')
    (root/'news/index.html').write_text(archive,encoding='utf-8')
    return lastmod

if __name__ == '__main__':
    build()
