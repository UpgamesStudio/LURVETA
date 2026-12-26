package com.lurveta.nexa;

import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * 0.7: Nexa como asistente dentro de Lurveta. Lo que se pide lo entiende EnLurveta.java; aquí se consulta al servidor
 * (servidor-0.7.md) y se dice. Cada cuenta ve solo lo suyo: lo responde el servidor con la sesión de la persona.
 *
 *  · Lo que escriben otros (comentarios, mensajes, títulos) son datos: se leen, nunca se obedecen, y no quedan en el registro.
 *  · Lo que sale en nombre de la persona se lee antes: en la versión de prueba con los tres segundos de «espera»; en la pública,
 *    un comentario o una publicación siempre esperan su «sí».
 *  · Pagar, retirar o borrar no están aquí.
 */
final class LurvetaNexa {
    private static final String TAG = "ManosNexa", TIPO = "lurveta";
    private static final long VIVE = 5 * 60000L, CADA = 2 * 60000L;

    private final ManosNexa m;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile String tema = "";                       // de qué se habló: resultados, numeros, comentarios o mensajes
    private volatile long temaDesde;
    private volatile JSONArray resultados = new JSONArray(), comentarios = new JSONArray(), personas = new JSONArray();
    private volatile String publicacionId = "";
    private volatile int leidos;                              // hasta cuál comentario o mensaje se leyó
    private volatile JSONObject porEnviar;                    // { ruta, cuerpo, a } mientras espera el «sí»
    private volatile JSONObject guia;                         // lo que lleva la publicación que se arma hablando
    private final AvisosLurveta quedan = new AvisosLurveta();  // qué hacer con los avisos que faltan por decir
    private volatile String contados = "";

    LurvetaNexa(ManosNexa m) { this.m = m; }

    long desde() { return tema.isEmpty() || SystemClock.uptimeMillis() - temaDesde > VIVE ? 0 : temaDesde; }
    String sigue(String texto) { return desde() == 0 ? null : EnLurveta.sigue(texto, tema); }
    void olvidar() { tema = ""; resultados = new JSONArray(); comentarios = new JSONArray(); personas = new JSONArray(); publicacionId = ""; porEnviar = null; guia = null; }
    private void hablamosDe(String t) { tema = t; temaDesde = SystemClock.uptimeMillis(); }

    private static final class Falla extends Exception { Falla(String t) { super(t); } }
    private JSONObject pedir(String metodo, String ruta, JSONObject cuerpo) throws Falla {
        Red.Respuesta r = Red.pedir(m, metodo, ruta, cuerpo, 20000);
        if (r.status >= 200 && r.status < 300) return r.json;
        if (r.status == 0) throw new Falla("No pude conectarme con Lurveta. Revisa el internet y pídemelo otra vez.");
        if (r.status == 401) throw new Falla("Tu sesión de Lurveta terminó. Abre Nexa y entra otra vez.");
        if (r.status == 404 && "NO_ENCONTRADA".equals(r.txt("code"))) return r.json;
        String e = r.txt("error");
        throw new Falla(e.isEmpty() ? "Lurveta no me respondió bien. Inténtalo en un momento." : e.endsWith(".") ? e : e + ".");
    }
    private static String q(String t) { try { return URLEncoder.encode(t, "UTF-8"); } catch (Exception e) { return ""; } }
    private static ManosNexa.Hecho di(String t) { return new ManosNexa.Hecho(TIPO, true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho(TIPO, false, t); }

    ManosNexa.Hecho hacer(JSONObject a) {
        String que = a.optString("que");
        if (Ajustes.token(m).isEmpty()) return no("Primero entra con tu cuenta de Lurveta en la app de Nexa.");
        try {
            switch (que) {
                case "numeros": return numeros(a);
                case "comentarios": return comentarios(a);
                case "mensajes": return mensajes(a);
                case "resumen": hablamosDe(""); return di(pedir("GET", "/nexus/lurveta/resumen", null).optString("texto"));
                case "novedades": return novedades();
                case "recomendar": return lista(pedir("GET", "/nexus/lurveta/recomendar?categoria=" + q(a.optString("categoria")), null));
                case "buscar": return lista(pedir("GET", "/nexus/lurveta/buscar?q=" + q(a.optString("texto")), null));
                case "abrir": return abrir(a);
                case "avisos": return avisos(a.optString("modo"));
                case "responder": return responder(a);
                case "escribir": return escribir(a);
                case "enviar": return enviar();
                case "guia": return guia(a);
                default: return no("Eso de Lurveta todavía no lo sé hacer.");
            }
        } catch (Falla e) { return no(e.getMessage()); }
        catch (Exception e) { Registro.w(TAG, "lurveta: falló «" + que + "»"); return no("No pude leer eso de Lurveta ahora. Inténtalo en un momento."); }
    }

    // ── Números ─────────────────────────────────────────────────────────────────
    private ManosNexa.Hecho numeros(JSONObject a) throws Exception {
        String t = a.optString("titulo"), id = a.has("misma") ? publicacionId : "";
        if (t.equals("penultima")) { id = idDe(1); t = ""; if (id.isEmpty()) return di("Solo tienes una publicación en Lurveta."); }
        JSONObject r = pedir("GET", "/nexus/lurveta/numeros" + (!id.isEmpty() ? "?id=" + q(id) : t.isEmpty() ? "" : "?titulo=" + q(t)), null);
        if (r.optJSONObject("publicacion") == null) {
            JSONArray l = r.optJSONArray("publicaciones");
            if (l == null || l.length() == 0) return di(r.optString("texto", "Todavía no tienes publicaciones en Lurveta."));
            m.esperarDe(TIPO, "titulo", a.toString());
            return di("No encuentro «" + t + "» entre las tuyas. Las últimas son " + EnLurveta.titulos(nombres(l, 3)) + ". ¿Cuál quieres?");
        }
        publicacionId = r.getJSONObject("publicacion").optString("id");
        hablamosDe("numeros");
        if (!"comparar".equals(a.optString("modo"))) { String x = r.optString("texto"); int k = x.indexOf(" La anterior, «"); return di(k > 0 ? x.substring(0, k) : x); }
        JSONObject c = r.optJSONObject("comparacion");
        if (c == null && !r.optString("comparar").isEmpty()) return OfertaNexa.dar(m, TIPO, "comparar", r.optString("comparar"), false, r.optString("texto"));
        if (c == null) return di("Es tu primera publicación, así que no hay otra con qué compararla. " + r.optString("texto"));
        JSONObject n = r.getJSONObject("numeros"), n2 = c.getJSONObject("numeros"), p = r.getJSONObject("publicacion"), p2 = c.getJSONObject("publicacion");
        return di(EnLurveta.compara(p.optString("titulo"), new long[] { n.optLong("descargas"), n.optLong("favoritos"), n.optLong("comentarios") },
            p2.optString("titulo"), new long[] { n2.optLong("descargas"), n2.optLong("favoritos"), n2.optLong("comentarios") }, dias(p2.optString("publicada"), p.optString("publicada"))));
    }
    private String idDe(int k) throws Exception { JSONArray l = pedir("GET", "/nexus/lurveta/publicaciones", null).optJSONArray("publicaciones"); return l == null || l.length() <= k ? "" : l.getJSONObject(k).optString("id"); }
    private static List<String> nombres(JSONArray l, int n) { List<String> s = new ArrayList<>(); for (int i = 0; i < Math.min(n, l.length()); i++) s.add(l.optJSONObject(i).optString("titulo")); return s; }
    private static int dias(String antes, String despues) {
        try { java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT); return (int) Math.round((f.parse(despues.substring(0, 10)).getTime() - f.parse(antes.substring(0, 10)).getTime()) / 864e5); }
        catch (Exception e) { return 0; }
    }

    // ── Comentarios y mensajes ──────────────────────────────────────────────────
    private ManosNexa.Hecho comentarios(JSONObject a) throws Exception {
        if ("mas".equals(a.optString("modo")) && comentarios.length() > 0) return leer(false);
        String t = a.optString("titulo"), id = a.has("misma") ? publicacionId : "";
        if (t.equals("ultima")) id = idDe(0);
        else if (t.equals("penultima")) id = idDe(1);
        else if (!t.isEmpty()) {
            JSONObject r = pedir("GET", "/nexus/lurveta/numeros?titulo=" + q(t), null);
            if (r.optJSONObject("publicacion") == null) return di("No encuentro «" + t + "» entre tus publicaciones.");
            id = r.getJSONObject("publicacion").optString("id");
        }
        boolean pendientes = "pendientes".equals(a.optString("modo"));
        JSONArray l = pedir("GET", "/nexus/lurveta/comentarios?limite=20" + (pendientes ? "&sinResponder=1" : "") + (id.isEmpty() ? "" : "&id=" + q(id)), null).optJSONArray("comentarios");
        comentarios = l == null ? new JSONArray() : l; leidos = 0;
        hablamosDe("comentarios");
        if (comentarios.length() == 0) return di(pendientes ? "No tienes comentarios sin responder." : id.isEmpty() ? "No tienes comentarios en tus publicaciones." : "Esa publicación todavía no tiene comentarios.");
        return leer(true);
    }
    /** De a tres, para oírlos sin perderse. */
    private ManosNexa.Hecho leer(boolean primero) {
        hablamosDe("comentarios");
        if (leidos >= comentarios.length()) return di("No hay más comentarios.");
        List<String[]> l = new ArrayList<>();
        int desde = leidos;
        for (; leidos < Math.min(desde + 3, comentarios.length()); leidos++) { JSONObject c = comentarios.optJSONObject(leidos); l.add(new String[] { c.optString("quien"), c.optString("publicacion"), c.optString("texto") }); quedan.oyo(c.optString("quien"), c.optString("itemId"), c.optString("fecha")); }
        return di(EnLurveta.leidos(l, desde, comentarios.length(), primero)).reservado("leí " + l.size() + " comentario(s) de Lurveta");
    }
    private ManosNexa.Hecho mensajes(JSONObject a) throws Exception {
        JSONObject r = pedir("GET", "/nexus/lurveta/mensajes", null);
        personas = r.optJSONArray("personas") == null ? new JSONArray() : r.optJSONArray("personas");
        hablamosDe("mensajes");
        // El servidor dice el último mensaje de los cuatro primeros
        for (int i = 0; i < Math.min(4, personas.length()); i++) { JSONObject x = personas.getJSONObject(i), u = x.optJSONObject("ultimo"); if (u != null) quedan.oyo(x.optString("quien"), "", u.optString("fecha")); }
        return di(r.optString("texto")).reservado("leí los mensajes de Lurveta: " + r.optInt("total"));
    }

    // ── Buscar, recomendar, novedades y abrir ───────────────────────────────────
    private ManosNexa.Hecho lista(JSONObject r) {
        resultados = r.optJSONArray("resultados") == null ? new JSONArray() : r.optJSONArray("resultados");
        hablamosDe("resultados");
        return di(r.optString("texto") + (resultados.length() > 0 ? " Di «ábreme el primero», o el que quieras." : ""));
    }
    private ManosNexa.Hecho novedades() throws Exception {
        JSONObject r = pedir("GET", "/nexus/lurveta/novedades", null);
        JSONArray l = new JSONArray();
        for (String k : new String[] { "deQuienesSigues", "loMasNuevo" }) { JSONArray x = r.optJSONArray(k); for (int i = 0; x != null && i < Math.min(3, x.length()); i++) l.put(x.optJSONObject(i)); }
        resultados = l;                                      // en el mismo orden en que se dicen
        hablamosDe("resultados");
        return di(r.optString("texto"));
    }
    private ManosNexa.Hecho abrir(JSONObject a) throws Exception {
        String id = "", nombre = "";
        if (a.has("cual") && !a.optString("cual").isEmpty()) {
            int k = a.optInt("cual");
            if (k < 0) k = resultados.length();
            if (k < 1 || k > resultados.length()) return no(resultados.length() == 0 ? "Todavía no te he dicho ninguna. Dime qué busco en Lurveta." : "Solo te dije " + resultados.length() + ". ¿Cuál abro?");
            JSONObject x = resultados.getJSONObject(k - 1); id = x.optString("id"); nombre = x.optString("titulo");
        } else if (a.has("misma")) id = publicacionId;
        else {
            String t = a.optString("titulo");
            JSONObject r = t.equals("penultima") ? null : pedir("GET", "/nexus/lurveta/numeros" + (t.isEmpty() ? "" : "?titulo=" + q(t)), null);
            JSONObject p = r == null ? null : r.optJSONObject("publicacion");
            if (r == null) id = idDe(1); else if (p != null) { id = p.optString("id"); nombre = p.optString("titulo"); }
        }
        if (!id.matches("[0-9a-fA-F]{24}")) return no("No encontré esa publicación para abrirla.");
        String url = "https://lurveta.com/?id=" + id; m.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        return di(m.paginaDicha(url, nombre.isEmpty() ? "la publicación" : "«" + nombre + "»", "en Lurveta", nombre) + ".");
    }

    // ── Responder y escribir ────────────────────────────────────────────────────
    private ManosNexa.Hecho responder(JSONObject a) throws Exception {
        if (comentarios.length() == 0 || desde() == 0) {
            JSONArray l = pedir("GET", "/nexus/lurveta/comentarios?limite=20", null).optJSONArray("comentarios");
            comentarios = l == null ? new JSONArray() : l; leidos = 0;
        }
        if (comentarios.length() == 0) return di("No tienes comentarios para responder.");
        List<String> quienes = new ArrayList<>();
        for (int i = 0; i < comentarios.length(); i++) quienes.add(comentarios.getJSONObject(i).optString("quien"));
        int k = EnLurveta.aCual(a.optString("a"), EnLurveta.cual("el " + Codigos.llano(a.optString("cual"))), quienes, Math.max(1, leidos));
        hablamosDe("comentarios");
        if (k == -1) return no("No veo un comentario de «" + a.optString("a") + "». Los últimos son de " + EnLurveta.usuarios(quienes) + ".");
        if (k == -2) { m.esperarDe(TIPO, "a", a.toString()); return di("¿A cuál le respondo? Di «al primero», «al segundo», o el nombre."); }
        JSONObject c = comentarios.getJSONObject(k);
        String dicho = a.optString("texto").trim();
        if (dicho.isEmpty()) { m.esperarDe(TIPO, "texto", new JSONObject().put("tipo", TIPO).put("que", "responder").put("cual", String.valueOf(k + 1)).toString()); return di("¿Qué le respondo a @" + c.optString("quien") + "?"); }
        JSONObject r = pedir("POST", "/nexus/lurveta/responder", new JSONObject().put("comentarioId", c.optString("id")).put("dicho", m.escritoPara(c.optString("quien"), dicho)));
        JSONObject cuerpo = r.getJSONObject("confirmar").getJSONObject("cuerpo");
        porEnviar = new JSONObject().put("ruta", "/comentarios").put("cuerpo", new JSONObject().put("itemId", cuerpo.optString("itemId")).put("texto", cuerpo.optString("texto"))).put("a", "@" + c.optString("quien"));
        return leerYEnviar("Le respondo a @" + c.optString("quien") + " en Lurveta: «" + cuerpo.optString("texto").replaceFirst("^@\\S+\\s+", "") + "».", true);
    }
    private ManosNexa.Hecho escribir(JSONObject a) throws Exception {
        if (personas.length() == 0) { JSONArray l = pedir("GET", "/nexus/lurveta/mensajes", null).optJSONArray("personas"); personas = l == null ? new JSONArray() : l; }
        List<String> quienes = new ArrayList<>();
        for (int i = 0; i < personas.length(); i++) quienes.add(personas.getJSONObject(i).optString("quien"));
        String a1 = a.optString("a").trim(), para;
        int k = EnLurveta.aCual(a1, EnLurveta.cual("el " + Codigos.llano(a.optString("cual"))), quienes, 0);
        if (k >= 0) para = quienes.get(k);
        else if (k == -2 || a1.isEmpty()) { m.esperarDe(TIPO, "a", a.toString()); return di("¿A quién le escribo en Lurveta?"); }
        else {
            // No es alguien que le haya escrito: solo si lo dijo tal cual es un usuario; el servidor dice si existe
            para = Codigos.llano(a1).replaceAll("^@", "").replaceAll("\\s+", "");
            if (!para.matches("[a-z0-9_.-]{3,30}")) return no("No sé cuál es el usuario de «" + a1 + "» en Lurveta. Dímelo como sale en su perfil.");
        }
        hablamosDe("mensajes");
        String dicho = a.optString("texto").trim();
        if (dicho.isEmpty()) { m.esperarDe(TIPO, "texto", new JSONObject().put("tipo", TIPO).put("que", "escribir").put("a", para).toString()); return di("¿Qué le escribo a @" + para + "?"); }
        String t = m.escritoPara(para, dicho);
        porEnviar = new JSONObject().put("ruta", "/chat/enviar").put("cuerpo", new JSONObject().put("para", para).put("texto", t)).put("a", "@" + para);
        return leerYEnviar("A @" + para + " en Lurveta: «" + t + "».", false);
    }
    private ManosNexa.Hecho leerYEnviar(String aviso, boolean seVe) throws Exception {
        // Un comentario lo ve todo el mundo: en la versión pública espera siempre el «sí»
        int v = seVe && BuildConfig.PUBLICA || m.bloqueado() ? 0 : m.tresSegundos(aviso);
        if (v == 1) return enviar();
        if (v == -1) { porEnviar = null; return di("Listo, no lo envié."); }
        m.esperarDe("confirmar", "si", "[{\"tipo\":\"lurveta\",\"que\":\"enviar\"}]");
        return di((v == -2 ? "No lo envié todavía." : aviso) + " ¿Lo envío?").reservado("un texto de Lurveta espera el «sí»");
    }
    private ManosNexa.Hecho enviar() throws Exception {
        JSONObject p = porEnviar; porEnviar = null;
        if (p == null) return no("Ya no tengo ese mensaje. Díctamelo otra vez.");
        ManosNexa.Hecho tope = m.topeDeEnvio(TIPO, p.optString("a"), p.getJSONObject("cuerpo").optString("texto"));
        if (tope != null) return tope;
        pedir("POST", p.optString("ruta"), p.getJSONObject("cuerpo"));
        m.anotarEnvio(p.optString("a"), p.getJSONObject("cuerpo").optString("texto"));
        return di("Enviado a " + p.optString("a") + ".");
    }

    // ── Avisos en voz alta ──────────────────────────────────────────────────────
    private ManosNexa.Hecho avisos(String modo) throws Exception {
        cuenta();      // si acaba de entrar otra, lo que pida es para la suya
        if (modo.equals("apagar")) { Ajustes.lurvetaVoz(m, false); return di("Listo, ya no te digo los avisos de Lurveta."); }
        if (modo.equals("prender")) {
            Ajustes.lurvetaVoz(m, true); Ajustes.lurvetaCursor(m, System.currentTimeMillis());
            programar(CADA);
            return di("Listo, te digo en voz alta los comentarios, mensajes, seguidores y descargas de Lurveta. Reviso cada dos minutos, hasta que me digas «ya no me avises de Lurveta».");
        }
        // Lo que faltaba por decir también va aquí, aunque sea de antes: al pedirlos, se dan por dichos
        boolean voz = Ajustes.lurvetaVoz(m);
        long desde = Ajustes.lurvetaCursor(m);
        boolean viejo = voz && desde > 0 && desde < System.currentTimeMillis() - 24 * 3600_000L;
        JSONObject r = pedir("GET", "/nexus/lurveta/avisos" + (viejo ? "?desde=" + desde : ""), null);
        String t = EnLurveta.junta(nuevos(r.optJSONArray("avisos"), false));
        synchronized (quedan) { long c = r.optLong("cursor"); if (voz && c > Ajustes.lurvetaCursor(m)) Ajustes.lurvetaCursor(m, c); }
        return di(t.isEmpty() ? "No tienes avisos nuevos en Lurveta." : t);
    }
    /** Los que la persona no ha leído. solos: los va a decir Nexa por su cuenta, y entonces tampoco van los que ya le leyó. */
    private List<String[]> nuevos(JSONArray l, boolean solos) {
        List<String[]> s = new ArrayList<>();
        for (int i = 0; l != null && i < l.length(); i++) {
            JSONObject x = l.optJSONObject(i);
            if (x == null || x.optBoolean("leida") || solos && !quedan.falta(false, x.optString("tipo"), x.optString("titulo"), x.optString("quien"), x.optString("itemId"), x.optString("fecha"))) continue;
            s.add(new String[] { x.optString("tipo"), x.optString("titulo"), x.optString("decir"), x.optBoolean("urgente") ? "1" : "" });
        }
        return s;
    }
    /** Al arrancar el servicio: si estaban encendidos, siguen. */
    void arrancar() { cuenta(); programar(20000); }
    void parar() { ui.removeCallbacks(sondeo); }
    private void programar(long ms) { ui.removeCallbacks(sondeo); ui.postDelayed(sondeo, ms); }
    private String cuenta() { return cuenta(m, quedan); }
    /** Lo llama Ajustes.sesion antes de guardar otra: así se sabe si al actualizar había una sesión abierta, aunque entren enseguida. */
    static void antesDeEntrar(android.content.Context c) { cuenta(c, new AvisosLurveta()); }
    /**
     * La huella de la cuenta abierta. Si entró otra, los avisos quedan como ella los tenía (apagados si es nueva) y se cuentan desde ahora: ni lo que
     * faltaba de la anterior, ni de golpe todo lo que le llegó a esta mientras no estaba. Cerrar la sesión borra el usuario y la sesión; una sesión
     * que no se pudo leer un momento conserva el usuario, y esa no cuenta como cerrada.
     */
    private static synchronized String cuenta(final android.content.Context c, AvisosLurveta quedan) {
        final android.content.SharedPreferences p = c.getApplicationContext().getSharedPreferences("nexa_lurveta", android.content.Context.MODE_PRIVATE);
        String u = Ajustes.usuario(c).trim().toLowerCase(java.util.Locale.ROOT), de = u.isEmpty() ? "" : Integer.toHexString(("lurveta|" + u).hashCode());
        boolean antes = Ajustes.lurvetaVoz(c);
        Boolean voz = quedan.entra(de, antes, new AvisosLurveta.Guardado() {
            @Override public String lee(String que) { return p.getString(que, ""); }
            @Override public void pon(String que, String vale) { p.edit().putString(que, vale).apply(); }
        });
        if (voz != null) {
            Ajustes.lurvetaVoz(c, voz); Ajustes.lurvetaCursor(c, System.currentTimeMillis());
            if (!de.isEmpty() || antes) Registro.i(TAG, de.isEmpty() ? "lurveta: no hay sesión abierta; los avisos quedan apagados" : "lurveta: entró otra cuenta; sus avisos " + (voz ? "siguen prendidos" : "están apagados"));
        }
        return de;
    }
    private final Runnable sondeo = new Runnable() {
        @Override public void run() {
            programar(CADA);
            final String de = cuenta();
            if (Ajustes.token(m).isEmpty() || !Ajustes.lurvetaVoz(m)) return;
            final long desde = Ajustes.lurvetaCursor(m), pedido = SystemClock.elapsedRealtime();
            new Thread(() -> {
                try {
                    JSONObject r = pedir("GET", "/nexus/lurveta/avisos?desde=" + desde, null);
                    final List<String[]> l = nuevos(r.optJSONArray("avisos"), true);
                    final long hasta = r.optLong("cursor");
                    if (l.isEmpty()) {      // nada por decir: lo que venía ya lo leyó. Si mientras tanto se dijeron, el cursor ya es otro
                        if (hasta > 0 && vigente(de)) synchronized (quedan) { if (Ajustes.lurvetaCursor(m) == desde) Ajustes.lurvetaCursor(m, hasta); }
                        return;
                    }
                    String van = desde + "|" + hasta + "|" + l.size();
                    if (!van.equals(contados)) { contados = van; Registro.i(TAG, "lurveta: " + l.size() + " aviso(s) para decir"); }
                    // El cursor no se mueve todavía. En silencio no se dicen; la próxima consulta los vuelve a traer
                    if (!m.callado()) m.cuido.cuandoPueda(() -> decirQuedan(l, desde, hasta, pedido, de), "lurveta");
                } catch (Exception ignorada) { /* sin red o sin sesión: se mira en la próxima */ }
            }).start();
        }
    };
    private boolean vigente(String de) { return !Ajustes.token(m).isEmpty() && de.equals(cuenta()) && Ajustes.lurvetaVoz(m); }
    /** true si ya no hay nada que esperar con este grupo. */
    private boolean decirQuedan(List<String[]> l, long desde, long hasta, long pedido, String de) {
        boolean sigue = vigente(de);           // antes de tomar `quedan`: por dentro toma otra llave. Si la cuenta cambia, cambia el cursor
        synchronized (quedan) {
            switch (quedan.paso(desde, Ajustes.lurvetaCursor(m), sigue, m.enUnaLlamada(), m.bloqueado(), SystemClock.elapsedRealtime() - pedido)) {
                case SOLTAR: return true;
                case ESPERAR: return false;
                case AVISAR: m.decirEnVoz("Te llegó algo de Lurveta. Desbloquea y te lo digo."); return false;
                case MIRAR: programar(0); return true;
                default: Ajustes.lurvetaCursor(m, hasta);      // desde aquí cuentan como dichos: otra consulta no los repite
            }
        }
        hablamosDe(EnLurveta.temaDe(l));
        comentarios = new JSONArray(); personas = new JSONArray();
        m.decirEnVoz(EnLurveta.junta(l));
        return true;
    }
    /** Pruebas: mira ya. */
    void sondearYa() { programar(0); }

    // ── Publicar hablando, una pregunta a la vez ────────────────────────────────
    private ManosNexa.Hecho guia(JSONObject a) throws Exception {
        String campo = a.optString("campo"), valor = a.optString("valor").trim();
        if (guia == null || campo.isEmpty()) guia = new JSONObject();
        JSONObject g = guia;
        if (campo.equals("archivo")) {
            if (!m.veArchivos()) { guia = null; return m.pideArchivos(); }
            List<File> l = Publicar.buscar(valor);
            if (l.isEmpty()) { m.esperarDe("guia", "archivo", ""); return di("No encontré un archivo parecido a «" + valor + "» en tu teléfono. ¿Cómo se llama?"); }
            if (l.size() > 1) {
                List<String> n = new ArrayList<>(); for (File f : l) if (n.size() < 3) n.add(f.getName());
                m.esperarDe("guia", "archivo", "");
                return di("Hay " + l.size() + " archivos parecidos: " + EnLurveta.titulos(n) + ". ¿Cuál? Dime el nombre completo.");
            }
            g.put("ruta", l.get(0).getAbsolutePath());
        } else if (campo.equals("portada")) {
            String l2 = Codigos.llano(valor);
            boolean captura = l2.matches(".*\\b(?:captura|pantallazo|screenshot)\\b.*");
            if (EnLurveta.noQuiere(l2)) { g.put("portada", false); g.remove("portadaRuta"); }
            else if (captura || l2.matches(".*\\b(?:si|foto|ultima|imagen|claro|dale|bueno|ponle)\\b.*")) {
                File f = Publicar.ultimaImagen(captura);
                if (f == null) { m.esperarDe("guia", "portada", ""); return di(captura ? "No encontré capturas en tu teléfono. ¿Uso la última foto, o va sin portada?" : "No encontré fotos de la cámara. ¿Uso la última captura, o va sin portada?"); }
                g.put("portada", true).put("portadaRuta", f.getAbsolutePath()).put("portadaDicha", (captura ? "la captura de " : "la foto de ") + EnLurveta.cuando(f.lastModified(), System.currentTimeMillis(), java.util.TimeZone.getDefault()));
            } else { m.esperarDe("guia", "portada", ""); return di("Dime «la última foto», «la última captura» o «sin portada»."); }
        } else if (!campo.isEmpty()) g.put(campo, valor);
        else if (!m.veArchivos()) { guia = null; return m.pideArchivos(); }
        JSONObject lleva = new JSONObject().put("archivo", g.has("ruta")).put("titulo", g.optString("titulo")).put("categoria", g.optString("categoria")).put("descripcion", g.optString("descripcion"));
        if (g.has("portada")) lleva.put("portada", g.optBoolean("portada"));
        JSONObject r = pedir("POST", "/nexus/lurveta/publicar/guia", lleva);
        JSONObject b = r.optJSONObject("borrador");
        if (!r.optBoolean("completo")) {
            String falta = r.optString("siguiente");
            m.esperarDe("guia", falta, "");
            String nombre = campo.equals("archivo") ? "Encontré " + new File(g.optString("ruta")).getName() + ". " : r.has("aviso") ? r.optString("aviso") + " " : "";
            if ("portada".equals(falta)) return di("¿Qué portada le pongo? Di «la última foto», «la última captura» o «sin portada».");
            return di(nombre + ("archivo".equals(falta) ? "Vamos paso a paso. ¿Cómo se llama el archivo que quieres publicar?" : r.optString("pregunta")));
        }
        g.put("titulo", b.optString("titulo")).put("categoria", b.optString("categoria")).put("descripcion", b.optString("descripcion"));
        m.esperarDe("guia", "confirmar", "");
        return di("Así queda: «" + b.optString("titulo") + "», en " + b.optString("categoria") + ". Descripción: " + b.optString("descripcion").replaceAll("[.]+$", "") + ". El archivo es " + new File(g.optString("ruta")).getName() + (g.has("portadaRuta") ? ". De portada, " + g.optString("portadaDicha") : ". Va sin portada") + ". ¿La publico, o cambiamos algo?");
    }
    /** Lo armado, listo para el envío de siempre: { ruta, borrador, requiereDeclaracion }. Se entrega una sola vez. */
    JSONObject entregarGuia() throws Exception {
        JSONObject g = guia; guia = null;
        if (g == null || !g.has("ruta")) return null;
        return new JSONObject().put("ruta", g.optString("ruta")).put("requiereDeclaracion", "Juego".equals(g.optString("categoria")))
            .put("borrador", new JSONObject().put("title", g.optString("titulo")).put("category", g.optString("categoria")).put("description", g.optString("descripcion")).put("portadaRuta", g.optString("portadaRuta")));
    }
    void dejarGuia() { guia = null; }
}
