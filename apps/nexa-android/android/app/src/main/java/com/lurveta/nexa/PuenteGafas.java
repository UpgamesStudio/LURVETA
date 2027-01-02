package com.lurveta.nexa;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.SystemClock;

import java.io.InputStream;

/**
 * Las gafas: lo que Nexa hace se ve también en Lurveta OS (com.lurveta.os), que está en este mismo celular, y lo que ven las
 * gafas le sirve de cámara. Contrato: apps/lurveta-os-gafas/docs/puente-nexa.md. Si esa app no está, aquí no pasa nada.
 */
final class PuenteGafas {
    private PuenteGafas() {}
    /** Las gafas quedaron fuera de la 0.7.0 (Jhonatan, 25 dic). Con false no se busca Lurveta OS, no se enlaza y sus órdenes no se entienden. */
    static final boolean HAY = false;
    static final String APP = "com.lurveta.os"; private static final String TAG = "ManosNexa";
    /** Solo en pruebas: se enlaza aunque la firma no sea la misma, para ver que las gafas también la rechazan. */
    static volatile boolean pruebaSinFirma; private static boolean dicho;
    private static final Uri OJOS = Uri.parse("content://com.lurveta.os.ojos");
    private static final int ORDEN = 1, HOLA = 2, ADIOS = 3, DE_LAS_GAFAS = 10;
    private static volatile Messenger gafas; private static volatile Runnable alTocar; private static boolean enlazada; private static long intento; private static ServiceConnection hilo;

    /** Se llama al encender las manos y cuando empieza a oír: si la app de las gafas se instaló después, se enlaza sola. */
    static synchronized void conectar(Context c0, Runnable toque) {
        if (!HAY) return;
        if (toque != null) alTocar = toque; if (enlazada) return; long a = SystemClock.elapsedRealtime(); if (intento > 0 && a - intento < 20000) return; intento = a; final Context c = c0.getApplicationContext();
        try { c.getPackageManager().getPackageInfo(APP, 0); } catch (Exception e) { return; }
        // Por ahí pasa lo que la persona dice y lo que Nexa contesta: solo a la app firmada con la misma llave, no a cualquiera que se llame igual
        if (!mismaFirma(c)) { if (!dicho) Registro.i(TAG, "gafas: Lurveta OS no tiene la misma firma que Nexa; no me conecto"); dicho = true; if (!pruebaSinFirma) return; }
        hilo = new ServiceConnection() {
            @Override public void onServiceConnected(ComponentName n, IBinder b) { Messenger m = new Messenger(b); try { Message x = Message.obtain(null, HOLA); x.replyTo = OYE; m.send(x); gafas = m; Registro.i(TAG, "gafas: conectada"); } catch (Exception e) { Registro.w(TAG, "gafas: no saludó", e); } }
            @Override public void onServiceDisconnected(ComponentName n) { gafas = null; OrdenGafas.abiertas = false; Registro.i(TAG, "gafas: se fueron"); }
            @Override public void onBindingDied(ComponentName n) { onServiceDisconnected(n); desconectar(c); }
            @Override public void onNullBinding(ComponentName n) { desconectar(c); }
        };
        try { enlazada = c.bindService(new Intent().setClassName(APP, APP + ".PuenteService"), hilo, Context.BIND_AUTO_CREATE); if (!enlazada) c.unbindService(hilo); } catch (Exception e) { enlazada = false; Registro.w(TAG, "gafas: no pude enlazar", e); }
    }
    private static boolean mismaFirma(Context c) { return c.getPackageManager().checkSignatures(c.getPackageName(), APP) == android.content.pm.PackageManager.SIGNATURE_MATCH; }
    static synchronized void desconectar(Context c) {
        Messenger g = gafas; if (g != null) try { g.send(Message.obtain(null, ADIOS)); } catch (Exception ignorada) { /* ya no estaban */ }
        gafas = null; OrdenGafas.abiertas = false; if (enlazada) try { c.getApplicationContext().unbindService(hilo); } catch (Exception ignorada) { /* ya suelto */ } enlazada = false; intento = 0;
    }
    private static final Messenger OYE = new Messenger(new Handler(Looper.getMainLooper(), x -> {
        if (x.what != DE_LAS_GAFAS) return true; String op = x.getData().getString("op", "");
        if (op.equals("vista")) { OrdenGafas.abiertas = x.getData().getBoolean("si"); Registro.i(TAG, "gafas: " + (OrdenGafas.abiertas ? "abiertas" : "cerradas")); }
        else if (op.equals("toque")) { Runnable r = alTocar; Registro.i(TAG, "gafas: tocó el mando"); if (r != null) r.run(); }
        return true;
    }));

    // ── Lo que se ve en las gafas ── (un código, una clave o una tarjeta nunca pasan: eso se mira en el celular)
    private static Bundle b(String op) { Bundle b = new Bundle(); b.putString("op", op); return b; }
    static void manda(Bundle b) { Messenger g = gafas; if (g == null || !OrdenGafas.abiertas) return; try { Message m = Message.obtain(null, ORDEN); m.setData(b); g.send(m); } catch (Exception e) { gafas = null; } }
    static void di(String op) { InicioNexa.di(op); if (OrdenGafas.abiertas) manda(b(op)); }
    static void di(String op, String texto, double segundos) { InicioNexa.di(op, texto, segundos); if (!OrdenGafas.abiertas) return; Bundle x = b(op); x.putString("texto", Limites.enOtraPantalla(texto)); x.putDouble("segundos", segundos); manda(x); }
    static void nivel(double n) { InicioNexa.nivel(n); if (!OrdenGafas.abiertas) return; Bundle x = b("nivel"); x.putDouble("n", n); manda(x); }
    static void si(String op, boolean si) { if (!OrdenGafas.abiertas) return; Bundle x = b(op); x.putBoolean("si", si); manda(x); }
    static void preguntar(String q, String[] ops) { InicioNexa.preguntar(q, ops); if (!OrdenGafas.abiertas) return; Bundle x = b("preguntar"); x.putString("texto", Limites.enOtraPantalla(q)); x.putStringArray("opciones", ops == null ? new String[0] : ops); manda(x); }

    // ── Lo que las gafas ven ──
    private static Bundle estado(Context c) { try { Bundle b = c.getContentResolver().call(OJOS, "estado", null, null); return b == null ? new Bundle() : b; } catch (Exception e) { return new Bundle(); } }
    /** ¿Hay imagen de las gafas en este momento? */
    static boolean ojos(Context c) { return OrdenGafas.abiertas && mismaFirma(c) && estado(c).getBoolean("camara"); }
    /** Lo que hay al frente ahora; null si no se pudo. No se guarda en el teléfono. */
    static Bitmap foto(Context c) { try (InputStream in = c.getContentResolver().openInputStream(Uri.withAppendedPath(OJOS, "foto"))) { return BitmapFactory.decodeStream(in); } catch (Exception e) { Registro.w(TAG, "gafas: sin foto", e); return null; } }

    // ── Las órdenes de las gafas ──
    static final String[] AYUDA = { "«¿Qué tengo al frente?»", "«Lee ese letrero»", "«Acércalo» o «aléjalo»", "«Me puse las tapas»", "«Quita la hora»" };
    static ManosNexa.Hecho hacer(Context c, String que, String cuanto, boolean si) {
        final String t = "gafas"; if (!OrdenGafas.abiertas) return new ManosNexa.Hecho(t, false, "Abre primero las gafas en Lurveta OS");
        switch (que) {
            case "zoom": { Bundle e = estado(c); if (!e.getBoolean("tapas")) return new ManosNexa.Hecho(t, false, "Así ves directo y no puedo acercar. Ponte las tapas y dime «me puse las tapas»"); double hoy = e.getDouble("zoom", 1), z = OrdenGafas.zoomNuevo(hoy, cuanto); Bundle x = b("zoom"); x.putDouble("n", z); manda(x); return new ManosNexa.Hecho(t, true, OrdenGafas.zoomDicho(hoy, z)); }
            case "tapas": si("tapas", si); return new ManosNexa.Hecho(t, true, si ? "Ahora ves por la cámara. No camines así" : "Listo, ves directo");
            case "limpio": si("limpio", si); return new ManosNexa.Hecho(t, true, si ? "Quité la hora" : "Ahí está la hora");
            default: { Bundle x = b("ayuda"); x.putString("texto", "Puedes decirme"); x.putStringArray("lineas", AYUDA); x.putDouble("segundos", 14); manda(x); return new ManosNexa.Hecho(t, true, "Puedes decirme: qué tengo al frente, lee ese letrero, acércalo, aléjalo, me puse las tapas o quita la hora"); }
        }
    }
}
