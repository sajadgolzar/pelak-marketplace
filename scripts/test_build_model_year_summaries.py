from datetime import date
from pathlib import Path
import json
import unittest
import build_model_year_summaries as m
from build_weekly_prices import SOURCE

ROOT = Path(__file__).resolve().parents[1]
DAY = date(2026, 12, 29)
MODELS = [['quick','کوییک','سایپا','کوییک'],['runna-plus','رانا پلاس','ایران خودرو','رانا']]
def row(id='q-1405', brand='سایپا', model='کوییک', trim='S', year=1405, price=800_000_000, updatedAt='2026-12-29T07:00:00+03:30'):
    return dict(id=id,brand=brand,model=model,trim=trim,year=year,price=price,updatedAt=updatedAt)
def feed(rows):
    return {'schema':1,'currency':'TOMAN','source':{'url':SOURCE},'fetchedAt':'2026-12-29T07:30:00+03:30','rows':rows}

class YearSummaries(unittest.TestCase):
    def test_mixed_calendar_year_labels(self):
        self.assertEqual(m.year_text([1404,1405,2024,2025]),'۱۴۰۴ و ۱۴۰۵ شمسی، ۲۰۲۴ و ۲۰۲۵ میلادی')

    def test_capture_time_distinguishes_daily_batch_from_live_table(self):
        note=m.capture_note('2026-12-29T09:34:49.071Z',DAY)
        self.assertIn('۱۳:۰۴',note)
        self.assertIn('2026-12-29T13:04:49.071000+03:30',note)
        self.assertIn('به وقت تهران',note)
        self.assertIn('جدول قیمت تازه ممکن است در طول روز به‌روزتر باشد',note)
        overnight=m.capture_note('2026-12-29T22:00:00Z',DAY)
        self.assertIn('۹ دی',overnight)
        self.assertIn('۰۱:۳۰',overnight)
        for missing in (None,'invalid','2026-12-29T12:00:00'):
            self.assertNotIn('<time',m.capture_note(missing,DAY))
            self.assertIn('به‌روزتر باشد',m.capture_note(missing,DAY))

    def test_exact_identity_year_timestamp_and_currency(self):
        rows = [row(),row(id='q2',trim='GX-L',price=900_000_000),
            row(id='q3',year=1404,price=700_000_000),
            row(id='q4',brand='OTHER',price=1),
            row(id='q5',model='کوییک دیگر',price=1),
            row(id='q6',price=1,trim='OLD',updatedAt='2026-12-28T07:00:00+03:30'),
            row(id='q7',price=1,trim='FUTURE',updatedAt='2026-12-29T09:00:00+03:30'),
            row(id='q8',price=-1,trim='INVALID'),row(id='q9',year=5,trim='INVALID'),
            row(id='r1',brand='ایران خودرو',model='رانا',trim='پلاس TU5P'),
            row(id='r2',brand='ایران خودرو',model='رانا',trim='LX',price=1)]
        groups=m.observed(feed(rows),DAY,MODELS)
        self.assertEqual(groups['quick'][1405],[('S',800_000_000),('GX-L',900_000_000)])
        self.assertEqual(groups['quick'][1404],[('S',700_000_000)])
        self.assertEqual(groups['runna-plus'][1405],[('پلاس TU5P',800_000_000)])
        with self.assertRaises(ValueError): m.observed({**feed(rows),'currency':'IRR'},DAY,MODELS)
        with self.assertRaises(ValueError): m.observed(feed(rows+[row()]),DAY,MODELS)
        with self.assertRaises(ValueError): m.observed(feed(rows+[row(id='duplicate')]),DAY,MODELS)

    def test_dated_range_and_escaped_exact_years(self):
        groups={1405:[('S',800_000_000),('<script>',900_000_000)],1404:[('S',700_000_000)]}
        html=m.render('کوییک',groups,DAY,'۸ دی ۱۴۰۵')
        self.assertIn('datetime="2026-12-29"',html)
        self.assertIn('قیمت کوییک مدل ۱۴۰۵ (شمسی)',html)
        self.assertIn('۸۰۰٬۰۰۰٬۰۰۰</bdi> تا <bdi>۹۰۰٬۰۰۰٬۰۰۰</bdi>',html)
        self.assertIn('۷۰۰٬۰۰۰٬۰۰۰',html)
        self.assertNotIn('<script>',html)
        self.assertIn('&lt;script&gt;',html)
        self.assertIn('قیمت کارخانه یا معامله قطعی نیست',html)
        self.assertIn('میلادی',m.render('خودرو',{2025:[('A',1)]},DAY,'۸ دی'))
        self.assertNotIn('<bdi>',m.render('کوییک',{},DAY,'۸ دی'))
        self.assertIn('۱۴۰۴ و ۱۴۰۵',m.metadata('کوییک',groups)[0])
        self.assertNotIn('۱۴۰۴',m.metadata('کوییک',{1405:[('S',1)]})[0])

    def test_exact_trim_prices_are_available_without_javascript(self):
        groups={1405:[('S',800_000_000),('GX-L',900_000_000),('RS',800_000_000)],1404:[('S',700_000_000)]}
        html=m.render('کوییک',groups,DAY,'۸ دی ۱۴۰۵')
        self.assertIn('<summary>قیمت دقیق ۳ تیپ مدل ۱۴۰۵</summary>',html)
        self.assertEqual(html.count('<li data-price-trim>'),3)
        for trim, price in groups[1405]:
            self.assertIn(f'<li data-price-trim>{trim}: <bdi>{m.amount(price)}</bdi> تومان</li>',html)
        self.assertIn('<small>تیپ‌های دارای قیمت: S</small>',html)
        self.assertNotIn('قیمت دقیق ۱ تیپ مدل ۱۴۰۴',html)
        self.assertNotIn('<script',html)
        self.assertNotIn('<details',m.render('کوییک',{},DAY,'۸ دی'))

    def test_actual_pages_reproduce_and_preserve_distinct_207_and_dena(self):
        snapshot=json.loads((ROOT/'pelak-market-snapshot.json').read_text())
        day=m.local_date(snapshot['fetchedAt'])
        pages=m.prepare(ROOT,snapshot,day)
        models=m.registry(ROOT)
        groups=m.observed(snapshot,day,models)
        self.assertEqual(len(pages),len(models)-1)
        self.assertNotIn('dena-plus',pages)
        sitemap=(ROOT/'sitemap.xml').read_text()
        self.assertEqual(m.update_sitemap(sitemap,day,pages),sitemap)
        for slug,html in pages.items():
            current=(ROOT/'prices'/slug/'index.html').read_text()
            self.assertEqual(html,current,slug)
            self.assertIn(m.capture_note(snapshot['fetchedAt'],day),html,slug)
            self.assertEqual(html.count(m.START),1,slug)
            self.assertEqual(html.count('<!--MARKET_START-->'),1,slug)
            self.assertEqual(html.count('id="market-content"'),1,slug)
            from html import escape
            for year, rows in groups[slug].items():
                self.assertEqual(html.count(f'id="price-year-{year}"'),1,slug)
                block=html.split(f'id="price-year-{year}"',1)[1].split('</li>',1)[0]
                if len(rows)>1:
                    block=html.split(f'id="price-year-{year}"',1)[1].split('</details>',1)[0]
                    self.assertEqual(block.count('<li data-price-trim>'),len(rows),slug)
                    for trim, price in rows:
                        self.assertIn(f'<li data-price-trim>{escape(trim)}: <bdi>{m.amount(price)}</bdi> تومان</li>',block,(slug,year,trim))
                else:
                    self.assertNotIn('<details',block,slug)
        self.assertIn('<!--207_SUMMARY_START-->',pages['peugeot-207'])
        self.assertIn('صفر و کارکرده؛ دنده‌ای و اتوماتیک',pages['peugeot-207'])
        self.assertIn('<!--DENA_SUMMARY_START-->',(ROOT/'prices/dena-plus/index.html').read_text())
        with self.assertRaises(ValueError):
            m.update_sitemap(sitemap,day,['not-a-model'])

    def test_refresh_updates_existing_markers_without_repeating_section(self):
        snapshot=json.loads((ROOT/'pelak-market-snapshot.json').read_text())
        day=m.local_date(snapshot['fetchedAt'])
        previous=(ROOT/'prices/quick/index.html').read_text()
        model=next(r for r in m.registry(ROOT) if r[0]=='quick')
        new=m.refresh(previous,model,{1406:[('S',123456789)]},date(2027,3,21),'۱ فروردین ۱۴۰۶')
        self.assertEqual(new.count(m.START),1)
        self.assertIn('۱۲۳٬۴۵۶٬۷۸۹',new)
        self.assertIn('id="price-year-1406"',new)
        self.assertNotIn('id="price-year-1405"',new)
        self.assertIn('تخمین قیمت کارکردهٔ همین مدل',new)
        self.assertEqual(m.refresh(new,model,{1406:[('S',123456789)]},date(2027,3,21),'۱ فروردین ۱۴۰۶'),new)
        self.assertEqual(previous.count('rel="canonical"'),new.count('rel="canonical"'))


class BrandHubs(unittest.TestCase):
    def test_brand_page_dated_prices_and_exact_models(self):
        import build_brand_price_hubs as b
        snapshot=json.loads((ROOT/'pelak-market-snapshot.json').read_text())
        day=m.local_date(snapshot['fetchedAt'])
        pages=b.prepare(ROOT,snapshot,day)
        models=m.registry(ROOT)
        groups=m.observed(snapshot,day,models)
        self.assertEqual(len(pages),len(b.BRANDS))
        for slug,name,brands,_ in b.BRANDS:
            html=pages[slug]
            current=(ROOT/'prices'/'brands'/slug/'index.html').read_text()
            self.assertEqual(html,current,slug)
            self.assertEqual(html.count(b.START),1)
            block=html.split(b.START)[1].split(b.END)[0]
            self.assertIn(f'datetime="{day}"',block)
            self.assertIn('زمان ثبت بستهٔ داده',block)
            self.assertIn('نه قیمت کارخانه یا معامله قطعی',block)
            for mid,mname,brand,_ in models:
                linked=f'href="/prices/{mid}/"' in block
                self.assertEqual(linked,brand in brands,(slug,mid))
                if linked:
                    sec=block.split(f'id="brand-model-{mid}"',1)[1].split('<li id="brand-model-',1)[0]
                    for year,rows in groups[mid].items():
                        self.assertIn(f'data-brand-year="{year}"',sec)
                        self.assertIn(m.amount(min(v for _,v in rows)),sec)
                        self.assertIn(m.amount(max(v for _,v in rows)),sec)
            self.assertIn(f'rel="canonical" href="https://pelakauto.ir{b.path(slug)}"',html)
        sitemap=(ROOT/'sitemap.xml').read_text()
        self.assertEqual(b.update_sitemap(sitemap,day,pages),sitemap)
        for file in ('prices/index.html','car-guide/index.html'):
            html=(ROOT/file).read_text()
            self.assertEqual(b.install_navigation(html),html)
            nav=html.split(b.NAV_START)[1].split(b.NAV_END)[0]
            for slug,_,_,_ in b.BRANDS:self.assertEqual(nav.count(f'href="{b.path(slug)}"'),1)

    def test_brand_and_model_pages_refresh_from_simulated_next_day(self):
        from datetime import datetime,timedelta
        import build_brand_price_hubs as b
        snapshot=json.loads((ROOT/'pelak-market-snapshot.json').read_text())
        day=m.local_date(snapshot['fetchedAt'])+timedelta(days=1)
        snapshot['fetchedAt']=(datetime.fromisoformat(snapshot['fetchedAt'])+timedelta(days=1)).isoformat()
        for row in snapshot['rows']:
            row['updatedAt']=(datetime.fromisoformat(row['updatedAt'])+timedelta(days=1)).isoformat()
        for row in snapshot['rows']:
            if row['brand']=='بی ام و' and row['model']=='سری 3':
                row['price']=12345678901
        pages=b.prepare(ROOT,snapshot,day)
        models=m.prepare(ROOT,snapshot,day)
        for html in pages.values(): self.assertIn(f'datetime="{day}"',html)
        self.assertIn('۱۲٬۳۴۵٬۶۷۸٬۹۰۱',pages['bmw'])
        self.assertIn('۱۲٬۳۴۵٬۶۷۸٬۹۰۱',models['bmw-3-series'])
        self.assertNotIn('۱۲٬۳۴۵٬۶۷۸٬۹۰۱',pages['honda'])
        sitemap=b.update_sitemap((ROOT/'sitemap.xml').read_text(),day,pages)
        for slug in pages:self.assertIn(f'<loc>https://pelakauto.ir{b.path(slug)}</loc><lastmod>{day}</lastmod>',sitemap)

if __name__ == '__main__':
    unittest.main()
