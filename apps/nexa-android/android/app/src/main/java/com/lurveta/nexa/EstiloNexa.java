package com.lurveta.nexa;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

/**
 * 0.7, lámina 17: «A tu gusto». El estilo de la burbuja (17-1) y de qué habla el mensaje del día (17-2). Cambia al momento y queda en el
 * teléfono. La burbuja de siempre, la letra grande, la lectura clara y el mensaje de siempre no piden plan; probar un estilo, tampoco.
 */
final class EstiloNexa {
    private EstiloNexa() { }
    private static final Handler ui = new Handler(Looper.getMainLooper()); private static Runnable vuelve; private static int probando = -1;
    private static final long PRUEBA = 30000;

    static int guardado(Context c) { return Math.max(0, Estilo.de(c.getApplicationContext().getSharedPreferences("nexa_estilo", Context.MODE_PRIVATE).getString("burbuja", "orbita"))); }
    /** Al arrancar y al cambiar la lectura clara: el que escogió, o el que está probando. */
    static void cargar(Context c) { Tema.estilo(probando >= 0 ? probando : guardado(c)); }
    private static void pinta(Context c) { cargar(c); ManosNexa m = ManosNexa.viva; if (m != null) m.lecturaCambio(); }
    private static void deja(Context c, int e) { parar(); c.getApplicationContext().getSharedPreferences("nexa_estilo", Context.MODE_PRIVATE).edit().putString("burbuja", Estilo.ID[e]).apply(); pinta(c); Registro.i("ManosNexa", "estilo: queda " + Estilo.ID[e]); }
    private static void parar() { if (vuelve != null) ui.removeCallbacks(vuelve); vuelve = null; probando = -1; }
    static void borrar(Context c) { parar(); c.getApplicationContext().getSharedPreferences("nexa_estilo", Context.MODE_PRIVATE).edit().clear().apply(); pinta(c); }

    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho("estilo", true, t); }
    private static String sinPlan(ManosNexa m) { return LuegoNexa.sinPlan(m, "estilos", "Los otros estilos y temas vienen con Premium. La burbuja de siempre, la letra grande y la lectura clara son gratis.", "No pude mirar tu plan ahora. Intenta en un rato."); }

    static ManosNexa.Hecho hacer(final ManosNexa m, JSONObject a) {
        String que = a.optString("que"), dicho = a.optString("dicho"); int e = Estilo.de(a.optString("cual"));
        if (que.equals("quedarse")) { if (probando < 0) return si("Así sigo."); e = probando; que = "poner"; }
        if (que.equals("poner") && e >= 0) {
            if (e == guardado(m) && probando < 0) return si(e == Estilo.ORBITA ? "Así estoy, la de siempre." : "Ya estoy en " + Estilo.NOMBRE[e] + ".");
            if (e != Estilo.ORBITA) { String falta = sinPlan(m); if (falta != null) { parar(); pinta(m); return new ManosNexa.Hecho("estilo", false, falta); } }
            deja(m, e); return si(e == Estilo.ORBITA ? "Listo, como siempre." : e == Estilo.HILO ? "Listo, casi no me ves. Tócame donde siempre." : "Listo, así me quedo.");
        }
        if (que.equals("probar") && e >= 0) {
            parar(); probando = e; pinta(m); Registro.i("ManosNexa", "estilo: probando " + Estilo.ID[e]);
            vuelve = () -> { parar(); pinta(m); Registro.i("ManosNexa", "estilo: se acabó la prueba, vuelve " + Estilo.ID[Tema.estilo]); }; ui.postDelayed(vuelve, PRUEBA);
            return si("Así me veo en " + Estilo.NOMBRE[e] + ". Si te gusta, di «quédate así». Si no, vuelvo en un momento.");
        }
        m.proxima = burbuja(m, e >= 0 ? e : probando >= 0 ? probando : guardado(m));
        if (e >= 0) return si(Estilo.NOMBRE[e] + ". " + Estilo.COMO[e] + ".");
        return si((dicho.isEmpty() ? "" : "Ese color no lo tengo. ") + "Puedo ser Órbita, la de siempre; Papel, clara y con borde; Brasa, con el aro en ámbar; o Hilo, que casi no se ve. ¿Cuál quieres?");
    }

    /** La lámina 17-1. */
    private static PanelNexa.Tarjeta burbuja(final ManosNexa m, final int cual) {
        return PanelNexa.Tarjeta.pagina("a tu gusto", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).abajo(700); g.cabCampana("A tu gusto"); g.T(24, 140, "¿Cómo quieres verme?", true, 28, Tema.CR, 'l');
            for (int i = 0; i < 4; i++) {
                float x = 24 + (i % 2) * 177, y = 170 + (i / 2) * 196; int[] q = Tema.colores(i); g.toca(x, y, 165, 184, 28, Tema.CA, "muéstrame el estilo " + Estilo.ID[i]);
                if (i == cual) g.marco(x, y, 165, 184, 28, Tema.CR, 2.6f);
                if (i == Estilo.HILO) g.R(x + 79.5f, y + 46, 6, 40, 3, Tema.CR); else g.C(x + 82.5f, y + 66, 36, q[0]).marco(x + 46.5f, y + 30, 72, 72, 36, q[3], 1.4f).aro(x + 82.5f, y + 66, 18, 6.12f, -45, 16, q[1], q[2], 5);
                g.T(x + 82.5f, y + 136, Estilo.NOMBRE[i], true, 19, Tema.CR, 'm', 150).T(x + 82.5f, y + 160, Estilo.COMO[i], false, 15.5f, Tema.GR, 'm', 150);
            }
            g.T(24, 606, "Cambia el color, no lo que hago.", true, 19, Tema.CR, 'l', 342); g.P(24, 634, "La de siempre, la letra grande y la lectura clara son gratis en todos los planes.", false, 16, Tema.GR, 342, 23, 'l');
            g.dos(744, "Esta me gusta", "Probarla", 68, "ponte el estilo " + Estilo.ID[cual], "prueba el estilo " + Estilo.ID[cual]); return g;
        });
    }

    // ── De qué habla el mensaje del día ──────────────────────────────────────────
    static ManosNexa.Hecho mensaje(final ManosNexa m, JSONObject a) {
        String que = a.optString("que"), tema = a.optString("tema"), tiene = MensajeDiaNexa.temas(m);
        if (que.isEmpty()) return new ManosNexa.Hecho("mensajedia", true, MensajeDiaNexa.repetir(m));
        if (que.equals("apagar")) { MensajeDiaNexa.apagado(m, true); return dia("Listo, ya no te doy el mensaje del día. Si lo extrañas, di «prende el mensaje del día»."); }
        if (que.equals("prender")) { MensajeDiaNexa.apagado(m, false); return dia("Listo, el mensaje del día vuelve cada mañana."); }
        if (que.matches("una|mas|solo") && !tema.isEmpty() && !java.util.Arrays.asList(MensajeDia.SIEMPRE.split(",")).containsAll(java.util.Arrays.asList(tema.split(",")))) { String falta = sinPlan(m); if (falta != null) return new ManosNexa.Hecho("mensajedia", false, falta); }
        if (que.equals("una")) return new ManosNexa.Hecho("mensajedia", true, MensajeDiaNexa.otra(m, tema));
        java.util.LinkedHashSet<String> t = new java.util.LinkedHashSet<>(java.util.Arrays.asList(tiene.split(","))); java.util.List<String> d = java.util.Arrays.asList(tema.split(","));
        if (que.equals("mas") || que.equals("solo")) {
            if (que.equals("solo")) t.clear(); t.addAll(d); MensajeDiaNexa.temas(m, t); MensajeDiaNexa.apagado(m, false); m.proxima = a.optString("frase").isEmpty() ? pagina(m) : null;
            String l = "Listo, " + (que.equals("solo") ? "solo te hablo de " : "también te hablo de ") + nombres(d) + " en el mensaje del día."; return dia(a.optString("frase").isEmpty() ? l : l + " " + MensajeDiaNexa.otra(m, d.get(0)));
        }
        if (que.equals("menos")) {
            if (!t.removeAll(d)) { m.proxima = pagina(m); return dia("De " + nombres(d) + " no te estaba hablando."); }
            if (t.isEmpty()) { m.proxima = pagina(m); return dia("Es el único tema que tienes. Escoge otro, o di «apaga el mensaje del día» si no quieres más."); }
            MensajeDiaNexa.temas(m, t); m.proxima = pagina(m); return dia("Listo, ya no más de " + nombres(d) + ". Sigo con " + nombres(new java.util.ArrayList<>(t)) + ".");
        }
        m.proxima = pagina(m); return dia((a.optString("otro").isEmpty() ? "" : "De eso no tengo frases comprobadas. ") + "Te hablo de " + nombres(new java.util.ArrayList<>(t)) + ". Puedo de filosofía, ánimo, naturaleza y ciencia.");
    }
    private static ManosNexa.Hecho dia(String t) { return new ManosNexa.Hecho("mensajedia", true, t); }
    private static String nombres(java.util.List<String> t) { StringBuilder b = new StringBuilder(); for (int i = 0; i < t.size(); i++) b.append(i == 0 ? "" : i == t.size() - 1 ? " y " : ", ").append(MensajeDia.nombreTema(t.get(i)).toLowerCase(java.util.Locale.ROOT)); return b.toString(); }

    /** La lámina 17-2: los cuatro temas con su interruptor y «Dime una». */
    private static PanelNexa.Tarjeta pagina(final ManosNexa m) {
        final String t = "," + MensajeDiaNexa.temas(m) + ",";
        return PanelNexa.Tarjeta.pagina("tu mensaje del día", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).abajo(700); g.cabCampana("Tu mensaje del día"); g.T(24, 140, "¿De qué te hablo?", true, 28, Tema.CR, 'l').T(24, 168, "Puedes escoger varios.", false, 17, Tema.GR, 'l', 342); float y = 196;
            for (int i = 0; i < 4; i++) { boolean on = t.contains("," + MensajeDia.TEMA[i] + ","); String n = MensajeDia.TEMA_NOMBRE[i].toLowerCase(java.util.Locale.ROOT); String d = on ? "quita " + n + " del mensaje del día" : "agrega " + n + " al mensaje del día"; g.R(24, y, 342, 72, 24, Tema.CA).T(46, y + 32, MensajeDia.TEMA_NOMBRE[i], true, 19, Tema.CR, 'l', 236).T(46, y + 55, MensajeDia.TEMA_SUB[i], false, 15.5f, Tema.GR, 'l', 236).inter(296, y + 36, on, d); y += 80; }
            g.T(24, y + 30, "También puedes decir", true, 17, Tema.AM, 'l'); g.P(24, y + 60, "«Hoy háblame de ciencia» o «ya no más de ánimo».", true, 19, Tema.CR, 342, 27, 'l'); g.P(24, y + 128, "Cada frase con su autor y su obra, comprobada.", false, 16, Tema.GR, 342, 23, 'l');
            g.boton(24, 744, 342, 68, "Dime una", Tema.CR, Tema.BG, "dime una frase"); return g;
        });
    }
}
