#!/usr/bin/env bash
# Install this dedicated endpoint only. Never enable delivery in this step.
set -euo pipefail
umask 077
stage=/opt/pelak-stage
app=/opt/pelak-otp-relay-stage
envfile=$stage/otp-relay-persistent.env
x=pelak-otp-relay.service
y=pelak-otp-https.service
old_x=pelak-otp-relay-stage.service
old_y=pelak-otp-tls.service
units=/etc/systemd/system
phase=config_validation
trap 'printf "OTP_PREPARE_FAILED %s\n" "$phase" >&2' ERR
test "$EUID" = 0
for f in "$units/$x" "$units/$y" "$envfile"; do test ! -e "$f"; done
for f in "$app/relay.py" "$app/Caddyfile" "$app/tls/usr/bin/caddy"; do test -f "$f"; done
echo '354560c0f8f69e38f56486f6fbf8a98c9c3b23ed917b3d8ec4a826ed09f2789e  /opt/pelak-otp-relay-stage/relay.py' | sha256sum -c --status
cd "$stage"
python3 - <<'PY'
import base64, json, os, re, stat
from pathlib import Path
def file_value(path, key, pattern):
    p=Path(path)
    st=p.stat()
    if not stat.S_ISREG(st.st_mode) or st.st_uid!=0 or st.st_mode & 0o077:
        raise ValueError("unsafe_permissions")
    lines=[line.partition("=")[2] for line in p.read_text().splitlines() if line.startswith(key+"=")]
    if len(lines)!=1 or not re.fullmatch(pattern,lines[0]):
        raise ValueError("config_format")
    return lines[0]
def walk(x):
    if isinstance(x,dict):
        yield x
        for y in x.values():
            yield from walk(y)
    elif isinstance(x,list):
        for y in x:
            yield from walk(y)
try:
    signing=file_value("otp-hook.candidate.env","PELAK_OTP_SIGNING_SECRET",r"v1,whsec_[A-Za-z0-9+/=]{44,160}")
    if len(base64.b64decode(signing.split("whsec_",1)[1],validate=True))<32:
        raise ValueError("signing_format")
    api=file_value("ippanel.candidate.env","IPPANEL_API_KEY",r"[A-Za-z0-9._~+/=-]{12,2048}")
    rows=list(walk(json.loads(Path("patterns.candidate.json").read_text())))
    hits=[r for r in rows if r.get("type")=="otp" and r.get("pattern_status")=="active"
          and "پلاک" in str(r.get("pattern_message",""))
          and re.search(r"\bCODE\b", str(r.get("pattern_message",""))+" "+str(r.get("variable",""))+" "+str(r.get("variables","")))]
    if len(hits)!=1:
        raise ValueError("pattern_not_unique")
    code=hits[0].get("pattern_code") or hits[0].get("code") or ""
    if not re.fullmatch(r"[A-Za-z0-9_-]{4,80}",code):
        raise ValueError("pattern_format")
    sender="+983000505"
    with Path("otp-relay-persistent.env").open("x") as f:
        for k,v in {"PELAK_OTP_SIGNING_SECRET":signing,"IPPANEL_API_KEY":api,"IPPANEL_PATTERN_CODE":code,
                    "IPPANEL_FROM_NUMBER":sender,"PELAK_OTP_GATEWAY_ENABLED":"false",
                    "PELAK_OTP_DB":"/var/lib/pelak-otp-relay/budget.sqlite"}.items():
            f.write(k+"="+v+"\n")
except (OSError,ValueError,TypeError) as e:
    reason=str(e)
    safe={"unsafe_permissions","config_format","signing_format","pattern_not_unique","pattern_format"}
    print("CREDENTIAL_VALIDATION_FAILED", reason if reason in safe else "input_error")
    raise SystemExit(1) from None
print("CREDENTIALS_CONFIGURED_WITH_SENDING_OFF")
PY
phase=service_validation
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cat > "$tmp/$x" <<'UNIT'
[Unit]
Description=Pelak OTP relay
Wants=network-online.target
After=network-online.target
[Service]
Type=simple
DynamicUser=yes
StateDirectory=pelak-otp-relay
StateDirectoryMode=0700
EnvironmentFile=/opt/pelak-stage/otp-relay-persistent.env
ExecStart=/usr/bin/python3 /opt/pelak-otp-relay-stage/relay.py
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=on-failure
RestartSec=2
[Install]
WantedBy=multi-user.target
UNIT
cat > "$tmp/$y" <<'UNIT'
[Unit]
Description=Pelak OTP HTTPS endpoint
Wants=network-online.target pelak-otp-relay.service
After=network-online.target pelak-otp-relay.service
[Service]
Type=simple
DynamicUser=yes
StateDirectory=pelak-otp-tls
StateDirectoryMode=0700
Environment=XDG_DATA_HOME=/var/lib/pelak-otp-tls
Environment=XDG_CONFIG_HOME=/var/lib/pelak-otp-tls
ExecStart=/opt/pelak-otp-relay-stage/tls/usr/bin/caddy run --config /opt/pelak-otp-relay-stage/Caddyfile
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
AmbientCapabilities=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=on-failure
RestartSec=2
[Install]
WantedBy=multi-user.target
UNIT
displaced=0
cleanup_on_failure() {
    local rc=$?
    if (( rc != 0 )); then
        systemctl disable --now "$y" "$x" >/dev/null 2>&1 || true
        rm -f -- "$units/$x" "$units/$y" "$envfile"
        systemctl daemon-reload || true
        if (( displaced )); then
            systemctl start "$old_x" 2>/dev/null || systemd-run --unit=pelak-otp-relay-stage \
                -p DynamicUser=yes -p StateDirectory=pelak-otp-relay-stage -p ProtectSystem=strict \
                -p NoNewPrivileges=yes -p PrivateTmp=yes \
                -p EnvironmentFile=/opt/pelak-stage/otp-relay-stage.env /usr/bin/python3 "$app/relay.py" || true
            systemctl start "$old_y" 2>/dev/null || systemd-run --unit=pelak-otp-tls \
                -p DynamicUser=yes -p StateDirectory=pelak-otp-tls -p ProtectSystem=strict \
                -p NoNewPrivileges=yes -p AmbientCapabilities=CAP_NET_BIND_SERVICE \
                -E XDG_DATA_HOME=/var/lib/pelak-otp-tls -E XDG_CONFIG_HOME=/var/lib/pelak-otp-tls \
                "$app/tls/usr/bin/caddy" run --config "$app/Caddyfile" || true
        fi
    fi
    rm -rf -- "$tmp"
    exit "$rc"
}
trap cleanup_on_failure EXIT
systemd-analyze verify "$tmp/$x" "$tmp/$y"
install -m 0644 "$tmp/$x" "$tmp/$y" "$units/"
phase=starting_persistent_services
systemctl daemon-reload
displaced=1
systemctl stop "$old_y" "$old_x"
systemctl start "$x" "$y"
phase=checking_no_send_route
python3 - <<'PY'
import base64,hmac,http.client,pathlib,time
k=next(line.split("whsec_",1)[1] for line in pathlib.Path("otp-relay-persistent.env").read_text().splitlines() if line.startswith("PELAK_OTP_SIGNING_SECRET="))
for _ in range(10):
    try:
        def request(headers):
            c=http.client.HTTPSConnection("otp-origin.pelakauto.ir",timeout=3)
            try:
                c.request("POST","/hooks/pelak-otp","{}",headers)
                return c.getresponse().status
            finally:
                c.close()
        now=str(int(time.time()))
        event="pelak-install-check-"+now
        sig=base64.b64encode(hmac.digest(base64.b64decode(k),(event+"."+now+".{}").encode(),"sha256")).decode()
        if request({})==401 and request({"webhook-id":event,"webhook-timestamp":now,"webhook-signature":"v1,"+sig})==503:
            print("HTTPS_OK_UNSIGNED_REJECTED_SIGNED_SENDING_OFF")
            break
    except OSError:
        pass
    time.sleep(1)
else:
    raise SystemExit("VERIFY_FAILED")
PY
phase=enabling_start_on_boot
systemctl enable "$x" "$y"
systemctl is-active --quiet "$x"
systemctl is-active --quiet "$y"
echo PELAK_OTP_SERVICES_READY_NO_SMS
