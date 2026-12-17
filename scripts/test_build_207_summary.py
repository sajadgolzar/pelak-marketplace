from datetime import date
import unittest

from build_207_summary import SOURCE, TRIMS, observations, refresh, render, span

DAY = date(2026, 12, 16)
QUOTE = '2700-1405'


def row(**overrides):
    return {'id': QUOTE, 'brand': 'ایران خودرو', 'model': 'پژو 207', 'year': 1405,
            'trim': TRIMS[QUOTE][1], 'updatedAt': '2026-12-16T21:00:00+03:30', 'price': 2_800_000_000, **overrides}


def snapshot(*rows):
    return {'schema': 1, 'currency': 'TOMAN', 'source': {'url': SOURCE}, 'rows': list(rows)}


class SummaryTests(unittest.TestCase):
    def test_exact_week_with_persian_dates(self):
        page = render(DAY, {QUOTE: 2_800_000_000}, {'2026-12-09': {QUOTE: 2_850_000_000}})
        self.assertIn('۲۵ آذر ۱۴۰۵', page)
        self.assertIn('۱۸ آذر ۱۴۰۵', page)
        self.assertIn('کاهش <bdi>۵۰٬۰۰۰٬۰۰۰</bdi>', page)

    def test_nearby_date_or_other_trim_never_used(self):
        for history in ({'2026-12-10': {QUOTE: 2_850_000_000}}, {'2026-12-09': {'2873-1405': 2_850_000_000}}):
            page = render(DAY, {QUOTE: 2_800_000_000}, history)
            self.assertIn('مقایسهٔ هفتگی در دسترس نیست', page)
            self.assertNotIn('کاهش', page)
            self.assertNotIn('۱۸ آذر', page)

    def test_same_id_with_wrong_identity_or_older_row_is_excluded(self):
        for overrides in ({'year': 1404}, {'trim': 'اتوماتیک'}, {'updatedAt': '2026-12-16T20:29:59Z'}):
            if 'updatedAt' in overrides:  # exactly 23:59:59 Tehran on the same day
                self.assertEqual(observations(snapshot(row(**overrides)), DAY)[1], {QUOTE: 2_800_000_000})
                continue
            self.assertEqual(observations(snapshot(row(**overrides)), DAY)[1], {})
        self.assertEqual(observations(snapshot(row(updatedAt='2026-12-15T20:29:59Z')), DAY)[1], {})

    def test_ambiguous_duplicates_fail_closed(self):
        with self.assertRaises(ValueError):
            observations(snapshot(row(), row(price=2_900_000_000)), DAY)

    def test_missing_data_does_not_keep_stale_card(self):
        html, history, has_prices = refresh('before'+span('STALE')+'after', {'2026-11-30': {QUOTE: 1}}, snapshot(), DAY)
        self.assertFalse(has_prices)
        self.assertEqual(html, 'before'+span('')+'after')
        self.assertEqual(history, {})

    def test_refresh_changes_only_marked_region_and_retains_history(self):
        updated, history, has_prices = refresh('before'+span('old')+'after', {'2026-12-09': {QUOTE: 2_850_000_000}}, snapshot(row()), DAY)
        self.assertTrue(has_prices)
        self.assertEqual(history['2026-12-16'][QUOTE], 2_800_000_000)
        self.assertEqual(updated, 'before'+span(render(DAY, history['2026-12-16'], history))+'after')

    def test_large_change_omitted_but_true_price_stays(self):
        self.assertIn('مقایسهٔ هفتگی در دسترس نیست', render(DAY,{QUOTE: 100},{'2026-12-09': {QUOTE: 25}}))

    def test_missing_or_unordered_markers_fail_closed(self):
        for html in ('no markers', span('')+span('')):
            with self.assertRaises(ValueError):
                refresh(html, {}, snapshot(row()), DAY)


if __name__ == '__main__':
    unittest.main()
