package com.lurveta.os;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.util.Log;

/**
 * El puente con la app de Nexa: ella se conecta, manda lo que le pasa (te oye, piensa, habla…) y las gafas lo dibujan. Contrato
 * en docs/puente-nexa.md. Solo entra Nexa, y firmada con la misma llave que esta app.
 */
public class PuenteService extends Service {
    static final int ORDEN = 1, HOLA = 2, ADIOS = 3, A_NEXA = 10; static final String NEXA = "com.lurveta.nexa", NEXA_PUBLICA = "com.lurveta.nexa.app";
    private static volatile Messenger nexa;
    private Messenger m;

    /**
     * Entra Nexa (la de prueba o la pública) y nadie más: el nombre del paquete se puede copiar, la firma no. Por aquí pasa lo que la
     * persona dice, lo que Nexa contesta y lo que ven las cámaras.
     */
    static boolean permitido(Context c, int uid) {
        android.content.pm.PackageManager m = c.getPackageManager(); String[] p = m.getPackagesForUid(uid); if (p == null) return false; boolean nombre = false;
        for (String x : p) if (NEXA.equals(x) || NEXA_PUBLICA.equals(x) || (Pruebas.SI && c.getPackageName().equals(x))) nombre = true;
        return nombre && m.checkSignatures(android.os.Process.myUid(), uid) == android.content.pm.PackageManager.SIGNATURE_MATCH;
    }
    /** La Nexa que hay en este celular, o null. */
    static String instalada(Context c) { for (String x : new String[] { NEXA, NEXA_PUBLICA }) if (c.getPackageManager().getLaunchIntentForPackage(x) != null) return x; return null; }
    @Override public void onCreate() { super.onCreate(); m = new Messenger(new Oye(getApplicationContext())); }
    @Override public IBinder onBind(Intent i) { return m.getBinder(); }
    @Override public boolean onUnbind(Intent i) { soltar(); return false; }
    private static void soltar() { nexa = null; Visor.nexa = false; Visor.con(h -> h.hz.cerrar(true)); Log.i(Visor.TAG, "puente: Nexa se fue"); }

    private static final class Oye extends Handler {
        private final Context c; Oye(Context c) { super(Looper.getMainLooper()); this.c = c; }
        @Override public void handleMessage(Message x) {
            if (!permitido(c, x.sendingUid)) { Log.w(Visor.TAG, "puente: no dejo entrar a uid " + x.sendingUid); return; }
            Bundle b = x.getData();
            if (x.what == HOLA) { nexa = x.replyTo; Visor.nexa = true; Log.i(Visor.TAG, "puente: Nexa conectada"); if (nexa != null) try { IBinder q = nexa.getBinder(); q.linkToDeath(() -> post(PuenteService::soltar), 0); } catch (RemoteException e) { soltar(); } aNexa("vista", Visor.vista != null); }
            else if (x.what == ADIOS) soltar();
            else if (x.what == ORDEN && !Visor.orden(c, b)) Log.w(Visor.TAG, "puente: orden desconocida «" + b.getString("op") + "»");
        }
    }
    /** Algo para Nexa («toque»: que oiga ya). false si no está conectada. */
    static boolean aNexa(String op) { return aNexa(op, true); }
    static boolean aNexa(String op, boolean si) { Messenger n = nexa; if (n == null) return false; try { Message x = Message.obtain(null, A_NEXA); Bundle b = new Bundle(); b.putString("op", op); b.putBoolean("si", si); x.setData(b); n.send(x); return true; } catch (RemoteException e) { return false; } }
}
