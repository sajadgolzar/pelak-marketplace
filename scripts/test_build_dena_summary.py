from datetime import date
from pathlib import Path
import json
import unittest
from unittest.mock import patch

import build_dena_summary as dena

DAY = date(2026, 12, 29)
def snap(rows):
    return {'schema': 1, 'currency': 'TOMAN', 'source': {'url': dena.SOURCE}, 'rows': rows}
def row(key='2735-1404', **overrides):
    year, trim, _ = dena.TRIMS[key]
    return {**dict(id=key, brand='ایران خودرو', model='دنا پلاس', trim=trim, year=year, price=4200000000, updatedAt='2026-12-29T07:37:49+03:30'), **overrides}

class DenaSummaryTest(unittest.TestCase):
    def test_exact_years_and_verified_identity(self):
        rows = [row(),row('2726-1405',price=3450000000), row('2646-1404',model='دنا'), row('2726-1404',updatedAt='2026-12-28T07:00:00+03:30'),row('2735-1405',price=-1)]
        dataset=snap(rows)
        self.assertEqual(dena.observations(dataset,DAY), {'2735-1404':4200000000,'2726-1405':3450000000})
        with patch.object(dena,'persian_dates', return_value=['۸ دی ۱۴۰۵']):
            html = dena.render(dataset,DAY)
        self.assertIn('۱۴۰۴ و ۱۴۰۵',html)
        self.assertIn('۴٬۲۰۰٬۰۰۰٬۰۰۰',html)
        self.assertIn('2026-12-29',html)
        self.assertIn(dena.SOURCE,html)
        self.assertIn('#market-heading',html)
        self.assertNotIn('لوآپشن',html)
    def test_reject_duplicate_and_unverified_source(self):
        with self.assertRaises(ValueError): dena.observations(snap([row(),row()]), DAY)
        with self.assertRaises(ValueError): dena.observations({**snap([row()]),'currency':'IRR'},DAY)
        with self.assertRaises(ValueError): dena.observations({**snap([row()]),'source':{'url':'https://example.com/'}},DAY)
    def test_refresh_is_scoped_idempotent_and_empty_when_no_current_rows(self):
        page='<h1>Dena</h1>'+dena.START+'old'+dena.END+'<div>live</div>'
        with patch.object(dena,'persian_dates',return_value=['۸ دی ۱۴۰۵']):
            changed=dena.refresh(page,snap([row()]),DAY)
            self.assertEqual(changed,dena.refresh(changed,snap([row()]),DAY))
        self.assertTrue(changed.startswith('<h1>Dena</h1>'))
        self.assertTrue(changed.endswith('<div>live</div>'))
        self.assertEqual(dena.refresh(changed,snap([]),DAY),'<h1>Dena</h1>'+dena.START+dena.END+'<div>live</div>')
        with self.assertRaises(ValueError): dena.refresh('<h1>missing</h1>',snap([]),DAY)
    def test_committed_summary_matches_verified_snapshot(self):
        root=Path(__file__).resolve().parents[1]
        dataset=json.loads((root/'pelak-market-snapshot.json').read_text())
        page=(root/dena.PAGE).read_text()
        latest=max(dena.local_date(r["updatedAt"]) for r in dataset["rows"])
        self.assertIn(dena.span(dataset,latest),page)
        self.assertEqual(page.count('<!--MARKET_START-->'),1)
        self.assertEqual(page.count(dena.START),1)
        self.assertIn('rel="canonical" href="https://pelakauto.ir/prices/dena-plus/"',page)

if __name__ == '__main__':
    unittest.main()
