#!/usr/bin/env bash
# Un lector de pantalla de mentira: un servicio de accesibilidad vacío que pide explorar tocando, como TalkBack. Uso: lector.sh <salida.apk>
set -e
B="$ANDROID_HOME/build-tools/36.0.0"; J="$ANDROID_HOME/platforms/android-36/android.jar"; D="$(mktemp -d)"; mkdir -p "$D/res/xml" "$D/src/com/lurveta/lector" "$D/c"
cat > "$D/AndroidManifest.xml" <<'X'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.lurveta.lector"><uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34"/>
<application android:label="Lector de prueba"><service android:name=".Lector" android:exported="true" android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"><intent-filter><action android:name="android.accessibilityservice.AccessibilityService"/></intent-filter><meta-data android:name="android.accessibilityservice" android:resource="@xml/lector"/></service></application></manifest>
X
cat > "$D/res/xml/lector.xml" <<'X'
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android" android:accessibilityEventTypes="typeWindowStateChanged" android:accessibilityFeedbackType="feedbackSpoken" android:accessibilityFlags="flagRequestTouchExplorationMode" android:canRequestTouchExplorationMode="true" android:canRetrieveWindowContent="true"/>
X
cat > "$D/src/com/lurveta/lector/Lector.java" <<'X'
package com.lurveta.lector;
public class Lector extends android.accessibilityservice.AccessibilityService { @Override public void onAccessibilityEvent(android.view.accessibility.AccessibilityEvent e) { } @Override public void onInterrupt() { } }
X
javac -nowarn --release 11 -cp "$J" -d "$D/c" "$D/src/com/lurveta/lector/Lector.java"
"$B/d8" --min-api 26 --lib "$J" --output "$D" "$D/c/com/lurveta/lector/Lector.class"; "$B/aapt2" compile --dir "$D/res" -o "$D/r.zip"; "$B/aapt2" link -I "$J" --manifest "$D/AndroidManifest.xml" -o "$D/a.apk" "$D/r.zip"
(cd "$D"; zip -q a.apk classes.dex); "$B/zipalign" -f 4 "$D/a.apk" "$D/b.apk"
keytool -genkeypair -keystore "$D/k" -storepass prueba1 -keypass prueba1 -alias a -keyalg RSA -dname CN=prueba -validity 30 > /dev/null 2>&1; "$B/apksigner" sign --ks "$D/k" --ks-pass pass:prueba1 --out "$1" "$D/b.apk"; ls -l "$1"
