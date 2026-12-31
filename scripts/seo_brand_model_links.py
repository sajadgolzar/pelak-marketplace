"""Install crawlable, exact brand-parent links without touching daily prices."""
from html import escape
import re
from pathlib import Path
from build_brand_price_hubs import BRANDS, path, registry

START = '<!--SEO_MODEL_BRAND_LINK_START-->'
END = '<!--SEO_MODEL_BRAND_LINK_END-->'
LEAD = re.compile(r'<p class="lead">[\s\S]*?</p>')
BASE = 'https://pelakauto.ir'


def page_path(root, url):
    return root / url.strip('/') / 'index.html'


def plan(root):
    root = Path(root)
    models = registry(root)
    owners = {}
    for slug, name, aliases, _ in BRANDS:
        for alias in aliases:
            if alias in owners:
                raise ValueError(f'Ambiguous brand identity: {alias}')
            owners[alias] = (slug, name)
    hubs = {}
    for slug, name, _, _ in BRANDS:
        url = path(slug)
        doc = page_path(root, url).read_text(encoding='utf-8')
        if doc.count(f'rel="canonical" href="{BASE}{url}"') != 1:
            raise ValueError(f'Invalid canonical brand page: {url}')
        hubs[slug] = doc
    changed = {}
    checked = 0
    for slug, _, brand, _ in models:
        if brand not in owners:
            continue
        checked += 1
        parent, name = owners[brand]
        url = '/prices/' + slug + '/'
        parent_url = path(parent)
        html_path = page_path(root, url)
        original = html_path.read_text(encoding='utf-8')
        if original.count(f'rel="canonical" href="{BASE}{url}"') != 1 or original.count(f'data-key="{slug}"') != 1:
            raise ValueError(f'Wrong model canonical or market identity: {url}')
        if f'href="{url}"' not in hubs[parent]:
            raise ValueError(f'Model is not listed by exact owner: {url} -> {parent_url}')
        link = f'href="{parent_url}"'
        block = (START + '<p class="hint">برای مقایسه با مدل‌های دیگر همین برند، '
                 f'<a {link}>قیمت روز خودروهای {escape(name)}</a> را ببین.</p>' + END)
        if START in original or END in original:
            if original.count(START) != 1 or original.count(END) != 1 or original.index(START) > original.index(END):
                raise ValueError(f'Invalid SEO marker: {url}')
            start, end = original.index(START), original.index(END) + len(END)
            if original[start:end] != block or original.count(link) != 1:
                raise ValueError(f'Unexpected edited or duplicate brand link: {url}')
            continue
        if original.count(link) >= 1:
            # Do not duplicate an existing contextual brand link.
            continue
        leads = list(LEAD.finditer(original))
        if len(leads) != 1:
            raise ValueError(f'Expected exactly one visible lead: {url}')
        pos = leads[0].end()
        changed[html_path] = original[:pos] + block + original[pos:]
    if not checked:
        raise ValueError('No matching canonical brand models')
    return changed, checked


def install(root):
    changes, checked = plan(root)
    for p, content in changes.items():
        p.write_text(content, encoding='utf-8')
    return len(changes), checked
