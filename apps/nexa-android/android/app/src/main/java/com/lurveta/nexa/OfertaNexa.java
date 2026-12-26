package com.lurveta.nexa;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 0.7: el único sitio por donde pasa una oferta de plan. Dice con qué plan viene, qué hace y qué sigue gratis, una vez, con «Ver Premium»
 * o «Ver Avanzado». Nunca en una emergencia, en una llamada, en una guía ni mientras le lee un chat: ahí solo «Ahora no puedo cambiar eso».
 */
final class OfertaNexa {
    private OfertaNexa() { }

    /** ¿Está en algo que una oferta no puede interrumpir? */
    static boolean callada(ManosNexa m) {
        if (EmergenciaNexa.enCurso || GuiaNexa.activa() || leyendo(m) || ayudando(m)) return true;
        String no = m.mensajeDiaEnContra(); return "en una llamada".equals(no) || "emergencia".equals(no);
    }
    /** Leyéndole un chat, o recién leído. La respuesta a un chat se puede dar hasta cinco minutos después, pero eso ya no es estar leyendo. */
    private static boolean leyendo(ManosNexa m) { return m.chatEnLectura() != null && MensajesNexa.leidoEn >= 0 && android.os.SystemClock.uptimeMillis() - MensajesNexa.leidoEn < 45000; }
    private static int enAyuda; private static long ayudaHasta; private static Object pregunta;
    /** ManosNexa avisa al empezar y al acabar cada orden, con la pregunta que dejó abierta, si dejó una. «Listo» (una frase sola) termina la lectura. */
    static synchronized void empieza(String tipo) { if (Oferta.asiste(tipo)) enAyuda++; else if ("decir".equals(tipo)) suelta(); }
    static synchronized void acaba(String tipo, String dicho, Object queda) { if (Oferta.asiste(tipo)) { enAyuda--; ayudaHasta = android.os.SystemClock.uptimeMillis() + Oferta.dura(dicho); if (queda != null) pregunta = queda; } }
    /** La persona la calló o no contestó: ya no está diciendo nada ni espera nada. */
    static synchronized void suelta() { ayudaHasta = 0; pregunta = null; }
    private static synchronized boolean ayudando(ManosNexa m) { return Oferta.ayudando(enAyuda, android.os.SystemClock.uptimeMillis(), ayudaHasta, pregunta, m.preguntaAbierta()); }
    /** Lo que se contesta si ahora no se puede ofrecer; null si se puede. También para las hojas que ofrecen algo más que un plan. */
    static ManosNexa.Hecho ahoraNo(ManosNexa m, String tipo) {
        if (!callada(m)) return null;
        m.proxima = null; Registro.i("ManosNexa", "plan: ahora no ofrezco nada"); return new ManosNexa.Hecho(tipo, false, Oferta.AHORA_NO);
    }

    static ManosNexa.Hecho dar(ManosNexa m, String tipo, String id) { return dar(m, tipo, id, "", false, ""); }
    /** `plan`, el que dijo el servidor; `mejora`, ver Oferta.cuerpo; `ademas`, lo que sí se le puede contestar. */
    static ManosNexa.Hecho dar(ManosNexa m, String tipo, String id, String plan, boolean mejora, String ademas) {
        ManosNexa.Hecho no = ahoraNo(m, tipo); if (no != null) return ademas.isEmpty() ? no : new ManosNexa.Hecho(tipo, true, ademas);
        String p = Oferta.plan(id, plan), n = Oferta.nombre(p);
        m.proxima = PanelNexa.Tarjeta.hoja("Eso viene con " + n, "", "", "", Oferta.cuerpo(id, mejora), Oferta.UNA_VEZ, new String[] { "Ver " + n, "Ahora no" }, new String[] { "ver " + p, "no" }, 54);
        return new ManosNexa.Hecho(tipo, !id.matches("estilos|contesto|contesto_fino|rutinas_solas"), Oferta.dicho(id, p, mejora) + (ademas.isEmpty() ? "" : " " + ademas));
    }

    /** Lo que se dice si su plan no trae esa función; null si la trae. En la versión de prueba no hay planes. */
    static ManosNexa.Hecho falta(ManosNexa m, String tipo, String id) { return falta(m, tipo, id, false, "No pude mirar tu plan ahora. Inténtalo en un momento."); }
    /** Lo mismo antes de preparar nada: si no se pudo mirar el plan se sigue, y al final lo decide el servidor. */
    static ManosNexa.Hecho antes(ManosNexa m, String tipo, String id) { return falta(m, tipo, id, false, null); }
    static ManosNexa.Hecho falta(ManosNexa m, String tipo, String id, boolean listo, String fallo) {
        if (!BuildConfig.PUBLICA) return null;
        Red.Respuesta r = Red.pedir(m, "GET", "/nexus/app/plan", null, 12000); if (r.status != 200) return fallo == null ? null : new ManosNexa.Hecho(tipo, false, fallo);
        anota(m, r.json); if (trae(r.json, id)) return null;
        JSONObject x = funcion(r.json, id); boolean mejora = listo || trae(r.json, Oferta.base(id));
        return x == null ? todavia(tipo, id, mejora) : dar(m, tipo, id, x.optString("plan"), mejora, "");
    }

    // ── Lo que el servidor tiene encendido ── Solo eso se ofrece. Vuelve solo cuando el servidor lo enciende
    static ManosNexa.Hecho todavia(String tipo, String id, boolean mejora) { Registro.i("ManosNexa", "plan: el servidor aún no enciende " + id); return new ManosNexa.Hecho(tipo, !id.matches("estilos|contesto|contesto_fino|rutinas_solas"), Oferta.todavia(id, mejora)); }
    private static SharedPreferences p(Context c) { return c.getSharedPreferences("nexa_oferta", Context.MODE_PRIVATE); }
    /** La lista de /nexus/app/plan trae solo las funciones encendidas. */
    static void anota(Context c, JSONObject plan) {
        JSONArray f = plan.optJSONArray("funciones"); if (f == null) return; StringBuilder b = new StringBuilder("|");
        for (int i = 0; i < f.length(); i++) { JSONObject x = f.optJSONObject(i); if (x != null) b.append(x.optString("id")).append('|'); }
        p(c).edit().putString("hay", b.toString()).putLong("visto", System.currentTimeMillis()).apply();
    }
    private static volatile boolean mirando;
    /** ¿La tiene encendida el servidor? Lo último que dijo; mientras no haya dicho nada, no. Cada seis horas se vuelve a mirar, sin hacer esperar. */
    static boolean hay(Context c, String id) {
        if (!BuildConfig.PUBLICA) return true;
        final Context x = c.getApplicationContext(); long d = System.currentTimeMillis() - p(x).getLong("visto", 0);
        if ((d < 0 || d > 6 * 3600000L) && !mirando && !Ajustes.usuario(x).isEmpty()) {
            mirando = true;
            new Thread(() -> { try { Red.Respuesta r = Red.pedir(x, "GET", "/nexus/app/plan", null, 12000); if (r.status == 200) anota(x, r.json); } catch (Exception e) { Registro.w("ManosNexa", "plan: no pude mirar qué hay"); } finally { mirando = false; } }, "nexa-hay").start();
        }
        return p(x).getString("hay", "").contains("|" + id + "|");
    }
    /** Lo que Nexa dice que sabe hacer, sin lo que está apagado. */
    static void alDia(Context c) { Capacidades.sin(!hay(c, "rutinas_solas"), !hay(c, "dia_armado"), !hay(c, "estilos")); }
    private static JSONObject funcion(JSONObject plan, String id) { JSONArray f = plan.optJSONArray("funciones"); for (int i = 0; f != null && i < f.length(); i++) { JSONObject x = f.optJSONObject(i); if (x != null && id.equals(x.optString("id"))) return x; } return null; }
    static boolean trae(JSONObject plan, String id) { JSONObject x = funcion(plan, id); return x != null && x.optBoolean("incluida"); }
}
