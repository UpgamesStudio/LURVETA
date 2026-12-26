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

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

/**
 * Por aquí hablan Nexa y el inicio, que son la misma app en dos procesos. No sale al resto del celular (exported=false) y además revisa
 * quién escribe. Contrato en LEEME.md. Lo que no se conoce se ignora: así un lado puede ir una versión adelante.
 */
public class PuenteInicio extends Service {
    static final int ORDEN = 1, HOLA = 2, ADIOS = 3, CAMARA = 4, A_NEXA = 10; private static volatile Messenger nexa, camara; private Messenger m;
    @Override public void onCreate() { super.onCreate(); Arranque.cuida(this); m = new Messenger(new Oye(getApplicationContext())); }
    @Override public IBinder onBind(Intent i) { return m.getBinder(); }
    @Override public boolean onUnbind(Intent i) { suelta(); return false; }
    private static void suelta() { nexa = null; oye = false; InicioActivity.despierta = false; InicioActivity.refresca(false); Log.i(InicioActivity.TAG, "puente: Nexa se fue"); }

    private static final class Oye extends Handler {
        private final Context c; Oye(Context c) { super(Looper.getMainLooper()); this.c = c; }
        @Override public void handleMessage(Message x) {
            if (x.sendingUid != android.os.Process.myUid()) { Log.w(InicioActivity.TAG, "puente: no dejo entrar a uid " + x.sendingUid); return; }
            if (x.what == ADIOS) suelta();
            else if (x.what == HOLA) { nexa = x.replyTo; Log.i(InicioActivity.TAG, "puente: Nexa conectada"); if (nexa != null) try { final Messenger esta = nexa; esta.getBinder().linkToDeath(() -> post(() -> { if (nexa == esta) suelta(); }), 0); } catch (RemoteException e) { suelta(); } Bundle b = new Bundle(); b.putBoolean("si", InicioActivity.abierta != null); aNexa("inicio", b); }
            // «Cámara con la mano» es otro módulo y otro proceso: lo suyo pasa por aquí, para que Nexa tenga un solo puente
            else if (x.what == CAMARA) { camara = x.replyTo; sigueHoy(); if (oye) { Bundle b = new Bundle(); b.putString("op", "oir"); aCamara(b); } }
            else if (x.what == A_NEXA) { Bundle b = x.getData(); boolean si = aNexa(b.getString("op", ""), b); Log.i(InicioActivity.TAG, "puente: la cámara le dice a Nexa " + b.getString("op") + (si ? "" : ", que no está")); if (!si) { Bundle no = new Bundle(); no.putString("op", "sinnexa"); aCamara(no); } }
            else if (x.what == ORDEN) try { orden(c, x.getData()); } catch (RuntimeException e) { Log.w(InicioActivity.TAG, "puente: orden mala: " + e); }
        }
    }
    /** Lo próximo de hoy, para la ventana de la hora de la cámara. */
    private static void sigueHoy() { if (camara == null) return; Bundle b = new Bundle(); b.putString("op", "hoy"); double h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY) + java.util.Calendar.getInstance().get(java.util.Calendar.MINUTE) / 60.; for (Inicio.Cosa q : InicioActivity.hoy) if (q.hora >= h) { b.putString("que", q.que); b.putDouble("hora", q.hora); break; } aCamara(b); }
    private static void aCamara(Bundle b) { Messenger c = camara; if (c == null) return; try { Message m = Message.obtain(null, ORDEN); m.setData(new Bundle(b)); c.send(m); } catch (RemoteException e) { camara = null; } }
    /** Nexa está oyendo: la cámara puede abrirse cuando ya empezó, y tiene que mostrarlo. */
    private static boolean oye; private static final List<String> OYENDO = Arrays.asList("abrio", "palabras", "nivel", "estado", "vetadas", "hoy", "mensajes");
    /** Lo que se guarda aunque el inicio no esté a la vista; lo demás es para dibujar ya. */
    private static void orden(Context c, Bundle b) {
        String op = b.getString("op", ""); if (op.equals("oir")) oye = true; else if (!OYENDO.contains(op)) oye = false;
        switch (b.getString("op", "")) {
            case "estado": InicioActivity.despierta = b.getBoolean("si"); InicioActivity.refresca(false); break;
            case "vetadas": { String[] p = b.getStringArray("paquetes"); if (p == null || p.length > 500) return; Apps.prefs(c).edit().putStringSet("vetadas", new HashSet<>(Arrays.asList(p))).apply(); InicioActivity.refresca(true); break; }
            case "hoy": { String[] q = b.getStringArray("que"), d = b.getStringArray("detalle"); double[] o = b.getDoubleArray("hora"); List<Inicio.Cosa> l = new ArrayList<>(); if (q != null && o != null) for (int k = 0; k < Math.min(20, Math.min(q.length, o.length)); k++) if (q[k] != null && !q[k].trim().isEmpty()) l.add(new Inicio.Cosa(corta(q[k], 120), o[k], d != null && k < d.length && d[k] != null ? corta(d[k], 120) : "")); InicioActivity.hoy = l; InicioActivity.refresca(false); sigueHoy(); break; }
            case "mensajes": {
                String[] a = b.getStringArray("app"), q = b.getStringArray("quien"), t = b.getStringArray("texto"); int[] n = b.getIntArray("n"); boolean[] s = b.getBooleanArray("chat"); Map<String, int[]> r = new HashMap<>(); List<String[]> l = new ArrayList<>();
                if (a != null && n != null) for (int k = 0; k < Math.min(200, Math.min(a.length, n.length)); k++) if (a[k] != null && n[k] > 0) r.put(a[k], new int[] { n[k], s != null && k < s.length && s[k] ? 1 : 0 });
                if (q != null && t != null) for (int k = 0; k < Math.min(2, Math.min(q.length, t.length)); k++) if (q[k] != null && t[k] != null) l.add(new String[] { corta(q[k], 80), corta(t[k], 400) }); InicioActivity.cuentas = r; InicioActivity.ultimos = l; InicioActivity.refresca(false); break; }
            // «Vuelve a mi inicio», aunque en ese momento haya otra app abierta
            case "inicio": if ("volver".equals(b.getString("texto")) && InicioActivity.abierta == null) { SeguroActivity.quitar(c); break; } InicioActivity.orden(b); break;
            default: aCamara(b); InicioActivity.orden(b);
        }
    }
    private static String corta(String s, int n) { s = s.trim(); return s.length() > n ? s.substring(0, n) : s; }
    /** Algo para Nexa. false si no está. */
    static boolean aNexa(String op, Bundle b) { Messenger n = nexa; if (n == null) return false; try { Message x = Message.obtain(null, A_NEXA); b.putString("op", op); x.setData(b); n.send(x); return true; } catch (RemoteException e) { return false; } }
}
