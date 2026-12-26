package com.lurveta.nexa;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.provider.CalendarContract;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

/**
 * Lurveta OS como inicio de este celular (apps/lurveta-os-inicio). Va dentro de esta app, en otro proceso y SOLO en la versión de prueba:
 * en la pública todo lo de aquí se queda sin hacer nada y su APK no trae la pantalla. Contrato: apps/lurveta-os-inicio/LEEME.md.
 *
 * Con el inicio al frente, lo que Nexa oye, piensa y contesta se dibuja allá y la burbuja se esconde; al salir, la burbuja vuelve.
 * Los avisos y lo de hoy se mandan por dentro del celular, no se guardan y nunca llevan códigos ni nada de los bancos.
 */
final class InicioNexa {
    private InicioNexa() {}
    interface Quien { void toque(); void cancelar(); void elige(int n, String texto); void leer(String texto); void frente(boolean si); boolean oye(); String[] mira(android.graphics.Bitmap foto); }
    private static final String TAG = "ManosNexa";
    private static final int ORDEN = 1, HOLA = 2, ADIOS = 3, DEL_INICIO = 10;
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static volatile Messenger inicio; private static volatile Quien quien; private static volatile Context app;
    private static ServiceConnection hilo; private static boolean enlazado; private static volatile boolean alFrente;
    /** «Cámara con la mano» le habla a Nexa por este mismo puente, y al abrirse el inicio deja de estar al frente: se espera un rato. */
    private static volatile long camaraHasta; private static final long RATO = 10 * 60_000L;
    private static boolean conCamara() { return android.os.SystemClock.elapsedRealtime() < camaraHasta; }
    private static void espera() { if (OrdenInicio.hayMano) camaraHasta = android.os.SystemClock.elapsedRealtime() + RATO; }

    /** ¿El inicio está delante? Lo dice él mismo. */
    static boolean alFrente() { return !BuildConfig.PUBLICA && alFrente; }

    /** Mira si el inicio viene en esta app y si es el que abre el botón de inicio. */
    static void mirar(Context c) {
        if (!BuildConfig.PUBLICA) {
            boolean hay = false, puesto = false;
            try { c.getPackageManager().getActivityInfo(new ComponentName(c, "com.lurveta.os.InicioActivity"), 0); hay = true; } catch (Exception e) { /* esta compilación no lo trae */ }
            if (hay) try { ResolveInfo r = c.getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY); puesto = r != null && r.activityInfo != null && c.getPackageName().equals(r.activityInfo.packageName); } catch (Exception e) { /* sin saberlo, no está puesto */ }
            OrdenInicio.hay = hay; OrdenInicio.puesto = puesto; OrdenInicio.hayMano = hay && MANO(c).resolveActivity(c.getPackageManager()) != null;
        }
    }

    private static Intent MANO(Context c) { return new Intent("com.lurveta.os.MANO").setPackage(c.getPackageName()); }

    /** Se llama al encender las manos y cada vez que empieza a oír. Si no es el inicio, no se gasta memoria en despertarlo. */
    static void conectar(Context c, Quien q) {
        if (!BuildConfig.PUBLICA) { if (q != null) quien = q; mirar(c); if (OrdenInicio.puesto || conCamara()) enlazar(c); else if (!alFrente) soltar(c); }
    }
    private static synchronized void enlazar(Context c0) {
        if (!BuildConfig.PUBLICA) {
            if (enlazado) return; final Context c = c0.getApplicationContext(); app = c;
            hilo = new ServiceConnection() {
                @Override public void onServiceConnected(ComponentName n, IBinder b) { Messenger m = new Messenger(b); try { Message x = Message.obtain(null, HOLA); x.replyTo = OYE; m.send(x); inicio = m; Registro.i(TAG, "inicio: conectado"); refrescar(true); } catch (Exception e) { Registro.w(TAG, "inicio: no saludó", e); } }
                @Override public void onServiceDisconnected(ComponentName n) { inicio = null; frente(false); Registro.i(TAG, "inicio: se cayó; Nexa sigue"); }
                @Override public void onBindingDied(ComponentName n) { onServiceDisconnected(n); soltar(c); }
                @Override public void onNullBinding(ComponentName n) { soltar(c); }
            };
            try { enlazado = c.bindService(new Intent().setClassName(c, "com.lurveta.os.PuenteInicio"), hilo, Context.BIND_AUTO_CREATE); if (!enlazado) c.unbindService(hilo); } catch (Exception e) { enlazado = false; Registro.w(TAG, "inicio: no pude enlazar", e); }
        }
    }
    static synchronized void soltar(Context c) {
        if (!BuildConfig.PUBLICA) {
            Messenger g = inicio; if (g != null) try { g.send(Message.obtain(null, ADIOS)); } catch (Exception ignorada) { /* ya no estaba */ }
            inicio = null; frente(false); if (enlazado) try { c.getApplicationContext().unbindService(hilo); } catch (Exception ignorada) { /* ya suelto */ } enlazado = false;
        }
    }
    private static void frente(boolean si) { if (alFrente == si) return; alFrente = si; Quien q = quien; if (q != null) q.frente(si || conMano); }
    /** «Cámara con la mano» está delante: la burbuja se guarda y lo que Nexa dice sale solo en su ventana de allá, sin taparla. */
    private static volatile boolean conMano;
    static void camaraDelante(boolean si) { if (BuildConfig.PUBLICA || conMano == si) return; conMano = si; Registro.i(TAG, "inicio: la cámara con la mano " + (si ? "delante, dibuja ella" : "se fue")); Quien q = quien; if (q != null) q.frente(si || alFrente); }
    static boolean dibujaAlla() { return !BuildConfig.PUBLICA && (alFrente || conMano); }

    private static final Messenger OYE = new Messenger(new Handler(Looper.getMainLooper(), x -> {
        if (x.what != DEL_INICIO || x.sendingUid != android.os.Process.myUid()) return true;
        Bundle d = x.getData(); String op = d.getString("op", ""); Quien q = quien;
        switch (op) {
            case "inicio": frente(d.getBoolean("si")); Registro.i(TAG, "inicio: " + (alFrente ? "al frente" : "detrás")); if (alFrente) refrescar(false); else espera(); if (!alFrente && app != null) UI.postDelayed(() -> { if (!alFrente) conectar(app, null); }, 4000); break;
            case "toque": Registro.i(TAG, "inicio: tocó el micrófono"); if (q != null) q.toque(); break;
            case "cancelar": Registro.i(TAG, "inicio: cancelar"); if (q != null) q.cancelar(); break;
            case "elige": if (q != null) q.elige(d.getInt("n"), d.getString("texto", "")); break;
            case "leer": Registro.i(TAG, "inicio: pidió oír lo de hoy"); if (q != null) q.leer(d.getString("texto", "")); break;
            case "mira": mira(d.getString("foto", "")); break;
            default: break;
        }
        return true;
    }));

    /** La persona eligió la ventana de Nexa en «Cámara con la mano». La foto está en memoria, se lee una vez y no se guarda. */
    private static void mira(final String foto) {
        espera(); final Quien q = quien; final Context c = app; Registro.i(TAG, "inicio: pidió mirar al frente");
        if (q == null || c == null || !foto.equals("content://" + c.getPackageName() + ".ojo/foto")) { responde("fallar", "Nexa no está lista. Inténtalo otra vez."); return; }
        envia(b("pensar"));
        new Thread(() -> {
            android.graphics.Bitmap f = null; try (java.io.InputStream i = c.getContentResolver().openInputStream(Uri.parse(foto))) { f = android.graphics.BitmapFactory.decodeStream(i); } catch (Exception e) { Registro.w(TAG, "inicio: no pude leer la foto (" + e.getClass().getSimpleName() + ")"); }
            if (f == null) { responde("fallar", "No pude ver la foto. Inténtalo otra vez."); return; }
            try { String[] r = q.mira(f); responde(r[0], r[1]); } catch (RuntimeException e) { Registro.w(TAG, "inicio: no pude mirar", e); responde("fallar", "No pude mirar la foto ahora."); } finally { f.recycle(); }
        }, "nexa-mira").start();
    }
    private static void responde(String op, String texto) { Bundle x = b(op); x.putString("texto", texto); envia(x); Registro.i(TAG, "inicio: contestó a la cámara, " + op); }

    // ── Lo que se dibuja allá ──
    private static Bundle b(String op) { Bundle b = new Bundle(); b.putString("op", op); return b; }
    private static boolean envia(Bundle b) { Messenger g = inicio; if (g == null) return false; try { Message m = Message.obtain(null, ORDEN); m.setData(b); g.send(m); return true; } catch (Exception e) { inicio = null; return false; } }
    static void di(String op) { if (dibujaAlla()) envia(b(op)); }
    static void di(String op, String texto, double segundos) { if (!dibujaAlla()) return; Bundle x = b(op); x.putString("texto", texto); x.putDouble("segundos", segundos); envia(x); }
    static void nivel(double n) { if (!dibujaAlla()) return; Bundle x = b("nivel"); x.putDouble("n", n); envia(x); }
    static void preguntar(String q, String[] ops) { if (!dibujaAlla()) return; Bundle x = b("preguntar"); x.putString("titulo", "Nexa"); x.putString("texto", q); x.putStringArray("opciones", ops == null ? new String[0] : ops); envia(x); }
    /** ¿Está oyendo su nombre? Sin eso, el inicio no ofrece «Di «nexa»». */
    static void estado() { if (!BuildConfig.PUBLICA) { Quien q = quien; if (inicio == null || q == null) return; Bundle x = b("estado"); x.putBoolean("si", q.oye()); envia(x); } }

    // ── Los avisos y lo de hoy ──
    private static final Runnable REFRESCA = () -> refrescar(false);
    /** Llegó o se fue un aviso, o cambió un recordatorio. Junta los que lleguen seguidos. */
    static void cambio() { if (!BuildConfig.PUBLICA && inicio != null) { UI.removeCallbacks(REFRESCA); UI.postDelayed(REFRESCA, 500); } }
    private static void refrescar(final boolean todo) {
        final Context c = app; if (c == null || inicio == null) return; estado();
        new Thread(() -> { try { if (todo) vetadas(c); mensajes(); hoy(c); } catch (Throwable e) { Registro.w(TAG, "inicio: no pude mandarle lo de hoy"); } }, "nexa-inicio").start();
    }
    private static void vetadas(Context c) {
        List<String> l = new ArrayList<>(); PackageManager p = c.getPackageManager();
        for (ResolveInfo r : p.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) { String k = r.activityInfo.packageName; if (!l.contains(k) && (Vetadas.paquete(k) || Vetadas.nombre(String.valueOf(r.loadLabel(p))))) l.add(k); }
        Bundle x = b("vetadas"); x.putStringArray("paquetes", l.toArray(new String[0])); envia(x);
    }
    private static void mensajes() {
        Map<String, int[]> n = new LinkedHashMap<>(); List<String> quien = new ArrayList<>(), texto = new ArrayList<>();
        for (MensajesNexa.Vista v : MensajesNexa.activas()) {
            if (Vetadas.paquete(v.paquete)) continue;
            int[] k = n.computeIfAbsent(v.paquete, z -> new int[2]); k[0] += Math.max(1, v.cuantos); if (v.mensaje) k[1] = 1;
            // Un código o algo privado cuenta, pero no se escribe
            if (v.mensaje && !v.secreta && quien.size() < 2 && !v.titulo.isEmpty()) { quien.add(v.titulo); texto.add(Limites.enOtraPantalla(v.entero())); }
        }
        String[] a = new String[n.size()]; int[] q = new int[a.length]; boolean[] s = new boolean[a.length]; int i = 0;
        for (Map.Entry<String, int[]> e : n.entrySet()) { a[i] = e.getKey(); q[i] = e.getValue()[0]; s[i++] = e.getValue()[1] == 1; }
        Bundle x = b("mensajes"); x.putStringArray("app", a); x.putIntArray("n", q); x.putBooleanArray("chat", s); x.putStringArray("quien", quien.toArray(new String[0])); x.putStringArray("texto", texto.toArray(new String[0])); envia(x);
    }
    private static void hoy(Context c) {
        List<String> que = new ArrayList<>(), det = new ArrayList<>(); List<Double> hora = new ArrayList<>(); TimeZone tz = TimeZone.getDefault(); Map<Long, Boolean> suyos = new HashMap<>();
        Calendar f = Calendar.getInstance(tz); f.set(Calendar.HOUR_OF_DAY, 0); f.set(Calendar.MINUTE, 0); f.set(Calendar.SECOND, 0); f.set(Calendar.MILLISECOND, 0); long desde = f.getTimeInMillis(); f.add(Calendar.DAY_OF_YEAR, 1); long hasta = f.getTimeInMillis();
        for (Recordatorios.R r : RecordatoriosNexa.leer(c)) {
            if (r.evento != 0) suyos.put(r.evento, true); long t = r.sigue > 0 && r.repite.isEmpty() ? r.sigue : r.cita ? r.cuando : r.proximo(); if (t < desde || t >= hasta || r.texto.trim().isEmpty()) continue;
            que.add(mayus(r.texto)); hora.add(laHora(t, tz)); det.add(!r.repite.isEmpty() ? mayus(Repite.dicho(r.repite)) : r.cita ? "Cita" : r.pasos.isEmpty() ? "Recordatorio" : "Lo hago yo");
        }
        if (c.checkSelfPermission(android.Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED) {
            Uri u = Uri.withAppendedPath(CalendarContract.Instances.CONTENT_URI, desde + "/" + (hasta - 1));
            try (Cursor k = c.getContentResolver().query(u, new String[] { CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.ALL_DAY }, CalendarContract.Calendars.VISIBLE + "=1", null, CalendarContract.Instances.BEGIN + " ASC")) {
                while (k != null && k.moveToNext() && que.size() < 20) { String t = k.getString(1); long a = k.getLong(2); if (k.getInt(3) == 1 || suyos.containsKey(k.getLong(0)) || t == null || t.trim().isEmpty() || a < desde) continue; que.add(mayus(t)); hora.add(laHora(a, tz)); det.add("Calendario"); }
            } catch (Exception e) { Registro.w(TAG, "inicio: sin calendario"); }
        }
        double[] h = new double[hora.size()]; for (int i = 0; i < h.length; i++) h[i] = hora.get(i);
        Bundle x = b("hoy"); x.putStringArray("que", que.toArray(new String[0])); x.putDoubleArray("hora", h); x.putStringArray("detalle", det.toArray(new String[0])); envia(x);
    }
    private static String mayus(String s) { s = s == null ? "" : s.trim(); return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(new java.util.Locale("es", "CO")) + s.substring(1); }
    private static double laHora(long t, TimeZone tz) { Calendar k = Calendar.getInstance(tz); k.setTimeInMillis(t); return k.get(Calendar.HOUR_OF_DAY) + k.get(Calendar.MINUTE) / 60.0; }

    // ── Las órdenes ──
    /** Abre Lurveta OS. Abrirlo no lo pone de inicio: eso lo decide la persona allá, con la ventana de Android. */
    static boolean abrir(Context c) { return abrir(c, "inicio"); }
    /** `pantalla`: inicio, todas, hoy o ajustes. Va en el Intent: por el puente se perdía si el inicio todavía estaba arrancando. */
    private static boolean abrir(Context c, String pantalla) {
        if (!BuildConfig.PUBLICA) {
            mirar(c); if (!OrdenInicio.hay) return false; enlazar(c);
            try { c.startActivity(new Intent().setClassName(c, "com.lurveta.os.InicioActivity").putExtra("pantalla", pantalla).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; } catch (Exception e) { Registro.w(TAG, "inicio: no abrió", e); }
        }
        return false;
    }
    /** En qué está, para los ajustes: «» si esta versión no lo trae, «apagado» o «puesto». */
    static String como(Context c) { mirar(c); return !OrdenInicio.hay ? "" : OrdenInicio.puesto ? "puesto" : "apagado"; }

    static ManosNexa.Hecho hacer(Context c, String que) {
        final String t = "inicio_os";
        if (!BuildConfig.PUBLICA) {
            mirar(c); if (!OrdenInicio.hay) return new ManosNexa.Hecho(t, false, "Esta versión no trae Lurveta OS");
            if (que.equals("volver")) {
                // Se apaga desde aquí, sin depender de que el inicio conteste: si está dañado, igual se sale
                c.getPackageManager().setComponentEnabledSetting(new ComponentName(c, "com.lurveta.os.Casa"), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                Intent casa = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); if (alFrente) UI.postDelayed(() -> { try { c.startActivity(casa); } catch (Exception ignorada) { /* queda en la app que estaba */ } }, 350);
                UI.postDelayed(() -> conectar(c, null), 3000); return new ManosNexa.Hecho(t, true, "Volviste a tu inicio de siempre. Si quieres regresar, di «pon Lurveta OS»");
            }
            if (que.equals("mano")) {
                if (!OrdenInicio.hayMano) return new ManosNexa.Hecho(t, false, "Esta versión no trae la cámara con la mano");
                espera(); enlazar(c); try { c.startActivity(MANO(c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { Registro.w(TAG, "inicio: no abrió la cámara", e); return new ManosNexa.Hecho(t, false, "No pude abrir la cámara con la mano"); }
                return new ManosNexa.Hecho(t, true, "Aquí está la cámara con la mano. Toca «Empezar» y junta el pulgar y el índice para elegir");
            }
            boolean ya = OrdenInicio.puesto; if (!abrir(c, que.equals("poner") ? "ajustes" : que)) return new ManosNexa.Hecho(t, false, "No pude abrir Lurveta OS");
            switch (que) {
                case "poner": return new ManosNexa.Hecho(t, true, ya ? "Lurveta OS ya es tu inicio" : "Este es Lurveta OS. Toca «Usar como mi inicio» y Android te pregunta. Puedes volver al tuyo cuando quieras");
                case "todas": return new ManosNexa.Hecho(t, true, "Aquí están tus apps");
                case "hoy": return new ManosNexa.Hecho(t, true, "Esto es lo de hoy");
                case "ajustes": return new ManosNexa.Hecho(t, true, "Aquí cambias tu inicio");
                default: return new ManosNexa.Hecho(t, true, "Listo");
            }
        }
        return new ManosNexa.Hecho(t, false, "Eso no lo sé hacer todavía");
    }
}
