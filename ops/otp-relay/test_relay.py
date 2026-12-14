import base64
import concurrent.futures
import hmac
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import relay

NOW=1_800_000_000
KEY=bytes(range(32))
CONFIG={"PELAK_OTP_SIGNING_SECRET":"v1,whsec_"+base64.b64encode(KEY).decode(),
        "PELAK_OTP_GATEWAY_ENABLED":"true"}
BODY=json.dumps({"user":{"phone":"989120000000"},"sms":{"otp":"048531"}}).encode()


def header(event="msg_fixture", ts=NOW, raw=BODY):
    sig=base64.b64encode(hmac.digest(KEY, f"{event}.{ts}.".encode()+raw,"sha256")).decode()
    return {"webhook-id":event,"webhook-timestamp":str(ts),"webhook-signature":"v1,"+sig}


class Relay(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.path=Path(self.temp.name)/"budget.db"
        relay.init_db(self.path)
        self.transport=Mock(return_value=True)

    def tearDown(self):
        self.temp.cleanup()

    def call(self, raw=BODY, h=None, config=CONFIG, now=NOW):
        with sqlite3.connect(self.path,timeout=2) as db:
            return relay.dispatch(raw,h if h is not None else header(raw=raw),
                                  config,db,self.transport,now)

    def test_signed_dispatch_once(self):
        self.assertEqual(self.call(),200)
        self.assertEqual(self.call(),429)
        self.assertEqual(self.call(h=header("msg_another")),429)
        self.transport.assert_called_once_with(CONFIG,"+989120000000","048531")
        with sqlite3.connect(self.path) as db:
            for column in db.execute("SELECT event,phone FROM budget").fetchone():
                self.assertRegex(column,r"^[a-f0-9]{64}$")
                self.assertNotIn("9120000000",column)

    def test_invalid_is_fail_closed(self):
        self.assertEqual(self.call(h={}),401)
        self.assertEqual(self.call(raw=BODY+b" ",h=header()),401)
        self.assertEqual(self.call(h=header(ts=NOW-121)),401)
        self.assertEqual(self.call(config={**CONFIG,"PELAK_OTP_GATEWAY_ENABLED":"false"}),503)
        self.assertEqual(self.call(raw=b"x"*(relay.LIMIT+1)),413)
        self.transport.assert_not_called()

    def test_phone_change_does_not_send(self):
        for user,sms in (
            ({"phone":"989120000000","new_phone":"989350000000"},{"otp":"123456"}),
            ({"phone":"989120000000"},{"otp":"123456","phone":"989350000000"}),
            ({"phone":"12025550134"},{"otp":"123456"}),
        ):
            self.assertEqual(self.call(json.dumps({"user":user,"sms":sms}).encode()),400)
        self.transport.assert_not_called()

    def test_timeout_does_not_retry(self):
        self.transport.side_effect=TimeoutError
        self.assertEqual(self.call(),502)
        self.assertEqual(self.call(),429)
        self.transport.assert_called_once()

    def test_concurrent_retries_only_send_once(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            result=list(pool.map(lambda _:self.call(), range(16)))
        self.assertEqual(result.count(200),1)
        self.assertEqual(result.count(429),15)
        self.transport.assert_called_once()

    @patch("relay.http.client.HTTPSConnection", autospec=True)
    def test_provider_acceptance_with_one_outbox_id(self, connection):
        cfg={"IPPANEL_API_KEY":"test-key","IPPANEL_FROM_NUMBER":"+983000505",
             "IPPANEL_PATTERN_CODE":"test-pattern"}
        conn=connection.return_value
        conn.getresponse.return_value.status=200
        conn.getresponse.return_value.read.return_value=b'{"meta":{"status":true},"data":{"message_outbox_ids":[1]}}'
        self.assertTrue(relay.send(cfg,"+989120000000","048531"))
        connection.assert_called_once_with("edge.ippanel.com",timeout=2.5)
        method,path,data,hdr=conn.request.call_args.args
        self.assertEqual((method,path),("POST","/v1/api/send"))
        self.assertEqual(hdr["Authorization"],"test-key")
        body=json.loads(data)
        self.assertEqual(body["recipients"],["+989120000000"])
        self.assertEqual(body["params"],{"CODE":"048531"})
        conn.getresponse.return_value.read.return_value=b'{"meta":{"status":true},"data":{"message_outbox_ids":[]}}'
        self.assertFalse(relay.send(cfg,"+989120000000","048531"))
        conn.request.side_effect=TimeoutError
        with self.assertRaises(TimeoutError):
            relay.send(cfg,"+989120000000","048531")
        self.assertEqual(conn.close.call_count,3)


if __name__=="__main__":
    unittest.main()
