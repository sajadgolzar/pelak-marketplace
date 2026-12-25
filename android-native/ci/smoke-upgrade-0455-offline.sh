#!/usr/bin/env bash
set -euo pipefail
old="${1:?previous APK required}"
new="${2:?candidate APK required}"
pkg=com.pelakauto.nativepreview
activity="$pkg/com.pelakauto.nativeapp.MainActivity"
out=android-native/ci/upgrade-0455-evidence
mkdir -p "$out"
sha256sum "$new" | awk '{print $1}' > "$out/candidate.sha256"
trap 'adb logcat -d -b crash > "$out/crash.log" || true' EXIT
version() { adb shell dumpsys package "$pkg" | tr -d '\r' | grep -E "versionCode=$1( |$)"; }
install_time() { adb shell dumpsys package "$pkg" | tr -d '\r' | sed -n 's/^ *firstInstallTime=//p' | head -n1; }
data_dir() { adb shell dumpsys package "$pkg" | tr -d '\r' | sed -n 's/^ *dataDir=//p' | head -n1; }
# No app network access, no account, OTP or production writes during signed smoke.
adb shell svc wifi disable
adb shell svc data disable
adb shell settings put global airplane_mode_on 1
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true
adb install "$old"
version 61 | tee "$out/old-version.txt"
before="$(install_time)"
before_dir="$(data_dir)"
test -n "$before"; test -n "$before_dir"
adb shell am start -W -n "$activity" | tee "$out/old-launch.txt"
adb shell pidof "$pkg" | grep -Eq '[0-9]'
adb install -r "$new"
version 62 | tee "$out/new-version.txt"
test "$(install_time)" = "$before"
test "$(data_dir)" = "$before_dir"
printf 'Same firstInstallTime=%s and package dataDir=%s\n' "$before" "$before_dir" | tee "$out/in-place-install.txt"
adb logcat -c
adb shell am start -W -n "$activity" | tee "$out/new-launch.txt"
sleep 12
adb shell pidof "$pkg" | grep -Eq '[0-9]'
adb shell uiautomator dump /sdcard/pelak-0455.xml >/dev/null
adb pull /sdcard/pelak-0455.xml "$out/window.xml"
adb exec-out screencap -p > "$out/signed-offline-home.png"
python3 - "$out/window.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
texts=[n.attrib.get("text","") for n in ET.parse(sys.argv[1]).iter("node")]
assert any("پلاک" in t or "آگهی" in t for t in texts), "Home UI not confirmed"
assert not any("redesign-qa" in t or "native-preview" in t for t in texts), "Technical label visible"
PY
if adb logcat -d -b crash | grep -F "Process: $pkg,"; then exit 1; fi
echo 'Actual signed in-place offline upgrade 61→62 passed; persisted user account/OTP and online carrier flows not tested.' | tee "$out/result.txt"
