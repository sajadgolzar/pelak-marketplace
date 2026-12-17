import json
from pathlib import Path
import tempfile
import unittest
from build_weekly_prices import SERIES, SOURCE, article, build, compare

START='2026-12-09'
END='2026-12-16'

def snapshot(day,val):
    return {'schema':1,'currency':'TOMAN','source':{'url':SOURCE},'fetchedAt':day+'T20:01:00Z',
            'rows':[dict(brand=b,model=m,trim=t,year=y,price=val,updatedAt=day+'T20:00:00+03:30')
                    for _,b,m,t,y,_ in SERIES]}

class WeeklyPrices(unittest.TestCase):
    def test_exact_week_and_identity(self):
        a,b=snapshot(START,100),snapshot(END,110)
        self.assertEqual(len(compare(a,b,START,END)),len(SERIES))
        b['rows'][0]['trim']='Different trim'
        b['rows'][1]['year']-=1
        self.assertEqual(len(compare(a,b,START,END)),len(SERIES)-2)
        with self.assertRaises(ValueError):compare(a,b,START,'2026-12-17')
    def test_fail_closed_stale_duplicate_and_outlying(self):
        a,b=snapshot(START,100),snapshot(END,110)
        b['rows'][0]['price']=300;b['rows'][1]['updatedAt']=START+'T20:00:00+03:30'
        self.assertEqual(len(compare(a,b,START,END)),len(SERIES)-2)
        b['rows'].append(dict(b['rows'][3]))
        with self.assertRaises(ValueError):compare(a,b,START,END)
        b=snapshot(END,110);b['currency']='IRR'
        with self.assertRaises(ValueError):compare(a,b,START,END)
    def test_dated_output_canonical_archive_and_no_untrusted_markup(self):
        root=Path(__file__).resolve().parents[1]
        fixture=json.loads((root/'prices/weekly/editions.json').read_text())[0]
        self.assertIn('۳۵۰٬۰۰۰٬۰۰۰',article(fixture))
        self.assertIn('۳۷۰٬۰۰۰٬۰۰۰',article(fixture))
        self.assertIn('https://pelakauto.ir/prices/weekly/2026-12-16/',article(fixture))
        modified={**fixture,'start_label':'<img onerror=x>'}
        self.assertNotIn('<img onerror',article(modified))
        self.assertIn('&lt;img onerror=x&gt;',article(modified))
        with tempfile.TemporaryDirectory() as tmp:
            tmp=Path(tmp); folder=tmp/'prices/weekly';folder.mkdir(parents=True)
            (folder/'editions.json').write_text(json.dumps([fixture]))
            out=build(tmp)
            self.assertIn('/prices/weekly/2026-12-16/',out)
            self.assertIn('/prices/weekly/2026-12-16/',(folder/'index.html').read_text())

if __name__=='__main__':unittest.main()
