#!/usr/bin/env bash
set -euo pipefail
APK="${1:?APK required}"
PKG=com.pelakauto.nativepreview
ACTIVITY="$PKG/com.pelakauto.nativeapp.MainActivity"
OUT=android-native/ci/runtime-diagnostics
mkdir -p "$OUT"
collect() {
  adb logcat -d -b crash > "$OUT/crash.log" || true
  adb shell dumpsys activity activities > "$OUT/activities.txt" || true
  adb exec-out screencap -p > "$OUT/screen.png" || true
}
trap collect EXIT
adb install -r "$APK"
adb shell pm clear "$PKG"
adb logcat -c
assert_running() {
  adb shell pidof "$PKG" | grep -Eq '[0-9]'
  if adb logcat -d -b crash | grep -F "Process: $PKG,"; then
    echo "::error::PELAK runtime crash detected"
    return 1
  fi
}
launch() {
  adb shell am start -W -n "$ACTIVITY" | tee -a "$OUT/launch.txt"
  sleep 3
  assert_running
  adb shell input swipe 180 600 180 280 500
  sleep 10
  assert_running
}
# Cold launch without existing local cache, including initial loading UI.
adb shell svc wifi disable
adb shell svc data disable
launch
# Reopen with network restored; never accept an app that crashes on restart.
adb shell svc wifi enable
adb shell svc data enable
adb shell am force-stop "$PKG"
launch
adb shell uiautomator dump /sdcard/pelak-smoke.xml >/dev/null
adb pull /sdcard/pelak-smoke.xml "$OUT/window.xml"
assert_running
echo 'PELAK passed offline/online cold launch and scroll smoke test.'
