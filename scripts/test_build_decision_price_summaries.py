import copy
import json
import re
import unittest
from datetime import datetime, timedelta
from pathlib import Path

import build_decision_price_summaries as decision
from build_model_year_summaries import observed, registry
from build_weekly_prices import local_date, amount

ROOT=Path(__file__).resolve().parents[1]
SNAP=json.loads((ROOT/'pelak-market-snapshot.json').read_text(encoding='utf-8'))
DAY=max(local_date(r['updatedAt']) for r in SNAP['rows'])
CFG=json.loads((ROOT/'discovery-content.json').read_text(encoding='utf-8'))

class DecisionSummary(unittest.TestCase):
    def test_existing_pages_match_verified_data(self):
        groups=observed(SNAP,DAY,registry(ROOT))
        blocks=decision.blocks(ROOT,SNAP,DAY)
        self.assertEqual(len(blocks),len(CFG['comparisons'])+len(CFG['budgets']))
        for c in CFG['comparisons']:
            path='/comparisons/'+c['slug']+'/'
            markup=blocks[path]
            self.assertIn(f'<time datetime="{DAY}">',markup)
            for slug in c['models']:
                self.assertIn(f'href="/prices/{slug}/"',markup)
                for year,rows in groups[slug].items():
                    match=re.search(fr'<li data-comp-model="{slug}" data-year="{year}">(.*?)</li>',markup)
                    self.assertIsNotNone(match)
                    self.assertIn(amount(min(p for _,p in rows)),match[1])
                    self.assertIn(amount(max(p for _,p in rows)),match[1])
        for b in CFG['budgets']:
            path='/buying-guides/'+b['slug']+'/'
            markup=blocks[path]
            selected=decision.shortlist(decision.latest_band(groups,b.get('minimum',0),b['cap']))
            pairs=re.findall(r'data-budget-model="([^"]*)" data-price="(\d+)"',markup)
            self.assertEqual(pairs,[(slug,str(price)) for price,slug,_,_ in selected])
            self.assertEqual(len(pairs),len(set(slug for slug,_ in pairs)))
            for price,slug,year,trim in selected:
                self.assertIn((trim,price),groups[slug][year])
                self.assertNotIn(slug,decision.EXCLUDED)
                self.assertTrue(b.get('minimum',0)<price<=b['cap'])
                self.assertIn(amount(b['cap']-price),markup)
            if b.get('minimum'):
                self.assertGreater(len(pairs),0)
        for path, block in blocks.items():
            doc=(ROOT/path.strip('/')/'index.html').read_text(encoding='utf-8')
            self.assertIn(block,doc)
            self.assertEqual(doc.count(decision.START),1)
            self.assertEqual(doc.count(decision.END),1)
            self.assertIn('rel="canonical" href="https://pelakauto.ir'+path+'"',doc)
            self.assertEqual((ROOT/'sitemap.xml').read_text().count('<loc>https://pelakauto.ir'+path+'</loc>'),1)

    def test_latest_trim_selection_and_empty_band(self):
        groups={'peugeot-207':{1404:[('همان تیپ',3)],1405:[('همان تیپ',6),('تیپ دیگر',4)]},
                'jac-t8':{1405:[('پیکاپ',4)]},
                'toyota-corolla':{2025:[('نسخه',5)]}}
        self.assertEqual(decision.latest_band(groups,2,5),[(4,'peugeot-207',1405,'تیپ دیگر'),(5,'toyota-corolla',2025,'نسخه')])
        self.assertEqual(decision.latest_band(groups,0,2),[])

    def test_next_day_refresh_and_stale_price(self):
        # Only a synthetic, in-memory fixture, never written into the source feed.
        fake=copy.deepcopy(SNAP); next_day=DAY+timedelta(days=1)
        fake['fetchedAt']=(datetime.fromisoformat(fake['fetchedAt'])+timedelta(days=1)).isoformat()
        for row in fake['rows']:
            row['updatedAt']=(datetime.fromisoformat(row['updatedAt'])+timedelta(days=1)).isoformat()
        old=next(r for r in fake['rows'] if r['brand']=='ایران خودرو' and r['model']=='پژو 207' and r['year']==1405)
        old['price']+=1000000
        pages=decision.prepare(ROOT,fake,next_day)
        self.assertEqual(len(pages),len(CFG['budgets'])+len(CFG['comparisons']))
        for path,doc in pages.items():
            self.assertIn(f'<time datetime="{next_day}">',doc)
            self.assertEqual(doc.count(decision.START),1)
        xml=decision.update_sitemap((ROOT/'sitemap.xml').read_text(),next_day,pages)
        for path in pages:
            self.assertIn(f'<loc>https://pelakauto.ir{path}</loc><lastmod>{next_day}</lastmod>',xml)
        self.assertNotEqual(pages['/comparisons/207-vs-tara/'],(ROOT/'comparisons/207-vs-tara/index.html').read_text())
        self.assertEqual(SNAP,json.loads((ROOT/'pelak-market-snapshot.json').read_text()))
        with self.assertRaises(ValueError):
            decision.install('<html></html>',next(iter(decision.blocks(ROOT,SNAP,DAY).values())))

if __name__=='__main__':unittest.main()
