"""Small, server-rendered directory of canonical price pages. No external calls."""
from html import escape
import re

START = '<!--MODEL_PRICE_DIRECTORY_START-->'
END = '<!--MODEL_PRICE_DIRECTORY_END-->'
OLD_START = '<!--EXPANDED_PRICE_GUIDES_START-->'
OLD_END = '<!--EXPANDED_PRICE_GUIDES_END-->'
STYLE = '<link rel="stylesheet" href="/pelak-model-directory.css?v=1">'
SCRIPT = '<script type="module" src="/pelak-model-directory.mjs?v=1"></script>'


def markup(models, *, opened=False):
    items = []
    for slug, name, brand, model in models:
        query = escape(' '.join([name, brand, model, slug]), quote=True)
        items.append(f'<li data-directory-item data-directory-search="{query}">'
                     f'<a href="/prices/{escape(slug, quote=True)}/">{escape(name)}</a></li>')
    if not items:
        raise ValueError('Missing canonical price models')
    return (START + '<details class="model-directory" data-price-directory' + (' open' if opened else '') + '>'
            f'<summary>پیدا کردن صفحه قیمت خودرو ({len(items)} مدل)</summary>'
            '<div class="model-directory-controls" data-directory-controls hidden>'
            '<label>نام خودرو یا برند<input type="search" data-directory-input autocomplete="off" placeholder="مثلاً ۲۰۷، X5 یا تویوتا"></label>'
            '<p class="hint" data-directory-status role="status" aria-live="polite"></p></div>'
            '<div class="model-directory-scroll" tabindex="0" role="region" aria-label="فهرست مدل‌های قیمت خودرو"><ul class="model-directory-links">'
            + ''.join(items) + '</ul></div>'
            '<p data-directory-empty hidden>مدل مشابهی در فهرست پیدا نشد؛ برای سایر خودروها، جدول عمومی قیمت را بررسی کن.</p>'
            '<p class="hint">هر پیوند به جدول تیپ‌ها، سال ساخت، تخمین کارکرده و آگهی‌های همان مدل می‌رسد.</p>'
            '</details>' + END)


def assets(doc):
    for asset in (STYLE, SCRIPT):
        if doc.count(asset)>1:
            raise ValueError('Duplicated price directory asset')
        if asset not in doc:
            if doc.count('</head>')!=1:
                raise ValueError('Missing document head')
            doc=doc.replace('</head>',asset+'</head>',1)
    return doc


def install_daily(doc, models):
    # The daily price sync owns the feed and all rows; move only the earlier
    # expansion link block into a compact, complete, searchable directory.
    if OLD_START in doc or OLD_END in doc:
        if doc.count(OLD_START)!=1 or doc.count(OLD_END)!=1 or doc.index(OLD_START)>=doc.index(OLD_END):
            raise ValueError('Invalid previous expansion markers')
        doc=doc[:doc.index(OLD_START)]+doc[doc.index(OLD_END)+len(OLD_END):]
    block=markup(models)
    if START in doc or END in doc:
        if doc.count(START)!=1 or doc.count(END)!=1 or doc.index(START)>=doc.index(END):
            raise ValueError('Invalid price directory markers')
        doc=doc[:doc.index(START)]+block+doc[doc.index(END)+len(END):]
    else:
        anchor='<section id="daily-prices">'
        if doc.count(anchor)!=1:
            raise ValueError('Missing daily table anchor')
        doc=doc.replace(anchor,block+anchor,1)
    return assets(doc)
