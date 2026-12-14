"""Private backend for a pinned, dedicated HTTPS reverse-proxy route."""
import base64
import hmac
import http.client
import json
import os
import re
import sqlite3
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore

LIMIT = 16_384
ROUTE = "/hooks/pelak-otp"


def signing_key(config):
    raw = config.get("PELAK_OTP_SIGNING_SECRET", "")
    if not raw.startswith("v1,whsec_"):
        raise ValueError("Invalid signing configuration")
    key = base64.b64decode(raw.removeprefix("v1,whsec_"), validate=True)
    if len(key) < 32:
        raise ValueError("Invalid signing configuration")
    return key


def verify(key, raw, headers, now):
    event = headers.get("webhook-id", "")
    timestamp = headers.get("webhook-timestamp", "")
    signature = headers.get("webhook-signature", "")
    if (not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", event)
            or not re.fullmatch(r"[0-9]{10}", timestamp)
            or abs(now-int(timestamp)) > 120 or len(signature) > 1024):
        return None
    expected = "v1," + base64.b64encode(hmac.digest(
        key, f"{event}.{timestamp}.".encode() + raw, "sha256"
    )).decode("ascii")
    return event if any(hmac.compare_digest(s, expected)
                        for s in signature.split() if s.isascii()) else None


def normalize(value):
    m = re.fullmatch(r"(?:\+98|98|0098|0)?(9[0-9]{9})", str(value).strip())
    return f"+98{m[1]}" if m else None


def reserve(db, key, event, phone, now):
    def hashed(prefix, v):
        return hmac.digest(key, (prefix+v).encode(), "sha256").hex()
    event_key, phone_key = hashed("event:", event), hashed("phone:", phone)
    db.execute("BEGIN IMMEDIATE")
    try:
        db.execute("DELETE FROM budget WHERE at<?", (now-172800,))
        checks = (
            ("SELECT count(*) FROM budget WHERE event=?", (event_key,), 1),
            ("SELECT count(*) FROM budget WHERE phone=? AND at>?", (phone_key, now-60), 1),
            ("SELECT count(*) FROM budget WHERE phone=? AND at>?", (phone_key, now-3600), 5),
            ("SELECT count(*) FROM budget WHERE phone=? AND at>?", (phone_key, now-86400), 10),
            ("SELECT count(*) FROM budget WHERE at>?", (now-3600,), 100),
            ("SELECT count(*) FROM budget WHERE at>?", (now-86400,), 500),
        )
        if any(db.execute(sql, params).fetchone()[0] >= cap for sql, params, cap in checks):
            db.commit()
            return False
        db.execute("INSERT INTO budget VALUES(?,?,?)", (event_key, phone_key, now))
        db.commit()
        return True
    except Exception:
        db.rollback()
        raise


def send(config, phone, otp):
    k = config["IPPANEL_API_KEY"]
    body = json.dumps(dict(sending_type="pattern", from_number=config["IPPANEL_FROM_NUMBER"],
                           code=config["IPPANEL_PATTERN_CODE"], recipients=[phone],
                           params={"CODE": otp}))
    conn = http.client.HTTPSConnection("edge.ippanel.com", timeout=2.5)
    try:
        conn.request("POST", "/v1/api/send", body,
                     {"Authorization": k, "Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            return False
        result = json.loads(response.read(32768))
        ids = (result.get("data") or {}).get("message_outbox_ids")
        return (result.get("meta", {}).get("status") is True
                and isinstance(ids, list) and len(ids) == 1
                and bool(re.fullmatch(r"[1-9][0-9]*", str(ids[0]))))
    finally:
        conn.close()


def dispatch(raw, headers, config, db, transport=send, now=None):
    if len(raw) > LIMIT:
        return 413
    now = int(time.time()) if now is None else now
    key = signing_key(config)
    event = verify(key, raw, headers, now)
    if event is None:
        return 401
    if config.get("PELAK_OTP_GATEWAY_ENABLED") != "true":
        return 503
    try:
        data = json.loads(raw)
        user, sms = data["user"], data["sms"]
        phone = normalize(user.get("phone"))
        otp = sms.get("otp")
        if (user.get("new_phone") or not phone
                or ("phone" in sms and normalize(sms["phone"]) != phone)
                or not isinstance(otp, str) or not re.fullmatch(r"[0-9]{6}", otp)):
            return 400
    except (ValueError, KeyError, TypeError, AttributeError):
        return 400
    try:
        if not reserve(db, key, event, phone, now):
            return 429
    except sqlite3.Error:
        return 503
    try:
        return 200 if transport(config, phone, otp) else 502
    except Exception:
        # Never retry, log the body or assert delivery after an upstream failure.
        return 502


def init_db(path):
    with sqlite3.connect(path) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS budget(event TEXT PRIMARY KEY,phone TEXT NOT NULL,at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS budget_at ON budget(at);
        CREATE INDEX IF NOT EXISTS budget_phone_at ON budget(phone,at);
        """)


class LimitedServer(ThreadingHTTPServer):
    daemon_threads = True
    slots = BoundedSemaphore(12)

    def get_request(self):
        sock, addr = super().get_request()
        sock.settimeout(4)
        return sock, addr

    def process_request(self, request, addr):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, addr)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, addr):
        try:
            super().process_request_thread(request, addr)
        finally:
            self.slots.release()

    def handle_error(self, request, addr):
        pass


def start(config):
    signing_key(config)
    if config.get("PELAK_OTP_GATEWAY_ENABLED") == "true":
        if (not re.fullmatch(r"\+98[0-9]{4,15}", config.get("IPPANEL_FROM_NUMBER", ""))
                or not re.fullmatch(r"[A-Za-z0-9_-]{4,80}", config.get("IPPANEL_PATTERN_CODE", ""))
                or not re.fullmatch(r"[A-Za-z0-9._~+/=-]{12,2048}", config.get("IPPANEL_API_KEY", ""))):
            raise ValueError("Invalid provider configuration")
    os.umask(0o077)
    path = config["PELAK_OTP_DB"]
    init_db(path)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_POST(self):
            try:
                n = int(self.headers.get("Content-Length", "-1"))
            except ValueError:
                n = -1
            if self.path != ROUTE:
                rc = 404
            elif self.headers.get("Transfer-Encoding") or n < 1:
                rc = 400
            elif n > LIMIT:
                rc = 413
            else:
                with sqlite3.connect(path, timeout=1) as db:
                    rc = dispatch(self.rfile.read(n), self.headers, config, db)
            reply = b"{}" if rc == 200 else json.dumps(
                {"error":{"http_code":rc,"message":"SMS temporarily unavailable"}}).encode()
            self.close_connection = True
            self.send_response(rc)
            self.send_header("Content-Type","application/json")
            self.send_header("Cache-Control","no-store")
            self.send_header("Content-Length",str(len(reply)))
            self.end_headers()
            self.wfile.write(reply)

    LimitedServer(("127.0.0.1", 9085), Handler).serve_forever()


if __name__ == "__main__":
    start(os.environ)
