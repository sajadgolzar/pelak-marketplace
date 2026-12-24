"""Related links preserve the archive-only and reviewed-data contract."""
from pathlib import Path
import json
import unittest
from tempfile import TemporaryDirectory
import shutil
from build_news import build, render, reviewed_links

ENTRIES = Path(__file__).resolve().parents[1] / 'news/entries.json'


class RelatedNewsTests(unittest.TestCase):
    def test_exact_links_and_archive_date(self):
        raw = ENTRIES.read_text(encoding='utf-8')
        entries = json.loads(raw)
        archive, date = render(raw)
        self.assertIn('href="/registration/#saipa-quick-rs-1405-09-23"', archive)
        self.assertIn('href="/registration/#locano-1405-09-24"', archive)
        self.assertIn('href="/prices/quick/"', archive)
        for entry in entries:
            entry.pop('related', None)
        old_archive, old_date = render(json.dumps(entries))
        self.assertEqual(date, old_date)
        self.assertNotEqual(archive, old_archive)

    def test_news_update_writes_archive_only_not_home(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/'news').mkdir()
            (root/'registration').mkdir()
            shutil.copyfile(ENTRIES, root/'news/entries.json')
            shutil.copyfile(ENTRIES.parent.parent/'registration/entries.json', root/'registration/entries.json')
            for item in json.loads(ENTRIES.read_text(encoding='utf-8')):
                for link in reviewed_links(item):
                    if link['url'].startswith('/prices/'):
                        page = root/link['url'].strip('/')/'index.html'
                        page.parent.mkdir(parents=True, exist_ok=True)
                        page.write_text('fixture', encoding='utf-8')
            home = root/'index.html'
            source = '<nav id="pelakDrawer"><a href="/news/">اخبار</a></nav>'
            home.write_text(source, encoding='utf-8')
            date = build(root)
            self.assertEqual(home.read_text(encoding='utf-8'), source)
            self.assertIn('آخرین اخبار خودرویی', (root/'news/index.html').read_text(encoding='utf-8'))
            self.assertEqual(date, render(ENTRIES.read_text(encoding='utf-8'))[1])

    def test_rejects_non_local_or_unapproved_paths(self):
        for url in ('https://example.com/', '//example.com/', '/prices/../foo/',
                    '/prices/quick/?a=b', '/registration/#not%20a%20slug'):
            with self.subTest(url=url), self.assertRaises(ValueError):
                reviewed_links({'related': [{'url': url, 'label': 'عنوان'}]})
