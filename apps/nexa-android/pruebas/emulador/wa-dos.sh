#!/usr/bin/env bash
# Una app de mentira, con el nombre de paquete de WhatsApp, que solo pone el aviso de una llamada que entra (Android de prueba)
set -e; RT="$1"; PK="${2:-com.whatsapp}"; NOM="${3:-WhatsApp}"; SAL="${4:-wa}"; B="$(ls -d "$ANDROID_HOME"/build-tools/3* | sort -V | tail -1)"; J="$(ls -d "$ANDROID_HOME"/platforms/android-3* | sort -V | tail -1)/android.jar"; D="$(mktemp -d)"; mkdir -p "$D/s" "$D/c"; K="$D/k"
keytool -genkeypair -keystore "$K" -storepass prueba1 -keypass prueba1 -alias a -keyalg RSA -dname CN=prueba -validity 30 > /dev/null 2>&1
cat > "$D/AndroidManifest.xml" <<X
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$PK"><uses-sdk android:minSdkVersion="28" android:targetSdkVersion="33"/><uses-permission android:name="android.permission.POST_NOTIFICATIONS"/><uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT"/>
<application android:label="$NOM"><activity android:name=".Abre" android:exported="true" android:theme="@android:style/Theme.DeviceDefault"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity><activity android:name=".Llama" android:exported="true" android:theme="@android:style/Theme.NoDisplay" android:launchMode="singleInstance" android:taskAffinity=""/><receiver android:name=".Boton" android:exported="true"/></application></manifest>
X
cat > "$D/s/Llama.java" <<'X'
package __PK__;
import android.app.*; import android.content.*; import android.os.*; import android.util.Log;
public class Llama extends Activity {
    static PendingIntent b(Context c, String q) { return PendingIntent.getBroadcast(c, q.hashCode(), new Intent(c, Boton.class).setAction(q), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
    @Override protected void onCreate(Bundle x) { super.onCreate(x); haz(getIntent()); finish(); }
    void haz(Intent i) {
        NotificationManager n = getSystemService(NotificationManager.class); n.createNotificationChannel(new NotificationChannel("l", "Llamadas", NotificationManager.IMPORTANCE_HIGH));
        if ("cuelga".equals(i.getStringExtra("que"))) { n.cancel(7); Log.i("WaPrueba", "CUELGA"); return; }
        n.notify(7, new Notification.Builder(this, "l").setSmallIcon(android.R.drawable.sym_call_incoming).setContentTitle("Ana").setContentText("Llamada entrante").setCategory(Notification.CATEGORY_CALL).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "Rechazar", b(this, "RECHAZADA")).build()).addAction(new Notification.Action.Builder(null, "Contestar", b(this, "CONTESTADA")).build()).build()); Log.i("WaPrueba", "ENTRA");
    }
}
X
printf 'package __PK__;\npublic class Abre extends android.app.Activity { }\n' > "$D/s/Abre.java"
cat > "$D/s/Boton.java" <<'X'
package __PK__;
import android.app.*; import android.content.*; import android.util.Log;
public class Boton extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) { Log.i("WaPrueba", i.getAction()); c.getSystemService(NotificationManager.class).cancel(7); } }
X
sed -i "s/__PK__/$PK/" "$D"/s/*.java; javac -nowarn --release 11 -cp "$J" -d "$D/c" "$D"/s/*.java; "$B/d8" --min-api 28 --lib "$J" --output "$D" $(find "$D/c" -name '*.class'); "$B/aapt2" link -I "$J" --manifest "$D/AndroidManifest.xml" -o "$D/a.apk"; (cd "$D"; zip -q a.apk classes.dex); "$B/zipalign" -f 4 "$D/a.apk" "$D/b.apk"; "$B/apksigner" sign --ks "$K" --ks-pass pass:prueba1 --out "$RT/$SAL.apk" "$D/b.apk"; ls -l "$RT/$SAL.apk"
