package com.lurveta.nexa;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 0.7, lámina 15-4: las rutinas que arrancan solas, en varios celulares de la misma cuenta. Al servidor va un bloque cifrado que no puede
 * leer; la llave está solo en los celulares, guardada en el almacén de Android (Caja). Pasan las rutinas, no los contactos ni los lugares:
 * lo que falte se pregunta en cada celular. Suenan en uno solo. Las cuentas y lo que se entiende, en Pase.java.
 */
final class PaseNexa {
    private PaseNexa() {}
    private static final String TAG = "ManosNexa", TIPO = "pase", RUTA = "/nexus/rutinas", PAREJA = "/nexus/rutinas/pareja";
    private static final Handler ui = new Handler(Looper.getMainLooper());

    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences("nexa_pase", Context.MODE_PRIVATE); }
    private static String b64(byte[] b) { return Base64.encodeToString(b, Base64.NO_WRAP); }
    private static byte[] de64(String s) { try { return Base64.decode(s == null ? "" : s, Base64.NO_WRAP); } catch (Exception e) { return new byte[0]; } }
    private static byte[] llave(Context c) { byte[] k = de64(Caja.abrir(p(c).getString("llave", ""))); return k.length == 32 ? k : null; }
    static boolean unido(Context c) { return !p(c).getString("llave", "").isEmpty(); }
    private static String yo(Context c) { String y = p(c).getString("yo", ""); if (y.isEmpty()) { y = b64(Pase.azar(9)).replaceAll("[^A-Za-z0-9]", "x"); p(c).edit().putString("yo", y).apply(); } return y; }
    private static String para(Context c) { return "nexa-pase|" + Ajustes.usuario(c); }
    private static Map<String, String> aparatos(Context c) { Map<String, String> m = new LinkedHashMap<>(); try { JSONObject x = new JSONObject(p(c).getString("aparatos", "{}")); for (Iterator<String> i = x.keys(); i.hasNext();) { String k = i.next(); m.put(k, x.optString(k)); } } catch (Exception e) { /* sin otros */ } return m; }
    private static void aparatos(Context c, Map<String, String> m) { p(c).edit().putString("aparatos", new JSONObject(m).toString()).apply(); }
    private static String modelo() { String m = (Build.MODEL == null ? "" : Build.MODEL).trim(); return m.isEmpty() ? "Celular" : m.length() > 24 ? m.substring(0, 24) : m; }
    /** ¿Aquí suenan? Sin otros celulares, siempre. */
    static boolean aqui(Context c) { String s = p(c).getString("suena", ""); return s.isEmpty() || s.equals(yo(c)); }

    // ── Lo que se guarda y lo que cambia ────────────────────────────────────────
    static void borrada(Context c, String id, long t) { if (!unido(c)) return; try { JSONObject b = new JSONObject(p(c).getString("borradas", "{}")); b.put(id, t); p(c).edit().putString("borradas", b.toString()).apply(); } catch (Exception e) { Registro.w(TAG, "pase: no se anotó lo borrado"); } }
    /** Cambió una rutina aquí: se manda a los otros, junto con lo demás que haya cambiado. */
    static void cambio(Context c) { if (!unido(c)) return; p(c).edit().putBoolean("sucio", true).apply(); ui.removeCallbacks(manda); ui.postDelayed(manda, 3000); }
    private static final Runnable manda = () -> { final ManosNexa m = ManosNexa.viva; if (m != null) new Thread(() -> alDia(m)).start(); };
    private static volatile long ultima;
    /** Al prender y al desbloquear, a lo sumo cada diez minutos. */
    static void alVolver(Context c) { long a = System.currentTimeMillis(); if (!unido(c) || a - ultima < 600000L) return; ultima = a; final Context x = c.getApplicationContext(); new Thread(() -> alDia(x)).start(); }

    private static List<Pase.R> mias(Context c) {
        List<Pase.R> l = new ArrayList<>(); for (Automaticas.A x : AutomaticasNexa.leer(c)) { if (x.una || !Pase.pasa(x.cuando, x.pasos, x.dicho)) continue; Pase.R r = new Pase.R(); r.id = x.id; r.cuando = x.cuando; r.pasos = x.pasos; r.dicho = x.dicho; r.activa = x.activa; r.pide = x.pide; r.t = x.t; l.add(r); }
        try { JSONObject b = new JSONObject(p(c).getString("borradas", "{}")); for (Iterator<String> i = b.keys(); i.hasNext();) { String k = i.next(); Pase.R r = new Pase.R(); r.id = k; r.borrada = true; r.t = b.optLong(k); l.add(r); } } catch (Exception e) { /* nada borrado */ }
        return l;
    }
    private static JSONObject escribe(Pase.R r) throws Exception { JSONObject x = new JSONObject().put("id", r.id).put("t", r.t); if (r.borrada) return x.put("no", true); return x.put("cuando", r.cuando).put("pasos", r.pasos).put("dicho", r.dicho).put("activa", r.activa).put("pide", r.pide); }
    private static List<Pase.R> lee(JSONArray a) { List<Pase.R> l = new ArrayList<>(); for (int i = 0; a != null && i < a.length() && i < 200; i++) { JSONObject x = a.optJSONObject(i); if (x == null || x.optString("id").isEmpty()) continue; Pase.R r = new Pase.R(); r.id = x.optString("id"); r.t = Math.min(x.optLong("t"), System.currentTimeMillis() + 60000L); r.borrada = x.optBoolean("no"); r.cuando = x.optString("cuando"); r.pasos = x.optString("pasos", "[]"); r.dicho = x.optString("dicho"); r.activa = x.optBoolean("activa", true); r.pide = x.optBoolean("pide"); if (r.borrada || !r.cuando.isEmpty()) l.add(r); } return l; }

    /** Trae lo de los otros, lo junta con lo de aquí y manda lo que haya cambiado. "" si quedó al día; si no, por qué. */
    static synchronized String alDia(Context c) {
        byte[] k = llave(c); if (k == null) return "sin llave";
        try {
            for (int vez = 0; vez < 4; vez++) {
                Red.Respuesta r = Red.pedir(c, "GET", RUTA, null, 12000); if (r.status != 200) { Registro.i(TAG, "pase: ahora no (" + r.status + ")"); return r.status == 402 ? "plan" : "red"; }
                int version = r.json.optInt("version"), tengo = p(c).getInt("version", 0); String bloque = r.txt("bloque");
                if (bloque.isEmpty() && tengo > 0) { suelta(c); Registro.i(TAG, "pase: se borró del servidor; cada celular conserva las suyas"); return "soltado"; }
                if (version < tengo) { Registro.w(TAG, "pase: el servidor devolvió algo más viejo, no lo uso"); return "viejo"; }
                boolean manda = p(c).getBoolean("sucio", false); List<Pase.R> aca = mias(c), junto = aca; Map<String, String> ap = aparatos(c); String suena = p(c).getString("suena", "");
                if (!bloque.isEmpty() && (version != tengo || manda)) {
                    JSONObject x; try { x = new JSONObject(new String(Pase.abrir(k, de64(bloque), para(c)), StandardCharsets.UTF_8)); } catch (Exception e) { Registro.w(TAG, "pase: el bloque no abre con esta llave, no toco nada"); return "llave"; }
                    List<Pase.R> alla = lee(x.optJSONArray("rutinas")); junto = Pase.junta(alla, aca); JSONObject otros = x.optJSONObject("aparatos"); Map<String, String> todos = new LinkedHashMap<>(); if (otros != null) for (Iterator<String> i = otros.keys(); i.hasNext();) { String q = i.next(); todos.put(q, otros.optString(q)); }
                    String mio = ap.get(yo(c)); if (mio == null) mio = modelo(); if (!mio.equals(todos.get(yo(c)))) { if (!todos.containsKey(yo(c)) && todos.size() >= Pase.MAX_CELULARES) return "tope"; todos.put(yo(c), mio); manda = true; } ap = todos;
                    long ts = x.optLong("suena_t"), tm = p(c).getLong("suena_t", 0); if (ts > tm || suena.isEmpty()) { suena = x.optString("suena"); p(c).edit().putLong("suena_t", ts).putString("suena", suena).apply(); } else if (tm > ts) manda = true;
                    manda |= distinto(junto, alla); if (distinto(junto, aca)) aplica(c, junto);
                    aparatos(c, ap);
                }
                if (bloque.isEmpty()) manda = true;
                if (!manda) { p(c).edit().putInt("version", version).putBoolean("sucio", false).apply(); return ""; }
                JSONArray rs = new JSONArray(); for (Pase.R q : junto) if (!q.borrada || System.currentTimeMillis() - q.t < 90 * 86400000L) rs.put(escribe(q));
                byte[] claro = new JSONObject().put("v", 1).put("suena", suena).put("suena_t", p(c).getLong("suena_t", 0)).put("aparatos", new JSONObject(ap)).put("rutinas", rs).toString().getBytes(StandardCharsets.UTF_8); if (claro.length > Pase.MAX_BLOQUE - 64) { Registro.w(TAG, "pase: no cabe"); return "tamaño"; }
                Red.Respuesta w = Red.pedir(c, "PUT", RUTA, new JSONObject().put("version", version).put("bloque", b64(Pase.cerrar(k, claro, para(c)))), 15000);
                if (w.status == 200) { p(c).edit().putInt("version", w.json.optInt("version")).putBoolean("sucio", false).apply(); Registro.i(TAG, "pase: al día, " + rs.length() + " en " + ap.size() + " celulares"); return ""; }
                if (w.status != 409) { Registro.i(TAG, "pase: no se pudo mandar (" + w.status + ")"); return w.status == 402 ? "plan" : "red"; }
                p(c).edit().putBoolean("sucio", true).apply();      // otro celular guardó antes: se junta otra vez con lo nuevo
            }
        } catch (Exception e) { Registro.w(TAG, "pase: falló", e); }
        return "red";
    }
    private static boolean distinto(List<Pase.R> a, List<Pase.R> b) { Set<String> x = new HashSet<>(), y = new HashSet<>(); for (Pase.R r : a) x.add(r.id + "|" + r.t + "|" + r.borrada); for (Pase.R r : b) y.add(r.id + "|" + r.t + "|" + r.borrada); return !x.equals(y); }
    private static void aplica(Context c, List<Pase.R> junto) throws Exception {
        List<Automaticas.A> tenia = AutomaticasNexa.leer(c), quedan = new ArrayList<>(); Map<String, Pase.R> por = new LinkedHashMap<>(); for (Pase.R r : junto) por.put(r.id, r); JSONObject b = new JSONObject();
        for (Automaticas.A x : tenia) { Pase.R r = por.remove(x.id); if (r == null) { quedan.add(x); continue; } if (r.t < x.t) { quedan.add(x); continue; }      /* la de aquí es más nueva: no se pisa, aunque ya no pueda viajar */ if (r.borrada) { b.put(r.id, r.t); continue; } quedan.add(de(x, r)); }
        for (Pase.R r : por.values()) if (r.borrada) b.put(r.id, r.t); else quedan.add(de(new Automaticas.A(), r));
        p(c).edit().putString("borradas", b.toString()).apply(); AutomaticasNexa.guardarDeOtro(c, quedan); Registro.i(TAG, "pase: llegaron cambios, van " + quedan.size());
    }
    private static Automaticas.A de(Automaticas.A x, Pase.R r) { x.id = r.id; x.cuando = r.cuando; x.pasos = r.pasos; x.dicho = r.dicho; x.activa = r.activa; x.pide = r.pide; x.t = r.t; return x; }
    /** Se deja de compartir: las rutinas se quedan aquí. Si estaban en pausa siguen en pausa, para que nada suene dos veces. */
    private static void suelta(Context c) { boolean pausa = !aqui(c); p(c).edit().remove("llave").remove("version").remove("aparatos").remove("sucio").remove("borradas").remove("suena_t").putString("suena", pausa ? "otro" : "").apply(); AutomaticasNexa.releer(c); }
    // ── Lo que se pide ──────────────────────────────────────────────────────────
    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho(TIPO, true, t).reservado("(pase)"); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho(TIPO, false, t); }
    private static final class Pareja { KeyPair mia; byte[] pubA, azarA, pubB, azarB; String numero = ""; int intentos; boolean soyA; volatile boolean fin; }
    private static volatile Pareja pareja;

    static ManosNexa.Hecho hacer(ManosNexa m, JSONObject a) {
        String que = a.optString("que");
        try {
            if (que.equals("soltar")) return soltar(m);
            if (que.matches("sitio")) return si("Cuando estés allá, dime «mi " + a.optString("nombre") + " es aquí». O dime la dirección: «mi " + a.optString("nombre") + " queda en la calle 80 con 20».");
            if (que.equals("quien")) { m.esperarDe(TIPO, "quien", a.optString("nombre")); return si("¿Cómo tienes a " + a.optString("nombre") + " en los contactos de este celular?"); }
            if (que.equals("aqui") && (!unido(m) || !aqui(m))) return suenan(m, yo(m));      // que suenen aquí nunca depende del plan
            String falta = LuegoNexa.sinPlan(m, "varios_equipos", "Tener tus rutinas en varios celulares viene con Avanzado. Las de este celular siguen igual.", "No pude mirar tu plan ahora. Inténtalo en un momento.");
            if (falta != null) { if (falta.contains("Avanzado")) m.proxima = PanelNexa.Tarjeta.hoja("Eso viene con Avanzado", "", "", "", "Tener tus rutinas en varios celulares viene con Avanzado.", "Las de este celular siguen igual.", new String[] { "Ver Avanzado", "Ahora no" }, new String[] { "ver avanzado", "no" }, 54); return si(falta); }
            switch (que) {
                case "pasar": return pasar(m);
                case "traer": return traer(m);
                case "pasarlas": return pasarlas(m);
                case "numero": return numero(m, a.optString("dicho"));
                case "ver": { if (!unido(m)) return si("Tus rutinas están solo en este celular. Di «pasa mis rutinas a mi otro celular»."); alDia(m); m.proxima = pagina(m, false); return si(resumen(m)); }
                case "aqui": case "alla": return suenan(m, que.equals("aqui") ? yo(m) : a.optString("id"));
                case "nombre": { String n = a.optString("nombre"); if (!unido(m)) return si("Listo. Cuando pases tus rutinas a otro celular, este va a salir como «" + n + "».".replace("va a salir", guardaNombre(m, n))); guardaNombre(m, n); cambio(m); return si("Listo, este es «" + n + "»."); }
                default: return no("No pude hacer eso ahora.");
            }
        } catch (Exception e) { Registro.w(TAG, "pase", e); return no("No pude hacerlo ahora. Inténtalo otra vez."); }
    }
    private static String guardaNombre(Context c, String n) { Map<String, String> m = aparatos(c); m.put(yo(c), n); aparatos(c, m); return "va a salir"; }

    /** En el celular que ya las tiene. */
    private static ManosNexa.Hecho pasar(final ManosNexa m) throws Exception {
        if (!unido(m)) {
            Red.Respuesta r = Red.pedir(m, "GET", RUTA, null, 12000); if (r.status != 200) return no("No pude hablar con Lurveta. Mira el internet y pídemelo otra vez."); if (!r.txt("bloque").isEmpty()) return si("Ya tienes rutinas pasadas desde otro celular. Para traerlas aquí di «trae mis rutinas».");
            if (mias(m).isEmpty()) return si("Todavía no tienes rutinas para pasar. Prueba con «cuando conecte los audífonos, pon mi música»."); String k = Caja.cerrar(b64(Pase.azar(32))); if (k.isEmpty()) return no("Este celular no me dejó guardar la clave. No pasé nada.");
            p(m).edit().putString("llave", k).putInt("version", 0).putString("suena", yo(m)).putLong("suena_t", System.currentTimeMillis()).putBoolean("sucio", true).apply(); if (!aparatos(m).containsKey(yo(m))) guardaNombre(m, modelo());
        }
        String mal = alDia(m); if (mal.equals("soltado")) return pasar(m); if (!mal.isEmpty()) return no("No pude guardarlas ahora. Mira el internet y pídemelo otra vez."); if (aparatos(m).size() >= Pase.MAX_CELULARES) return si("Ya están en " + Pase.MAX_CELULARES + " celulares, que es el tope.");
        cerrar(m); final Pareja q = new Pareja(); q.soyA = true; q.mia = Pase.par(); q.pubA = Pase.publica(q.mia); q.azarA = Pase.azar(16); pareja = q;
        Red.Respuesta r = Red.pedir(m, "POST", PAREJA, new JSONObject().put("paso", "abre").put("compromiso", b64(Pase.compromiso(q.pubA, q.azarA))), 12000); if (r.status != 200) { pareja = null; return no("No pude empezar. Inténtalo en un momento."); }
        Registro.i(TAG, "pase: espero al otro celular"); espera(m, q, 5 * 60000L, x -> {
            byte[] pb = de64(x.optString("pubB")), nb = de64(x.optString("azarB")); if (pb.length != 65 || nb.length != 16) return false; Pase.deOtro(pb); q.pubB = pb; q.azarB = nb;
            if (Red.pedir(m, "POST", PAREJA, new JSONObject().put("paso", "muestra").put("pub", b64(q.pubA)).put("azar", b64(q.azarA)), 12000).status != 200) { q.fin = true; return true; }
            q.numero = Pase.numero(q.pubA, q.azarA, pb, nb); Registro.i(TAG, "pase: el otro celular llegó, muestro el número");
            PanelNexa.Tarjeta t = PanelNexa.Tarjeta.codigo("Dilo en tu otro celular", q.numero, "Cuando allá te diga que coincide, toca «Pasarlas». Si no coincide, no las pases."); final PanelNexa.Tarjeta hoja = t.de("Este es el número", new String[] { "Pasarlas", "Ahora no" }, new String[] { "pasarlas", "no" });
            m.preguntarCuandoPueda("Este es el número: " + Codigos.deletreado(q.numero) + ". Dilo en tu otro celular. Cuando allá te diga que coincide, di «pasarlas».", hoja, () -> m.esperarDe(TIPO, "pasarlas", "")); return true;
        });
        m.proxima = PanelNexa.Tarjeta.hoja("Tus rutinas en otro celular", "", "Ahora, en tu otro celular", "", "Abre Nexa con tu misma cuenta y di «trae mis rutinas».", "Van cerradas con una clave que solo tienen tus celulares.", new String[] { "Listo", "Ahora no" }, new String[] { "listo", "no pases mis rutinas" }, 52);
        return si("Ahora, en tu otro celular, abre Nexa con tu misma cuenta y di «trae mis rutinas». Aquí te muestro un número para saber que es el tuyo.");
    }
    private static ManosNexa.Hecho pasarlas(final ManosNexa m) throws Exception {
        final Pareja q = pareja; if (q == null || q.fin || q.numero.isEmpty()) return no("Ya no tengo al otro celular esperando. Di «pasa mis rutinas a mi otro celular» y empezamos otra vez."); byte[] k = llave(m); if (k == null) return no("No encontré la clave de tus rutinas en este celular.");
        byte[] s = Pase.secreto(q.mia.getPrivate(), q.pubB, q.pubA, q.azarA, q.pubB, q.azarB); int antes = aparatos(m).size();
        if (Red.pedir(m, "POST", PAREJA, new JSONObject().put("paso", "pasa").put("envuelta", b64(Pase.cerrar(s, k, para(m)))), 12000).status != 200) return no("No pude pasarlas ahora. Di «pasarlas» otra vez."); q.fin = true; Registro.i(TAG, "pase: la clave va para el otro, cerrada");
        new Thread(() -> { for (int i = 0; i < 20; i++) { dormir(3000); alDia(m); if (aparatos(m).size() > antes) { pareja = null; m.decirCuandoPueda("Listo, tus rutinas ya están en " + otros(m) + ", en pausa. Siguen sonando aquí.", pagina(m, false)); return; } } }).start();
        return si("Van en camino. Allá quedan en pausa y aquí siguen sonando, para que nada se haga dos veces.");
    }

    /** En el celular nuevo. */
    private static ManosNexa.Hecho traer(final ManosNexa m) throws Exception {
        if (unido(m)) { String mal = alDia(m); if (mal.matches("viejo|llave")) { suelta(m); mal = "soltado"; Registro.i(TAG, "pase: el otro celular empezó de nuevo; se vuelve a unir con número"); }
            if (!mal.equals("soltado")) { m.proxima = pagina(m, false); return mal.isEmpty() ? si("Ya están aquí. " + resumen(m)) : no("Ya están aquí, pero no pude mirar si hay cambios. Mira el internet."); } }
        Red.Respuesta r = Red.pedir(m, "GET", PAREJA, null, 12000); byte[] comp = de64(r.txt("compromiso"));
        // Lo pidió otra vez sin haber dado el número, y el otro celular sigue ahí mostrándolo: se le vuelve a preguntar el mismo
        Pareja aun = pareja; if (aun != null && !aun.soyA && !aun.fin && !aun.numero.isEmpty() && r.status == 200 && r.txt("pubB").equals(b64(aun.pubB))) { Registro.i(TAG, "pase: vuelvo a preguntar el número"); m.esperarDe(TIPO, "numero", ""); return si("¿Qué número te muestra tu otro celular?"); }
        if (r.status != 200 || comp.length != 32 || !r.txt("pubB").isEmpty()) return si("Primero, en el celular que las tiene, di «pasa mis rutinas a mi otro celular». Después dime aquí otra vez «trae mis rutinas».");
        // Si aquí había quedado un número sin contestar, se olvida sin avisarle al servidor: lo que hay allá ya es el intento nuevo del otro celular
        olvida(); final Pareja q = new Pareja(); q.mia = Pase.par(); q.pubB = Pase.publica(q.mia); q.azarB = Pase.azar(16); pareja = q; if (Red.pedir(m, "POST", PAREJA, new JSONObject().put("paso", "llega").put("pub", b64(q.pubB)).put("azar", b64(q.azarB)), 12000).status != 200) { pareja = null; return no("No pude conectarme con tu otro celular. Inténtalo otra vez."); }
        long hasta = System.currentTimeMillis() + 25000; while (System.currentTimeMillis() < hasta) { Red.Respuesta x = Red.pedir(m, "GET", PAREJA, null, 8000); byte[] pa = de64(x.txt("pubA")), na = de64(x.txt("azarA")); if (pa.length == 65 && na.length == 16) { q.pubA = pa; q.azarA = na; break; } dormir(1200); }
        if (q.pubA == null) { cerrar(m); return no("Tu otro celular no contestó. Déjalo con la pantalla prendida y empezamos otra vez."); }
        if (!Pase.iguales(comp, Pase.compromiso(q.pubA, q.azarA))) { cerrar(m); Registro.w(TAG, "pase: lo que mostró no es lo que había prometido, no sigo"); return no("Algo no cuadra entre los dos celulares. No pasé nada. Empieza otra vez."); }
        Pase.deOtro(q.pubA); q.numero = Pase.numero(q.pubA, q.azarA, q.pubB, q.azarB); Registro.i(TAG, "pase: pregunto el número"); m.esperarDe(TIPO, "numero", ""); return si("¿Qué número te muestra tu otro celular?");
    }
    private static ManosNexa.Hecho numero(final ManosNexa m, String dicho) {
        final Pareja q = pareja; if (q == null || q.soyA || q.numero.isEmpty()) return no("Ya no tengo al otro celular esperando. Empieza otra vez.");
        if (!q.numero.equals(dicho)) { if (++q.intentos < 2) { m.esperarDe(TIPO, "numero", ""); return si("Ese no es. Mira otra vez las seis cifras y dímelas despacio."); } cerrar(m); Registro.w(TAG, "pase: el número no coincide, no sigo"); return si("El número no coincide, así que no traje nada. En el otro celular toca «Ahora no» y empieza otra vez."); }
        Registro.i(TAG, "pase: el número coincide"); espera(m, q, 4 * 60000L, x -> {
            byte[] e = de64(x.optString("envuelta")); if (e.length < 29) return false; byte[] k = Pase.abrir(Pase.secreto(q.mia.getPrivate(), q.pubA, q.pubA, q.azarA, q.pubB, q.azarB), e, para(m)); String g = Caja.cerrar(b64(k)); if (k.length != 32 || g.isEmpty()) { q.fin = true; return true; }
            p(m).edit().putString("llave", g).putInt("version", 0).putString("suena", "").putLong("suena_t", 0).putBoolean("sucio", true).apply(); String mal = alDia(m); Red.pedir(m, "POST", PAREJA, new JSONObject().put("paso", "cierra"), 8000); q.fin = true; pareja = null; AutomaticasNexa.releer(m);
            if (!mal.isEmpty()) { m.decirCuandoPueda(mal.equals("tope") ? "Ya están en tres celulares, que es el tope." : "Llegó la clave, pero no pude bajar las rutinas. Di «trae mis rutinas» cuando tengas internet."); return true; }
            m.decirCuandoPueda("Listo. " + resumen(m), pagina(m, true)); return true;
        });
        return si("Coincide. Ahora toca «Pasarlas» en el otro celular.");
    }
    private interface Mira { boolean ve(JSONObject x) throws Exception; }
    /** Mira cada par de segundos si el otro celular ya hizo lo suyo. */
    private static void espera(final ManosNexa m, final Pareja q, final long cuanto, final Mira f) {
        new Thread(() -> { long hasta = System.currentTimeMillis() + cuanto; while (System.currentTimeMillis() < hasta && !q.fin && pareja == q) { Red.Respuesta x = Red.pedir(m, "GET", PAREJA, null, 8000); try { if (x.status == 200 && f.ve(x.json)) return; } catch (Exception e) { Registro.w(TAG, "pase: el otro celular mandó algo que no sirve, no sigo", e); q.fin = true; if (pareja == q) pareja = null; Red.pedir(m, "POST", PAREJA, cierra(), 8000); m.decirCuandoPueda("Algo no cuadra con el otro celular. No pasé nada."); return; } dormir(2000); } if (pareja == q && !q.fin) { q.fin = true; pareja = null; Registro.i(TAG, "pase: el otro celular no llegó"); } }).start();
    }
    private static JSONObject cierra() { try { return new JSONObject().put("paso", "cierra"); } catch (Exception e) { return new JSONObject(); } }
    private static Pareja olvida() { Pareja q = pareja; pareja = null; if (q != null) q.fin = true; return q; }
    private static void cerrar(Context c) { if (olvida() == null) return; Red.pedir(c, "POST", PAREJA, cierra(), 8000); }
    private static void dormir(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }

    private static ManosNexa.Hecho suenan(ManosNexa m, String id) {
        if (id.isEmpty()) for (String k : aparatos(m).keySet()) if (!k.equals(yo(m))) { id = k; break; }
        if (id.isEmpty()) return si("Tus rutinas están solo en este celular, y aquí suenan."); boolean aca = id.equals(yo(m)); p(m).edit().putString("suena", aca && !unido(m) ? "" : id).putLong("suena_t", System.currentTimeMillis()).apply(); AutomaticasNexa.releer(m); String mal = unido(m) ? alDiaSucio(m) : ""; m.proxima = unido(m) ? pagina(m, false) : null;
        return si((aca ? "Listo, ahora suenan aquí." : "Listo, ahora suenan en " + otros(m) + ". Aquí quedan en pausa.") + (mal.isEmpty() ? "" : " El otro celular se entera cuando haya internet."));
    }
    private static String alDiaSucio(Context c) { p(c).edit().putBoolean("sucio", true).apply(); return alDia(c); }
    private static ManosNexa.Hecho soltar(ManosNexa m) { cerrar(m); if (!unido(m)) return si("Tus rutinas están solo en este celular."); int s = Red.pedir(m, "DELETE", RUTA, null, 12000).status; if (s != 200) return no("No pude borrarlas de Lurveta ahora. Mira el internet y pídemelo otra vez."); suelta(m); Registro.i(TAG, "pase: soltado"); return si("Listo, las borré de Lurveta. Cada celular se queda con las suyas y ya no se pasan" + (aqui(m) ? "." : ". Aquí siguen en pausa: di «que suenen aquí» si las quieres en este.")); }

    // ── Lo que falta en este celular ────────────────────────────────────────────
    /** Cómo se llama aquí la persona que nombra una rutina de otro celular. "" si no se ha dicho. */
    static String apodo(Context c, String quien) { return p(c).getString("quien:" + Parecido.compacto(quien), ""); }
    private static List<String[]> faltan(ManosNexa m) {
        List<String[]> l = new ArrayList<>(); Set<String> ya = new LinkedHashSet<>(); if (!unido(m)) return l;
        for (Pase.R r : mias(m)) { if (r.borrada) continue; String s = Pase.sitio(r); if (!s.isEmpty() && ya.add("s" + s)) { Lugares.L x = Lugares.buscar(UbicacionNexa.leer(m), s); if (x == null || !x.punto) l.add(new String[] { "Dónde queda «" + (s.matches("casa|oficina|universidad|finca|tienda|iglesia") ? "la " : s.matches("trabajo|gimnasio|gym|colegio|taller") ? "el " : "") + s + "»", "Para la rutina de " + (r.cuando.startsWith("sale") ? "salir" : "llegar"), "dónde queda " + s, s }); }
            for (String g : Pase.gente(r)) if (ya.add("g" + g)) { String[] c = m.contacto(g); if (c == null || c[0] == null) l.add(new String[] { "Quién es «" + Dia.mayus(g) + "»", "Para el mensaje " + momento(r.cuando), "quién es " + g, g }); } }
        return l;
    }
    private static String momento(String cuando) { if (cuando.startsWith("hora:")) try { String[] x = cuando.split(":"); return "de " + Creador.horaDicha(Integer.parseInt(x[1]) * 60 + Integer.parseInt(x[2])).replaceAll(" (?:de la|del) .*", ""); } catch (Exception e) { return "de esa hora"; } String d = Automaticas.dicho(cuando, false); return d.isEmpty() ? "de esa rutina" : d.substring(0, 1).toLowerCase() + d.substring(1); }
    private static String otros(Context c) { List<String> l = new ArrayList<>(); for (Map.Entry<String, String> e : aparatos(c).entrySet()) if (!e.getKey().equals(yo(c))) l.add("«" + e.getValue() + "»"); return l.isEmpty() ? "tu otro celular" : String.join(" y ", l); }
    private static String resumen(ManosNexa m) {
        int n = 0; for (Pase.R r : mias(m)) if (!r.borrada) n++; List<String[]> f = faltan(m); StringBuilder b = new StringBuilder(n == 1 ? "Tienes una rutina" : "Tienes " + n + " rutinas").append(" en ").append(Math.max(2, aparatos(m).size())).append(" celulares. ").append(aqui(m) ? "Suenan aquí." : "Aquí están guardadas, en pausa: suenan en otro.");
        if (!f.isEmpty()) { b.append(" Falta decirme "); for (int i = 0; i < f.size() && i < 3; i++) b.append(i == 0 ? "" : i == Math.min(3, f.size()) - 1 ? " y " : ", ").append(f.get(i)[0].substring(0, 1).toLowerCase()).append(f.get(i)[0].substring(1)); b.append("."); }
        return b.toString();
    }
    /** null: era un pedido nuevo. */
    static String respuesta(ManosNexa m, JSONObject e, String t, String l) {
        String falta = e.optString("falta"); boolean nada = l.matches("^(?:no|nada|cancela|cancelar|olvidalo|dejalo|ya no|mejor no|ahora no|no coincide|no (?:las|lo) pases|es otro)\\b.{0,20}$");
        if (falta.equals("pasarlas")) { if (nada) { new Thread(() -> cerrar(m)).start(); return decir("Listo, no pasé nada."); } return l.matches("^(?:pasarlas|pasalas|si|dale|coincide|si coincide|es el mismo|son iguales|listo|ok|de una|hazlo|ya coincide|ya dijo que si)\\b.{0,24}$") ? paso("pasarlas") : null; }
        if (falta.equals("numero")) { String c = Pase.cifras(t); if (!c.isEmpty()) return paso("numero", "dicho", c); if (nada) { new Thread(() -> cerrar(m)).start(); return decir("Listo, no traje nada."); } if (l.matches("(?:[0-9 ]|cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)+")) { m.esperarDe(TIPO, "numero", ""); return decir("Me faltan cifras: son seis. Dímelas despacio."); } return null; }
        if (falta.equals("quien")) { if (nada) return decir("Listo, queda para después."); String[] c = m.contacto(t.replaceFirst("(?i)^(?:es |se llama |la tengo como |lo tengo como |como )+", "").replaceAll("[.,!?¿¡]+", "").trim()); if (c == null) { if (Ordenes.entender(t) != null) return null; m.esperarDe(TIPO, "quien", e.optString("texto")); return decir("No encontré ese contacto en este celular. ¿Cómo lo tienes guardado?"); } if (c[0] == null) { m.esperarDe(TIPO, "quien", e.optString("texto")); return decir("Tengo varios: " + c[1] + ". ¿Cuál es?"); }
            p(m).edit().putString("quien:" + Parecido.compacto(e.optString("texto")), c[0]).apply(); return decir("Listo, aquí " + e.optString("texto") + " es " + c[0] + "."); }
        return null;
    }
    private static String paso(String que, String... x) { String[] y = new String[x.length + 2]; y[0] = "que"; y[1] = que; System.arraycopy(x, 0, y, 2, x.length); return "[" + Ordenes.paso(TIPO, y) + "]"; }
    private static String decir(String t) { return "[" + Ordenes.paso("decir", "texto", t) + "]"; }

    // ── La lámina 15-4 ──────────────────────────────────────────────────────────
    private static PanelNexa.Tarjeta pagina(final ManosNexa m, boolean recien) {
        final List<String[]> f = faltan(m); final Map<String, String> ap = aparatos(m); final String yo = yo(m), suena = p(m).getString("suena", "");
        return PanelNexa.Tarjeta.pagina("también en tu otro celular", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).entera().abajo(700); g.cabCampana("Lo que hago sola"); g.T(24, 140, "También en tu otro celular", true, 26, Tema.CR, 'l'); g.P(24, 170, "Pasan tus rutinas, no tus contactos ni tus lugares.", false, 17, Tema.GR, 342, 24, 'l');
            List<String> ids = new ArrayList<>(); ids.add(yo); for (String k : ap.keySet()) if (!k.equals(yo)) ids.add(k); float y = 236;
            for (String k : ids) { boolean s = k.equals(suena); g.R(24, y, 342, 72, 24, Tema.CA).marco(46, y + 17, 22, 38, 6, s ? Tema.CR : Tema.GR, 2.4f).T(86, y + 32, k.equals(yo) ? "Este celular" : g.corta(ap.get(k), true, 19, 196), true, 19, Tema.CR, 'l', 200).T(86, y + 55, s ? k.equals(yo) ? "Aquí suenan" : "Allá suenan" : "Guardadas, en pausa", false, 15.5f, Tema.GR, 'l', 200).inter(296, y + 36, s, s ? null : k.equals(yo) ? "que las rutinas suenen aquí" : "que las rutinas suenen en mi otro celular"); y += 80; }
            y += 44; int caben = ids.size() > 2 ? 1 : 2; if (!f.isEmpty()) { g.T(24, y, "Falta decirme aquí", true, 17, Tema.AM, 'l'); y += 18; for (int i = 0; i < f.size() && i < caben; i++) { String[] x = f.get(i); g.fila(y, g.corta(x[0], true, 19, 300), i == caben - 1 && f.size() > caben ? "Y " + (f.size() - caben) + " más" : x[1], x[2]); y += 80; } y += 32; }
            g.P(24, f.isEmpty() ? y : Math.max(y, 650), "Van cerradas con una clave que solo tienen tus celulares. Ni Lurveta puede leerlas.", false, 16, Tema.GR, 342, 23, 'l'); g.dos(744, "Listo", "Ya no pasarlas", 68, "listo", "deja de pasar mis rutinas"); return g;
        }).enApp();
    }
    static String estado(Context c) { int n = 0; for (Pase.R r : mias(c)) if (!r.borrada) n++; return (unido(c) ? "unido" : "solo") + ", rutinas " + n + ", celulares " + aparatos(c).size() + ", versión " + p(c).getInt("version", 0) + ", " + (aqui(c) ? "suenan aquí" : "en pausa"); }
    static void borrar(Context c) { p(c).edit().clear().apply(); pareja = null; }
}
