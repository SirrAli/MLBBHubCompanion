#!/usr/bin/env bash
# Usage: MLBB_KEYSTORE_FILE=... MLBB_KEYSTORE_PASSWORD=... check_signed_apk.sh app.apk
# Fails unless the APK is signed by the given keystore's mlbb_release key, and that
# key is not the old one that was published in this repository.
set -euo pipefail

apk=$1
# Certificate fingerprint (public information) of the exposed key.
exposed=a4d67772295a11636fee315720969a6163b6c84fa270b38e40e1eb7191783418

apksigner=$(find "$ANDROID_HOME/build-tools" -name apksigner -type f | sort -V | tail -n 1)
expected=$(keytool -exportcert -alias mlbb_release -keystore "$MLBB_KEYSTORE_FILE" \
  -storepass:env MLBB_KEYSTORE_PASSWORD | sha256sum | cut -d' ' -f1)
certs=$("$apksigner" verify --print-certs "$apk")
actual=$(sed -nE 's/^.*certificate SHA-256 digest: ([0-9a-f]{64})$/\1/p' <<<"$certs" | sort -u)

if [ "$actual" != "$expected" ]; then
  echo "::error::The APK is not signed with the supplied key."
  exit 1
fi
if [ "$actual" = "$exposed" ]; then
  echo "::error::This is the old signing key that was public in this repository. Create a new one (RELEASING.md)."
  exit 1
fi
echo "Signed with certificate $actual"
