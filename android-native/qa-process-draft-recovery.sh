#!/usr/bin/env bash
# Synthetic-only, isolated QA APK. No production app/credentials/accounts.
set -euo pipefail
pkg=com.pelakauto.nativepreview.redesignqa
runner="$pkg.test/androidx.test.runner.AndroidJUnitRunner"
suite=com.pelakauto.nativeapp.NativeProcessDraftRecoveryTest
root="${GITHUB_WORKSPACE:?}"
evidence="$root/redesign-recovery-evidence"
mkdir -p "$evidence"
adb shell am force-stop "$pkg"
adb shell "run-as $pkg rm -f files/qa-force-stop-draft.json files/qa-generated-fixture.heic"
adb shell am instrument -w -r -e class "$suite#seedUntilForceStopped" "$runner" > "$evidence/seed.log" 2>&1 &
seed_job=$!
trap 'adb shell am force-stop "$pkg" >/dev/null 2>&1 || true; kill "$seed_job" >/dev/null 2>&1 || true' EXIT
ready=false
for attempt in $(seq 1 90); do
  if adb shell "run-as $pkg test -s files/qa-force-stop-draft.json"; then ready=true; break; fi
  if ! kill -0 "$seed_job" 2>/dev/null; then cat "$evidence/seed.log"; exit 1; fi
  sleep 1
done
test "$ready" = true
adb exec-out run-as "$pkg" cat files/qa-force-stop-draft.json > "$evidence/seed.json"
old_pid=$(python -c 'import json,sys; print(json.load(open(sys.argv[1]))["pid"])' "$evidence/seed.json")
active_pids=$(adb shell pidof "$pkg" | tr -d '\r')
echo "Live seed process PID: $old_pid, adb pidof: $active_pids" | tee "$evidence/process.log"
[[ " $active_pids " == *" $old_pid "* ]]
adb shell am force-stop "$pkg"
wait "$seed_job" || true
# No process with the seeded PID can remain alive. Instrumentation must relaunch.
if adb shell pidof "$pkg" | tr -d '\r' | grep -qw "$old_pid"; then echo 'seed survived force-stop'; exit 1; fi
echo 'adb am force-stop terminated live seed process' | tee -a "$evidence/process.log"
adb logcat -c
adb shell am instrument -w -r -e class "$suite#restoreAfterForceStop" "$runner" | tee "$evidence/restore.log"
grep -F 'OK (1 test)' "$evidence/restore.log"
adb logcat -d -s PELAK_QA_DRAFT:I '*:S' | tee -a "$evidence/process.log"
grep -F 'FORCE_STOP_RECOVERY_OK' "$evidence/process.log"
adb shell am instrument -w -r -e class "$suite#realExifJpegRoundTripAndInvalidPhoto" "$runner" | tee "$evidence/exif.log"
grep -F 'OK (1 test)' "$evidence/exif.log"

# Generate a small, genuinely HEIC-encoded synthetic picture on the existing runner.
# If encoder isn't present, explicitly record no HEIC evidence instead of faking a fixture.
temp=$(mktemp -d)
if command -v convert >/dev/null && convert -size 160x120 xc:'#136c52' "$temp/synthetic.heic" > "$evidence/heic-encode.log" 2>&1 && test -s "$temp/synthetic.heic"; then
  python -c 'import sys; d=open(sys.argv[1],"rb").read(); assert d[4:8]==b"ftyp" and len(d)>100' "$temp/synthetic.heic"
  adb shell -T "run-as $pkg sh -c 'cat > files/qa-generated-fixture.heic'" < "$temp/synthetic.heic"
  adb logcat -c
  adb shell am instrument -w -r -e class "$suite#realHeicFixtureDecodesToJpeg" "$runner" | tee "$evidence/heic.log"
  grep -F 'OK (1 test)' "$evidence/heic.log"
  adb logcat -d -s PELAK_QA_DRAFT:I '*:S' | tee -a "$evidence/heic.log"
  grep -F 'HEIC_REAL_FIXTURE_DECODE_OK' "$evidence/heic.log"
else
  echo 'HEIC_NOT_TESTED: runner lacks existing HEIC encoder' | tee "$evidence/heic.log"
fi
rm -rf "$temp"
