"""Related links preserve the archive-only and reviewed-data contract."""
from pathlib import Path
import json
import unittest
from build_news import render, reviewed_links

ENTRIES = Path(__file__).resolve().parents[1] / 'news/entries.json'


class RelatedNewsTests(unittest.TestCase):
    def test_exact_links_and_unchanged_banner(self):
        raw = ENTRIES.read_text(encoding='utf-8')
        entries = json.loads(raw)
        banner, archive, date = render(raw)
        self.assertIn('href="/registration/#saipa-quick-rs-1405-09-23"', archive)
        self.assertIn('href="/registration/#locano-1405-09-24"', archive)
        self.assertIn('href="/prices/quick/"', archive)
        for entry in entries:
            entry.pop('related', None)
        old_banner, old_archive, old_date = render(json.dumps(entries))
        self.assertEqual((banner, date), (old_banner, old_date))
        self.assertNotEqual(archive, old_archive)

    def test_rejects_non_local_or_unapproved_paths(self):
        for url in ('https://example.com/', '//example.com/', '/prices/../foo/',
                    '/prices/quick/?a=b', '/registration/#not%20a%20slug'):
            with self.subTest(url=url), self.assertRaises(ValueError):
                reviewed_links({'related': [{'url': url, 'label': 'عنوان'}]})
