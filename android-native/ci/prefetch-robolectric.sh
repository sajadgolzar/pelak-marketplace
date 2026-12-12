#!/usr/bin/env bash
set -euo pipefail
dest="${1:?SDK cache directory required}"
mkdir -p "$dest"
# Pinned Robolectric 4.14.1 runtime artifacts requested by @Config(sdk=28/34), plus SDK35 compile-time resources.
mirrors=(https://maven-central.storage-download.googleapis.com/maven2 https://repo.maven.apache.org/maven2 https://repo1.maven.org/maven2)
for version in 9-robolectric-4913185-2-i7 14-robolectric-10818077-i7 15-robolectric-12650502-i7; do
  name="android-all-instrumented-$version.jar"
  relative="org/robolectric/android-all-instrumented/$version/$name"
  valid() {
    [[ -s "$dest/$name" && -s "$dest/$name.sha512" ]] || return 1
    local hash
    hash=$(awk '{print $1; exit}' "$dest/$name.sha512")
    [[ "$hash" =~ ^[[:xdigit:]]{128}$ ]] || return 1
    printf '%s  %s\n' "$hash" "$dest/$name" | sha512sum -c - && unzip -tq "$dest/$name" >/dev/null
  }
  if valid; then echo "Verified cached runtime: $name"; continue; fi
  rm -f "$dest/$name" "$dest/$name.sha512"
  fetched=false
  for mirror in "${mirrors[@]}"; do
    echo "Fetching $name from $mirror"
    if curl --fail --location --silent --show-error --connect-timeout 15 --max-time 120 --retry 2 --retry-delay 4 "$mirror/$relative.sha512" -o "$dest/$name.sha512" &&
       curl --fail --location --silent --show-error --connect-timeout 15 --max-time 240 --retry 2 --retry-delay 4 "$mirror/$relative" -o "$dest/$name" && valid; then
      fetched=true; break
    fi
    rm -f "$dest/$name" "$dest/$name.sha512"
  done
  if [[ "$fetched" != true ]]; then echo "::error::Could not obtain checksum-verified runtime $name"; exit 1; fi
done
