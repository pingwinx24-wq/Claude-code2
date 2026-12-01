#!/usr/bin/env bash
# Builds the Android APK without Gradle/Android Studio.
# Needs: node/npm, JDK, and Ubuntu packages: aapt dalvik-exchange zipalign apksigner android-sdk-platform-23
#   sudo apt-get install -y aapt dalvik-exchange zipalign apksigner android-sdk-platform-23
set -euo pipefail
cd "$(dirname "$0")"

ANDROID_JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
OUT=build
APK_NAME=${APK_NAME:-Polit.apk}

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/assets/www" release

echo "== 1/6 web bundle"
[ -d node_modules ] || npm ci
npm run build --silent
cp -r web/public/. "$OUT/assets/www/"

echo "== 2/6 resources (R.java)"
aapt package -f -m -J "$OUT/gen" -M android/AndroidManifest.xml -S android/res -I "$ANDROID_JAR"

echo "== 3/6 compile java"
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 \
  -bootclasspath "$ANDROID_JAR" -classpath "$ANDROID_JAR" -d "$OUT/classes" \
  $(find "$OUT/gen" android/src -name '*.java')

echo "== 4/6 dex"
dalvik-exchange --dex --min-sdk-version=21 --output="$OUT/dex/classes.dex" "$OUT/classes"

echo "== 5/6 package"
aapt package -f -M android/AndroidManifest.xml -S android/res -A "$OUT/assets" -I "$ANDROID_JAR" -F "$OUT/unsigned.apk"
(cd "$OUT/dex" && aapt add ../unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "== 6/6 sign"
KS=android/debug.keystore
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Polit Game Debug,O=Polit,C=UA" >/dev/null 2>&1
fi
apksigner sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --ks-key-alias androiddebugkey \
  --min-sdk-version 21 --v4-signing-enabled false --out "release/$APK_NAME" "$OUT/aligned.apk"
apksigner verify --min-sdk-version 21 "release/$APK_NAME"
ls -lh "release/$APK_NAME"
