"""Offline publication policy tests; never call the real Telegram send API."""
from datetime import datetime, timedelta
from pathlib import Path
import tempfile
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
import pelak_telegram_prices as p


class DailyTelegramPolicy(unittest.TestCase):
    def html(self, stamp):
        row = "<tr><th>تیپ ۱</th><td>۱۴۰۵</td><td>۱٬۰۰۰٬۰۰۰٬۰۰۰</td><td>۰</td></tr>"
        old = row.replace("تیپ ۱", 'تیپ ۱<small><time datetime="2026-01-01T10:00:00+03:30">آخرین قیمت معتبر، 2026-01-01</time></small>')
        return f'<time datetime="{stamp.isoformat()}">report</time>' + "".join(
            f'<section id="daily-{i}"><table><tbody>{row*21}{old}</tbody></table></section>' for i in range(3))

    def test_only_same_tehran_day_and_filters_prior_prices(self):
        now = datetime.now(p.TEHRAN)
        self.assertIsNone(p.load_prices(self.html(now - timedelta(days=1)), now))
        _, groups = p.load_prices(self.html(now), now)
        self.assertEqual([sum(not stale for _, stale in g) for g in groups], [21, 21, 21])
        self.assertEqual([len(g) for g in groups], [22, 22, 22])

    def test_invalid_missing_table_causes_no_publication(self):
        now = datetime.now(p.TEHRAN)
        with self.assertRaises(ValueError):
            p.load_prices(self.html(now).replace('id="daily-2"', 'id="wrong"'), now)

    def test_only_first_pdf_page_and_full_table_link(self):
        now = datetime.now(p.TEHRAN)
        _, tables = p.load_prices(self.html(now), now)
        rendered = Mock()
        rendered.pages = [object(), object(), object()]
        first = Mock()
        first.pages = rendered.pages[:1]
        first.write_pdf.side_effect = lambda path: path.write_bytes(b"%PDF-" + b"0" * 5000)
        rendered.copy.return_value = first
        html = Mock()
        html.return_value.render.return_value = rendered
        fake_weasyprint = SimpleNamespace(HTML=html)
        with tempfile.TemporaryDirectory() as work, patch.dict(sys.modules, {"weasyprint": fake_weasyprint}), patch.object(p, "iran_date", return_value="نمونه"):
            for group in p.GROUPS:
                pdf, caption, count = p.build_pdf(Path(work), group, now, tables, "mock")
                rendered.copy.assert_called_with(rendered.pages[:1])
                first.write_pdf.assert_called_with(pdf)
                self.assertIn("فقط تصویر صفحه اول", caption)
                self.assertIn("برای مشاهده تمام قیمت‌ها", caption)
                self.assertIn(p.SITE + group[3], caption)
                rendered_html = html.call_args.kwargs["string"]
                self.assertIn(f"href='{p.SITE + group[3]}'", rendered_html)
                self.assertIn("لینک سایت در کپشن", rendered_html)
                self.assertNotIn("آخرین قیمت معتبر", rendered_html)
                self.assertEqual(count, 21 * len(group[2]))

    def test_inline_photo_upload_multipart_no_document(self):
        with tempfile.TemporaryDirectory() as work:
            photo = Path(work) / "preview.jpg"
            photo.write_bytes(b"fixture photo bytes")
            with patch.object(p.HTTP, "open") as opener:
                opener.return_value.__enter__.return_value.read.return_value = b'{"ok":true,"result":{"message_id":1,"photo":[{"file_id":"fixture"}]}}'
                result = p.telegram("123456:" + "A" * 30, "sendPhoto", {"chat_id": p.CHANNEL, "caption": "preview"}, photo)
                req = opener.call_args.args[0]
                self.assertIn("/sendPhoto", req.full_url)
                self.assertIn(b'name="photo"; filename="preview.jpg"', req.data)
                self.assertIn(b"Content-Type: image/jpeg", req.data)
                self.assertNotIn(b'name="document"', req.data)
                self.assertEqual(result["message_id"], 1)
            with self.assertRaises(ValueError):
                p.telegram("123456:" + "A" * 30, "sendDocument", {}, photo)

    def test_photo_conversion_uses_single_page_and_verifies(self):
        now = datetime.now(p.TEHRAN)
        with tempfile.TemporaryDirectory() as work:
            pdf = Path(work) / "group.pdf"
            with patch.object(p, "build_pdf", return_value=(pdf, "caption", 21)), patch.object(p.subprocess, "run") as run, patch.object(p, "verify_photo") as verify:
                photo, caption, count = p.build_photo(Path(work), p.GROUPS[0], now, [], "font")
                self.assertEqual(photo, pdf.with_suffix(".jpg"))
                self.assertEqual((caption, count), ("caption", 21))
                cmd = run.call_args.args[0]
                self.assertEqual(cmd[:6], ["pdftoppm", "-f", "1", "-l", "1", "-singlefile"])
                verify.assert_called_once_with(photo)

    def test_no_repeat_when_both_groups_already_sent(self):
        day = datetime.now(p.TEHRAN).date()
        status = {f"{day}:{k}":{"status":"sent"} for k in ("local","imports")}
        with patch.dict("os.environ",{"TELEGRAM_BOT_TOKEN":"123456:"+"A"*30}), patch.object(p,"get_state",return_value=status), patch.object(p,"telegram") as api:
            p.publish(Path("."), day, [(k, Path("mock.jpg"), "mock", 50) for k in ("local","imports")])
            api.assert_not_called()

    def test_uncertain_send_is_reserved_and_other_group_can_complete(self):
        day = datetime.now(p.TEHRAN).date()
        statuses = {}
        responses = [{"id":1,"username":p.BOT,"is_bot":True},{"id":-10,"username":"pelakauto","type":"channel"},
                     {"status":"administrator","can_post_messages":True},RuntimeError("test uncertainty"),
                     {"message_id":19,"chat":{"id":-10},"photo":[{"file_id":"fixture-photo"}]}]
        with patch.dict("os.environ",{"TELEGRAM_BOT_TOKEN":"123456:"+"A"*30}), patch.object(p,"get_state",return_value=statuses), patch.object(p,"telegram",side_effect=responses), patch.object(p,"persist") as persist:
            with self.assertRaises(RuntimeError):
                p.publish(Path("."), day, [(k,Path("mock.jpg"),"mock",50) for k in ("local","imports")])
            self.assertEqual(statuses[f"{day}:local"]["status"],"attempting")
            self.assertEqual(statuses[f"{day}:imports"]["message_id"],19)
            self.assertEqual(persist.call_count,3)


    def test_both_live_domains_match_exact_batch(self):
        now = datetime.now(p.TEHRAN)
        table = self.html(now).encode("utf-8")
        expected = p.load_prices(table.decode("utf-8"), now)
        with patch.object(p, "fetch_live_price_file", side_effect=[table, b"snapshot", table, b"snapshot"]) as fetch:
            self.assertTrue(p.verify_live_prices(expected, b"snapshot"))
        self.assertEqual([x.args[0] for x in fetch.call_args_list],
                         [o + s for o in p.LIVE_PRICE_ORIGINS for s in ("/prices/", "/pelak-market-snapshot.json")])

    def test_same_day_changed_row_on_second_domain_blocks_send(self):
        now = datetime.now(p.TEHRAN)
        table = self.html(now)
        expected = p.load_prices(table, now)
        changed = table.replace("۱٬۰۰۰٬۰۰۰٬۰۰۰", "۲٬۰۰۰٬۰۰۰٬۰۰۰", 1)
        with patch.object(p, "fetch_live_price_file",
                          side_effect=[table.encode(), b"snapshot", changed.encode()]):
            self.assertFalse(p.verify_live_prices(expected, b"snapshot"))

    def test_snapshot_mismatch_or_network_failure_blocks_send(self):
        now = datetime.now(p.TEHRAN)
        table = self.html(now)
        expected = p.load_prices(table, now)
        with patch.object(p, "fetch_live_price_file", side_effect=[table.encode(), b"different"]):
            self.assertFalse(p.verify_live_prices(expected, b"snapshot"))
        with patch.object(p, "fetch_live_price_file", side_effect=OSError("offline")):
            self.assertFalse(p.verify_live_prices(expected, b"snapshot"))

    def test_gate_failure_never_renders_or_sends(self):
        now = datetime.now(p.TEHRAN)
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            table = root / "prices" / "index.html"
            table.parent.mkdir()
            table.write_text(self.html(now), encoding="utf-8")
            (root / "pelak-market-snapshot.json").write_bytes(b"snapshot")
            argv = ["sender", "--font", str(root / "font"), "--state", work,
                    "--published-table", str(table), "--out", work]
            with patch.object(sys, "argv", argv), patch.object(p, "verify_live_prices", return_value=False), \
                 patch.object(p, "build_photo") as render, patch.object(p, "publish") as send:
                with self.assertRaises(RuntimeError):
                    p.main()
                render.assert_not_called()
                send.assert_not_called()

    def test_changed_batch_after_render_never_sends(self):
        now = datetime.now(p.TEHRAN)
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            table = root / "prices" / "index.html"
            table.parent.mkdir()
            table.write_text(self.html(now), encoding="utf-8")
            (root / "pelak-market-snapshot.json").write_bytes(b"snapshot")
            font = root / "font"
            font.write_bytes(b"font")
            argv = ["sender", "--font", str(font), "--state", work,
                    "--published-table", str(table), "--out", work]
            with patch.object(sys, "argv", argv), patch.object(p, "verify_live_prices", side_effect=[True, False]), \
                 patch.object(p, "build_photo", return_value=(Path("mock.jpg"), "caption", 21)), \
                 patch.object(p, "publish") as send:
                with self.assertRaises(RuntimeError):
                    p.main()
                send.assert_not_called()


if __name__ == "__main__":
    unittest.main()
