#!/usr/bin/env bash
# Builds build/CarScanner.apk using only Ubuntu packages:
#   apt-get install aapt apksigner zipalign dalvik-exchange libandroid-23-java android-framework-res
# Set KEYSTORE to reuse a signing key. Updates only install over an app signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
RES=/usr/share/android-framework-res/framework-res.apk
KEYSTORE=${KEYSTORE:-$PWD/signing.keystore}
rm -rf build && mkdir -p build/classes build/gen
aapt package -f -m -0 arsc -M app/AndroidManifest.xml -S app/res -A app/assets -I "$RES" -J build/gen -F build/raw.apk
javac -nowarn --release 8 -Xlint:-options -cp "$JAR" -d build/classes $(find app/java build/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/classes
(cd build && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 build/raw.apk build/aligned.apk
[ -f "$KEYSTORE" ] || keytool -genkeypair -keystore "$KEYSTORE" -storepass carscanner -alias app -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Car Scanner"
apksigner sign --ks "$KEYSTORE" --ks-pass pass:carscanner --out build/CarScanner.apk build/aligned.apk
apksigner verify --verbose build/CarScanner.apk | head -4
ls -l build/CarScanner.apk
