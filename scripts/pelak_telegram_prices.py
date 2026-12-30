"""Publish a single inline Telegram photo of the first page of each current-day price group."""
from __future__ import annotations

import argparse
import base64
from datetime import datetime, timedelta
from html import escape
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request
from zoneinfo import ZoneInfo

TEHRAN = ZoneInfo("Asia/Tehran")
SITE = "https://pelakauto.ir/prices/"
CHANNEL = "@pelakauto"
BOT = "pelakautonewsbot"
CATEGORIES = ("داخلی", "مونتاژی", "وارداتی")
GROUPS = (
    ("local", "قیمت روز خودروهای داخلی و مونتاژی", (0, 1), "#daily-0"),
    ("imports", "قیمت روز خودروهای وارداتی", (2,), "#daily-2"),
)
DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
FARSI = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
SECRET_RE = r"[0-9]{5,16}:[A-Za-z0-9_-]{20,100}"
GIT_STATE = "telegram-price-publication.json"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


HTTP = build_opener(NoRedirect())


class Prices(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.group = None
        self.header_time = None
        self.groups = [[], [], []]
        self.row = None
        self.cell = None
        self.old = False
        self.intable = False
        self.intbody = False

    def handle_starttag(self, tag, raw):
        attrs = dict(raw)
        if tag in {"script", "style"}:
            return
        if tag == "section":
            match = re.fullmatch(r"daily-([0-2])", attrs.get("id", ""))
            self.group = int(match[1]) if match else None
        if tag == "time" and "datetime" in attrs:
            if self.group is None and self.header_time is None and self.row is None:
                self.header_time = datetime.fromisoformat(attrs["datetime"])
            if self.row is not None:
                self.old = True
        if self.group is None:
            return
        if tag == "table":
            self.intable = True
        elif tag == "tbody" and self.intable:
            self.intbody = True
        elif tag == "tr" and self.intbody:
            self.row, self.old = [], False
        elif tag in {"td", "th"} and self.row is not None:
            self.cell = []
        elif tag == "small" and self.cell is not None:
            self.cell.append(" · ")

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in {"td", "th"} and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if len(self.row) != 4 or not re.fullmatch(r"[0-9]{4}", self.row[1].translate(DIGITS)):
                raise ValueError("unexpected price table")
            price = self.row[2].translate(DIGITS).replace("٬", "").replace(",", "")
            if not re.fullmatch(r"[0-9]{6,12}", price) or int(price) <= 0 or not self.row[0]:
                raise ValueError("invalid row price")
            self.old = self.old or "آخرین قیمت معتبر" in self.row[0] or "پیشین" in self.row[0]
            self.groups[self.group].append((self.row, self.old))
            self.row = None
        elif tag == "tbody":
            self.intbody = False
        elif tag == "table":
            self.intable = False
        elif tag == "section":
            self.group = None


def load_prices(body, now, require_today=True):
    parsed = Prices()
    parsed.feed(body)
    stamp = parsed.header_time
    if stamp is None or stamp.utcoffset() is None or any(len(g) < 20 for g in parsed.groups):
        raise ValueError("missing date or one of the three expected tables")
    stamp = stamp.astimezone(TEHRAN)
    if require_today and stamp.date() < now.date():
        return None
    if require_today and (stamp.date() != now.date() or stamp > now + timedelta(minutes=10)):
        raise ValueError("source update date is in the future")
    if any(sum(not stale for _, stale in g) < 20 for g in parsed.groups):
        raise ValueError("not enough current rows in one of the three categories")
    return stamp, parsed.groups


LIVE_PRICE_ORIGINS = ("https://pelakauto.ir", "https://pelakauto.com")
MAX_LIVE_PRICE_BYTES = 6_000_000


def fetch_live_price_file(url):
    req = Request(url, headers={"Cache-Control": "no-cache", "Pragma": "no-cache",
                                "User-Agent": "PelakPricePublicationCheck/1"})
    with HTTP.open(req, timeout=8) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError("unexpected live price response")
        raw = response.read(MAX_LIVE_PRICE_BYTES + 1)
    if len(raw) > MAX_LIVE_PRICE_BYTES:
        raise ValueError("live price response exceeds limit")
    return raw


def verify_live_prices(expected, snapshot, wait=0):
    """Fail closed until both public sites expose the same dated tables and snapshot."""
    deadline = time.monotonic() + min(max(wait, 0), 120)
    while True:
        try:
            now = datetime.now(TEHRAN)
            if expected[0].date() != now.date():
                return False
            for origin in LIVE_PRICE_ORIGINS:
                table = fetch_live_price_file(origin + "/prices/").decode("utf-8")
                if load_prices(table, now) != expected:
                    raise ValueError("live price table differs from source")
                live_snapshot = fetch_live_price_file(origin + "/pelak-market-snapshot.json")
                if live_snapshot != snapshot:
                    raise ValueError("live market snapshot differs from source")
            return True
        except (OSError, ValueError):
            if time.monotonic() >= deadline:
                return False
            time.sleep(min(5, max(0, deadline - time.monotonic())))


def iran_date(stamp):
    script = ("const d=new Date(process.argv[1]);"
              "process.stdout.write(new Intl.DateTimeFormat('fa-IR-u-ca-persian',"
              "{timeZone:'Asia/Tehran',year:'numeric',month:'long',day:'numeric'}).format(d));")
    return subprocess.check_output(["node", "-e", script, stamp.isoformat()], text=True).strip()


def build_pdf(work, group, stamp, tables, font, preview=False):
    key, name, indexes, anchor = group
    persian_date = iran_date(stamp)
    time_fa = stamp.strftime("%H:%M").translate(FARSI)
    fresh_count = sum(not stale for i in indexes for _, stale in tables[i])
    stale_count = sum(stale for i in indexes for _, stale in tables[i])
    stale_note = f"\n{str(stale_count).translate(FARSI)} ردیف با قیمت پیشین در فایل نیامده." if stale_count else ""
    caption = (f"قیمت روز خودرو | {name.removeprefix('قیمت روز خودروهای ')}\n"
               f"{persian_date}، ساعت {time_fa} تهران\n\n"
               f"فقط تصویر صفحه اول جدول قیمت در این پست نمایش داده شده است. قیمت‌های کامل و قابل جست‌وجو ({str(fresh_count).translate(FARSI)} نرخ تازه) را در سایت پلاک ببینید."
               f"{stale_note}\n\nبرای مشاهده تمام قیمت‌ها روی لینک زیر بزنید:\n{SITE}{anchor}")
    sections = []
    for i in indexes:
        rows = [r for r, stale in tables[i] if not stale]
        data = "".join("<tr>" + "".join(f"<td>{escape(v)}</td>" for v in row) + "</tr>" for row in rows)
        sections.append(f"<h2>خودروهای {CATEGORIES[i]}</h2><table><thead><tr>"
                        "<th>خودرو و تیپ</th><th>سال</th><th>قیمت (تومان)</th><th>تغییر روزانه</th>"
                        f"</tr></thead><tbody>{data}</tbody></table>")
    banner = "<p class='sample'>نمونهٔ طراحی. ارقام این فایل متعلق به تاریخ درج‌شده‌اند.</p>" if preview else ""
    source = f"<html lang='fa' dir='rtl'><meta charset='utf-8'><title>{escape(name)}</title><style>"
    source += f"@font-face{{font-family:V;src:url(data:font/woff2;base64,{font}) format('woff2');font-weight:100 900}}"
    source += """
    @page{size:A4;margin:13mm 12mm}*{box-sizing:border-box}
    body{font-family:V,sans-serif;color:#14263f;font-size:12px;margin:0}
    h1{font-size:24px;margin:4px 0} h2{font-size:16px;margin:15px 0 6px;break-after:avoid}
    header{border-top:5px solid #133a62;border-bottom:1px solid #d5dde5;padding:9px 5px}
    .brand{font-weight:750;color:#21476b;font-size:13px;margin:0}
    p{margin:5px 0}.sample{font-weight:700;color:#874414}
    .full-link {font-weight:750;color:#21476b;background:#e8f4ec;padding:6px;border-radius:4px}
    table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}
    th,td{border-bottom:1px solid #dce4ec;padding:4px 6px;line-height:1.55;text-align:right}
    th{background:#e8eef5;font-weight:750}th:first-child{width:54%}
    th:nth-child(2){width:9%}th:nth-child(3){width:22%}th:nth-child(4){width:15%}
    td:not(:first-child){direction:ltr;unicode-bidi:isolate;white-space:nowrap;font-variant-numeric:tabular-nums}
    tr{break-inside:avoid}a{color:#21476b} footer{font-size:10px;margin-top:12px}
    """
    source += (f"</style><header><p class='brand'>پلاک | گزارش قیمت خودرو</p><h1>{escape(name)}</h1>"
               f"<p>{escape(persian_date)}، ساعت {time_fa} تهران · قیمت بازار به تومان</p>{banner}"
               f"<p class='full-link'>صفحه اول جدول · برای مشاهده همه قیمت‌ها روی لینک سایت در کپشن بزنید · pelakauto.ir</p></header>"
               + "".join(sections)
               + f"<footer>منبع: <a href='{SITE}{anchor}'>جدول قیمت روز پلاک</a> · "
               "قیمت‌ها تضمین معامله نیستند.</footer></html>")
    stem = f"pelak-{key}-{stamp.date().isoformat()}"
    html_file, pdf = work / (stem + ".html"), work / (stem + ".pdf")
    html_file.write_text(source, encoding="utf-8")
    from weasyprint import HTML
    def permit_bundled_font(url):
        from weasyprint import default_url_fetcher
        if not url.startswith("data:font/woff2;base64,"):
            raise ValueError("remote PDF resources are disabled")
        return default_url_fetcher(url)
    rendered = HTML(string=source, url_fetcher=permit_bundled_font).render()
    if not rendered.pages:
        raise RuntimeError("empty rendered price table")
    # Use the actual first page of the full group report, not an arbitrary row limit.
    # The complete verified tables remain available on the site.
    first_page = rendered.copy(rendered.pages[:1])
    if len(first_page.pages) != 1:
        raise RuntimeError("Telegram preview must contain exactly one page")
    first_page.write_pdf(pdf)
    if not pdf.exists() or not (4000 < pdf.stat().st_size < 8_000_000) or pdf.read_bytes()[:5] != b"%PDF-":
        raise RuntimeError("invalid print output")
    return pdf, caption, fresh_count


def verify_photo(photo):
    from PIL import Image
    if not photo.is_file() or not (4000 < photo.stat().st_size < 10_000_000):
        raise RuntimeError("invalid Telegram preview photo size")
    with Image.open(photo) as image:
        if image.format != "JPEG" or min(image.size) < 600 or sum(image.size) > 10_000:
            raise RuntimeError("invalid Telegram preview photo dimensions or type")
        image.verify()


def build_photo(work, group, stamp, tables, font, preview=False):
    pdf, caption, fresh_count = build_pdf(work, group, stamp, tables, font, preview)
    # Rasterize the verified first page, so Telegram displays prices inline and not as a download.
    photo = pdf.with_suffix(".jpg")
    subprocess.run(["pdftoppm", "-f", "1", "-l", "1", "-singlefile", "-r", "150",
                    "-jpeg", "-jpegopt", "quality=92", str(pdf), str(photo.with_suffix(""))],
                   check=True, timeout=90)
    verify_photo(photo)
    return photo, caption, fresh_count


class KnownRejection(Exception):
    pass


def telegram(token, method, params, file=None):
    if file is None:
        data, content_type = urlencode(params).encode("ascii"), "application/x-www-form-urlencoded"
    else:
        if method != "sendPhoto" or file.suffix.lower() not in (".jpg", ".jpeg"):
            raise ValueError("price publication must upload an inline JPEG photo")
        boundary = secrets.token_hex(18)
        parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k,v in params.items()]
        parts += [f'--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="{file.name}"\r\n'
                  'Content-Type: image/jpeg\r\n\r\n'.encode(), file.read_bytes(), f"\r\n--{boundary}--\r\n".encode()]
        data, content_type = b"".join(parts), f"multipart/form-data; boundary={boundary}"
    req = Request(f"https://api.telegram.org/bot{token}/{method}", data=data,
                  headers={"Content-Type": content_type})
    try:
        with HTTP.open(req, timeout=55) as resp:
            decoded = json.loads(resp.read(65536))
    except HTTPError as exc:
        if exc.code in (400, 401, 403, 404, 413, 429):
            raise KnownRejection(f"{method} returned HTTP {exc.code}") from None
        raise RuntimeError(f"{method} response uncertain; do not retry automatically") from None
    except (OSError, ValueError):
        raise RuntimeError(f"{method} response uncertain; do not retry automatically") from None
    if not decoded.get("ok") or not isinstance(decoded.get("result"), dict):
        raise RuntimeError(f"{method} response uncertain; do not retry automatically")
    return decoded["result"]


def get_state(repo):
    f = repo / GIT_STATE
    if not f.exists():
        return {}
    data = json.loads(f.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise RuntimeError("malformed publication state")
    return data


def persist(repo, data):
    (repo / GIT_STATE).write_text(json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    git = ["git", "-C", str(repo)]
    subprocess.run(git + ["add", GIT_STATE], check=True)
    subprocess.run(git + ["-c", "user.name=github-actions[bot]", "-c",
                          "user.email=41898282+github-actions[bot]@users.noreply.github.com",
                          "commit", "-m", "Record Pelak Telegram price publication state"], check=True)
    subprocess.run(git + ["push", "origin", "HEAD:ops/telegram-price-state"], check=True)


def publish(repo, day, reports):
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not re.fullmatch(SECRET_RE, token):
        raise RuntimeError("Telegram bot secret is missing")
    state = get_state(repo)
    todo = [key for key, *_ in reports if state.get(f"{day}:{key}", {}).get("status") != "sent"]
    if not todo:
        print("Both groups were already posted for this Tehran date.", flush=True)
        return
    bot = telegram(token, "getMe", {})
    channel = telegram(token, "getChat", {"chat_id":CHANNEL})
    member = telegram(token, "getChatMember", {"chat_id":CHANNEL,"user_id":bot["id"]})
    if (str(bot.get("username","")).lower() != BOT or not bot.get("is_bot") or
        str(channel.get("username","")).lower() != CHANNEL[1:] or channel.get("type") != "channel" or
        member.get("status") != "administrator" or member.get("can_post_messages") is not True):
        raise RuntimeError("bot or destination authorization did not match")
    problems = []
    for key, file, caption, count in reports:
        if key not in todo:
            continue
        if datetime.now(TEHRAN).date() != day:
            raise RuntimeError("Tehran day changed; stale post refused")
        idempotency = f"{day}:{key}"
        if state.get(idempotency, {}).get("status") == "attempting":
            problems.append(f"Uncertain prior attempt for {key}; check Telegram before resending.")
            continue
        # Persist before the request. An ambiguous network result never produces a second post.
        state[idempotency] = {"status":"attempting"}
        persist(repo, state)
        try:
            result = telegram(token, "sendPhoto", {"chat_id": CHANNEL, "caption": caption}, file)
            mid = result.get("message_id")
            if (not isinstance(mid, int) or mid <= 0 or result.get("chat", {}).get("id") != channel.get("id")
                    or not isinstance(result.get("photo"), list) or not result["photo"]):
                raise RuntimeError("Telegram receipt uncertain; do not resend automatically.")
        except KnownRejection as exc:
            state[idempotency] = {"status":"rejected"}
            persist(repo, state)
            problems.append(str(exc))
            continue
        except RuntimeError as exc:
            problems.append(str(exc))
            continue
        state[idempotency] = {"status":"sent","message_id":mid,"rows":count}
        persist(repo, state)
        print(f"Published {key}: https://t.me/{CHANNEL[1:]}/{mid}", flush=True)
    if problems:
        raise RuntimeError(" ".join(problems))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--font", type=Path, required=True)
    parser.add_argument("--state", type=Path)
    parser.add_argument("--published-table", type=Path, help="The checked-in price page on main.")
    parser.add_argument("--preview", type=Path, help="Local fixture HTML; cannot publish.")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--wait", type=int, default=0)
    args = parser.parse_args()
    if not args.preview and not args.state:
        parser.error("state path required for publication mode")
    work = (args.out or Path(tempfile.mkdtemp(prefix="pelak-prices-"))).resolve()
    work.mkdir(parents=True, exist_ok=True)
    now = datetime.now(TEHRAN)
    if args.preview:
        parsed = load_prices(args.preview.read_text(encoding="utf-8"), now, require_today=False)
    else:
        if not args.published_table:
            parser.error("checked-in production table is required")
        parsed = load_prices(args.published_table.read_text(encoding="utf-8"), now)
        if parsed is None:
            print("No freshly dated public price table for today in Tehran; nothing sent.")
            return
        snapshot_path = args.published_table.resolve().parent.parent / "pelak-market-snapshot.json"
        snapshot = snapshot_path.read_bytes()
        if not verify_live_prices(parsed, snapshot, args.wait):
            raise RuntimeError("Both public domains must expose the same current price batch before Telegram publication; nothing sent.")
    stamp, groups = parsed
    font = base64.b64encode(args.font.read_bytes()).decode("ascii")
    reports = [(group[0], *build_photo(work, group, stamp, groups, font, preview=bool(args.preview))) for group in GROUPS]
    if args.preview:
        for key, photo, _, count in reports:
            print(key, count, photo)
        return
    if not verify_live_prices(parsed, snapshot):
        raise RuntimeError("Live price batch changed before send; nothing sent.")
    publish(args.state.resolve(), stamp.date(), reports)


if __name__ == "__main__":
    try:
        main()
    except (KnownRejection, RuntimeError, ValueError, subprocess.SubprocessError) as error:
        raise SystemExit(str(error)) from None
