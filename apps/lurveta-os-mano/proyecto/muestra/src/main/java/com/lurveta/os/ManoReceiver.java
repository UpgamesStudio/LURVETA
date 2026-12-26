package com.lurveta.os;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Log;

/** Solo en la app de las pruebas: el detector con fotos de manos de verdad, y dedos de mentira para mover las ventanas. */
public class ManoReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c0, Intent i) {
        final Context c = c0.getApplicationContext(); if ("atrapa".equals(i.getStringExtra("que"))) { if (CamaraManoActivity.viva != null) CamaraManoActivity.viva.atrapa(i.getBooleanExtra("dentro", true)); return; }
        if ("dedos".equals(i.getStringExtra("que"))) { CamaraManoActivity a = CamaraManoActivity.viva; if (a == null) { Log.i("BANCO", "dedos: no está abierta"); return; } float x = i.getFloatExtra("x", 0), y = i.getFloatExtra("y", 0); a.dedos(x, y, i.getFloatExtra("x2", x), i.getFloatExtra("y2", y)); return; }
        final PendingResult r = goAsync(); final String fotos = String.valueOf(i.getStringExtra("fotos"));
        new Thread(() -> { try (OjoMano o = new OjoMano(c, false)) { for (String n : fotos.split(",")) { Bitmap m = BitmapFactory.decodeFile(c.getFilesDir() + "/" + n); if (m == null) { Log.i("BANCO", "ojo: falta " + n); continue; } m = m.copy(Bitmap.Config.ARGB_8888, false); float[] p = null; for (int k = 0; k < 10; k++) p = o.mira(m, android.os.SystemClock.uptimeMillis()); Mano z = new Mano(new Mano.Oye() { }); z.llega(p, m.getWidth(), m.getHeight(), 1); Log.i("BANCO", "ojo: " + n + (p == null ? " sin mano" : String.format(java.util.Locale.US, " mano %.2f", z.medida()))); } Log.i("BANCO", "ojo: fin"); } catch (Throwable e) { Log.i("BANCO", "ojo: falla " + e); } r.finish(); }).start();
    }
}
