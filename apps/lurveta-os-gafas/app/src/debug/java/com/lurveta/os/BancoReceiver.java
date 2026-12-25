package com.lurveta.os;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Message;
import android.os.Messenger;
import android.util.Log;

import java.io.InputStream;

/** El banco de pruebas: hace de Nexa por el mismo puente que usará ella (Messenger y fotos), y apaga la cámara de prueba. */
public class BancoReceiver extends BroadcastReceiver {
    private static Messenger puente; private static Messenger vuelta;
    @Override public void onReceive(Context c0, Intent i) {
        final Context c = c0.getApplicationContext(); final Bundle b = i.getExtras() == null ? new Bundle() : i.getExtras(); String q = String.valueOf(b.getString("que"));
        if (q.equals("muda")) Fuente.Prueba.muda = b.getBoolean("si", true);
        else if (q.equals("medida")) Log.i("BANCO", "medida: " + VisorVista.medida);
        else if (q.equals("foto")) { final PendingResult r = goAsync(); new Thread(() -> { try (InputStream in = c.getContentResolver().openInputStream(android.net.Uri.parse("content://com.lurveta.os.ojos/foto"))) { byte[] j = in.readAllBytes(); android.graphics.Bitmap m = android.graphics.BitmapFactory.decodeByteArray(j, 0, j.length); int a = m.getPixel(m.getWidth() / 2, 40), z = m.getPixel(m.getWidth() / 2, m.getHeight() - 40); Log.i("BANCO", "foto: " + m.getWidth() + "x" + m.getHeight() + " " + j.length + " bytes arriba=" + Integer.toHexString(a) + " abajo=" + Integer.toHexString(z)); try (java.io.FileOutputStream o = c.openFileOutput("foto.jpg", Context.MODE_PRIVATE)) { o.write(j); } } catch (Exception e) { Log.i("BANCO", "foto: no (" + e + ")"); } r.finish(); }).start(); }
        else if (q.equals("captura")) { final VisorVista v = Visor.vista; if (v == null) { Log.i("BANCO", "captura: no hay vista"); return; } final android.graphics.Bitmap m = android.graphics.Bitmap.createBitmap(v.getWidth(), v.getHeight(), android.graphics.Bitmap.Config.ARGB_8888); final String n = String.valueOf(b.getString("nombre")).replaceAll("[^a-z0-9-]", ""); HandlerThread t = new HandlerThread("captura"); t.start(); android.view.PixelCopy.request(v, m, r -> { try (java.io.FileOutputStream o = c.openFileOutput(n + ".png", Context.MODE_PRIVATE)) { m.compress(android.graphics.Bitmap.CompressFormat.PNG, 90, o); Log.i("BANCO", "captura: " + n + " " + r); } catch (Exception e) { Log.i("BANCO", "captura: " + e); } t.quitSafely(); }, new Handler(t.getLooper())); }
        // El detector con fotos de manos de verdad (las deja la prueba en la carpeta de la app), y dedos de mentira para mover las ventanas
        else if (q.equals("ojo")) { final PendingResult r = goAsync(); new Thread(() -> { try (OjoMano o = new OjoMano(c, false)) { for (String n : String.valueOf(b.getString("fotos")).split(",")) { android.graphics.Bitmap m = android.graphics.BitmapFactory.decodeFile(c.getFilesDir() + "/" + n); if (m == null) { Log.i("BANCO", "ojo: falta " + n); continue; } m = m.copy(android.graphics.Bitmap.Config.ARGB_8888, false); float[] p = null; for (int k = 0; k < 10; k++) p = o.mira(m, android.os.SystemClock.uptimeMillis()); Mano z = new Mano(new Mano.Oye() { }); z.llega(p, m.getWidth(), m.getHeight(), 1); Log.i("BANCO", "ojo: " + n + (p == null ? " sin mano" : String.format(java.util.Locale.US, " mano %.2f", z.medida())) + String.format(java.util.Locale.US, " en %.0f ms", o.ms)); } Log.i("BANCO", "ojo: fin"); } catch (Throwable e) { Log.i("BANCO", "ojo: falla " + e); } r.finish(); }).start(); }
        else if (q.equals("dedos")) { final CamaraManoActivity a = CamaraManoActivity.viva; if (a == null) { Log.i("BANCO", "dedos: no está abierta"); return; } a.dedos(b.getFloat("x"), b.getFloat("y"), b.getFloat("x2", b.getFloat("x")), b.getFloat("y2", b.getFloat("y"))); }
        else if (q.equals("nexa")) {
            HandlerThread t = new HandlerThread("banco"); t.start(); vuelta = new Messenger(new Handler(t.getLooper(), m -> { Log.i("BANCO", "a Nexa: " + m.getData().getString("op")); return true; }));
            boolean si = c.bindService(new Intent().setClassName("com.lurveta.os", "com.lurveta.os.PuenteService"), new ServiceConnection() {
                @Override public void onServiceConnected(ComponentName n, IBinder s) { puente = new Messenger(s); try { Message m = Message.obtain(null, 2); m.replyTo = vuelta; puente.send(m); Log.i("BANCO", "nexa: conectada"); } catch (Exception e) { Log.i("BANCO", "nexa: " + e); } }
                @Override public void onServiceDisconnected(ComponentName n) { puente = null; }
            }, Context.BIND_AUTO_CREATE); Log.i("BANCO", "nexa: enlazo " + si);
        } else if (q.equals("orden") && puente != null) { Bundle d = new Bundle(b); if (b.containsKey("num")) d.putDouble("n", b.getFloat("num")); if (b.containsKey("seg")) d.putDouble("segundos", b.getFloat("seg")); Message m = Message.obtain(null, 1); m.setData(d); try { puente.send(m); } catch (Exception e) { Log.i("BANCO", "orden: " + e); } }
        else Log.i("BANCO", "no conozco " + q);
    }
}
