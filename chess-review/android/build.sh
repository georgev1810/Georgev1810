#!/usr/bin/env bash
# Builds chess-review.apk from ../index.html (run ../build.py first).
# Needs: apt-get install aapt apksigner zipalign dalvik-exchange, and a JDK.
# KEYSTORE is the signing key file, created if missing. Never commit it. Android only
# installs an update over the old version when both are signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"
: "${KEYSTORE:?Set KEYSTORE to the path of your signing key}"
export KEYSTORE_PASS="${KEYSTORE_PASS:-chess-review}"

mkdir -p build
FRAMEWORK=build/android-14.jar
[ -f "$FRAMEWORK" ] || { curl -fsSL --retry 3 -o "$FRAMEWORK.part" \
  https://maven-central.storage-download.googleapis.com/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
  mv "$FRAMEWORK.part" "$FRAMEWORK"; }
[ -f "$KEYSTORE" ] || keytool -genkeypair -keystore "$KEYSTORE" -storepass:env KEYSTORE_PASS \
  -alias app -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Chess Game Review"

rm -rf build/classes build/assets build/*.apk build/classes.dex
mkdir -p build/classes build/assets
cp ../index.html build/assets/
javac --release 8 -Xlint:-options -classpath "$FRAMEWORK" -d build/classes $(find src -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A build/assets -I "$FRAMEWORK" -F build/unsigned.apk
(cd build && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f 4 build/unsigned.apk build/aligned.apk
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --ks-key-alias app \
  --v4-signing-enabled false --out chess-review.apk build/aligned.apk
apksigner verify --min-sdk-version 29 chess-review.apk
ls -l chess-review.apk
