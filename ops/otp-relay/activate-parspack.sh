#!/usr/bin/env bash
# Switch on the isolated relay; this script never sends SMS or edits Supabase.
set -euo pipefail
umask 077
app=/opt/pelak-otp-relay-stage
cfg=/opt/pelak-stage/otp-relay-persistent.env
svc=pelak-otp-relay.service
temp=$(mktemp -d)
phase=download
changed=0
cleanup() {
  local s=$?
  if (( s != 0 )); then
    echo "RELAY_NOT_ACTIVATED $phase"
    if (( changed )); then
      install -m 0600 "$temp/old.env" "$cfg"
      install -m 0644 "$temp/old.py" "$app/relay.py"
      systemctl restart "$svc" || true
    fi
  fi
  rm -rf -- "$temp"
}
trap cleanup EXIT
grep -qx 'PELAK_OTP_GATEWAY_ENABLED=false' "$cfg"
systemctl is-active --quiet "$svc"
curl -fsSL --max-time 20 https://raw.githubusercontent.com/sajadgolzar/pelak-marketplace/50c49ba531162d828810a0b296f9ed0259628dec/ops/otp-relay/relay.py -o "$temp/relay.py"
echo "c90c729fce14a9c79c8567e4ba7c658308f3f156b911e3807d2d833e184277b8  $temp/relay.py" | sha256sum -c --status
python3 -m py_compile "$temp/relay.py"
cp "$cfg" "$temp/old.env"
cp "$app/relay.py" "$temp/old.py"
probe() {
  python3 - "$1" <<'PY'
import base64,hmac,http.client,pathlib,time,sys,secrets
want=int(sys.argv[1])
raw=pathlib.Path("/opt/pelak-stage/otp-relay-persistent.env").read_text()
k=next(line.split("whsec_",1)[1] for line in raw.splitlines() if line.startswith("PELAK_OTP_SIGNING_SECRET="))
for _ in range(8):
    try:
        def request(headers):
            c=http.client.HTTPSConnection("otp-origin.pelakauto.ir",timeout=3)
            try:
                c.request("POST","/hooks/pelak-otp","{}",headers)
                return c.getresponse().status
            finally:
                c.close()
        now=str(int(time.time()))
        event="pelak-safe-check-"+secrets.token_hex(12)
        sig=base64.b64encode(hmac.digest(base64.b64decode(k),(event+"."+now+".{}").encode(),"sha256")).decode()
        if request({})==401 and request({"webhook-id":event,"webhook-timestamp":now,"webhook-signature":"v1,"+sig})==want:
            print("NO_SMS_ROUTE_CHECK_OK",want)
            break
    except OSError:
        pass
    time.sleep(1)
else:
    raise SystemExit("VERIFY_FAILED")
PY
}
phase=verify_before_activation
changed=1
install -m 0644 "$temp/relay.py" "$app/relay.py"
systemctl restart "$svc"
probe 503
phase=verify_after_activation
sed 's/^PELAK_OTP_GATEWAY_ENABLED=false$/PELAK_OTP_GATEWAY_ENABLED=true/' "$temp/old.env" > "$temp/new.env"
install -m 0600 "$temp/new.env" "$cfg"
systemctl restart "$svc"
probe 400
echo RELAY_ACTIVE_NO_TEST_SMS_SENT
