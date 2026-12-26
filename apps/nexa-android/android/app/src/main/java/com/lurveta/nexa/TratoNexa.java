package com.lurveta.nexa;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

/**
 * 0.7, lámina 13-5: el horario de «Contesto por ti» y el trato de cada quien. Todo queda en el teléfono; el trato va al servidor solo
 * mientras contesta. El horario lo pone la persona con su «sí», y «ya volví» lo salta por ese día. Lo que se entiende, en Trato.java.
 */
final class TratoNexa {
    private TratoNexa() {}
    static final String SUENA = "com.lurveta.nexa.CONTESTO_SUENA"; private static final String TAG = "ManosNexa", TIPO = "ausencia"; private static final int ALARMA = 7480;
    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences("nexa_ausencia", Context.MODE_PRIVATE); }
    private static TimeZone tz() { return TimeZone.getDefault(); }
    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho(TIPO, true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho(TIPO, false, t); }

    static Map<String, Trato.T> tratos(Context c) { return Trato.leer(p(c).getString("tratos", "")); }
    private static void tratos(Context c, Map<String, Trato.T> m) { p(c).edit().putString("tratos", Trato.guardar(m)).apply(); }
    static Map<String, String> grupos(Context c) { Map<String, String> m = new LinkedHashMap<>(); for (String x : p(c).getString("grupos", "").split("\n")) { int t = x.indexOf('\t'); if (t > 0) m.put(x.substring(0, t), x.substring(t + 1)); } return m; }
    static Trato.H horario(Context c) { return Trato.H.leer(p(c).getString("horario", "")); }

    // ── Lo que viaja al servidor, solo mientras contesta ─────────────────────────
    private static JSONObject json(Trato.T t) throws Exception { return new JSONObject().put("usted", t.usted).put("corto", t.corto).put("carino", t.carino).put("recado", t.recado).put("dato", t.dato); }
    /** El de este chat de Business, o null si es el de siempre. */
    static JSONObject para(Context c, String titulo, boolean familia) { Trato.T t = Trato.para(titulo, tratos(c), grupos(c), familia); try { return t == null ? null : json(t); } catch (Exception e) { return null; } }
    /** Los del chat de Lurveta: la gente nueva y quienes tienen su usuario dicho («en Lurveta, Laura es laura_99»). */
    static JSONArray enLurveta(Context c) {
        JSONArray l = new JSONArray(); Map<String, Trato.T> m = tratos(c); Map<String, String> g = grupos(c);
        try { if (m.containsKey(Trato.NUEVOS)) l.put(json(m.get(Trato.NUEVOS)).put("usuario", "*")); for (Map.Entry<String, String> e : ContestoNexa.enLurveta(c).entrySet()) { Trato.T t = Trato.para(e.getKey(), m, g, true); if (t != null) l.put(json(t).put("usuario", e.getValue()).put("nombre", ContestoNexa.nombre(e.getKey()))); } } catch (Exception e) { Registro.w(TAG, "trato", e); }
        return l;
    }

    // ── El horario ───────────────────────────────────────────────────────────────
    static void programar(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); PendingIntent pi = PendingIntent.getBroadcast(c, ALARMA, new Intent(c, RecordatorioAviso.class).setAction(SUENA), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Trato.H h = horario(c); long ahora = System.currentTimeMillis(), t = 0; if (h != null && h.on) { long a = h.hasta(ahora, tz()), b = h.proxima(ahora, tz()); t = a > 0 && toca(c, h, ahora) ? ahora + 3000 : b; Ausencia x = ContestoNexa.estado(c); if (x.encendida && x.hasta > ahora && (t == 0 || x.hasta < t)) t = x.hasta + 1000; }
        try { if (t == 0) am.cancel(pi); else if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); } catch (Exception e) { Registro.w(TAG, "contesto: no se pudo programar el horario", e); }
    }
    private static boolean toca(Context c, Trato.H h, long ahora) { long f = h.hasta(ahora, tz()); return h.on && f > 0 && !ContestoNexa.encendida(c) && p(c).getLong("salto", 0) < f; }
    /** «Ya volví» dentro del horario: por hoy ya no vuelve a empezar. */
    static void salta(Context c) { Trato.H h = horario(c); long f = h == null ? 0 : h.hasta(System.currentTimeMillis(), tz()); if (f > 0) { p(c).edit().putLong("salto", f).apply(); programar(c); } }
    static void alSonar(final Context c) {
        final Context app = c.getApplicationContext(); final long ahora = System.currentTimeMillis(); final Ausencia x = ContestoNexa.estado(app); final Trato.H h = horario(app);
        if (x.encendida && ahora > x.hasta) ContestoNexa.vigilar(app, true);
        if (h == null || !toca(app, h, ahora)) { programar(app); return; }
        final long f = h.hasta(ahora, tz()); final boolean[] k = ContestoNexa.canales(app); Registro.i(TAG, "contesto: empieza su horario");
        new Thread(() -> {
            String e = ContestoNexa.encender(app, f, false, k[0], k[1]); if (e != null) { p(app).edit().putLong("salto", f).apply(); Registro.w(TAG, "contesto: el horario no pudo empezar"); ContestoNexa.notificar(app, 41500, "Hoy no pude empezar a contestar por ti", e + ".", false); }
            else ContestoNexa.notificar(app, 41500, "Contesto por ti hasta " + Trato.hora(h.fin), "Es tu horario. Di «ya volví» para parar.", false); programar(app);
        }).start();
    }

    // ── Lo que se pide ───────────────────────────────────────────────────────────
    static boolean es(String accion) { return accion.matches("horario|trato|trato_ver|trato_quitar|grupo"); }
    static ManosNexa.Hecho hacer(ManosNexa m, JSONObject a) {
        String accion = a.optString("accion"), que = a.optString("que"); long ahora = System.currentTimeMillis(); Trato.H h = horario(m);
        if (accion.equals("trato_ver")) { m.proxima = pagina(m, h, false); return si(resumen(m, h, ahora)); }
        if (accion.equals("grupo")) {
            Map<String, String> g = grupos(m); String gr = a.optString("grupo"); StringBuilder q = new StringBuilder(); for (String x : a.optString("quien").split(" y |, ?")) { String k = Ausencia.clave(x.replaceAll("^(?:que|nexa) ", "")); if (k.isEmpty()) continue; if (gr.isEmpty()) g.remove(k); else g.put(k, gr); q.append(q.length() == 0 ? "" : " y ").append(ContestoNexa.nombre(k)); }
            StringBuilder b = new StringBuilder(); for (Map.Entry<String, String> e : g.entrySet()) b.append(e.getKey()).append('\t').append(e.getValue()).append('\n'); p(m).edit().putString("grupos", b.toString()).apply(); alDia(m); Trato.T t = tratos(m).get("g:" + gr);
            return si(gr.isEmpty() ? "Listo, " + q + " ya no va con ese grupo." : "Listo, " + q + " va con tus " + Trato.nombre("g:" + gr).toLowerCase() + (t == null ? ". Dime cómo les hablo, por ejemplo «a los " + Trato.nombre("g:" + gr).toLowerCase() + " solo recíbeles el recado»." : ": " + baja(t.como()) + "."));
        }
        if (accion.equals("trato_quitar")) { Map<String, Trato.T> t = tratos(m); String k = a.optString("quien"); boolean estaba = t.remove(k) != null; tratos(m, t); alDia(m); return si(estaba ? "Listo, " + Trato.aQuien(k) + " como siempre." : Trato.aQuien(k).substring(0, 1).toUpperCase() + Trato.aQuien(k).substring(1) + " ya le hablaba como siempre."); }
        if (accion.equals("horario") && !que.matches("quitar|apagar") || accion.equals("trato")) { String falta = LuegoNexa.sinPlan(m, "contesto_fino", "El horario y el trato para cada quien vienen con Avanzado. Lo demás de «Contesto por ti» sigue igual.", "No pude mirar tu plan ahora. Inténtalo en un momento."); if (falta != null) { if (falta.contains("Avanzado")) m.proxima = PanelNexa.Tarjeta.hoja("Eso viene con Avanzado", "", "", "", falta, "Lo digo una vez y no insisto.", new String[] { "Ver Avanzado", "Ahora no" }, new String[] { "ver avanzado", "no" }, 54); return no(falta); } }
        if (accion.equals("trato")) {
            Map<String, Trato.T> t = tratos(m); String k = a.optString("quien"); if (!t.containsKey(k) && t.size() >= Trato.MAX) return no("Ya tienes " + Trato.MAX + " tratos distintos. Quita uno y pongo este.");
            Trato.T x = t.get(k); if (x == null) { x = Trato.leer(k, "", ""); t.put(k, x); } x.suma(Trato.leer(k, a.optString("t"), a.optString("dato"))); tratos(m, t); alDia(m); Registro.i(TAG, "contesto: trato guardado, van " + t.size());
            String q = Trato.aQuien(k), d = x.recado ? "Listo, " + q + " solo " + (k.equals(Trato.NUEVOS) || k.startsWith("g:") ? "les" : "le") + " recibo el recado." : "Listo, " + q + ": " + baja(x.como()) + "."; if (!x.dato.isEmpty() && !a.optString("dato").isEmpty()) d += " Si preguntan, digo tal cual: «" + x.dato + "».";
            m.proxima = pagina(m, h, false); return si(d + (h == null && !ContestoNexa.encendida(m) ? " Vale cuando conteste por ti." : ""));
        }
        // El horario
        if (que.equals("cual")) { m.esperarDe("trato", "cual", ""); return si("¿Qué cambio? Dime, por ejemplo, «de 9 a 5 de lunes a viernes» o «a Laura háblale de tú»."); }
        if (que.matches("quitar|apagar")) { if (h == null) return si("No tenías horario para contestar por ti."); if (que.equals("quitar")) p(m).edit().remove("horario").remove("salto").apply(); else { h.on = false; poner(m, h); } programar(m); if (que.equals("apagar")) m.proxima = pagina(m, h, false); return si(que.equals("quitar") ? "Listo, quité el horario. Contesto por ti solo cuando me lo pidas." : "Listo, el horario queda apagado. Di «prende el horario» y vuelve."); }
        if (que.equals("prender")) { if (h == null) { m.esperarDe("trato", "cual", ""); return si("¿De qué hora a qué hora, y qué días?"); } h.on = true; p(m).edit().remove("salto").apply(); poner(m, h); programar(m); m.proxima = pagina(m, h, false); return si("Listo, contesto por ti " + Trato.cerrado(h, ahora, tz())); }
        Trato.H n = h;
        if (que.matches("sin|con")) { if (h == null || h.unDia > 0) { m.esperarDe("trato", "cual", ""); return si("Todavía no tienes horario. ¿De qué hora a qué hora contesto, y qué días?"); } int d = a.optInt("dias"); n = Trato.H.leer(h.guardar()); n.dias = que.equals("sin") ? n.dias & ~d : n.dias | d; if (n.dias == 0) return si("Con eso no queda ningún día. Di «quita el horario» si ya no lo quieres."); }
        else n = Trato.H.leer(a.optString("h")); if (n == null) return no("No entendí la hora. Dime, por ejemplo, «contesta por mí de 8 a 6 de lunes a sábado».");
        String can = a.optString("canales"); boolean[] k = ContestoNexa.canales(m); if (can.equals("business")) k = new boolean[] { true, false }; else if (can.equals("lurveta")) k = new boolean[] { false, true };
        if (!a.optBoolean("ok")) {      // va a escribirle a otras personas en su nombre: se dice entero y se pregunta una vez
            try { m.esperarDe("trato", "si", new JSONObject().put("tipo", TIPO).put("accion", "horario").put("que", "poner").put("h", n.guardar()).put("canales", can).put("ok", true).toString()); } catch (Exception e) { return no("No pude guardarlo."); }
            m.proxima = pagina(m, n, true); return si("Contesto por ti " + donde(k) + ", " + Trato.dicho(n, ahora, tz()) + ", y al terminar te cuento. ¿Lo dejo así?");
        }
        if (k[0]) { ManosNexa.Hecho f = m.sinAccesoAMensajes(TIPO); if (f != null) return f; } if (!can.isEmpty()) ContestoNexa.canales(m, k[0], k[1]);
        n.on = true; p(m).edit().remove("salto").apply(); poner(m, n); ContestoNexa.vista(m); programar(m); Registro.i(TAG, "contesto: horario puesto (" + n.guardar() + ")"); boolean ya = n.hasta(ahora, tz()) > 0; return si("Listo. " + (ya ? "Empiezo ya, porque estás en ese horario. " : "") + "Di «ya volví» cuando quieras que pare.");
    }
    private static void poner(Context c, Trato.H h) { p(c).edit().putString("horario", h.guardar()).apply(); }
    private static String baja(String t) { return Ausencia.minuscula(t); }
    private static String donde(boolean[] k) { return k[0] && k[1] ? "en WhatsApp Business y en Lurveta" : k[0] ? "solo en WhatsApp Business" : "solo en Lurveta"; }
    /** Contestando ya: lo que cambió vale desde ahora. Con lo de la espera de la app, no se bloquea nada. */
    private static void alDia(final ManosNexa m) { final Ausencia x = ContestoNexa.estado(m); if (x.encendida && x.lurveta) new Thread(() -> ContestoNexa.encender(m, x.hasta, x.hastaVolver, x.business, x.lurveta)).start(); }
    private static String resumen(ManosNexa m, Trato.H h, long ahora) {
        StringBuilder b = new StringBuilder(h == null ? "No tienes horario: contesto por ti cuando me lo pides." : h.on ? "Contesto por ti " + Trato.cerrado(h, ahora, tz()) : "Tu horario está apagado."); Map<String, Trato.T> t = tratos(m); if (t.isEmpty()) return b.append(" A todos les hablo como siempre.").toString();
        for (Trato.T x : t.values()) b.append(" ").append(x.nombre).append(": ").append(baja(x.como())).append("."); return b.toString();
    }

    /** La lámina 13-5: el horario con su interruptor, cómo le habla a cada quien y «Cambiarlo hablando». */
    private static PanelNexa.Tarjeta pagina(final ManosNexa m, final Trato.H h, final boolean preguntar) {
        final Map<String, Trato.T> t = tratos(m); final long ahora = System.currentTimeMillis(); final boolean[] k = ContestoNexa.canales(m); final java.util.List<Trato.T> l = new java.util.ArrayList<>(t.values());
        return PanelNexa.Tarjeta.pagina("contesto por ti, horario", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).abajo(700); g.cabCampana("Contesto por ti"); String d = donde(k); g.P(24, 136, d.substring(0, 1).toUpperCase() + d.substring(1) + (h == null ? ", cuando me lo pidas." : ", solo en el horario que digas."), false, 18, Tema.GR, 342, 26, 'l');
            g.R(24, 186, 342, 72, 24, Tema.CA); if (h == null) { g.T(46, 218, "Sin horario", true, 20, Tema.CR, 'l'); g.T(46, 241, "«De 8 a 6, de lunes a sábado»", false, 15.5f, Tema.GR, 'l'); } else { String q = Trato.cuando(h, ahora, tz()); g.T(46, 218, Trato.deHoras(h), true, 20, Tema.CR, 'l'); g.T(46, 241, q.substring(0, 1).toUpperCase() + q.substring(1), false, 15.5f, Tema.GR, 'l'); g.inter(296, 222, preguntar || h.on, preguntar ? "sí" : h.on ? "apaga el horario" : "prende el horario"); }
            g.T(24, 304, "Cómo le hablo a cada quien", true, 17, Tema.AM, 'l'); float y = 322; if (l.isEmpty()) { g.R(24, y, 342, 72, 24, Tema.CA); g.T(46, y + 32, "A todos", true, 19, Tema.CR, 'l'); g.T(46, y + 55, "Como siempre", false, 15.5f, Tema.GR, 'l'); y += 80; }
            for (int i = 0; i < l.size() && i < 3; i++) { Trato.T x = l.get(i); g.R(24, y, 342, 72, 24, Tema.CA); g.T(46, y + 32, i == 2 && l.size() > 3 ? x.nombre + " y " + (l.size() - 3) + " más" : x.nombre, true, 19, Tema.CR, 'l'); g.T(46, y + 55, x.como(), false, 15.5f, Tema.GR, 'l'); y += 80; }
            g.P(24, y + 30, "Al terminar te cuento a quién le contesté y qué quedó pendiente.", false, 16, Tema.GR, 342, 23, 'l'); if (preguntar) g.dos(744, "Déjalo así", "Cambiar algo", 68, "sí", "cambiar algo"); else g.botonMic(744, 68, "Cambiarlo hablando", "cambiarlo hablando"); return g;
        });
    }

    // ── Lo que contesta a lo que Nexa preguntó ───────────────────────────────────
    /** null: era un pedido nuevo. */
    static String respuesta(ManosNexa m, JSONObject e, String t, String l) {
        String falta = e.optString("falta"); if (l.matches("^(?:no|nada|cancela|cancelar|olvidalo|dejalo|ya no|mejor no|asi no)\\b.{0,20}$")) return decir("si".equals(falta) ? "Listo, no lo puse." : "Listo, queda como estaba.");
        if ("si".equals(falta) && l.matches("^(?:si|claro|dale|hazlo|hagale|listo|ok|okay|bueno|de una|perfecto|esta bien|dejalo asi|asi esta bien|asi|correcto|adelante)\\b.{0,30}$")) return "[" + e.optString("texto") + "]";
        if (l.matches("^(?:cambiar algo|cambiarlo|cambialo|otra hora|otro horario|cambia algo)$")) return "[" + Ordenes.paso(TIPO, "accion", "horario", "que", "cual") + "]";
        long ahora = System.currentTimeMillis(); String o = Trato.entender(t, ahora, tz()); if (o == null) { String q = l.replaceAll("^(?:mejor|que sea|ponlo|pon|entonces|si pero|no mejor) ", ""); if (Trato.rango(q) != null) {
            o = Trato.entender("contesta por mí " + q, ahora, tz());
            // «Mejor de 8 a 6»: cambia la hora, no los días que ya había dicho
            if (o != null && "si".equals(falta) && Trato.dias(q) == 0) try { Trato.H antes = Trato.H.leer(new JSONObject(e.optString("texto")).optString("h")), h = Trato.H.leer(new JSONObject(o).optString("h")); if (antes != null && h != null && h.unDia == 0) { h.dias = antes.dias; h.unDia = antes.unDia; o = new JSONObject(o).put("h", h.guardar()).toString(); } } catch (Exception x) { /* queda como la dijo */ }
        } else if ("si".equals(falta) && Trato.dias(q) != 0) try { Trato.H h = Trato.H.leer(new JSONObject(e.optString("texto")).optString("h")); if (h != null) { h.dias = Trato.dias(q); h.unDia = 0; o = Ordenes.paso(TIPO, "accion", "horario", "que", "poner", "h", h.guardar(), "canales", ""); } } catch (Exception x) { /* un pedido nuevo */ } }
        return o == null ? null : "[" + o + "]";
    }
    private static String decir(String t) { return "[" + Ordenes.paso("decir", "texto", t) + "]"; }
}
