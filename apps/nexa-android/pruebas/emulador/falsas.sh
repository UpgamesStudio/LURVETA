#!/usr/bin/env bash
# Apps corrientes de mentira con el paquete y el nombre que diga la tabla: cada una con un texto, un botón y un campo.
# Uso: falsas.sh <carpeta de salida> < tabla (paquete|nombre)
set -e
B="$ANDROID_HOME/build-tools/36.0.0"; J="$ANDROID_HOME/platforms/android-36/android.jar"; O="$1/falsas"; mkdir -p "$O"; K="$(mktemp -d)/k"; W="$(mktemp -d)"; mkdir -p "$W/s/com/prueba" "$W/c"
keytool -genkeypair -keystore "$K" -storepass prueba1 -keypass prueba1 -alias a -keyalg RSA -dname CN=prueba -validity 30 > /dev/null 2>&1
cat > "$W/s/com/prueba/Una.java" <<'X'
package com.prueba;
import android.app.Activity; import android.os.*; import android.util.Log; import android.widget.*;
public class Una extends Activity {
    private void di(String t) { Log.i("AppPrueba", getPackageName() + " " + t); }
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(40, 160, 40, 40);
        String d = getIntent().getStringExtra("dir"); EditText e = new EditText(this); e.setHint("Buscar"); if (d != null) e.setText(d); l.addView(e);
        TextView t = new TextView(this); t.setText("Pantalla de prueba"); l.addView(t);
        Button k = new Button(this); k.setText("Seguir"); k.setOnClickListener(v -> di("BOTON")); l.addView(k); setContentView(l); k.setFocusableInTouchMode(true); k.requestFocus(); di("ABIERTA");
    }
}
X
javac -nowarn --release 11 -cp "$J" -d "$W/c" "$W"/s/com/prueba/*.java; "$B/d8" --min-api 26 --lib "$J" --output "$W" $(find "$W/c" -name '*.class')
while IFS='|' read -r p n; do [ -n "$p" ] || continue
cat > "$W/AndroidManifest.xml" <<X
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$p"><uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34"/>
<application android:label="$n" android:theme="@android:style/Theme.Material.Light.NoActionBar"><activity android:name="com.prueba.Una" android:exported="true" android:launchMode="standard"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application></manifest>
X
rm -f "$W"/a.apk "$W"/b.apk; "$B/aapt2" link -I "$J" --manifest "$W/AndroidManifest.xml" -o "$W/a.apk"; (cd "$W"; zip -q a.apk classes.dex); "$B/zipalign" -f 4 "$W/a.apk" "$W/b.apk"; "$B/apksigner" sign --ks "$K" --ks-pass pass:prueba1 --out "$O/$p.apk" "$W/b.apk"
done; ls "$O"/*.apk | wc -l
