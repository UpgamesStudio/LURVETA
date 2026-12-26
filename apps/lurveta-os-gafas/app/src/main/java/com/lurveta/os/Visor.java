package com.lurveta.os;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Log;

import java.util.Locale;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/** El punto donde se encuentran la vista, Nexa, los avisos y los ajustes. La vista puede no estar abierta: nada de esto falla por eso. */
final class Visor {
    private Visor() {}
    static final String TAG = "LurvetaOS";
    /** La vista que está dibujando ahora (en las gafas o en este celular). */
    static volatile VisorVista vista;
    private static final ConcurrentLinkedQueue<Consumer<Hud>> cola = new ConcurrentLinkedQueue<>();
    static volatile boolean nexa; static volatile int pendientes;

    /** Haz esto con lo que se dibuja, en el hilo que dibuja. */
    static void con(Consumer<Hud> f) { if (vista != null) { if (cola.size() < 500) cola.add(f); } }
    static void atender(Hud h) { Consumer<Hud> f; while ((f = cola.poll()) != null) try { f.accept(h); } catch (RuntimeException e) { Log.w(TAG, "visor: " + e); } }
    static void vaciar() { cola.clear(); }

    /** Cerca de 1 a 4. */
    static void zoom(double z) { VisorVista v = vista; if (v != null) v.zoom(Math.max(1, Math.min(4, z))); }
    static double zoom() { VisorVista v = vista; return v == null ? 1 : v.zoom(); }
    static void tapas(Context c, boolean si) { Ajustes.conTapas(c, si); recargar(); }
    static void recargar() { VisorVista v = vista; if (v != null) v.recargar(); }

    /** Una foto de lo que se ve al frente, en JPEG y solo en memoria. null si no hay vista o la cámara no da imagen. */
    static byte[] foto(int ms) {
        VisorVista v = vista; if (v == null || !v.camaraViva()) return null;
        final byte[][] r = new byte[1][]; CountDownLatch l = new CountDownLatch(1); v.foto(b -> { r[0] = b; l.countDown(); });
        try { return l.await(ms, TimeUnit.MILLISECONDS) ? r[0] : null; } catch (InterruptedException e) { Thread.currentThread().interrupt(); return null; }
    }

    // ── Lo que Nexa manda (contrato en docs/puente-nexa.md) ──
    /** Una orden del puente. Devuelve false si no la conoce. */
    static boolean orden(Context c, Bundle b) {
        final String op = txt(b, "op", 40), t = txt(b, "texto", 2000); final double n = b.getDouble("n", -1), s = b.getDouble("segundos", 0);
        switch (op) {
            case "oir": con(h -> h.hz.oir(true)); break;
            case "abrio": con(h -> h.hz.abrio()); break;
            case "palabras": con(h -> h.hz.palabras(t)); break;
            case "nivel": con(h -> h.hz.nivel(n)); break;
            case "pensar": con(h -> h.hz.pensar()); break;
            case "hacer": con(h -> h.hz.hacer(t, n >= 0 ? n : "haciendo".equals(h.hz.est) ? Math.min(.9, h.hz.pr.a + .2) : .15)); break;
            case "acabar": con(h -> h.hz.acabar()); break;
            case "decir": con(h -> h.hz.decir(t, s)); break;
            case "dijo": con(h -> h.hz.dijo()); break;
            case "fallar": con(h -> h.hz.fallar(t)); break;
            case "cerrar": con(h -> h.hz.cerrar(true)); break;
            case "sorda": { final boolean si = b.getBoolean("si", true); con(h -> h.hz.sorda(si)); break; }
            case "preguntar": { String[] o = b.getStringArray("opciones"); final String[] ops = o == null ? new String[0] : o; con(h -> h.hz.preguntar(t, ops, false, "")); break; }
            case "elige": con(h -> h.hz.elige((int) n)); break;
            case "zoom": zoom(n); break;
            case "tapas": tapas(c, b.getBoolean("si", true)); break;
            case "hora": con(h -> h.hora(s > 0 ? s : 6)); break;
            case "limpio": { final boolean si = b.getBoolean("si", true); Ajustes.limpio(c, si); con(h -> h.limpio = si); break; }
            case "aviso": { final String q = txt(b, "titulo", 80); con(h -> h.aviso(q, t)); break; }
            case "ayuda": { String[] l = b.getStringArray("lineas"); final String[] li = l == null ? new String[0] : l; con(h -> h.ayuda(t, li, s > 0 ? s : 12)); break; }
            default: return false;
        }
        return true;
    }
    private static String txt(Bundle b, String k, int max) { String s = b.getString(k); return s == null ? "" : s.length() > max ? s.substring(0, max) : s; }

    // ── La voz propia: solo para lo que no puede esperar a Nexa ──
    private static TextToSpeech voz; private static volatile boolean vozLista; private static volatile String espera;
    static synchronized void prepararVoz(Context c) { if (voz != null) return; voz = new TextToSpeech(c.getApplicationContext(), e -> { vozLista = e == TextToSpeech.SUCCESS; if (vozLista) { TextToSpeech v = voz; if (v != null) v.setLanguage(new Locale("es", "CO")); String s = espera; espera = null; if (s != null) decir(s); } }); }
    static void decir(String s) { TextToSpeech v = voz; Log.i(TAG, "voz: " + s); if (v == null || !vozLista) { espera = s; return; } v.speak(s, TextToSpeech.QUEUE_FLUSH, null, "los"); }
}
