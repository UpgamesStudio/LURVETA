package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Parcelable;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 0.6, punto 41, «Contesto por ti»: lo que hace el teléfono. WhatsApp Business lo vigila el teléfono (lee la notificación,
 * le pide la respuesta al servidor con POST /nexus/atender y contesta desde la misma notificación, sin abrir el chat ni
 * prender la pantalla). El chat de Lurveta lo vigila el servidor; aquí solo se enciende, se apaga, se pide el resumen y se
 * ve el aviso de lo urgente. En WhatsApp normal no se contesta nada.
 *
 * Privacidad: lo que la otra persona escribe sale del teléfono solo hacia el servidor de Lurveta y solo mientras esto está
 * encendido (lo aprobó el dueño). Las conversaciones viven en la memoria; nunca se escriben en el registro ni en disco.
 * Lo único que se guarda hasta entregar el resumen es qué quería cada persona y qué le dijo Nexa, y se borra al entregarlo.
 */
final class ContestoNexa {
    private static final String TAG = "ManosNexa", PREFS = "nexa_ausencia", CANAL = "nexa_contesto";

    /** Solo pruebas: cuánto espera antes de contestar (en el celular, el ritmo de una persona: unos segundos). */
    static volatile long pruebaRitmoMs = -1;
    /** Solo pruebas: cada cuánto mira la hora y los avisos de Lurveta. */
    static volatile long pruebaVigiaMs = -1;

    private static Ausencia a;
    private static HandlerThread hilo;
    private static Handler h;
    private static final Map<String, Runnable> pendientes = new LinkedHashMap<>();
    private static final Map<String, String> claves = new LinkedHashMap<>();      // chat → la última notificación por la que se puede contestar
    private static final Set<String> avisosVistos = new HashSet<>();

    private ContestoNexa() { }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static synchronized Ausencia estado(Context c) {
        if (a == null) a = Ausencia.leer(prefs(c).getString("a", null));
        return a;
    }

    /** Los datos cambiaron por fuera (otra cuenta, o la persona los borró): se vuelven a leer. */
    static synchronized void releer() { a = null; pendientes.clear(); claves.clear(); }

    /** Lo mismo, y espera a que quede escrito: justo después sale un mensaje y Android puede cerrar la app. */
    private static synchronized void guardarYa(Context c) { if (a != null) prefs(c).edit().putString("a", a.guardar()).commit(); }
    static synchronized void guardar(Context c) { if (a != null) prefs(c).edit().putString("a", a.guardar()).apply(); }

    private static synchronized Handler hilo() {
        if (h == null) { hilo = new HandlerThread("contesto"); hilo.start(); h = new Handler(hilo.getLooper()); }
        return h;
    }

    static long ahora() { return System.currentTimeMillis(); }

    static boolean encendida(Context c) { Ausencia x = estado(c); return x.encendida && ahora() <= x.hasta; }

    // ── La familia (se guarda en el teléfono; el servidor la recibe solo mientras está encendido) ──
    static Map<String, String> familia(Context c) { return mapa(prefs(c).getString("familia", "")); }
    static Map<String, String> enLurveta(Context c) { return mapa(prefs(c).getString("lurveta", "")); }

    private static Map<String, String> mapa(String s) {
        Map<String, String> m = new LinkedHashMap<>();
        for (String l : s.split("\n")) { int t = l.indexOf('\t'); if (t > 0) m.put(l.substring(0, t), l.substring(t + 1)); }
        return m;
    }

    private static String texto(Map<String, String> m) {
        StringBuilder b = new StringBuilder();
        for (Map.Entry<String, String> e : m.entrySet()) b.append(e.getKey()).append('\t').append(e.getValue().replace('\n', ' ')).append('\n');
        return b.toString();
    }

    static void familia(Context c, String quien, String relacion) {
        Map<String, String> f = familia(c); f.put(Ausencia.clave(quien), relacion);
        prefs(c).edit().putString("familia", texto(f)).apply();
    }

    static void enLurveta(Context c, String quien, String usuario) {
        Map<String, String> l = enLurveta(c); l.put(Ausencia.clave(quien), usuario.replaceAll("^@", ""));
        prefs(c).edit().putString("lurveta", texto(l)).apply();
        if (!familia(c).containsKey(Ausencia.clave(quien))) familia(c, quien, "familia");
    }

    /** Devuelve true si estaba. */
    static boolean sinFamilia(Context c, String quien) {
        String k = Ausencia.clave(quien);
        Map<String, String> f = familia(c), l = enLurveta(c);
        boolean estaba = f.remove(k) != null | l.remove(k) != null;
        prefs(c).edit().putString("familia", texto(f)).putString("lurveta", texto(l)).apply();
        return estaba;
    }

    /** «Mamita, Nati» para la pantalla 4-1. */
    static String nombresDeFamilia(Context c) {
        StringBuilder b = new StringBuilder();
        for (String k : familia(c).keySet()) { if (b.length() > 0) b.append(", "); b.append(nombre(k)); }
        return b.toString();
    }

    static String nombre(String k) {
        StringBuilder b = new StringBuilder();
        for (String w : k.split(" ")) if (!w.isEmpty()) b.append(b.length() > 0 ? " " : "").append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
        return b.toString();
    }

    static boolean primeraVez(Context c) { return !prefs(c).getBoolean("vista", false); }
    static void vista(Context c) { prefs(c).edit().putBoolean("vista", true).apply(); }

    /** Los canales que quedaron la última vez («contesta solo en Business»). */
    static boolean[] canales(Context c) { return new boolean[] { prefs(c).getBoolean("c_business", true), prefs(c).getBoolean("c_lurveta", true) }; }
    static void canales(Context c, boolean business, boolean lurveta) { prefs(c).edit().putBoolean("c_business", business).putBoolean("c_lurveta", lurveta).apply(); }

    // ── Encender y apagar ──
    private static JSONObject cuerpo(Context c, boolean encendida, long hasta, boolean business, boolean lurveta) throws Exception {
        JSONObject b = new JSONObject().put("encendida", encendida);
        if (!encendida) return b;
        b.put("hasta", hasta).put("canales", new JSONObject().put("business", business).put("lurveta", lurveta));
        JSONArray fam = new JSONArray();
        if (lurveta) for (Map.Entry<String, String> e : enLurveta(c).entrySet()) fam.put(new JSONObject().put("usuario", e.getValue()).put("nombre", nombre(e.getKey())));
        b.put("familia", fam);
        JSONArray tratos = TratoNexa.enLurveta(c); if (!TratoNexa.tratos(c).isEmpty()) b.put("fino", true).put("tratos", tratos);
        return b;
    }

    static final String PIDE_PLAN = Oferta.dicho("contesto", "premium", false);

    /** null si quedó encendido; si no, lo que se le dice a la persona. */
    static String encender(Context c, long hasta, boolean volver, boolean business, boolean lurveta) {
        if (Ajustes.token(c).isEmpty()) return "Para contestar por ti necesito tu sesión de Lurveta. Entra a Nexa con tu cuenta y me lo vuelves a pedir";
        if (!business && !lurveta) return "Con Business y Lurveta apagados no tengo dónde contestar. Dime «contesta en Business» o «contesta en Lurveta»";
        Red.Respuesta r;
        try { r = Red.pedir(c, "POST", "/nexus/ausencia", cuerpo(c, true, hasta, business, lurveta), 15000); }
        catch (Exception e) { return "No pude encenderlo: no me pude conectar con Lurveta. No contesté nada"; }
        if (r.status == 402) return PIDE_PLAN;
        if (r.status == 401) return "Tu sesión de Lurveta se venció. Entra a Nexa y me lo vuelves a pedir";
        if (r.status != 200 || r.json == null || !r.json.optBoolean("ok")) { Registro.w(TAG, "contesto: el servidor no lo encendió (" + r.status + ")"); return "No pude encenderlo: Lurveta no me respondió bien. No contesté nada"; }
        synchronized (ContestoNexa.class) {
            Ausencia x = estado(c);
            boolean seguia = x.encendida;
            if (!seguia) { a = new Ausencia(); x = a; x.desde = ahora(); x.carino = prefs(c).getString("carino", ""); avisosVistos.clear(); }
            x.encendida = true; x.hasta = hasta; x.hastaVolver = volver; x.business = business; x.lurveta = lurveta;
        }
        canales(c, business, lurveta);
        guardar(c);
        Registro.i(TAG, "contesto: encendido (" + (business ? "Business" : "") + (business && lurveta ? " y " : "") + (lurveta ? "Lurveta" : "") + ") por " + Ausencia.tiempo(hasta - ahora()));
        vigilar(c);
        return null;
    }

    /** Cambia los canales con la ausencia encendida. */
    static String cambiarCanales(Context c, boolean business, boolean lurveta) {
        Ausencia x = estado(c);
        canales(c, business, lurveta);
        if (!x.encendida) return null;
        return encender(c, x.hasta, x.hastaVolver, business, lurveta);
    }

    /** Lo apaga en el servidor y en el teléfono, junta el resumen de Business con el de Lurveta y lo deja listo para decirlo. */
    static List<Ausencia.Persona> terminar(Context c) {
        Ausencia x = estado(c);
        List<Ausencia.Persona> l = new ArrayList<>();
        synchronized (ContestoNexa.class) {
            for (Runnable q : pendientes.values()) hilo().removeCallbacks(q);
            pendientes.clear();
            for (Ausencia.Persona p : x.personas.values()) if (p.deNexa > 0 || !p.quiso.isEmpty()) { if (p.lediji.isEmpty()) p.lediji = Ausencia.lediji(p); l.add(p); }
        }
        try {
            Red.Respuesta r = Red.pedir(c, "GET", "/nexus/ausencia/resumen", null, 15000);
            JSONArray ps = r.json == null ? null : r.json.optJSONArray("personas");
            if (ps != null) for (int i = 0; i < ps.length(); i++) {
                JSONObject o = ps.optJSONObject(i);
                if (o == null) continue;
                Ausencia.Persona p = new Ausencia.Persona();
                p.canal = "lurveta"; p.nombre = o.optString("quien"); p.quiso = o.optString("quiso"); p.lediji = o.optString("lediji"); p.urgente = o.optBoolean("urgente");
                if (!p.nombre.isEmpty()) l.add(p);
            }
        } catch (Exception e) { Registro.w(TAG, "contesto: sin el resumen de Lurveta"); }
        try { Red.pedir(c, "POST", "/nexus/ausencia", cuerpo(c, false, 0, false, false), 15000); } catch (Exception e) { Registro.w(TAG, "contesto: no se pudo apagar en el servidor (se apaga solo al vencer)"); }
        long duro = ahora() - x.desde;
        synchronized (ContestoNexa.class) { a = new Ausencia(); claves.clear(); }
        prefs(c).edit().remove("a").remove("carino").putString("resumen", resumenGuardado(l)).putLong("duro", duro).apply();
        Registro.i(TAG, "contesto: apagado; hablé con " + l.size() + (l.size() == 1 ? " persona" : " personas"));
        return Ausencia.ordenadas(l);
    }

    // El resumen que falta por decir (si se apagó solo con el celular bloqueado, se dice al desbloquear). Se borra al decirlo.
    private static String resumenGuardado(List<Ausencia.Persona> l) { Ausencia t = new Ausencia(); for (Ausencia.Persona p : l) { p.clave = p.canal + ":" + p.nombre; t.personas.put(p.clave, p); } return t.guardar(); }

    static List<Ausencia.Persona> resumenPendiente(Context c) {
        String s = prefs(c).getString("resumen", null);
        if (s == null) return null;
        return Ausencia.ordenadas(new ArrayList<>(Ausencia.leer(s).personas.values()));
    }

    static long duro(Context c) { return prefs(c).getLong("duro", 0); }

    static void resumenDicho(Context c) { prefs(c).edit().remove("resumen").remove("duro").apply(); }

    static void carino(Context c, String t) {
        prefs(c).edit().putString("carino", t).apply();
        synchronized (ContestoNexa.class) { Ausencia x = estado(c); if (x.encendida) x.carino = t; }
        guardar(c);
    }

    // ── El reloj de la ausencia y los avisos de Lurveta ──
    private static final Runnable[] vigia = { null };

    static void vigilar(final Context c) { vigilar(c, false); }
    static void vigilar(final Context c, boolean ya) {
        final Context app = c.getApplicationContext();
        synchronized (vigia) {
            if (vigia[0] != null) hilo().removeCallbacks(vigia[0]);
            vigia[0] = new Runnable() { @Override public void run() {
                Ausencia x = estado(app);
                if (!x.encendida) return;
                if (ahora() > x.hasta) { porTiempo(app); return; }
                if (x.lurveta) try { avisosDeLurveta(app, x); } catch (Exception e) { Registro.w(TAG, "contesto: no se pudieron mirar los avisos de Lurveta"); }
                hilo().postDelayed(this, pruebaVigiaMs > 0 ? pruebaVigiaMs : 45000);
            } };
            hilo().postDelayed(vigia[0], ya ? 0 : pruebaVigiaMs > 0 ? pruebaVigiaMs : 45000);
        }
    }

    private static void porTiempo(Context c) {
        List<Ausencia.Persona> l = terminar(c);
        Registro.i(TAG, "contesto: se acabó el tiempo");
        notificar(c, 41000, "Ya dejé de contestar por ti", l.isEmpty() ? "Mientras no estabas no me escribió nadie." : "Hablé con " + Ausencia.cuantas(l.size()) + ". Dime «qué pasó mientras no estaba» y te cuento.", false);
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.resumenDeContesto(false);
    }

    /** Lo urgente del chat de Lurveta llega como un aviso de Nexa en la campana (sin el texto): «Nexa: @x dice que es urgente». */
    private static void avisosDeLurveta(Context c, Ausencia x) throws Exception {
        String usuario = Ajustes.usuario(c);
        if (usuario.isEmpty()) return;
        Red.Respuesta r = Red.pedir(c, "GET", "/notificaciones/" + URLEncoder.encode(usuario, "UTF-8"), null, 15000);
        JSONArray lista = r.json == null ? null : r.json.optJSONArray("notificaciones");
        if (lista == null) return;
        for (int i = 0; i < lista.length(); i++) {
            JSONObject n = lista.optJSONObject(i);
            if (n == null || n.optBoolean("leida")) continue;
            String id = n.optString("_id"), item = n.optString("itemId");
            if (!item.startsWith("nexa-ausencia:") || avisosVistos.contains(id)) continue;
            avisosVistos.add(id);
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("@([A-Za-z0-9_.]{2,30})").matcher(n.optString("itemTitle"));
            String quien = m.find() ? "@" + m.group(1) : "Alguien";
            boolean urgente = item.endsWith(":urgente");
            Registro.i(TAG, "contesto: aviso de Lurveta (" + (urgente ? "urgente" : "quiere hablar") + ")");
            ManosNexa mm = ManosNexa.viva;
            if (urgente) {
                boolean salio = notificar(c, 41100 + (quien.hashCode() & 0xff), quien + " te escribió algo urgente por Lurveta", "Nexa le está contestando por ti.", true);
                if (mm != null) mm.urgenteDeContesto(quien, "Lurveta", "", null);
                else if (!salio) Registro.w(TAG, "contesto: el aviso urgente de Lurveta no se pudo mostrar");
            } else notificar(c, 41200 + (quien.hashCode() & 0xff), quien + " quiere hablar contigo", "Te escribió por Lurveta mientras estabas ocupado.", false);
        }
    }

    // ── Lo que llega por WhatsApp Business ──
    /**
     * MensajesNexa lo llama con cada notificación de chat que toma. `crudos`: los mensajes de la notificación (MessagingStyle).
     * Los que no traen quién los mandó son del propio dueño: si escribió él, Nexa se calla en ese chat.
     */
    static void llego(final Context c, final String clave, final String paquete, final String titulo, final boolean grupo, Parcelable[] crudos, String texto, long cuando) {
        final Ausencia x = estado(c);
        if (!x.encendida) return;
        final List<String> suyos = new ArrayList<>();
        final List<Long> tiempos = new ArrayList<>();
        boolean escribioEl = false, unaVez = false; long suyoHasta = 0;
        String ultimo = texto;
        Ausencia.Persona p0;
        synchronized (ContestoNexa.class) { p0 = x.personas.get(titulo); }
        long visto = p0 == null ? Math.max(x.desde - 1, 0) : p0.visto;
        if (crudos != null && crudos.length > 0) {
            for (Parcelable q : crudos) {
                if (!(q instanceof Bundle)) continue;
                Bundle m = (Bundle) q;
                CharSequence t = m.getCharSequence("text");
                if (t == null || t.toString().trim().isEmpty()) continue;
                long tm = m.getLong("time", cuando);
                boolean mio = m.getParcelable("sender_person") == null && m.getCharSequence("sender") == null;
                if (tm <= visto) continue;
                if (mio) {
                    // lo que mandó Nexa vuelve en la notificación como si fuera del dueño: eso no cuenta
                    boolean deNexa = false;
                    if (p0 != null) for (String[] tu : p0.turnos) if ("nexa".equals(tu[0]) && tu[1].equals(t.toString().trim())) deNexa = true;
                    // lo que él escribió responde a lo de antes; solo lo que llegue después es nuevo
                    if (!deNexa && !unaVez && Ausencia.fueDeNexa(p0, tm, t.toString().trim().length())) deNexa = unaVez = true;
                    if (!deNexa) { escribioEl = true; suyoHasta = tm; suyos.clear(); tiempos.clear(); }
                    continue;
                }
                suyos.add(t.toString().trim()); tiempos.add(tm);
                ultimo = t.toString();
            }
        } else if (cuando > visto && texto != null && !texto.trim().isEmpty()) { suyos.add(texto.trim()); tiempos.add(cuando); }
        if (escribioEl) {
            synchronized (ContestoNexa.class) { Ausencia.Persona p = persona(c, x, titulo); p.callada = true; p.visto = Math.max(p.visto, suyoHasta); }
            guardar(c);
            Registro.i(TAG, "contesto: escribiste tú en ese chat; ahí ya no contesto");
            return;
        }
        if (suyos.isEmpty()) return;
        String no = x.porQueNo(paquete, grupo, titulo, ultimo, false, ahora());
        if (no != null) { Registro.i(TAG, "contesto: no contesto: " + no); return; }
        synchronized (ContestoNexa.class) {
            Ausencia.Persona p = persona(c, x, titulo);
            for (int i = 0; i < suyos.size(); i++) { p.turnos.add(new String[] { "ellos", suyos.get(i) }); p.visto = Math.max(p.visto, tiempos.get(i)); }
            claves.put(titulo, clave);
            // ritmo de persona: espera unos segundos y, si siguen escribiendo, espera a que terminen; un mensaje por turno
            Runnable viejo = pendientes.remove(titulo);
            if (viejo != null) hilo().removeCallbacks(viejo);
            Runnable r = () -> { synchronized (ContestoNexa.class) { pendientes.remove(titulo); } atender(c.getApplicationContext(), titulo); };
            pendientes.put(titulo, r);
            hilo().postDelayed(r, pruebaRitmoMs >= 0 ? pruebaRitmoMs : 5000 + (long) (Math.random() * 4000));
        }
        guardar(c);
        Registro.i(TAG, "contesto: llegó un mensaje por Business; contesto en unos segundos");
    }

    private static Ausencia.Persona persona(Context c, Ausencia x, String titulo) {
        Ausencia.Persona p = x.personas.get(titulo);
        if (p == null) {
            p = new Ausencia.Persona();
            p.clave = titulo; p.nombre = titulo; p.canal = "business";
            p.voz = Ausencia.parentesco(titulo, familia(c)) != null ? "familia" : "clientes";
            x.personas.put(titulo, p);
        }
        return p;
    }

    private static void atender(Context c, String titulo) {
        Ausencia x = estado(c);
        Ausencia.Persona p;
        JSONObject b;
        String clave;
        synchronized (ContestoNexa.class) {
            p = x.personas.get(titulo);
            clave = claves.get(titulo);
            if (p == null || clave == null || !x.encendida) return;
            String no = x.porQueNo(Ausencia.BUSINESS, false, titulo, "", false, ahora());
            if (no != null) { Registro.i(TAG, "contesto: no contesto: " + no); return; }
            try {
                JSONArray conv = new JSONArray();
                int desde = Math.max(0, p.turnos.size() - 10);
                // «Te mando el código» y, en otro mensaje, «482913»: se mira la conversación entera, no cada mensaje suelto
                StringBuilder junto = new StringBuilder();
                for (int i = desde; i < p.turnos.size(); i++) junto.append(p.turnos.get(i)[1]).append(" | ");
                java.util.Set<String> codigos = Limites.codigos(junto.toString());
                for (int i = desde; i < p.turnos.size(); i++) conv.put(new JSONObject().put("quien", p.turnos.get(i)[0]).put("texto", Limites.tapar(p.turnos.get(i)[1], codigos)));
                b = new JSONObject().put("canal", "business").put("voz", p.voz).put("nombre", p.nombre).put("conversacion", conv).put("deNexa", p.deNexa);
                JSONObject trato = TratoNexa.para(c, titulo, "familia".equals(p.voz)); if (trato != null) b.put("trato", trato);
            } catch (Exception e) { return; }
        }
        Red.Respuesta r;
        if (Cupo.descansa(android.os.SystemClock.elapsedRealtime())) { Registro.w(TAG, "contesto: sin cupo de IA hace poco; no contesté"); sinCupo(c, titulo, p); return; }
        try { r = Red.pedir(c, "POST", "/nexus/atender", b, 25000); }
        catch (Exception e) { Registro.w(TAG, "contesto: sin conexión con Lurveta; no contesté"); return; }
        if (r.sinCupo()) { Registro.w(TAG, "contesto: sin cupo de IA; no contesté"); sinCupo(c, titulo, p); return; }
        if (r.status == 409) { Registro.w(TAG, "contesto: Lurveta dice que está apagado para Business; no contesté"); return; }
        if (r.status != 200 || r.json == null || !r.json.optBoolean("ok")) { Registro.w(TAG, "contesto: Lurveta no dio respuesta (" + r.status + "); no contesté"); return; }
        JSONObject o = r.json;
        String respuesta = o.isNull("respuesta") ? null : o.optString("respuesta", null);
        boolean urgente = o.optBoolean("urgente"), aviso = o.optBoolean("aviso", urgente), fin = o.optBoolean("fin");
        String motivo = Limites.tapar(o.optString("motivo")), resumen = Limites.tapar(o.optString("resumen"));
        boolean avisado = false;
        synchronized (ContestoNexa.class) {
            if (!motivo.isEmpty()) p.quiso = Ausencia.quiso(p, motivo);
            else if (p.quiso.isEmpty() && !resumen.isEmpty()) p.quiso = "Escribió: «" + resumen + "»";
            if (urgente) p.urgente = true;
            if (aviso && !urgente) p.hablar = true;
        }
        // Avisarle al dueño primero; «ya le avisé» solo si el aviso salió de verdad
        if (aviso && !p.avisado) {
            if (urgente) {
                boolean notif = notificar(c, 41300 + (titulo.hashCode() & 0xff), titulo + " te escribió algo urgente", "Por WhatsApp Business. Nexa le está contestando por ti.", true);
                ManosNexa m = ManosNexa.viva;
                boolean pantalla = m != null && m.urgenteDeContesto(titulo, "Business", motivo, clave);
                avisado = notif || pantalla;
            } else avisado = notificar(c, 41400 + (titulo.hashCode() & 0xff), titulo + " quiere hablar contigo", "Te escribió por WhatsApp Business.", false);
            synchronized (ContestoNexa.class) { p.avisado = avisado; }
            Registro.i(TAG, "contesto: " + (urgente ? "lo urgente" : "que quiere hablar contigo") + (avisado ? " ya te salió" : " no te pudo salir"));
        }
        if (respuesta == null || respuesta.trim().isEmpty()) {
            synchronized (ContestoNexa.class) { if (fin) p.callada = true; }
            guardar(c);
            Registro.i(TAG, "contesto: Lurveta dijo no mandar nada" + (o.has("code") ? " (" + o.optString("code") + ")" : "") + (fin ? "; ese chat terminó" : ""));
            return;
        }
        String sale = respuesta.trim();
        if (p.avisado) sale = Ausencia.avisado(sale);
        sale = x.conCarino(sale, p);
        // Lo que ya se le dijo no se repite: si el chat cambió mientras tanto, se vuelve a mirar en el siguiente mensaje
        synchronized (ContestoNexa.class) { String k2 = claves.get(titulo); if (k2 != null) clave = k2; }
        // Se anota antes de mandarlo: si Android cierra la app justo ahí, al volver sabe que ese mensaje era de Nexa
        final long salio = ahora(), antes = p.enviada; final int antesLargo = p.enviadaLargo; final boolean callaba = p.callada; final String dije = p.lediji; final String[] turno = { "nexa", sale };
        synchronized (ContestoNexa.class) {
            p.turnos.add(turno);
            p.deNexa++; p.enviada = salio; p.enviadaLargo = sale.length();
            x.enviados.add(salio);
            if (fin || p.deNexa >= Ausencia.TOPE_PERSONA) p.callada = true;
            p.lediji = Ausencia.lediji(p);
        }
        guardarYa(c);
        if (!MensajesNexa.responder(c, clave, sale)) {
            synchronized (ContestoNexa.class) { p.turnos.remove(turno); p.deNexa--; p.enviada = antes; p.enviadaLargo = antesLargo; x.enviados.remove(Long.valueOf(salio)); p.callada = callaba; p.lediji = dije; }
            Registro.w(TAG, "contesto: la notificación no dejó contestar");
            guardar(c); return;
        }
        guardar(c);
        Registro.i(TAG, "contesto: contesté por Business con la voz de " + p.voz + " (" + p.deNexa + " de " + Ausencia.TOPE_PERSONA + ")" + (p.callada ? "; ese chat terminó" : ""));
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.cursoDeContesto();
    }

    /** Sin cupo de IA no se le contesta nada a la otra persona. A ti sí se te dice, una vez por chat, para que no quede esperando sin que lo sepas. */
    private static void sinCupo(Context c, String titulo, Ausencia.Persona p) {
        synchronized (ContestoNexa.class) { if (p.avisado || p.sinCupo) return; p.sinCupo = true; }
        notificar(c, 41500 + (titulo.hashCode() & 0xff), titulo + " te escribió y no le contesté", "Por ahora me quedé sin inteligencia artificial. Contéstale tú cuando puedas.", false); Registro.i(TAG, "contesto: te avisé que no le contesté");
    }

    // ── Solo pruebas ──
    /** Empieza de cero: apagado, sin resumen; con `todo`, también sin familia ni la primera vez vista. */
    static synchronized void borrarParaPrueba(Context c, boolean todo) {
        for (Runnable q : pendientes.values()) hilo().removeCallbacks(q);
        pendientes.clear(); claves.clear(); avisosVistos.clear();
        a = new Ausencia();
        SharedPreferences.Editor e = prefs(c).edit().remove("a").remove("resumen").remove("duro").remove("carino");
        if (todo) e.clear();
        e.commit();
    }

    /** El tiempo de la ausencia se acaba ya (lo nota el próximo vistazo del reloj). */
    static synchronized void vencerParaPrueba(Context c) { Ausencia x = estado(c); if (x.encendida) { x.hasta = ahora() - 1; guardar(c); vigilar(c); } }

    // ── Avisos propios de Nexa (el aviso de lo urgente suena) ──
    static boolean notificar(Context c, int id, String titulo, String texto, boolean urgente) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            if (android.os.Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) {
                NotificationChannel ch = new NotificationChannel(CANAL, "Contesto por ti", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Lo urgente que te escriben mientras Nexa contesta por ti.");
                nm.createNotificationChannel(ch);
            }
            if (android.os.Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
            Notification.Builder b = android.os.Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c);
            b.setSmallIcon(R.drawable.ic_aviso).setContentTitle(titulo).setContentText(texto).setAutoCancel(true).setCategory(urgente ? Notification.CATEGORY_MESSAGE : Notification.CATEGORY_STATUS);
            android.content.Intent abrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (abrir != null) b.setContentIntent(android.app.PendingIntent.getActivity(c, id, abrir, android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT));
            nm.notify(id, b.build());
            return true;
        } catch (Exception e) { return false; }
    }
}
