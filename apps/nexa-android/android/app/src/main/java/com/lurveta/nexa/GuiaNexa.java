package com.lurveta.nexa;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * 0.7, lámina 16: «¿qué hago aquí?». El cerebro de siempre (/nexus/manos) dice el siguiente paso, pero Nexa no lo hace: lo cuenta con
 * palabras, lo marca en la pantalla y espera a que la persona lo toque. Claves, códigos, pagos y borrar son solo de la persona.
 * Gratis para todos. Lo que se entiende y lo que se dice, en Guia.java. Todo pasa en el hilo de trabajo de ManosNexa.
 */
final class GuiaNexa {
    private GuiaNexa() {}
    private static final String TAG = "ManosNexa", TIPO = "guia_paso", ESPERA = "paso_guia";
    private static final int MAX = 20; private static final long VIDA = 180000;

    private static final class G {
        String meta = "", tipo = "", nombre = "", dicho = "", nota = "", delicado = "", app = ""; int paso; JSONArray hechos = new JSONArray(); JSONObject accion; List<ManosNexa.Nodo> nodos;
        Rect r = new Rect(); int huella; boolean espera, tocado, falta; long hasta;
    }
    private static volatile G g;
    private static View marca;

    static boolean activa() { G x = g; return x != null && SystemClock.uptimeMillis() < x.hasta; }
    /** Se acabó: sin marca y sin mirar los toques. */
    static void fin(ManosNexa m) { if (g == null) return; g = null; m.noEsperesDe(ESPERA); Registro.i(TAG, "guía: termina"); m.ui.post(() -> marcar(m, null)); oir(m, false); }

    // ── Lo que se pide ───────────────────────────────────────────────────────────
    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho(TIPO, true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho(TIPO, false, t); }

    /** Con la guía andando, lo que la persona contesta. null: no era para la guía. */
    static String respuesta(ManosNexa m, String dicho) {
        boolean pregunta = m.esperaDe(ESPERA); if (!pregunta && !activa()) return null;
        // Nexa está esperando la respuesta a otra cosa (sonó un recordatorio, preguntó algo): ese «listo» no es para la guía
        if (!pregunta && m.esperaRespuesta()) return null;
        if (pregunta && activa() && g.falta && Ordenes.entender(dicho) == null && !Guia.sigue(dicho).matches("salir|atras|leer")) return "[" + Ordenes.paso(TIPO, "que", "dato", "dato", dicho.trim()) + "]";
        String s = Guia.sigue(dicho);
        if (!s.isEmpty() && (activa() || s.equals("salir") || s.equals("leer") || s.equals("atras"))) return "[" + Ordenes.paso(TIPO, "que", "sigue", "como", s) + "]";
        String e = Ordenes.entender(dicho); boolean nueva = e != null && !e.contains("\"" + TIPO + "\"");
        if (pregunta && (!activa() || dicho.trim().matches("(?i)(?:no,? |mejor |ahora |pues )*(?:quiero|quisiera|necesito|me gustar[ií]a|ll[eé]vame|ens[eé][ñn]ame) .{4,}")) && e == null && dicho.trim().split("\\s+").length <= 14) return "[" + Ordenes.paso(TIPO, "que", "meta", "meta", dicho.trim().replaceAll("[.¿?¡!]+$", "").replaceAll("(?i)^(?:quiero|quisiera|necesito|me gustar[ií]a) ", "")) + "]";
        // Con un paso a la vista, algo que no se entiende no cambia la meta: se repite el paso
        if (pregunta && activa() && e == null) return "[" + Ordenes.paso(TIPO, "que", "sigue", "como", "nose") + "]";
        if (e == null || nueva) fin(m); return null;
    }

    static ManosNexa.Hecho hacer(ManosNexa m, JSONObject a) {
        try {
            String que = a.optString("que");
            if (que.equals("sigue")) return sigue(m, a.optString("como"));
            if (que.equals("dato")) { G x = g; if (x == null) return aqui(m); x.falta = false; x.hasta = SystemClock.uptimeMillis() + VIDA; x.meta = x.meta + ". " + a.optString("dato").trim(); anota(x, "preguntar", "La persona contestó: " + ManosNexa.paraFuera(a.optString("dato").trim())); return pensar(m, x, ""); }
            fin(m); String meta = a.optString("meta").trim();
            if (que.equals("meta") && meta.isEmpty()) { m.esperarDe(ESPERA, "que", ""); return si("¿Qué quieres lograr? Dímelo y te llevo de a un paso."); }
            if (que.equals("meta")) return empezar(m, meta);
            return aqui(m);
        } catch (Exception e) { Registro.w(TAG, "guía", e); return no("No pude mirar bien esta pantalla. Pídemelo otra vez."); }
    }

    // ── Dónde estás ──────────────────────────────────────────────────────────────
    private static ManosNexa.Hecho aqui(ManosNexa m) {
        List<ManosNexa.Nodo> l = m.leer(); AccessibilityNodeInfo raiz = m.raizDeApp(); String app = app(m, raiz), titulo = titulo(raiz, app, l); List<String> nombres = new ArrayList<>();
        for (ManosNexa.Nodo n : l) if (n.clic || n.edita) { String t = nombre(n, l); if (!t.isEmpty() && Guia.delicado(n.clave, t, "").isEmpty()) nombres.add(t); }
        List<String> util = Guia.loUtil(nombres); String todo = Guia.aqui(titulo, app, util); int c = todo.startsWith("Estás en") ? todo.indexOf(". ") : -1; String cab = c < 0 ? "¿Qué hago aquí?" : todo.substring(0, c), cuerpo = c < 0 ? todo : todo.substring(c + 2);
        Registro.i(TAG, "guía: dónde está, " + util.size() + " cosas para tocar"); String[] piezas = util.size() > 2 ? util.subList(0, 2).toArray(new String[0]) : util.toArray(new String[0]);
        m.proxima = PanelNexa.Tarjeta.guia("", false, cab, cuerpo, "También me lo puedes decir.", piezas, new String[] { "Llévame paso a paso" }, new String[] { "llévame paso a paso" }); m.esperarDe(ESPERA, "que", ""); return si(todo);
    }
    private static String app(ManosNexa m, AccessibilityNodeInfo raiz) { return raiz == null || raiz.getPackageName() == null ? "" : m.nombreDeApp(raiz.getPackageName().toString()); }
    /** El título de la ventana; si no dice nada, lo escrito arriba del todo que no se toca. */
    private static String titulo(AccessibilityNodeInfo raiz, String app, List<ManosNexa.Nodo> l) {
        try { AccessibilityWindowInfo w = raiz == null ? null : raiz.getWindow(); String t = w == null || w.getTitle() == null ? "" : w.getTitle().toString().trim(); if (t.length() > 2 && t.length() < 40 && !t.matches(".*[./].*") && !Parecido.llano(t).equals(Parecido.llano(app))) return t; } catch (Exception e) { /* sin título */ }
        for (ManosNexa.Nodo n : l) if (!n.clic && !n.edita && n.texto.length() > 2 && n.texto.length() < 30 && n.clase.contains("TextView")) return n.texto; return "";
    }
    /** Cómo se llama lo que se toca: su texto, su descripción, o lo escrito adentro. "" si no tiene nombre. */
    private static String nombre(ManosNexa.Nodo n, List<ManosNexa.Nodo> l) {
        String t = !n.texto.isEmpty() ? n.texto : n.desc; if (!t.isEmpty()) return corta(t);
        for (ManosNexa.Nodo x : l) if (x != n && !x.clic && n.r.contains(x.r) && !(x.texto + x.desc).isEmpty()) return corta(x.texto.isEmpty() ? x.desc : x.texto); return "";
    }
    private static String corta(String t) { t = t.replaceAll("\\s+", " ").trim(); return t.length() > 40 ? t.substring(0, 38).trim() + "…" : t; }

    // ── Paso a paso ──────────────────────────────────────────────────────────────
    private static ManosNexa.Hecho empezar(ManosNexa m, String meta) {
        G x = new G(); x.meta = meta; x.hasta = SystemClock.uptimeMillis() + VIDA; g = x; Registro.i(TAG, "guía: empieza"); oir(m, true);
        // Tocó una de las piezas de «¿qué hago aquí?»: ese botón está a la vista, así que ese es el primer paso
        List<ManosNexa.Nodo> l = m.leer(); for (int i = 0; i < l.size(); i++) if (l.get(i).clic && Parecido.llano(nombre(l.get(i), l)).equals(Parecido.llano(meta))) try { return mostrar(m, x, l, new JSONObject().put("tipo", "tocar").put("i", i), ""); } catch (Exception e) { break; }
        return pensar(m, x, "");
    }
    /** Pide el siguiente paso y lo cuenta. `antes`: lo que se dice primero («Bien.»). */
    private static ManosNexa.Hecho pensar(ManosNexa m, G x, String antes) {
        try {
            if (m.vetadaDelante()) { fin(m); return no(m.avisoDelante()); }
            if (x.paso >= MAX) { fin(m); return no("Llevamos muchos pasos y no lo veo. Dime con otras palabras qué quieres y empezamos de nuevo."); }
            List<ManosNexa.Nodo> l = m.leer(); for (int k = 0; k < 6 && l.isEmpty(); k++) { SystemClock.sleep(400); l = m.leer(); }
            JSONObject c = new JSONObject().put("tarea", ManosNexa.paraFuera(x.meta)).put("paso", x.paso).put("pantalla", m.pantalla(l)).put("historial", x.hechos).put("guia", true); if (x.paso == 0) c.put("apps", m.apps());
            Red.Respuesta r = Red.pedir(m, "POST", "/nexus/manos", c, 45000); if (g != x) return si("");
            JSONObject a = r.json == null ? null : r.json.optJSONObject("accion");
            if (r.status == 0) { fin(m); return no("Sin internet no puedo pensar los pasos. Cuando vuelva, seguimos."); }
            if (r.status == 401) { fin(m); return no("Para llevarte paso a paso abre Nexa y entra con tu cuenta de Lurveta."); }
            if (r.sinCupo()) { fin(m); return no(r.txt("error")); }
            if (r.status >= 400 || a == null) { fin(m); return no("No pude pensar el siguiente paso ahora. Pídemelo otra vez en un momento."); }
            return mostrar(m, x, l, a, antes);
        } catch (Exception e) { Registro.w(TAG, "guía", e); fin(m); return no("No pude mirar bien esta pantalla. Pídemelo otra vez."); }
    }
    private static ManosNexa.Hecho mostrar(ManosNexa m, G x, List<ManosNexa.Nodo> l, JSONObject a, String antes) throws Exception {
        String t = a.optString("tipo"); if (t.equals("esperar")) { SystemClock.sleep(Math.min(3000, Math.max(300, a.optInt("ms", 1000)))); x.paso++; return pensar(m, x, antes); }
        if (t.equals("fin")) { fin(m); return si((antes.isEmpty() ? "" : antes + " ") + "Eso era todo. " + a.optString("mensaje").replaceAll("(?i)^listo[.,]? *", "").trim()); }
        if (t.equals("preguntar")) { String q = a.optString("mensaje"); if (a.optBoolean("atascado") || Cuidado.pideRuta(q)) { fin(m); return no("No encuentro por dónde se hace en este celular, así que no te digo que toques nada. Dímelo con otras palabras."); } x.falta = true; x.espera = false; m.esperarDe(ESPERA, "dato", ""); return si(q); }
        x.tipo = t; x.accion = a; x.nodos = l; x.nombre = ""; x.delicado = ""; x.r = new Rect(); x.tocado = false; x.nota = "Cuando lo hagas, sigo sola."; ManosNexa.Nodo n = null; int an = m.getResources().getDisplayMetrics().widthPixels, al = m.altoDePantalla(); String d;
        if (t.equals("tocar") || t.equals("escribir")) {
            int i = a.optInt("i", -1); n = i >= 0 && i < l.size() ? l.get(i) : a.has("texto") && t.equals("tocar") ? m.buscar(l, a.optString("texto"), false) : null; if (n == null && t.equals("escribir")) for (ManosNexa.Nodo z : l) if (z.edita && n == null) n = z;
            if (n != null) { x.nombre = nombre(n, l); ManosNexa.Nodo caja = n; if (!n.clic && !n.edita) for (ManosNexa.Nodo z : l) if (z.clic && z.r.contains(n.r) && (caja == n || z.r.width() * z.r.height() < caja.r.width() * caja.r.height())) caja = z; x.r.set(caja.r); }
        }
        String donde = x.r.isEmpty() ? "" : Guia.donde(x.r.left, x.r.top, x.r.right, x.r.bottom, an, al);
        if (t.equals("tocar")) {
            if (n != null && n.clave) x.nombre = "tu clave";
            if (x.nombre.isEmpty()) { x.espera = false; x.paso++; String que = (n == null ? "Lo que sigue no lo veo con nombre en esta pantalla." : "Hay un botón sin nombre " + donde.replace(",", "") + ".") + " No sé qué hace, así que no te digo que lo toques."; m.ui.post(() -> marcar(m, null)); Registro.i(TAG, "guía: sin nombre, no lo adivina"); m.proxima = PanelNexa.Tarjeta.guia("", false, "De esto no estoy segura", que, "Puedo leerte lo que sí entiendo, o devolvernos.", new String[0], new String[] { "Léemelo", "Devolvernos" }, new String[] { "léemelo", "devolvernos" }); m.esperarDe(ESPERA, "seguir", ""); return si("De esto no estoy segura. " + que); }
            StringBuilder cerca = new StringBuilder(); for (ManosNexa.Nodo z : l) cerca.append(z.texto).append(' '); x.delicado = Guia.delicado(n.clave, x.nombre, cerca.toString()); d = "Toca «" + x.nombre + "». Está " + donde + "."; x.nota = "Cuando lo toques, sigo sola.";
        } else if (t.equals("escribir")) { x.delicado = n == null ? "" : Guia.delicado(n.clave, x.nombre, ""); d = "Escribe «" + a.optString("texto") + "»" + (x.nombre.isEmpty() ? "" : " donde dice «" + x.nombre + "»") + (donde.isEmpty() ? "" : ", " + donde) + "."; x.nota = "Avísame con «ya», o lo escribo yo."; }
        else if (t.equals("abrir_app")) { String q = a.optString("app"); if (q.isEmpty()) q = m.nombreDeApp(a.optString("paquete")); d = "Abre " + (q.isEmpty() ? "la aplicación" : q) + "."; x.nota = "Si quieres, la abro yo."; }
        else if (t.equals("deslizar")) { String z = a.optString("direccion"); d = "Desliza la pantalla hacia " + (z.equals("abajo") ? "arriba, para ver lo que sigue." : z.equals("arriba") ? "abajo, para ver lo de antes." : z.equals("derecha") ? "la izquierda." : "la derecha."); }
        else if (t.equals("atras")) d = "Devuélvete a la pantalla anterior."; else if (t.equals("inicio")) d = "Vuelve al inicio del celular."; else if (t.equals("enviar")) { d = "Toca el botón de enviar."; x.nota = "Revísalo antes: al tocarlo, sale."; }
        else if (t.equals("recientes")) d = "Abre las aplicaciones recientes."; else if (t.equals("notificaciones")) d = "Baja la barra de notificaciones, desde el borde de arriba."; else { fin(m); return no("No encuentro por dónde se hace en este celular, así que no te digo que toques nada. Dímelo con otras palabras."); }
        x.paso++; x.dicho = x.delicado.isEmpty() ? d : Guia.dichoDelicado(x.delicado, x.nombre, donde); x.huella = ManosNexa.huella(l); x.app = m.paqueteActivo(); x.hasta = SystemClock.uptimeMillis() + VIDA;
        x.espera = true; Registro.i(TAG, "guía: paso " + x.paso + " «" + t + "»" + (x.delicado.isEmpty() ? "" : ", es de la persona (" + x.delicado + ")")); return contar(m, x, antes);
    }
    /** El paso, con su marca y su hoja. Si lo que hay que tocar queda debajo de la hoja, la hoja sale arriba. */
    private static ManosNexa.Hecho contar(ManosNexa m, G x, String antes) {
        final Rect r = new Rect(x.r); m.ui.post(() -> marcar(m, r.isEmpty() ? null : r)); boolean suyo = !x.delicado.isEmpty(), clave = x.delicado.matches("clave|codigo"), escribe = x.tipo.equals("escribir"); PanelNexa.Tarjeta t;
        if (suyo) t = PanelNexa.Tarjeta.guia("Este paso es tuyo", false, "", x.dicho, clave ? "Hago lo mismo con pagos, códigos y borrar. Sigo cuando termines." : "Eso solo lo decides tú. Sigo cuando termines.", new String[0], new String[] { x.delicado.equals("clave") ? "Ya la puse" : clave ? "Ya lo puse" : "Ya lo hice", "Salir" }, new String[] { "ya", "salir" });
        else t = PanelNexa.Tarjeta.guia((antes.isEmpty() ? "" : "Bien. ") + "Paso " + x.paso, !antes.isEmpty(), "", x.dicho, x.nota, new String[0], new String[] { escribe ? "Escríbelo tú" : x.tipo.equals("tocar") || x.tipo.equals("enviar") ? "Tócalo tú" : "Hazlo tú", escribe ? "Ya lo escribí" : "Otra vez" }, new String[] { "hazlo tú", escribe ? "ya" : "otra vez" });
        t.arriba = !r.isEmpty() && r.centerY() > m.altoDePantalla() * .58f; m.proxima = t; m.esperarDe(ESPERA, "seguir", ""); return si((antes.isEmpty() ? "" : antes + " ") + x.dicho);
    }

    // ── Lo que contesta ──────────────────────────────────────────────────────────
    private static ManosNexa.Hecho sigue(ManosNexa m, String como) throws Exception {
        G x = g; if (como.equals("salir")) { fin(m); return si("Listo, hasta aquí. Si quieres seguir, pregúntame «¿qué hago aquí?»."); }
        if (como.equals("leer")) { fin(m); String o = Ordenes.entender("léeme la pantalla"); return o == null ? aqui(m) : m.hacer(new JSONArray(o).getJSONObject(0), null, false); }
        if (x == null) return aqui(m); x.hasta = SystemClock.uptimeMillis() + VIDA;
        if (como.equals("atras")) { x.espera = false; m.hacer(new JSONObject().put("tipo", "atras"), null, false); anota(x, "atras", "Volvió atrás: ese botón no tenía nombre"); SystemClock.sleep(900); return pensar(m, x, ""); }
        if (como.equals("nose")) { if (x.dicho.isEmpty()) return aqui(m); contar(m, x, ""); return si("No te entendí. " + x.dicho + " Si ya no quieres seguir, di «salir»."); }
        if (como.equals("otra")) return x.dicho.isEmpty() ? aqui(m) : contar(m, x, "");
        if (como.equals("ya")) { if (x.espera && x.delicado.isEmpty() && x.tipo.matches("tocar|abrir_app|deslizar") && ManosNexa.huella(m.leer()) == x.huella) { contar(m, x, ""); return si("Todavía lo veo igual. " + x.dicho); } x.espera = false; anota(x, x.tipo, hizo(x)); return pensar(m, x, "Bien."); }
        // «Tócalo tú»: lo hace Nexa, con los mismos límites de siempre. Lo delicado no
        if (!x.delicado.isEmpty()) { contar(m, x, ""); return si("Ese paso es solo tuyo: no lo toco. " + x.dicho); }
        if (x.accion == null) return aqui(m); List<ManosNexa.Nodo> ya = m.leer();
        if (x.tipo.matches("tocar|escribir") && !x.r.isEmpty() && !ya.isEmpty() && !sigueAhi(x, ya)) { x.espera = false; Registro.i(TAG, "guía: eso ya no está, mira otra vez"); anota(x, x.tipo, "La pantalla cambió"); return pensar(m, x, ""); }   // no toca lo que quedó en su lugar
        x.espera = false; m.ui.post(() -> marcar(m, null)); ManosNexa.Hecho h = m.hacerDeGuia(x.meta, x.accion, x.nodos); if (g != x) return h;
        if (!h.ok) { fin(m); return h; } anota(x, x.tipo, h.texto); SystemClock.sleep(900); return pensar(m, x, "Hecho.");
    }
    private static String hizo(G x) { return "La persona lo hizo: " + (x.delicado.matches("clave|codigo") ? "puso su " + x.delicado.replace("codigo", "código") : x.dicho); }
    private static void anota(G x, String tipo, String t) { try { if (x.hechos.length() > 11) x.hechos.remove(0); x.hechos.put(new JSONObject().put("accion", tipo).put("ok", true).put("texto", t)); } catch (Exception e) { /* es una ayuda para el cerebro */ } }

    // ── Ver que lo hizo ──────────────────────────────────────────────────────────
    private static void oir(ManosNexa m, boolean si) {
        try { AccessibilityServiceInfo i = m.getServiceInfo(); if (i == null) return; int e = si ? i.eventTypes | AccessibilityEvent.TYPE_VIEW_CLICKED : i.eventTypes & ~AccessibilityEvent.TYPE_VIEW_CLICKED; if (e != i.eventTypes) { i.eventTypes = e; m.setServiceInfo(i); } } catch (Exception e) { Registro.w(TAG, "guía: sin los toques", e); }
    }
    private static final int[] turno = new int[1]; private static long miradoEn;
    /** Cada toque y cada cambio de pantalla, mientras espera. Nada de esto se guarda ni sale del celular. */
    static void evento(ManosNexa m, AccessibilityEvent e) {
        final G x = g; if (x == null || !x.espera || e == null) return; if (!activa()) { fin(m); return; }
        String pk = e.getPackageName() == null ? "" : e.getPackageName().toString(); if (pk.equals("com.android.systemui") || pk.contains("inputmethod") || pk.equals(m.getPackageName()) && !ManosNexa.pruebaAjena) return;
        int t = e.getEventType(); long ahora = SystemClock.uptimeMillis();
        if (t == AccessibilityEvent.TYPE_VIEW_CLICKED) { AccessibilityNodeInfo n = e.getSource(); if (n == null && dice(e, x.nombre)) x.tocado = true;   // el botón cambió apenas lo tocó y ya no está: queda lo que decía
            if (n != null && !x.r.isEmpty()) { Rect r = new Rect(); n.getBoundsInScreen(r); if (r.contains(x.r.centerX(), x.r.centerY()) || x.r.contains(r.centerX(), r.centerY())) x.tocado = true; } revisar(m, x, 900); }
        else if (t == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) revisar(m, x, 1100);
        else if (ahora - miradoEn > 1500 && !x.tipo.equals("escribir")) { miradoEn = ahora; revisar(m, x, 1200); }
    }
    private static boolean dice(AccessibilityEvent e, String nombre) {
        String q = Parecido.llano(nombre); if (q.isEmpty()) return false; if (e.getContentDescription() != null && Parecido.llano(e.getContentDescription().toString()).equals(q)) return true;
        for (CharSequence c : e.getText()) if (c != null && Parecido.llano(c.toString()).equals(q)) return true; return false;
    }
    /** ¿Lo que hay que tocar sigue en la pantalla? En el mismo sitio y con otro nombre («Editar» que pasa a «Guardar») ya es otro botón. */
    private static boolean sigueAhi(G x, List<ManosNexa.Nodo> l) {
        for (ManosNexa.Nodo n : l) { String q = Parecido.llano(nombre(n, l)); if (!x.nombre.isEmpty() && q.equals(Parecido.llano(x.nombre)) || n.r.equals(x.r) && (x.nombre.isEmpty() || q.isEmpty() || n.clave || n.edita)) return true; } return false;
    }
    private static void revisar(ManosNexa m, G x, long en) {
        final int mio = ++turno[0]; m.ui.postDelayed(() -> { if (mio == turno[0] && g == x && x.espera) m.enTrabajo(() -> mirar(m, x)); }, en);
    }
    private static void mirar(ManosNexa m, G x) {
        if (g != x || !x.espera) return; if (m.ocupado()) { revisar(m, x, 700); return; }      // estaba en algo: el toque no se pierde, se mira apenas termine
        if (m.vetadaDelante()) { fin(m); return; }
        List<ManosNexa.Nodo> l = m.leer(); if (l.isEmpty()) return; boolean cambio = ManosNexa.huella(l) != x.huella, esta = sigueAhi(x, l); if (!cambio && !x.tocado) return;
        // Un reloj que avanza o un anuncio que cambia no es que la persona lo haya hecho: lo que hay que tocar sigue ahí
        if (!x.tocado && esta && x.tipo.matches("tocar|escribir") && x.app.equals(m.paqueteActivo())) return; if (x.tipo.equals("abrir_app") && x.app.equals(m.paqueteActivo())) return; if (x.delicado.matches("clave|codigo") && esta) return;
        x.espera = false; boolean bien = x.tocado || !x.tipo.equals("tocar") || !esta; anota(x, x.tipo, x.tocado ? hizo(x) : "La pantalla cambió"); Registro.i(TAG, "guía: vio que lo hizo"); m.guiaSigue(pensar(m, x, bien ? "Bien." : ""));
    }

    // ── La marca en la pantalla ──────────────────────────────────────────────────
    /** El borde ámbar alrededor de lo que hay que tocar. Deja pasar el toque: lo recibe la app. */
    private static void marcar(ManosNexa m, final Rect r) {
        WindowManager w = (WindowManager) m.getSystemService(Context.WINDOW_SERVICE); if (marca != null) { try { w.removeView(marca); } catch (Exception e) { /* ya no estaba */ } marca = null; } if (r == null || g == null) return;
        final float dp = m.getResources().getDisplayMetrics().density; View v = new View(m) {
            final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); final int[] en = new int[2];
            @Override protected void onDraw(Canvas k) {
                getLocationOnScreen(en); float l = r.left - en[0], t = r.top - en[1], a = r.width(), h = r.height(), rad = Math.abs(a - h) < h * .25f ? h / 2 : Math.min(h / 2, 18 * dp); p.setStyle(Paint.Style.STROKE);
                p.setColor(Tema.BG); p.setStrokeWidth(8 * dp); k.drawRoundRect(l - 6 * dp, t - 6 * dp, l + a + 6 * dp, t + h + 6 * dp, rad + 6 * dp, rad + 6 * dp, p); p.setColor(Tema.AM); p.setStrokeWidth(3.4f * dp); k.drawRoundRect(l - 5 * dp, t - 5 * dp, l + a + 5 * dp, t + h + 5 * dp, rad + 5 * dp, rad + 5 * dp, p);
            }
        };
        v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        WindowManager.LayoutParams q = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
        try { w.addView(v, q); marca = v; Registro.i(TAG, "guía: marca puesta"); } catch (Exception e) { Registro.w(TAG, "guía: sin marca", e); }
    }
}
