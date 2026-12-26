package com.lurveta.nexa;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.TimeZone;

/**
 * 0.7, lámina 13-4: la publicación queda armada en el celular y, a su hora, Nexa la muestra y pregunta. Nunca sale sola: sin el «sí»
 * de ese momento se queda guardada. No se sube nada antes de tiempo. Lo que se entiende, en Luego.java.
 */
final class LuegoNexa {
    private LuegoNexa() {}
    static final String SUENA = "com.lurveta.nexa.LUEGO_SUENA";
    private static final String TAG = "ManosNexa", CANAL = "creador";
    private static final int ALARMA = 7470, AVISO = 7471;

    // ── Lo guardado ──────────────────────────────────────────────────────────
    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences(CreadorNexa.ARCHIVO, Context.MODE_PRIVATE); }
    static List<Luego.P> leer(Context c) {
        List<Luego.P> l = new ArrayList<>();
        try { JSONArray a = new JSONArray(p(c).getString("luego", "[]")); for (int i = 0; i < a.length(); i++) { JSONObject x = a.getJSONObject(i); Luego.P q = new Luego.P(); q.id = x.optString("id"); q.cuando = x.optLong("cuando"); q.pub = x.getJSONObject("pub").toString(); q.titulo = titulo(x.getJSONObject("pub")); q.avisada = x.optBoolean("avisada"); l.add(q); } }
        catch (Exception e) { Registro.w(TAG, "luego: guardado a medias", e); }
        Collections.sort(l, (a, b) -> Long.compare(a.cuando, b.cuando)); return l;
    }
    private static void guardar(Context c, List<Luego.P> l) {
        JSONArray a = new JSONArray(); try { for (Luego.P q : l) a.put(new JSONObject().put("id", q.id).put("cuando", q.cuando).put("pub", new JSONObject(q.pub)).put("avisada", q.avisada)); } catch (Exception e) { Registro.w(TAG, "luego: no se pudo guardar", e); return; }
        p(c).edit().putString("luego", a.toString()).apply(); programar(c);
    }
    private static String titulo(JSONObject pub) { JSONObject b = pub.optJSONObject("borrador"); return b == null ? "" : b.optString("title"); }

    static void programar(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); long t = -1; for (Luego.P q : leer(c)) if (!q.avisada && (t < 0 || q.cuando < t)) t = q.cuando; 
        long ahora = System.currentTimeMillis(); if (t > 0 && t < ahora) t = ahora + 25000;      // se pasó con el celular apagado: unos segundos, para que las manos de Nexa ya estén arriba
        PendingIntent pi = PendingIntent.getBroadcast(c, ALARMA, new Intent(c, RecordatorioAviso.class).setAction(SUENA), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try { if (t < 0) am.cancel(pi); else if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); }
        catch (Exception e) { Registro.w(TAG, "luego: no se pudo programar", e); }
    }

    // ── A su hora ────────────────────────────────────────────────────────────────
    static void alSonar(Context c) {
        List<Luego.P> l = leer(c); long ahora = System.currentTimeMillis(); int despues = 0; Luego.P toca = null; for (Luego.P q : l) if (!q.avisada && q.cuando <= ahora + 1500) { if (toca == null) { q.avisada = true; toca = q; } else q.cuando = Math.max(q.cuando, ahora + 120000L * ++despues); }      // de a una: la otra se pregunta dos minutos después
       
        guardar(c, l); if (toca == null) return; Registro.i(TAG, "luego: llegó la hora de una publicación");
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Lo tuyo en Lurveta", NotificationManager.IMPORTANCE_DEFAULT));
            PendingIntent abrir = PendingIntent.getActivity(c, 10, new Intent(c, MainActivity.class).putExtra("abrir", "creador:luego").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            nm.notify(AVISO, nota(c, "¿Publico «" + toca.titulo + "»?", "La dejaste para " + Luego.para(toca.cuando, ahora, TimeZone.getDefault()) + ". Sin tu «sí» no sale.").setContentIntent(abrir).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(nota(c, "Nexa", "Desbloquea para verlo").build()).build());
        } catch (Exception e) { Registro.w(TAG, "luego: no se pudo notificar", e); }
        ManosNexa m = ManosNexa.viva; if (m != null && m.callado()) return;
        if (m == null || m.cerrado()) { pendiente = toca.id; pendienteHasta = ahora + 12 * 3600000L; return; }
        preguntar(m, toca, ahora - toca.cuando < 10 * 60000L);
    }
    /** Pruebas: como si ya fuera la hora de la primera. */
    static void pruebaYa(Context c) { List<Luego.P> l = leer(c); if (l.isEmpty()) return; l.get(0).cuando = System.currentTimeMillis() + 1200; l.get(0).avisada = false; guardar(c, l); alSonar(c); }
    private static Notification.Builder nota(Context c, String titulo, String texto) { return (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c)).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle(titulo).setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)); }
    private static volatile String pendiente = ""; private static volatile long pendienteHasta;
    /** Al desbloquear: la que llegó a su hora con el celular bloqueado se pregunta una vez. */
    static void alVolver(ManosNexa m) {
        if (m.cerrado()) return;
        String id = pendiente; pendiente = ""; if (id.isEmpty() || System.currentTimeMillis() > pendienteHasta || m.callado()) return;
        for (Luego.P q : leer(m)) if (q.id.equals(id)) { preguntar(m, q, false); return; }
    }
    private static void preguntar(ManosNexa m, Luego.P q, boolean enPunto) {
        String son = Luego.son(enPunto ? System.currentTimeMillis() : q.cuando, TimeZone.getDefault());
        try { m.preguntarCuandoPueda((enPunto ? son + ". " : "") + "¿Publico «" + q.titulo + "»? " + (enPunto ? "" : "La dejaste para " + Luego.para(q.cuando, System.currentTimeMillis(), TimeZone.getDefault()) + ". ") + "Dime sí, o a qué hora.", hoja(q, enPunto ? son : "La dejaste lista"), marca(q)); }
        catch (Exception e) { Registro.w(TAG, "luego", e); }
    }
    /** Lo que espera el «sí» de siempre, con la marca de cuál es, para quitarla de la lista cuando salga. */
    private static JSONObject marca(Luego.P q) throws Exception { return new JSONObject(q.pub).put("luego", q.id); }
    private static PanelNexa.Tarjeta hoja(Luego.P q, String cabeza) {
        boolean portada = false; try { portada = !new JSONObject(q.pub).getJSONObject("borrador").optString("portadaRuta").isEmpty(); } catch (Exception e) { /* sin portada */ }
        return PanelNexa.Tarjeta.hoja(cabeza, "", "¿Publico «" + q.titulo + "»?", "", "", "La dejaste para " + Luego.para(q.cuando, System.currentTimeMillis(), TimeZone.getDefault()) + ". Sin tu «sí» no sale.", new String[] { "Sí, publícala", "Más tarde" }, new String[] { "sí", "más tarde" }, 52).fila(q.titulo, portada ? "Listo, con portada y archivo" : "Listo, con su archivo");
    }

    // ── Lo que se pide ───────────────────────────────────────────────────────────
    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho("luego", true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho("luego", false, t); }

    /** Ya publicada, o descartada: sale de la lista. */
    static void salio(Context c, String id) { if (id.isEmpty()) return; List<Luego.P> l = new ArrayList<>(); for (Luego.P q : leer(c)) if (!q.id.equals(id)) l.add(q); guardar(c, l); }

    /** La deja para esa hora. `pub` es lo que esperaba el «sí»; si ya estaba guardada, solo se le cambia la hora. */
    static ManosNexa.Hecho dejar(ManosNexa m, JSONObject pub, long cuando) {
        long ahora = System.currentTimeMillis(); if (cuando < ahora + 30000) return no("Esa hora ya pasó. ¿A qué hora la dejo?");
        String id = pub.optString("luego"); List<Luego.P> l = leer(m); Luego.P q = null; for (Luego.P x : l) if (!id.isEmpty() && x.id.equals(id)) q = x;
        if (q == null) {
            String falta = sinPlan(m); if (falta != null) { m.publicarGuardada(pub); m.proxima = PanelNexa.Tarjeta.hoja("Eso viene con Avanzado", "", "", "", "Dejar una publicación para una hora viene con Avanzado. Publicarla ahora es gratis.", "Lo digo una vez y no insisto.", new String[] { "Ver Avanzado", "Ahora no" }, new String[] { "ver avanzado", "no" }, 54); return si(falta); }
            if (l.size() >= Luego.MAX) return no("Ya tienes " + Luego.MAX + " para más tarde. Publica o quita una y dejo esta.");
            q = new Luego.P(); q.id = Long.toString(ahora, 36); JSONObject limpio; try { limpio = new JSONObject(pub.toString()); limpio.remove("luego"); } catch (Exception e) { return no("No pude guardarla."); } q.pub = limpio.toString(); q.titulo = titulo(limpio); l.add(q);
        }
        q.cuando = cuando; q.avisada = false; guardar(m, l); Registro.i(TAG, "luego: queda para una hora, van " + l.size());
        return si("Listo, dejo «" + q.titulo + "» para " + Luego.dicho(cuando, ahora, TimeZone.getDefault()).replaceFirst("^hoy ", "hoy ") + ". A esa hora te pregunto: sin tu «sí» no sale.");
    }
    static ManosNexa.Hecho hacer(ManosNexa m, JSONObject a) {
        List<Luego.P> l = leer(m); long ahora = System.currentTimeMillis(); TimeZone tz = TimeZone.getDefault(); String que = a.optString("que");
        try {
            if (que.equals("lista") || l.isEmpty() && !que.equals("nada")) return si(Luego.lista(l, ahora, tz));
            if (que.equals("nada")) return si("Dime qué archivo publico y a qué hora, por ejemplo «publica musicor.apk a las 6 de la tarde».");
            Luego.P q = a.has("id") ? null : Luego.cual(l, a.optString("de")); if (a.has("id")) for (Luego.P x : l) if (x.id.equals(a.optString("id"))) q = x;
            if (q == null) { m.esperarDe("luego", "cual", a.toString()); return si(Luego.lista(l, ahora, tz).replaceFirst(" A la hora te pregunto.*", "") + " ¿Cuál?"); }
            if (que.equals("quitar")) { salio(m, q.id); return si("Listo, «" + q.titulo + "» ya no se publica. El archivo sigue en tu celular."); }
            if (que.equals("mover")) return dejar(m, marca(q), a.optLong("cuando"));
            if (que.equals("ya")) { m.publicarGuardada(marca(q)); m.proxima = hoja(q, "La dejaste lista"); return si("¿Publico «" + q.titulo + "» ahora?"); }
        } catch (Exception e) { Registro.w(TAG, "luego", e); }
        return no("No pude hacer eso ahora.");
    }
    /** null si el plan lo trae; si no, lo que se dice. En la versión de prueba no hay planes. */
    private static String sinPlan(ManosNexa m) { return sinPlan(m, "publicar_luego", "Dejar una publicación para una hora viene con Avanzado. Publicarla ahora es gratis: di «publícala».", "No pude mirar tu plan ahora. Si quieres, la publico de una vez."); }
    static String sinPlan(ManosNexa m, String funcion, String falta, String fallo) {
        if (!BuildConfig.PUBLICA) return null;
        Red.Respuesta r = Red.pedir(m, "GET", "/nexus/app/plan", null, 12000); if (r.status != 200) return fallo;
        JSONArray f = r.json.optJSONArray("funciones"); for (int i = 0; f != null && i < f.length(); i++) { JSONObject x = f.optJSONObject(i); if (x != null && funcion.equals(x.optString("id")) && x.optBoolean("incluida")) return null; }
        return falta;
    }
}
