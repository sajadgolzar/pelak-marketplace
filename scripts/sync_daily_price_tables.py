#!/usr/bin/env python3
"""Refresh the existing, curated three public price tables from a vetted batch.

Does not fetch, deploy, publish socials, or classify new models. The caller
must verify the source and pass the batch's real Tehran calendar date.
"""
import argparse
from datetime import date, datetime, timedelta
from html import unescape
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

import build_207_summary as summary207
import build_dena_summary as dena_summary
import build_model_year_summaries as model_year_summaries
import build_brand_price_hubs as brand_hubs
import build_decision_price_summaries as decision_prices

TEHRAN = ZoneInfo("Asia/Tehran")
SOURCE = "https://www.hamrah-mechanic.com/carprice/"
ROW = re.compile(r'<tr><th scope="row">(?P<head>.*?)</th><td>(?P<year>[^<]+)</td><td class="amount">(?P<price>[^<]+)</td><td>(?P<change>[^<]+)</td></tr>')
HEADING = re.compile(r'(?P<name>[^<]*)(?:<small>(?P<trim>[^<]*)</small>)?(?:<small><time [^>]+>[^<]+</time></small>)?')
HISTORICAL = re.compile(r'<small><time [^>]+>[^<]+</time></small>')
TABLE = re.compile(r'(<tbody>)(.*?)(</tbody>)', re.S)
STAMP = re.compile(r'(زمان داده: )<time datetime="[^"]+">[^<]+</time>')
PERSIAN = "۰۱۲۳۴۵۶۷۸۹"
ASCII = "0123456789"
TO_ASCII = str.maketrans(PERSIAN, ASCII)
TO_PERSIAN = str.maketrans(ASCII, PERSIAN)

def stamp(s):
    if not isinstance(s, str) or not re.fullmatch(r"[0-9T:Z.+-]+", s):
        raise ValueError("Invalid source timestamp")
    parsed = datetime.fromisoformat(s)
    if parsed.tzinfo is None:
        raise ValueError("Timestamp must include a time zone")
    return parsed.astimezone(TEHRAN)

def identity(r):
    return r["brand"], r["model"], r["trim"], r["year"]

def display_identity(r):
    return (r["brand"] + " " + r["model"]).strip(), r["trim"].strip(), str(r["year"])

def money(n, signed=False):
    return (f"{n:+,}" if signed and n else f"{n:,}").translate(TO_PERSIAN).replace(",", "٬")

def checked_rows(data):
    if data["schema"] != 1 or data["currency"] != "TOMAN" or data["source"]["url"].rstrip("/") != SOURCE.rstrip("/"):
        raise ValueError("Unexpected schema, currency or source")
    rows = {}
    for r in data["rows"]:
        if not isinstance(r["id"], str) or not r["id"] or r["id"] in rows:
            raise ValueError("Missing or repeated source identity")
        if type(r["price"]) is not int or r["price"] <= 0 or r["price"] > 10**13:
            raise ValueError("Invalid price in TOMAN")
        stamp(r["updatedAt"])
        rows[r["id"]] = r
    return rows

def sync(old, fresh, direct, html, day, now):
    old_rows, feed, raw = checked_rows(old), checked_rows(fresh), checked_rows(direct)
    if not old_rows or len(feed) < len(old_rows) * .95:
        raise ValueError("Partial source batch")
    old_day = max(stamp(r["updatedAt"]).date() for r in old_rows.values())
    if day < old_day or day > now.date():
        raise ValueError("Wrong publication date")
    if day == old_day:
        return None
    if stamp(fresh["fetchedAt"]) > now + timedelta(minutes=5):
        raise ValueError("Future fetch metadata")
    selected, no_change_comparison = {}, set()
    for key, prev in old_rows.items():
        incoming = feed.get(key)
        if incoming and identity(incoming) == identity(prev):
            dt = stamp(incoming["updatedAt"])
            if dt.date() == day and stamp(prev["updatedAt"]) < dt <= now + timedelta(minutes=5):
                if raw.get(key) != incoming:
                    raise ValueError("Live API row does not match the directly fetched source")
                if not 1/3 <= incoming["price"] / prev["price"] <= 3:
                    no_change_comparison.add(key)
                selected[key] = incoming
    if len(selected) < len(old_rows) * .95:
        raise ValueError("Too few same-day identity-matched prices")
    display = {display_identity(r): k for k,r in old_rows.items()}
    if len(display) != len(old_rows):
        raise ValueError("Ambiguous display identity")
    seen = set()
    counts = []
    def table(match):
        size = fresh_size = 0
        def row(m):
            nonlocal size, fresh_size
            header = HEADING.fullmatch(m["head"])
            if not header:
                raise ValueError("Unexpected table row layout")
            k = display[(unescape(header["name"]).strip(),unescape(header["trim"] or "").strip(),m["year"].translate(TO_ASCII))]
            if k in seen:
                raise ValueError("Repeated table identity")
            seen.add(k)
            size += 1
            prev = old_rows[k]
            if m["price"].translate(TO_ASCII).replace("٬","") != str(prev["price"]):
                raise ValueError("Published snapshot and table are out of sync")
            current = selected.get(k, prev)
            trimmed = HISTORICAL.sub("",m["head"])
            change = "—"
            if k in selected:
                fresh_size += 1
                if k not in no_change_comparison and stamp(prev["updatedAt"]).date() == day - timedelta(days=1):
                    change = money(current["price"]-prev["price"],signed=True)
            else:
                dt = stamp(prev["updatedAt"])
                trimmed += f'<small><time datetime="{prev["updatedAt"]}">آخرین قیمت معتبر، {dt.date()}</time></small>'
            return f'<tr><th scope="row">{trimmed}</th><td>{m["year"]}</td><td class="amount">{money(current["price"])}</td><td>{change}</td></tr>'
        new = ROW.sub(row, match[2])
        if size == 0 or fresh_size < size * .90 or size != len(re.findall(r"<tr\b",match[2])):
            raise ValueError("Incomplete price category")
        counts.append([size,fresh_size])
        return match[1]+new+match[3]
    new_html, tables = TABLE.subn(table,html)
    if tables != 3 or seen != set(old_rows):
        raise ValueError("Three complete tables must match the classified snapshot")
    latest = max(selected.values(),key=lambda r:stamp(r["updatedAt"]))["updatedAt"]
    new_html, times = STAMP.subn(lambda m:f'{m[1]}<time datetime="{latest}">{stamp(latest):%Y-%m-%d %H:%M} (تهران)</time>',new_html)
    if times != 1:
        raise ValueError("Price page must have one verified data timestamp")
    data = {**old, "source":fresh["source"], "fetchedAt":fresh["fetchedAt"], "rows":[selected.get(key,r) for key,r in old_rows.items()]}
    report = {"date":str(day),"latest":latest,"tables":counts,"fresh":len(selected),
              "historical":len(old_rows)-len(selected),"unclassified":len(set(feed)-set(old_rows)),
              "changed":sum(old_rows[k]["price"]!=r["price"] for k,r in selected.items()),"withheld_daily_comparison":len(no_change_comparison)}
    return data,new_html,report

def update_sitemap(xml, day):
    price_date = re.compile(r"(<loc>https://pelakauto\.ir/prices/</loc><lastmod>)[0-9]{4}-[0-9]{2}-[0-9]{2}(</lastmod>)")
    updated, count = price_date.subn(lambda m: f"{m[1]}{day}{m[2]}", xml)
    if count != 1:
        raise ValueError("Missing or repeated canonical price timestamp in sitemap")
    return updated

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--feed",type=Path,required=True)
    parser.add_argument("--direct",type=Path,required=True)
    parser.add_argument("--date",type=date.fromisoformat,required=True)
    parser.add_argument("--write",action="store_true")
    args = parser.parse_args()
    base = Path(__file__).resolve().parents[1]
    snapshot, tables = base/"pelak-market-snapshot.json",base/"prices/index.html"
    result = sync(json.loads(snapshot.read_text(encoding="utf-8")),json.loads(args.feed.read_text(encoding="utf-8")),
                  json.loads(args.direct.read_text(encoding="utf-8")),tables.read_text(encoding="utf-8"),
                  args.date,datetime.now(TEHRAN))
    if result is None:
        print(json.dumps({"result":"already-current","date":str(args.date)}))
        return
    data,html,report = result
    sitemap = base/"sitemap.xml"
    checked_sitemap = update_sitemap(sitemap.read_text(encoding="utf-8"),args.date)
    summary_page = base/summary207.PAGE
    history_path = base/summary207.HISTORY
    updated_page, history, has_prices = summary207.refresh(
        summary_page.read_text(encoding="utf-8"), summary207.read_history(base), data, args.date
    )
    report["peugeot207_summary"] = has_prices
    # Refresh the dated Dena summary from this same verified batch; a summary
    # issue must not block the existing daily price publishing workflow.
    dena_page = base / dena_summary.PAGE
    dena_updated = None
    try:
        dena_previous = dena_page.read_text(encoding="utf-8")
        candidate = dena_summary.refresh(dena_previous, data, args.date)
        if candidate != dena_previous:
            dena_sitemap = re.compile(r"(<loc>https://pelakauto\.ir/prices/dena-plus/</loc><lastmod>)[0-9-]+(</lastmod>)")
            candidate_sitemap, count = dena_sitemap.subn(lambda m: f"{m[1]}{args.date}{m[2]}", checked_sitemap)
            if count != 1:
                raise ValueError("Missing or repeated Dena sitemap timestamp")
            checked_sitemap, dena_updated = candidate_sitemap, candidate
        report["dena_summary"] = "updated" if dena_updated is not None else "unchanged"
    except Exception as exc:
        report["dena_summary"] = {"status": "held-for-review", "reason": str(exc)[:180]}
    # Use the same verified batch for existing model/year search summaries.
    # A summary problem must not block publication of the primary price feed.
    year_pages = {}
    try:
        candidate_pages = model_year_summaries.prepare(
            base, data, args.date, {"peugeot-207": updated_page})
        candidate_sitemap = model_year_summaries.update_sitemap(
            checked_sitemap, args.date, candidate_pages)
        checked_sitemap, year_pages = candidate_sitemap, candidate_pages
        report["model_year_summaries"] = {"status": "updated", "pages": len(year_pages)}
    except Exception as exc:
        report["model_year_summaries"] = {"status": "held-for-review", "reason": str(exc)[:180]}
    # Brand comparisons are generated from the same vetted batch. Isolate
    # their refresh so the daily primary feed never depends on SEO pages.
    brand_pages = {}
    try:
        candidate_brands = brand_hubs.prepare(base, data, args.date)
        candidate_sitemap = brand_hubs.update_sitemap(checked_sitemap, args.date, candidate_brands)
        checked_sitemap, brand_pages = candidate_sitemap, candidate_brands
        report["brand_price_summaries"] = {"status": "updated", "pages": len(brand_pages)}
    except Exception as exc:
        report["brand_price_summaries"] = {"status": "held-for-review", "reason": str(exc)[:180]}
    decision_pages = {}
    try:
        candidate_decisions = decision_prices.prepare(base, data, args.date)
        candidate_sitemap = decision_prices.update_sitemap(checked_sitemap, args.date, candidate_decisions)
        checked_sitemap, decision_pages = candidate_sitemap, candidate_decisions
        report["decision_price_summaries"] = {"status": "updated", "pages": len(decision_pages)}
    except Exception as exc:
        report["decision_price_summaries"] = {"status": "held-for-review", "reason": str(exc)[:180]}
    if args.write:
        for path, page in decision_pages.items():
            (base/path.strip("/")/"index.html").write_text(page,encoding="utf-8")
        for slug, page in brand_pages.items():
            (base/"prices"/"brands"/slug/"index.html").write_text(page,encoding="utf-8")
        summary_page.write_text(year_pages.pop("peugeot-207", updated_page),encoding="utf-8")
        for slug, page in year_pages.items():
            (base/"prices"/slug/"index.html").write_text(page,encoding="utf-8")
        if dena_updated is not None:
            dena_page.write_text(dena_updated,encoding="utf-8")
        history_path.write_text(summary207.serialize(history),encoding="utf-8")
        snapshot.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
        tables.write_text(html,encoding="utf-8")
        sitemap.write_text(checked_sitemap,encoding="utf-8")
        # Extend the same verified daily workflow; history must never block the existing price update.
        try:
            import build_price_history as price_history
            appended = price_history.append_day(base,data,html,str(args.date))
            hs = price_history.build(base)
            report["price_history"] = {"status":"updated" if appended else "already-archived", "lastDay":hs["lastDay"],"dateCount":hs["dateCount"],"seriesCount":hs["seriesCount"],"pendingIssues":hs["pendingIssues"]}
        except Exception as exc:
            report["price_history"] = {"status":"held-for-review", "reason": str(exc)[:180]}

    print(json.dumps(report,ensure_ascii=False))

if __name__ == "__main__":
    main()
