"""Generate Pelak registration calendar from the reviewed entries."""
from pelak_entry_bridge import ENTRY_STYLE, ENTRY_BRIDGE
from datetime import date, datetime
from html import escape as e
import json
from pathlib import Path
import re
from urllib.parse import urlparse
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1]
TEHRAN=ZoneInfo('Asia/Tehran')

def timestamp(value):
 if not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+03:30', value): raise ValueError('Use Tehran time with an explicit +03:30 offset')
 return datetime.fromisoformat(value)

def url(value):
 p=urlparse(value)
 if p.scheme!='https' or not p.hostname or p.username or p.password or '\\' in value or any(c.isspace() for c in value): raise ValueError('Expected reviewed HTTPS link')
 return e(value)

def time(value):
 d=timestamp(value).astimezone(TEHRAN)
 return f'<time datetime="{e(value)}">{d:%Y-%m-%d، %H:%M}</time>'

def render(raw):
 entries=json.loads(raw)
 if not isinstance(entries,list): raise ValueError('Expected a list')
 seen=set()
 cards=[]
 for x in sorted(entries,key=lambda x: timestamp(x['startsAt']),reverse=True):
  for key in ('slug','maker','model','plan','delivery','sourceName','sourcePublished','startsAt','sourceUrl','registrationUrl'):
   if not isinstance(x[key],str) or not x[key].strip(): raise ValueError(f'Empty {key}')
  slug=x['slug']
  if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',slug) or slug in seen: raise ValueError('Invalid or duplicate slug')
  seen.add(slug)
  start=x['startsAt']; end=x['endsAt']; closed=x.get('closedAt')
  if end is not None and timestamp(end)<=timestamp(start): raise ValueError('Deadline must follow start')
  if closed is not None: timestamp(closed)
  if type(x['capacityDependent']) is not bool: raise ValueError('capacityDependent is required')
  if end is None and not x['capacityDependent']: raise ValueError('Open-ended plans must be marked capacity-dependent')
  published=date.fromisoformat(x['sourcePublished']).isoformat()
  source=url(x['sourceUrl']); link=url(x['registrationUrl'])
  until=time(end) if end else 'تا تکمیل ظرفیت؛ مهلت تقویمی اعلام نشده'
  cap=str(x['capacityDependent']).lower()
  note='<p>ظرفیت لحظه‌ای این طرح در پلاک تأیید نشده است.</p>' if x['capacityDependent'] else ''
  cards.append(f'''<article class="news-card registration-card" id="{e(slug)}" data-start="{e(start)}" data-end="{e(end or '')}" data-closed="{e(closed or '')}" data-capacity="{cap}">
<p class="news-meta">{e(x['maker'])} · {e(x['plan'])}</p><h2>{e(x['model'])}</h2><p class="registration-status" aria-live="polite">برای وضعیت فعلی، سامانهٔ رسمی را بررسی کنید.</p>
<dl><div><dt>شروع اعلام‌شده</dt><dd>{time(start)}</dd></div><div><dt>آخرین مهلت اعلام‌شده</dt><dd>{until}</dd></div><div><dt>موعد تحویل</dt><dd>{e(x['delivery'])}</dd></div></dl>
{note}<p class="news-meta">تاریخ انتشار: <time datetime="{published}">{published}</time> · <a href="{source}">{e(x['sourceName'])}</a></p>
<a class="registration-link" href="{link}">بررسی وضعیت و ثبت‌نام در سامانهٔ رسمی ←</a></article>''')
 return f'''<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>تقویم ثبت‌نام خودرو | پلاک</title>
<meta name="description" content="زمان‌بندی اعلام‌شدهٔ طرح‌های فروش خودرو با مهلت، وضعیت و لینک رسمی ثبت‌نام.">
<link rel="canonical" href="https://pelakauto.ir/registration/"><link rel="icon" href="/pelak-icon-192.png"><link rel="stylesheet" href="/pelak-font.css?v=1"><link rel="stylesheet" href="/news/news.css"><link rel="stylesheet" href="/registration/calendar.css"><script type="module" src="/registration/calendar.mjs"></script>
{ENTRY_STYLE}</head><body class="pelak-news-page"><header><a href="/">پلاک</a><nav aria-label="دسترسی سریع"><a href="/prices/">قیمت روز خودرو</a></nav></header>{ENTRY_BRIDGE}
<main><p class="news-meta">پلاک / طرح‌های فروش</p><h1>تقویم ثبت‌نام خودرو</h1><p>زمان شروع، آخرین مهلت اعلام‌شده و لینک رسمی طرح‌های فروش. همهٔ ساعت‌ها به وقت تهران‌اند. زمان‌بندی، باز بودن سامانه یا باقی ماندن ظرفیت را تضمین نمی‌کند.</p>
<section aria-label="طرح‌های فروش خودرو">{''.join(cards) or '<p>هنوز طرحی برای نمایش ثبت نشده است.</p>'}</section></main>
<footer><a href="/">بازگشت به پلاک</a></footer></body></html>
'''

def build(root=ROOT):
 section=root/'registration'
 page=render((section/'entries.json').read_text(encoding='utf-8'))
 (section/'index.html').write_text(page,encoding='utf-8')

if __name__=='__main__': build()
