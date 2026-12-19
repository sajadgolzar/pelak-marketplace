#!/usr/bin/env bash
set -euo pipefail
old="${1:?previous APK required}"
new="${2:?candidate APK required}"
pkg=com.pelakauto.nativepreview
activity="$pkg/com.pelakauto.nativeapp.MainActivity"
out=android-native/ci/runtime-diagnostics
mkdir -p "$out"
trap 'adb logcat -d -b crash > "$out/crash.log" || true' EXIT
version() { adb shell dumpsys package "$pkg" | tr -d '\r' | grep -E "versionCode=$1( |$)"; }
install_time() { adb shell dumpsys package "$pkg" | tr -d '\r' | sed -n 's/^ *firstInstallTime=//p' | head -n1; }
adb install "$old"
version 60
before="$(install_time)"
test -n "$before"
adb shell am start -W -n "$activity" | tee "$out/previous-launch.txt"
adb shell pidof "$pkg" | grep -Eq '[0-9]'
adb install -r "$new"
version 61
test "$(install_time)" = "$before"
echo "Verified in-place signed 60 → 61 upgrade with unchanged firstInstallTime."
adb logcat -c
adb shell am start -W -n "$activity" | tee "$out/offline-upgrade-launch.txt"
sleep 5
adb shell pidof "$pkg" | grep -Eq '[0-9]'
adb shell svc wifi enable
adb shell svc data enable
adb shell am force-stop "$pkg"
adb shell am start -W -n "$activity" | tee "$out/online-upgrade-launch.txt"
sleep 20
adb shell pidof "$pkg" | grep -Eq '[0-9]'
adb shell uiautomator dump /sdcard/pelak-smoke.xml >/dev/null
adb pull /sdcard/pelak-smoke.xml "$out/window.xml"
python3 - "$out/window.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET
texts = [n.attrib.get("text", "") for n in ET.parse(sys.argv[1]).iter("node")]
assert any("به‌روزرسانی" in t and "بررسی" in t for t in texts), "Update button not confirmed"
assert not any("نسخه جدید" in t or "دریافت و نصب" in t for t in texts), "Unexpected repeat offer"
PY
if adb logcat -d -b crash | grep -F "Process: $pkg,"; then exit 1; fi
echo 'Verified upgraded package reopens and does not offer a repeat update against the current public manifest.'
