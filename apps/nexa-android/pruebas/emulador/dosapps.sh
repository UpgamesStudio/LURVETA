#!/usr/bin/env bash
# Dos apps corrientes para las pruebas (Uno y Dos): un texto, un botón, un campo y una lista. Pueden quedarse ocupadas un rato, como una app que está abriendo.
# Uso: dosapps.sh <carpeta de salida>   → uno.apk y dos.apk
set -e
B="$ANDROID_HOME/build-tools/36.0.0"; J="$ANDROID_HOME/platforms/android-36/android.jar"; O="$1"; K="$(mktemp -d)/k"
keytool -genkeypair -keystore "$K" -storepass prueba1 -keypass prueba1 -alias a -keyalg RSA -dname CN=prueba -validity 30 > /dev/null 2>&1
for q in uno dos tres; do G=com.prueba.$q; [ $q = tres ] && G=co.com.tuya.app; D="$(mktemp -d)"; mkdir -p "$D/s/com/prueba" "$D/c"
cat > "$D/AndroidManifest.xml" <<X
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$G"><uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34"/>
<application android:label="App $q" android:theme="@android:style/Theme.Material.Light.NoActionBar"><activity android:name="com.prueba.Una" android:exported="true" android:resizeableActivity="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity>
<activity android:name="com.prueba.Flota" android:exported="true" android:theme="@android:style/Theme.Translucent.NoTitleBar"/></application></manifest>
X
cat > "$D/s/com/prueba/Una.java" <<'X'
package com.prueba;
import android.app.Activity; import android.os.*; import android.util.Log; import android.view.*; import android.widget.*;
public class Una extends Activity {
    boolean flota() { return false; }
    private boolean hecho;
    private void di(String t) { Log.i("AppPrueba", getPackageName() + " " + t); }
    private void ocupada() { if (hecho) return; hecho = true; int ms = getIntent().getIntExtra("ocupada", 0); if (ms <= 0) { di("LISTA"); return; } di("OCUPADA"); SystemClock.sleep(ms); di("LIBRE"); }
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); boolean uno = !getPackageName().endsWith("dos");
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(40, 160, 40, 40); l.setBackgroundColor(uno ? 0xffe0f0ff : 0xfffff0e0);
        TextView t = new TextView(this); t.setText("Texto de la app " + (uno ? "uno" : "dos")); l.addView(t);
        Button k = new Button(this); k.setText(uno ? "Continuar" : "Seguir"); k.setOnClickListener(v -> di("BOTON")); k.post(() -> { int[] q = new int[2]; k.getLocationOnScreen(q); di("LUGAR " + (q[0] + k.getWidth() / 2) + " " + (q[1] + k.getHeight() / 2)); }); l.addView(k);
        EditText e = new EditText(this); e.setHint("Nota"); e.addTextChangedListener(new android.text.TextWatcher() { public void beforeTextChanged(CharSequence s, int a, int c, int d) { } public void onTextChanged(CharSequence s, int a, int c, int d) { di("ESCRITO"); } public void afterTextChanged(android.text.Editable s) { } }); l.addView(e);
        ScrollView v = new ScrollView(this); LinearLayout f = new LinearLayout(this); f.setOrientation(LinearLayout.VERTICAL); for (int i = 1; i < 60; i++) { TextView x = new TextView(this); x.setText("Renglón " + i); x.setPadding(0, 24, 0, 24); f.addView(x); } v.addView(f); v.setOnScrollChangeListener((a, x, y, ox, oy) -> { if (oy == 0) di("CORRIDA"); }); l.addView(v);
        if ("antes".equals(getIntent().getStringExtra("cuando"))) ocupada();
        setContentView(l);
        if (flota()) {
            WindowManager.LayoutParams p = getWindow().getAttributes(); p.width = -1; p.height = getResources().getDisplayMetrics().heightPixels / 2; p.gravity = Gravity.BOTTOM; p.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | (getIntent().getBooleanExtra("sinfoco", true) ? WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE : 0); getWindow().setAttributes(p);
            l.postDelayed(this::ocupada, 900);
        }
    }
    @Override protected void onResume() { super.onResume(); di("VUELTA"); int m = veces++ > 0 ? getIntent().getIntExtra("alvolver", 0) : 0; if (m > 0) { di("OCUPADA"); SystemClock.sleep(m); di("LIBRE"); } }
    private int veces;
    @Override public void onWindowFocusChanged(boolean si) { super.onWindowFocusChanged(si); if (si && !hecho) getWindow().getDecorView().post(this::ocupada); }
    @Override public boolean dispatchTouchEvent(MotionEvent m) { if (m.getActionMasked() == MotionEvent.ACTION_DOWN) di("TOQUE"); return super.dispatchTouchEvent(m); }
}
X
echo 'package com.prueba; public class Flota extends Una { @Override boolean flota() { return true; } }' > "$D/s/com/prueba/Flota.java"
javac -nowarn --release 11 -cp "$J" -d "$D/c" "$D"/s/com/prueba/*.java
"$B/d8" --min-api 26 --lib "$J" --output "$D" $(find "$D/c" -name '*.class'); "$B/aapt2" link -I "$J" --manifest "$D/AndroidManifest.xml" -o "$D/a.apk"
(cd "$D"; zip -q a.apk classes.dex); "$B/zipalign" -f 4 "$D/a.apk" "$D/b.apk"; "$B/apksigner" sign --ks "$K" --ks-pass pass:prueba1 --out "$O/$q.apk" "$D/b.apk"; done; ls -l "$O"/uno.apk "$O"/dos.apk "$O"/tres.apk
