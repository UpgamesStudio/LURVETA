package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.MediaStore;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * 0.7, láminas 18 a 20: páginas, modelos 3D y documentos. Todo se hace en el servidor (/creaciones), también con el celular apagado:
 * aquí se pide, se pregunta cómo va, se guarda una copia para verla sin internet y se avisa. Lo que se ve lo pinta CreacionActivity.
 *
 * Mientras haya una andando y Nexa esté viva se pregunta cada 2 segundos; si Android cierra la app o se apaga el celular, sigue el
 * trabajo de EncargosNexa (cada 15 minutos) y se mira al encender y al desbloquear.
 */
final class CreacionesNexa {
    private CreacionesNexa() {}
    private static final String TAG = "ManosNexa", ARCHIVO = "nexa_creaciones", CANAL = "creaciones", T = Creaciones.TIPO;
    private static final int AVISO = 7331;

    // ── Lo guardado en el teléfono ──
    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE); }
    static JSONArray lista(Context c) { try { return new JSONArray(p(c).getString("lista", "[]")); } catch (Exception e) { return new JSONArray(); } }
    private static boolean es(JSONObject x, String estados) { return x != null && x.optString("estado").matches(estados); }
    static JSONObject enLista(Context c, String id) { JSONArray l = lista(c); for (int i = 0; i < l.length(); i++) if (l.optJSONObject(i) != null && l.optJSONObject(i).optString("id").equals(id)) return l.optJSONObject(i); return null; }
    private static JSONObject primera(Context c, String estados) { JSONArray l = lista(c); for (int i = 0; i < l.length(); i++) if (es(l.optJSONObject(i), estados)) return l.optJSONObject(i); return null; }
    static boolean andando(Context c) { return primera(c, "creando") != null; }
    /** La última que se supo completa (con lo que se lee, las piezas y qué cambió), o lo que diga la lista. */
    static JSONObject una(Context c, String id) { try { String s = p(c).getString("c_" + id, ""); if (!s.isEmpty()) return new JSONObject(s); } catch (Exception ignorada) { /* se usa la lista */ } return enLista(c, id); }
    static String dicho(Context c, String id) { return p(c).getString("dicho_" + id, ""); }
    static JSONObject cuentas(Context c) { try { return new JSONObject(p(c).getString("cuentas", "{}")); } catch (Exception e) { return new JSONObject(); } }
    private static File carpeta(Context c) { File f = new File(c.getApplicationContext().getFilesDir(), "creaciones"); f.mkdirs(); return f; }
    private static String limpio(String id) { return id.replaceAll("[^a-zA-Z0-9]", ""); }
    static File vista(Context c, String id) { return new File(carpeta(c), limpio(id) + ".html"); }
    static File archivo(Context c, JSONObject x) { return new File(carpeta(c), limpio(x.optString("id")) + "." + ext(x.optString("clase"))); }
    static String ext(String clase) { return clase.equals("word") ? "docx" : clase.equals("excel") ? "xlsx" : clase.equals("presentacion") ? "pptx" : clase.equals("pdf") ? "pdf" : "html"; }
    static String mime(String nombre) { return nombre.endsWith(".docx") ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : nombre.endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : nombre.endsWith(".pptx") ? "application/vnd.openxmlformats-officedocument.presentationml.presentation" : nombre.endsWith(".pdf") ? "application/pdf" : nombre.endsWith(".png") ? "image/png" : nombre.endsWith(".html") ? "text/html" : nombre.endsWith(".glb") ? "model/gltf-binary" : nombre.endsWith(".stl") ? "model/stl" : "application/octet-stream"; }
    /** El nombre con que se guarda o se envía: el título, sin lo que un archivo no admite. */
    static String nombreDe(JSONObject x, String ext) { String n = x.optString("titulo").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").replaceAll("\\s+", " ").trim(); if (n.length() > 60) n = n.substring(0, 60).trim(); return (n.isEmpty() ? "Nexa" : n) + "." + ext; }
    /** Los títulos, para que «abre el reloj por dentro» se entienda. */
    static void titulos(Context c) { JSONArray l = lista(c); java.util.List<String> g = new java.util.ArrayList<>(); for (int i = 0; i < l.length(); i++) if (es(l.optJSONObject(i), "lista")) g.add(l.optJSONObject(i).optString("clase") + "|" + l.optJSONObject(i).optString("titulo")); Creaciones.guardadas = g.toArray(new String[0]); }
    private static JSONObject listaEn(Context c, int n) { JSONArray l = lista(c); int k = 0; for (int i = 0; i < l.length(); i++) if (es(l.optJSONObject(i), "lista") && k++ == n) return l.optJSONObject(i); return null; }

    // ── Preguntarle al servidor ──
    /** Avisa a la pantalla abierta que algo cambió. */
    static volatile Runnable alCambiar = () -> {};

    /** Una pasada: trae la lista, baja lo que terminó y lo avisa. false si no hubo respuesta. */
    static synchronized boolean mirar(Context c) {
        if (Ajustes.token(c).isEmpty()) return true;
        Red.Respuesta r = Red.pedir(c, "GET", "/creaciones", null, 15000);
        if (r.status == 0 || r.status >= 500) return false;
        JSONArray l = r.json.optJSONArray("creaciones"), antes = lista(c); if (r.status != 200 || l == null) return true;
        try { p(c).edit().putString("cuentas", new JSONObject().put("puede", r.json.opt("puede")).put("llevas", r.json.opt("llevas")).put("topes", r.json.opt("topes")).toString()).apply(); } catch (JSONException ignorada) { /* claves fijas */ }
        java.util.List<JSONObject> nuevas = new java.util.ArrayList<>();
        for (int i = 0; i < l.length(); i++) { JSONObject x = l.optJSONObject(i); if (x == null || es(x, "creando")) continue; for (int j = 0; j < antes.length(); j++) if (antes.optJSONObject(j) != null && antes.optJSONObject(j).optString("id").equals(x.optString("id")) && es(antes.optJSONObject(j), "creando")) nuevas.add(x); }
        // Lo que terminó se baja antes de guardar la lista: si se corta aquí, la próxima pasada lo vuelve a ver como nuevo
        for (JSONObject x : nuevas) if (es(x, "lista") && !bajar(c, x.optString("id"))) return false;
        l = conLosDelCelular(c, l); p(c).edit().putString("lista", l.toString()).commit(); podar(c, l); titulos(c); EncargosNexa.programar(c);
        for (JSONObject x : nuevas) termino(c, una(c, x.optString("id")) == null || es(x, "fallo") ? x : una(c, x.optString("id")));
        alCambiar.run(); return true;
    }
    /** La completa y su copia para verla sin internet. */
    static boolean bajar(Context c, String id) {
        Red.Respuesta r = Red.pedir(c, "GET", "/creaciones/" + id, null, 15000); JSONObject x = r.json.optJSONObject("creacion"); if (r.status == 404) return true; if (r.status != 200 || x == null) return false;
        if (es(x, "lista")) { if (!Red.bajar(c, "/creaciones/" + id + "/vista?tema=oscuro", vista(c, id), 6_000_000)) return false; if (Creaciones.documento(x.optString("clase")) && !Red.bajar(c, "/creaciones/" + id + "/archivo", archivo(c, x), 12_000_000)) return false; }
        p(c).edit().putString("c_" + id, x.toString()).commit(); return true;
    }
    /** Los documentos quedan en el celular aunque el servidor ya los haya borrado (a los 7 días): se abren, se leen y se envían; corregirlos no. */
    private static JSONArray conLosDelCelular(Context c, JSONArray l) {
        java.util.Set<String> hay = new java.util.HashSet<>(); for (int i = 0; i < l.length(); i++) hay.add(l.optJSONObject(i).optString("id")); int n = 0; JSONArray antes = lista(c);
        for (int i = 0; i < antes.length() && n < 60; i++) { JSONObject x = antes.optJSONObject(i); if (x == null || !es(x, "lista") || !Creaciones.documento(x.optString("clase")) || hay.contains(x.optString("id")) || !archivo(c, x).exists()) continue; try { l.put(x.put("local", true)); n++; } catch (JSONException ignorada) { /* clave fija */ } } return l;
    }
    /** Lo que la persona borró se va también de aquí. */
    private static void olvidar(Context c, JSONObject x) { archivo(c, x).delete(); vista(c, x.optString("id")).delete(); JSONArray l = lista(c), n = new JSONArray(); for (int i = 0; i < l.length(); i++) if (!l.optJSONObject(i).optString("id").equals(x.optString("id"))) n.put(l.opt(i)); p(c).edit().remove("c_" + x.optString("id")).putString("lista", n.toString()).commit(); }
    /** Fuera las copias de lo que ya no está. */
    private static void podar(Context c, JSONArray l) {
        java.util.Set<String> hay = new java.util.HashSet<>(); for (int i = 0; i < l.length(); i++) hay.add(l.optJSONObject(i).optString("id"));
        SharedPreferences.Editor e = p(c).edit(); for (String k : p(c).getAll().keySet()) if (k.matches("(?:c|dicho)_.+") && !hay.contains(k.substring(k.indexOf('_') + 1))) e.remove(k); e.apply();
        File[] f = carpeta(c).listFiles(); if (f != null) for (File x : f) { String n = x.getName(); int d = n.indexOf('.'); boolean si = false; for (String h : hay) si |= limpio(h).equals(d < 0 ? n : n.substring(0, d)); if (!si && System.currentTimeMillis() - x.lastModified() > 3600000L) x.delete(); }
    }
    static void vaciar(Context c) { File[] f = carpeta(c).listFiles(); if (f != null) for (File x : f) x.delete(); Creaciones.guardadas = new String[0]; }

    private static volatile boolean siguiendo;
    static void seguir(final Context x) {
        final Context c = x.getApplicationContext(); if (siguiendo) { EncargosNexa.programar(c); return; } siguiendo = true; EncargosNexa.empezo(c);
        new Thread(() -> { long t0 = SystemClock.elapsedRealtime(); try { while (andando(c) && SystemClock.elapsedRealtime() - t0 < 45 * 60000L) { SystemClock.sleep(SystemClock.elapsedRealtime() - t0 < 3 * 60000L ? 2000 : 10000); try { mirar(c); } catch (Exception e) { Registro.w(TAG, "creaciones: no se pudo mirar", e); } } } finally { siguiendo = false; } }, "nexa-creaciones").start();
    }

    // ── Terminó ──
    private static String de(JSONObject x) { String t = x.optString("titulo"); return t.isEmpty() ? Creaciones.tema(x.optString("pedido")) : t; }
    private static String laDe(JSONObject x) { return Creaciones.la(x.optString("clase"), x.optString("pedido")); }
    private static String tu(JSONObject x) { return "Tu " + Creaciones.nombre(x.optString("clase")); }
    /** Lo que se dice al terminar: lo que contestó el servidor, que ya revisó lo suyo y dice qué no logró. Nunca «perfecto». */
    private static String anuncio(JSONObject x, boolean delante) {
        if (es(x, "fallo")) return "No me salió " + (Creaciones.fem(x.optString("clase")) ? "la " : "el ") + Creaciones.nombre(x.optString("clase")) + ". " + x.optString("error");
        String aviso = x.optString("aviso"), cambio = x.optString("cambio"); if (!aviso.isEmpty()) return aviso; if (!cambio.isEmpty()) return "Listo, " + laDe(x) + " cambié. " + Creaciones.paraDecir(cambio);
        String v = x.optString("voz"); return (v.isEmpty() ? tu(x) + " ya está: " + de(x) + "." : v) + (delante ? "" : " Di «ábre" + laDe(x) + "» y te " + laDe(x) + " muestro.");
    }
    private static void termino(Context c, JSONObject x) {
        final String id = x.optString("id"); boolean delante = CreacionActivity.mira(id); Registro.i(TAG, "creaciones: " + x.optString("clase") + " " + x.optString("estado") + (delante ? ", delante" : ", se avisa"));
        if (delante) CreacionActivity.llego(x); else notificar(c, x);
        // Recién encendido el celular puede terminar antes de que Nexa pueda hablar: queda por decir, y lo dice alVolver
        ManosNexa m = ManosNexa.viva; if (m != null && m.callado()) return;
        // Se anota antes de decirlo y se borra al decirlo: si Android cierra a Nexa en ese instante (recién encendido pasa), no se pierde
        if (!delante) p(c).edit().putString("por_decir", id).putLong("por_decir_t", System.currentTimeMillis()).commit();
        if (m == null || m.cerrado()) { Registro.i(TAG, "creaciones: queda por decir"); return; }
        if (!delante && m.yaLoDice(id + anuncio(x, false).hashCode())) return;
        decir(m, x, delante);
        if (!delante) m.quedoDicho(p(c), id);
    }
    private static void decir(ManosNexa m, JSONObject x, boolean delante) {
        m.esperarDe(T, delante ? "abierta" : "abrir", x.optString("id")); if (delante) m.proxima = PanelNexa.Tarjeta.sobre("creación"); m.decirEnVozDesdeFuera(anuncio(x, delante));
    }
    private static Notification.Builder nota(Context c, String a, String b) { return (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c)).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle(a).setContentText(b).setStyle(new Notification.BigTextStyle().bigText(b)); }
    private static void notificar(Context c, JSONObject x) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Mis creaciones", NotificationManager.IMPORTANCE_DEFAULT));
            boolean bien = es(x, "lista"); String t = bien ? tu(x) + (x.optString("cambio").isEmpty() ? " ya está" : " ya cambió") : "No me salió esta vez";
            PendingIntent abrir = PendingIntent.getActivity(c, x.optString("id").hashCode(), CreacionActivity.pedir(c, bien ? "lista" : "haciendo", x.optString("id")), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            nm.notify(x.optString("id"), AVISO, nota(c, t, bien ? de(x) : x.optString("error")).setContentIntent(abrir).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(nota(c, t, "Desbloquea para verlo").build()).build());
        } catch (Exception e) { Registro.w(TAG, "creaciones: no se pudo notificar", e); }
    }
    private static void quitarNota(Context c, String id) { try { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(id, AVISO); } catch (Exception ignorada) { /* sin avisos */ } }

    /** Al encender o desbloquear: si había una andando se pregunta ya, y lo que terminó mientras tanto se dice. */
    static void alVolver(final ManosNexa m) {
        titulos(m); final boolean hay = andando(m);
        new Thread(() -> {
            if (hay && mirar(m) && andando(m)) seguir(m);
            synchronized (CreacionesNexa.class) {   // después de mirar: otra pasada pudo dejarla por decir hace un instante
                String id = p(m).getString("por_decir", ""); boolean vale = System.currentTimeMillis() - p(m).getLong("por_decir_t", 0) < 12 * 3600000L;
                if (id.isEmpty() || m.cerrado()) return;
                JSONObject x = una(m, id); if (x != null && m.yaLoDice(id + anuncio(x, false).hashCode())) return;
                m.quedoDicho(p(m), id); if (x != null && vale && !m.callado() && !CreacionActivity.mira(id)) decir(m, x, false);
            }
        }, "nexa-creaciones").start();
    }

    // ── Lo que se pide ──
    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho(T, true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho(T, false, t); }
    private static JSONObject paso(String que) throws JSONException { return new JSONObject().put("tipo", T).put("que", que); }

    /** Lo que queda pendiente de la persona: con voz lo guarda ManosNexa; sin ella (la app sola) lo pregunta la pantalla. */
    static final class Pregunta { final String falta, dato; Pregunta(String f, String d) { falta = f; dato = d; } }
    static volatile Pregunta pregunta;
    private static void espera(ManosNexa m, String falta, String dato) { if (m != null) m.esperarDe(T, falta, dato); else pregunta = new Pregunta(falta, dato); }
    /** Con la creación en pantalla completa, lo que Nexa dice no la tapa. */
    private static void pantalla(Context c, ManosNexa m, String modo, String id) { CreacionActivity.abrir(c, modo, id); if (m != null) m.proxima = PanelNexa.Tarjeta.sobre(modo); }

    static ManosNexa.Hecho hacer(Context c, ManosNexa m, JSONObject a) { pregunta = null; try { return hace(c, m, a); } catch (Exception e) { Registro.w(TAG, "creaciones", e); return no("No pude hacerlo ahora."); } }

    private static ManosNexa.Hecho hace(Context c, ManosNexa m, JSONObject a) throws JSONException {
        String que = a.optString("que"), clase = a.optString("clase"), id = a.optString("id");
        if (Ajustes.token(c).isEmpty()) return no("Para eso entra a tu cuenta de Lurveta en la app.");
        switch (que) {
            case "tema": espera(m, "tema", clase); return si(Creaciones.deQue(clase));
            case "nueva": return nueva(c, m, clase, a.optString("pedido"), a.optString("pedido_id"));
            case "explicar": return explicar(c, a.optString("pedido"));
            case "ver": return ver(c, m);
            case "otra": espera(m, "que", ""); return si("Dime qué te hago: una página, un modelo 3D, un Word, un Excel, un PDF o una presentación.");
            case "borrar_todas": {
                if (!a.optBoolean("confirmada")) { mirar(c); int n = lista(c).length(); if (n == 0) return si("No tienes creaciones guardadas."); espera(m, "confirmar", paso("borrar_todas").put("confirmada", true).toString()); return si("¿Borro tus " + Creaciones.numero(n) + " creaciones? Los enlaces que hayas compartido dejan de abrir."); }
                int s = Red.pedir(c, "DELETE", "/creaciones", null, 20000).status; if (s != 200) return no("No pude borrarlas ahora."); vaciar(c); p(c).edit().putString("lista", "[]").commit(); mirar(c); return si("Listo, las borré todas.");
            }
            default:
        }
        // Las demás hablan de una: la que se nombró, la que está abierta, o la última
        JSONObject x = null; if (!id.isEmpty()) x = enLista(c, id);
        else if (que.matches("como|cancelar")) { mirar(c); x = primera(c, "creando"); }
        else { int k = Creaciones.cual(a.optString("cual"), 1); x = k >= 0 ? listaEn(c, k) : null; if (x == null && !CreacionActivity.abierta().isEmpty()) x = enLista(c, CreacionActivity.abierta()); if (x == null) { mirar(c); titulos(c); k = Creaciones.cual(a.optString("cual"), 1); x = k >= 0 ? listaEn(c, k) : primera(c, "lista"); } }
        // «Borra mi página» nunca toca la presentación: si nombró una clase, tiene que ser de esa, también si la está haciendo
        String nombro = id.isEmpty() ? Creaciones.claseDe(a.optString("cual")) : ""; if (x != null && !nombro.isEmpty() && !nombro.equals(x.optString("clase"))) { x = null; JSONArray l = lista(c); for (int i = 0; i < l.length() && x == null; i++) if (nombro.equals(l.optJSONObject(i).optString("clase"))) x = l.optJSONObject(i); }
        if (x == null) return "como".equals(que) || "cancelar".equals(que) ? primera(c, "lista") != null && "como".equals(que) ? abrir(c, m, primera(c, "lista"), "Ya está. ") : no("No estoy haciendo ninguna ahora.") : no("No la encuentro. Las páginas y los modelos se borran solos a los 7 días. Di «mis creaciones» y te digo cuáles hay.");
        id = x.optString("id"); clase = x.optString("clase"); String la = laDe(x); boolean doc = Creaciones.documento(clase);
        if (es(x, "creando") && !que.matches("como|cancelar|borrar|abrir|volver")) { espera(m, "abierta", id); pantalla(c, m, "haciendo", id); return si("Todavía " + la + " estoy haciendo. Te aviso apenas esté."); }
        switch (que) {
            case "como": pantalla(c, m, "haciendo", id); return si((x.optInt("vuelta", 1) > 1 ? "Ya " + la + " hice y " + la + " estoy revisando" : "Sigo con " + (Creaciones.fem(clase) ? "la " : "el ") + Creaciones.nombre(clase)) + (x.optBoolean("demorada") ? ". Hay mucha gente pidiendo cosas, así que se demora un poco más." : ". Te aviso apenas esté."));
            case "abrir": case "volver": return es(x, "creando") ? si("Todavía " + la + " estoy haciendo. Te aviso.") : abrir(c, m, una(c, id), "");
            case "cancelar": case "borrar": {
                if ("borrar".equals(que) && !a.optBoolean("confirmada")) { espera(m, "confirmar", paso("borrar").put("id", id).put("confirmada", true).toString()); return si("¿Borro " + (Creaciones.fem(clase) ? "la " : "el ") + Creaciones.nombre(clase) + " " + Creaciones.del(de(x)) + "?" + (x.isNull("enlace") || x.optString("enlace").isEmpty() ? "" : " Su enlace deja de abrir.")); }
                int s = Red.pedir(c, "DELETE", "/creaciones/" + id, null, 15000).status; if (s != 200 && s != 404 && !x.optBoolean("local")) return no("No pude borrar" + la + " ahora.");
                olvidar(c, x); quitarNota(c, id); mirar(c); CreacionActivity.cerrar(id); return si("cancelar".equals(que) ? "Listo, " + la + " cancelé." : "Listo, " + la + " borré.");
            }
            case "leer": {
                JSONObject y = completa(c, id); String t = y == null ? "" : y.optString("leer"); if (t.isEmpty()) return no("No tengo internet para leer" + la + "."); espera(m, "abierta", id); if (m != null && CreacionActivity.mira(id)) m.proxima = PanelNexa.Tarjeta.sobre("leer");
                return si(paraOir(t)).reservado("creación leída");
            }
            case "corregir": {
                String cambio = a.optString("cambio").trim(); if (cambio.length() < 2) { espera(m, "cambio", id); return si("¿Qué le cambio? Dímelo como quieras."); }
                if (x.optBoolean("local")) return no("Ese ya pasó sus 7 días y solo queda en tu celular, así que no lo puedo corregir. Pídeme uno nuevo, o ábrelo y cámbialo tú.");
                Red.Respuesta r = Red.pedir(c, "POST", "/creaciones/" + id + "/cambiar", new JSONObject().put("cambio", cambio), 15000);
                if (r.status != 200) return falla(c, m, r, clase, cambio, "No tengo internet, así que no la cambié.");
                p(c).edit().putString("dicho_" + id, cambio).commit(); poner(c, r.json.optJSONObject("creacion")); espera(m, "abierta", id); pantalla(c, m, "haciendo", id); seguir(c); return si("Ya " + la + " cambio.");
            }
            case "deshacer": {
                Red.Respuesta r = Red.pedir(c, "POST", "/creaciones/" + id + "/deshacer", new JSONObject(), 15000); if (r.status != 200) return no(r.status == 0 ? "No tengo internet para deshacerlo." : r.txt("error", "No pude deshacerlo."));
                bajar(c, id); mirar(c); return abrir(c, m, una(c, id), "Listo, quedó como estaba antes. ");
            }
            case "compartir": return compartir(c, m, x, a);
            case "cerrar_enlace": { Red.Respuesta r = Red.pedir(c, "POST", "/creaciones/" + id + "/compartir", new JSONObject().put("si", false), 15000); if (r.status != 200) return no("No pude cerrar el enlace ahora."); bajar(c, id); mirar(c); return si("Listo, cerré el enlace. Ya nadie " + la + " puede ver con él."); }
            case "guardar": case "archivo": {
                String f = a.optString("formato");
                if ("modelo".equals(clase) && f.isEmpty()) { espera(m, "abierta", id); pantalla(c, m, "guardar", id); return si("¿Para qué lo quieres? Para imprimirlo, para otro programa, en foto, o con un enlace para que otro lo gire. Las medidas las supuse yo: revísalas antes de fabricar algo."); }
                if ("modelo".equals(clase)) { espera(m, "abierta", id); pantalla(c, m, "lista", id); File g = CreacionActivity.exportar(id, f, 45000); if (g == null) return no("No pude sacar ese archivo del modelo."); if (a.optBoolean("toque")) { CreacionActivity.ofrecer(c, g, nombreDe(x, f)); return si("Aquí está. Elige dónde lo guardas o a quién se lo mandas."); } String en = descargas(c, g, nombreDe(x, f)); return en == null ? no("No pude guardarlo en el celular.") : si("Listo, lo guardé en Descargas como «" + en + "»." + (f.equals("stl") ? " Va en milímetros. Revisa las medidas antes de imprimir." : "")); }
                File g = doc ? archivo(c, x) : vista(c, id); if (!g.exists() && !bajar(c, id)) return no("No tengo internet para bajar" + la + "."); espera(m, "abierta", id); if (m != null && CreacionActivity.mira(id)) m.proxima = PanelNexa.Tarjeta.sobre("guardar");
                if (a.optBoolean("toque")) { CreacionActivity.ofrecer(c, g, nombreDe(x, ext(clase))); return si("Elige dónde " + la + " guardas o a quién se " + la + " mandas."); }
                String en = descargas(c, g, nombreDe(x, ext(clase))); return en == null ? no("No pude guardar" + la + " en el celular.") : si("Listo, " + la + " guardé en Descargas como «" + en + "»." + (doc ? " Si quieres que " + la + " mande, dime a quién." : ""));
            }
            case "abrir_archivo": { File g = archivo(c, x); if (!g.exists() && !bajar(c, id)) return no("No tengo internet para bajarlo."); return CreacionActivity.abrirCon(c, g, nombreDe(x, ext(clase))) ? si("Aquí está.") : no("No tienes una app para abrir ese archivo. Te lo puedo leer yo, o guardártelo en Descargas."); }
            case "enviar": return enviar(c, m, x, a);
            case "mover": { String como = a.optString("dato"); espera(m, "abierta", id); if (!CreacionActivity.mira(id)) pantalla(c, m, "lista", id); else if (m != null) m.proxima = PanelNexa.Tarjeta.sobre("modelo"); CreacionActivity.mover(id, como); return si(como.equals("abrir") ? "Abierto. " + piezasDichas(c, id) : como.equals("cerrar") ? "Cerrado." : "Listo."); }
            case "pieza": { JSONArray ps = completa(c, id) == null ? null : completa(c, id).optJSONArray("piezas"); JSONObject q = ps == null ? null : ps.optJSONObject(a.optInt("n")); if (q == null) return no("No sé cuál pieza es esa."); espera(m, "abierta", id); if (CreacionActivity.mira(id)) { if (m != null) m.proxima = PanelNexa.Tarjeta.sobre("pieza"); CreacionActivity.mover(id, "pieza:" + a.optInt("n")); } return si(q.optString("nombre") + ". " + q.optString("dice")); }
            case "ensayar": return ensayar(c, m, x, a.optInt("lamina", 0));
            default: return no("No te entendí. Puedes decir «léemela», «corrígela» o «compártela».");
        }
    }
    private static JSONObject completa(Context c, String id) { JSONObject x = una(c, id); if (x != null && x.has("leer") && !x.optString("leer").isEmpty()) return x; bajar(c, id); return una(c, id); }
    /** Lo escrito, dicho: sin los corchetes de lo que falta. */
    static String paraOir(String t) { return t.replaceAll("\\[\\[([^\\]]*)\\]\\]", "falta $1").replaceAll("\\n+", " ").replaceAll("\\s+", " ").trim(); }
    private static String piezasDichas(Context c, String id) { JSONObject x = completa(c, id); JSONArray ps = x == null ? null : x.optJSONArray("piezas"); if (ps == null || ps.length() == 0) return ""; int son = 0; for (int i = 0; i < ps.length(); i++) son += Math.max(1, ps.optJSONObject(i).optInt("veces", 1)); StringBuilder b = new StringBuilder("Tiene " + (son == 1 ? "una pieza" : Creaciones.numero(son) + " piezas") + ": "); for (int i = 0; i < Math.min(5, ps.length()); i++) b.append(i == 0 ? "" : ", ").append(Encargos.minus(ps.optJSONObject(i).optString("nombre"))); return b.append(ps.length() > 5 ? " y otras. " : ". ").append("Pregúntame por la que quieras.").toString(); }
    /** Pone o cambia una en la lista guardada. */
    private static void poner(Context c, JSONObject x) throws JSONException { if (x == null) return; JSONArray l = lista(c), n = new JSONArray().put(x); for (int i = 0; i < l.length(); i++) if (!l.optJSONObject(i).optString("id").equals(x.optString("id"))) n.put(l.opt(i)); p(c).edit().putString("lista", n.toString()).commit(); }

    private static ManosNexa.Hecho abrir(Context c, ManosNexa m, JSONObject x, String antes) throws JSONException {
        String id = x.optString("id"); if (!vista(c, id).exists() && !bajar(c, id)) return no("No tengo internet para abrir" + Creaciones.la(x.optString("clase")) + "."); x = una(c, id); quitarNota(c, id); espera(m, "abierta", id); pantalla(c, m, "lista", id);
        int f = x.optJSONArray("faltan") == null ? 0 : x.optJSONArray("faltan").length(); return si(antes + "Aquí está: " + Encargos.minus(de(x)) + "." + (f > 0 ? f == 1 ? " Le falta un dato: " + x.optJSONArray("faltan").optString(0) + "." : " Le faltan " + Creaciones.numero(f).replace("una", "un") + " datos. Dímelos y los pongo." : ""));
    }

    /** Pide una nueva. Con plan que no la trae, o sin esto encendido en el servidor, la hoja 18-5: se la explica hablando. */
    private static ManosNexa.Hecho nueva(Context c, ManosNexa m, String clase, String pedido, String pid) throws JSONException {
        if (pid.isEmpty()) pid = java.util.UUID.randomUUID().toString();       // el mismo si hay que reintentar: nunca dos por una
        JSONObject b = new JSONObject().put("clase", clase).put("pedido", pedido.length() > 1100 ? pedido.substring(0, 1100) : pedido).put("id", pid);
        Red.Respuesta r = Red.pedir(c, "POST", "/creaciones", b, 15000); if (r.status == 0) { SystemClock.sleep(1500); r = Red.pedir(c, "POST", "/creaciones", b, 15000); }
        JSONObject x = r.json.optJSONObject("creacion"); if (r.status != 200 || x == null) return falla(c, m, r, clase, pedido, "No tengo internet para hacerl" + (Creaciones.fem(clase) ? "a" : "o") + ". Pídemelo otra vez cuando vuelva.");
        poner(c, x); espera(m, "abierta", x.optString("id")); pantalla(c, m, "haciendo", x.optString("id")); seguir(c); Registro.i(TAG, "creaciones: empezó " + clase);
        String la = Creaciones.la(clase, pedido); return si("Ya " + la + " estoy haciendo. Sigue con lo tuyo, o apaga el celular si quieres. Te aviso apenas esté.");
    }
    private static ManosNexa.Hecho falla(Context c, ManosNexa m, Red.Respuesta r, String clase, String pedido, String sinRed) throws JSONException {
        Registro.i(TAG, "creaciones: no empezó (" + r.status + " " + r.txt("code") + ")"); if (r.status == 0) return no(sinRed); if (r.status == 401) return no("Tu sesión terminó. Abre Nexa y entra otra vez.");
        boolean plan = r.status == 402 && "PLAN".equals(r.txt("code")), falta = r.status == 404 && !"NO_ESTA".equals(r.txt("code")); if (!plan && !falta) return no(r.txt("error", "No pude hacerlo ahora. Prueba en un rato."));
        ManosNexa.Hecho ahoraNo = m == null || !plan ? null : OfertaNexa.ahoraNo(m, T); if (ahoraNo != null) return ahoraNo;
        if (m == null) return no(plan ? Oferta.creaciones(r.txt("plan")) + " Si quieres te lo explico aquí, sin plan: escribe «explícame» y el tema." : "Todavía no puedo crear páginas, modelos ni archivos. Si quieres te lo explico aquí: escribe «explícame» y el tema.");
        espera(m, "explicar", pedido); String que = "Eso es " + Creaciones.una(clase), n = "Ahora mismo te lo puedo explicar hablando, sin plan.", cual = "premium".equals(r.txt("plan")) ? "Premium" : "Avanzado", t = plan ? Oferta.creaciones(r.txt("plan")) : "Todavía no puedo crear páginas, modelos ni archivos.";
        if (m != null) m.proxima = PanelNexa.Tarjeta.sinPlan(que, t, n, plan ? new String[] { "Explícamelo", "Ver " + cual } : new String[] { "Explícamelo", "Ahora no" }, plan ? new String[] { "explícamelo", "ver " + cual.toLowerCase(java.util.Locale.ROOT) } : new String[] { "explícamelo", "no" });
        return si(que + ". " + t + " " + n + " ¿Te lo explico?");
    }
    private static ManosNexa.Hecho explicar(Context c, String pedido) throws JSONException {
        Red.Respuesta r = Red.pedir(c, "POST", "/nexus/chat", new JSONObject().put("mensaje", "Explícame esto hablando, en cinco o seis frases claras y sin listas: " + Encargos.minus(Creaciones.tema(pedido))).put("contexto", new JSONObject().put("pestana", "app")), 40000);
        String t = r.txt("texto"); return r.status == 200 && !t.isEmpty() ? si(t) : no(r.status == 0 ? "Sin conexión con Lurveta." : r.txt("error", "No pude explicártelo ahora."));
    }
    private static ManosNexa.Hecho ver(Context c, ManosNexa m) {
        boolean red = mirar(c); JSONArray l = lista(c); int n = 0, van = 0; StringBuilder b = new StringBuilder();
        for (int i = 0; i < l.length(); i++) { JSONObject x = l.optJSONObject(i); if (es(x, "creando")) van++; if (!es(x, "lista")) continue; n++; if (n <= 6) b.append(b.length() == 0 ? "" : ", ").append(Creaciones.fem(x.optString("clase")) ? "la " : "el ").append(Creaciones.nombre(x.optString("clase"))).append(" «").append(de(x)).append("»"); }
        if (n == 0 && van == 0) return red ? si("Todavía no me has pedido ninguna. Di, por ejemplo, «hazme una página del ciclo del agua».") : no("No tengo internet para mirar tus creaciones.");
        espera(m, "mias", ""); pantalla(c, m, "mias", "");
        return si((n == 0 ? "" : "Tienes " + Creaciones.numero(n) + ": " + b + (n > 6 ? " y otras. " : ". ")) + (van > 0 ? van == 1 ? "Estoy haciendo otra. " : "Estoy haciendo otras " + van + ". " : "") + (n > 0 ? "Dime cuál abro." : ""));
    }

    // ── Compartir, guardar y enviar ──
    private static String enlace(JSONObject x) { return x == null || x.isNull("enlace") ? "" : x.optString("enlace"); }
    private static ManosNexa.Hecho compartir(Context c, ManosNexa m, JSONObject x, JSONObject a) throws JSONException {
        String id = x.optString("id"), clase = x.optString("clase"); if (Creaciones.documento(clase)) return hace(c, m, paso("archivo").put("id", id).put("toque", a.optBoolean("toque")));
        if (enlace(x).isEmpty()) {
            if (!a.optBoolean("confirmada")) { espera(m, "confirmar", paso("compartir").put("id", id).put("confirmada", true).put("toque", a.optBoolean("toque")).toString()); pantalla(c, m, "compartir", id); return si("¿Creo el enlace? Quien lo tenga puede ver tu " + (clase.equals("modelo") ? "modelo" : "página") + ", aunque no use Nexa. Se borra el " + fecha(x.optString("vence")) + " y tu nombre no sale."); }
            Red.Respuesta r = Red.pedir(c, "POST", "/creaciones/" + id + "/compartir", new JSONObject().put("si", true), 15000); if (r.status != 200) return no(r.status == 0 ? "No tengo internet, así que no creé el enlace." : r.txt("error", "No pude crear el enlace ahora."));
            bajar(c, id); mirar(c); x = una(c, id);
        }
        String e = enlace(x); if (e.isEmpty()) return no("No pude crear el enlace ahora."); copiar(c, e); if (a.optBoolean("toque")) { CreacionActivity.abrir(c, "lista", id); CreacionActivity.ofrecerTexto(c, e); return si("Ya está el enlace. Elige a quién se lo mandas."); }
        espera(m, "quien", id); pantalla(c, m, "lista", id); return si("Listo, ya está el enlace y lo dejé copiado. ¿A quién se lo mando?");
    }
    private static void copiar(final Context c, final String t) { new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> { try { ((ClipboardManager) c.getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Nexa", t)); } catch (Exception ignorada) { /* sin portapapeles */ } }); }
    static String fecha(String iso) { try { SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US); f.setTimeZone(TimeZone.getTimeZone("UTC")); return new SimpleDateFormat("d 'de' MMMM", new Locale("es")).format(f.parse(iso.substring(0, 19))).replaceFirst("^1 de", "1 de"); } catch (Exception e) { return "séptimo día"; } }

    /** Copia el archivo a Descargas. Devuelve el nombre con que quedó, o null. */
    static String descargas(Context c, File f, String nombre) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.DISPLAY_NAME, nombre); v.put(MediaStore.MediaColumns.MIME_TYPE, mime(nombre)); v.put(MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS); v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri u = c.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (u == null) return null;
                try (OutputStream o = c.getContentResolver().openOutputStream(u); InputStream i = new FileInputStream(f)) { byte[] b = new byte[16384]; int n; while ((n = i.read(b)) > 0) o.write(b, 0, n); }
                v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); c.getContentResolver().update(u, v, null, null);
                try (android.database.Cursor q = c.getContentResolver().query(u, new String[] { MediaStore.MediaColumns.DISPLAY_NAME }, null, null, null)) { return q != null && q.moveToFirst() && q.getString(0) != null ? q.getString(0) : nombre; }
            }
            // Android 7 a 9: la carpeta Descargas pide otro permiso; queda en la de Nexa y se ofrece con «Guardar o enviar»
            File d = c.getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS); if (d == null) return null; File g = new File(d, nombre);
            try (OutputStream o = new java.io.FileOutputStream(g); InputStream i = new FileInputStream(f)) { byte[] b = new byte[16384]; int n; while ((n = i.read(b)) > 0) o.write(b, 0, n); } return nombre;
        } catch (Exception e) { Registro.w(TAG, "creaciones: no se guardó", e); return null; }
    }

    /** «Mándasela a Laura por WhatsApp»: dice a quién y espera el «sí». Un archivo va como archivo; una página o un modelo, con su enlace. */
    private static ManosNexa.Hecho enviar(Context c, ManosNexa m, JSONObject x, JSONObject a) throws JSONException {
        String id = x.optString("id"), clase = x.optString("clase"); boolean doc = Creaciones.documento(clase); if (m == null) return doc ? hace(c, null, paso("archivo").put("id", id).put("toque", true)) : compartir(c, null, x, new JSONObject().put("toque", true));
        String[] q = Creaciones.aQuien(a.optString("quien")); if (q[0].isEmpty()) { espera(m, "quien", id); return si("¿A quién se " + Creaciones.la(clase) + " mando?"); }
        if (q[1].matches("correo|telegram")) { CreacionActivity.ofrecer(c, doc ? archivo(c, x) : vista(c, id), nombreDe(x, ext(clase))); return si("Por " + q[1] + " elige tú a " + q[0] + ": ya te abrí con qué mandar" + Creaciones.la(clase) + "."); }
        String app = "business".equals(q[1]) ? "com.whatsapp.w4b" : "com.whatsapp", por = "business".equals(q[1]) ? "WhatsApp Business" : "WhatsApp"; String[] k = m.buscarContacto(q[0], app);
        if (k == null) { espera(m, "quien", id); return no("No encuentro a " + q[0] + " en tus contactos. ¿A quién se " + Creaciones.la(clase) + " mando?"); }
        if (k[0] == null) { espera(m, "quien", id); return si("Tengo varios: " + k[1] + ". ¿A cuál?"); }
        if (!a.optBoolean("confirmada")) {
            JSONArray f = una(c, id).optJSONArray("faltan"); int n = f == null ? 0 : f.length(); String faltan = n == 0 ? "" : n == 1 ? "Todavía falta " + f.optString(0) + ". " : n == 2 ? "Todavía faltan " + f.optString(0) + " y " + f.optString(1) + ". " : "Todavía faltan " + Creaciones.numero(n) + " datos. ", nueva = !doc && enlace(x).isEmpty() ? "Creo el enlace y se lo mando. " : "";
            espera(m, "confirmar", paso("enviar").put("id", id).put("quien", a.optString("quien")).put("confirmada", true).toString()); String cola = n > 0 ? "¿" + (Creaciones.fem(clase) || "word".equals(clase) ? "La" : "Lo") + " envío así?" : "¿" + (Creaciones.fem(clase) || "word".equals(clase) ? "La" : "Lo") + " envío?";
            m.proxima = PanelNexa.Tarjeta.enviar("Enviar tu " + Creaciones.cosa(clase, x.optString("pedido")), de(x), Creaciones.tipo(clase) + ", a " + k[0] + " por " + por, faltan + nueva + cola, new String[] { "word".equals(clase) || Creaciones.fem(clase) ? "Sí, envíala" : "Sí, envíalo", "Todavía no" }, new String[] { "sí", "todavía no" });
            return si("Le mando a " + k[0] + " por " + por + " " + (Creaciones.fem(clase) ? "la " : "el ") + Creaciones.nombre(clase) + " «" + de(x) + "». " + faltan + nueva + cola);
        }
        if (doc) { File g = archivo(c, x); if (!g.exists() && !bajar(c, id)) return no("No tengo internet para mandarlo."); return m.enviarArchivo(CreacionArchivo.uri(c, g, nombreDe(x, ext(clase))), mime(g.getName()), k, app, por, nombreDe(x, ext(clase))); }
        if (enlace(x).isEmpty()) { Red.Respuesta r = Red.pedir(c, "POST", "/creaciones/" + id + "/compartir", new JSONObject().put("si", true), 15000); if (r.status != 200) return no("No pude crear el enlace, así que no mandé nada."); bajar(c, id); mirar(c); x = una(c, id); }
        return m.recado(new JSONObject().put("tipo", "whatsapp").put("contacto", k[0]).put("app", "business".equals(q[1]) ? "whatsapp business" : "whatsapp").put("texto", de(x) + ": " + enlace(x)).put("literal", "si"));
    }

    /** Ensayar la presentación: una lámina a la vez, con lo que se puede decir. */
    private static ManosNexa.Hecho ensayar(Context c, ManosNexa m, JSONObject x, int n) {
        JSONObject y = completa(c, x.optString("id")); JSONArray l = y == null ? null : y.optJSONArray("ensayo"); if (l == null || l.length() == 0) return no("Esa no trae notas para ensayar.");
        if (n >= l.length()) { espera(m, "abierta", x.optString("id")); return si("Esa era la última. Di «ensayar» para empezar otra vez."); } n = Math.max(0, n); JSONObject q = l.optJSONObject(n); espera(m, "ensayo", x.optString("id") + "|" + n); if (CreacionActivity.mira(x.optString("id"))) { if (m != null) m.proxima = PanelNexa.Tarjeta.sobre("ensayo"); CreacionActivity.mover(x.optString("id"), "lamina:" + (n + 1)); }
        return si((n == 0 ? "Yo te digo la nota de cada lámina y tú la practicas. " : "") + "Lámina " + (n + 2) + ", " + Encargos.minus(q.optString("titulo")).replaceAll("[ .:]+$", "").replaceAll("([^?!])$", "$1.") + " " + q.optString("decir") + (n == 0 ? " Di «la que sigue» cuando quieras seguir." : "")).reservado("ensayo");
    }

    // ── Lo que se contesta, o se dice con una abierta ──
    /** Los pasos que tocan, o null si lo dicho es otra cosa. `e`: lo que se esperaba (o null: hay una abierta en la pantalla). */
    static String respuesta(Context c, JSONObject e, String t) {
        try {
            String falta = e == null ? "abierta" : e.optString("falta"), dato = e == null ? CreacionActivity.abierta() : e.optString("texto"), l = Encargos.igual(t.replaceAll("[¿?¡!]", "")).replaceAll("[ .,]+$", "").trim(); String orden = Ordenes.entender(t); boolean otra = orden != null && !orden.contains("\"tipo\":\"" + T + "\"");
            boolean mm = Encargos.esNo(l);
            switch (falta) {
                case "tema": if (mm) return dice("Listo."); if (orden != null) return otra ? null : orden; return "[" + paso("nueva").put("clase", dato).put("pedido", "Hazme " + Creaciones.una(dato) + " de esto: " + t.trim()) + "]";
                case "que": if (mm) return dice("Listo."); return orden != null ? orden : null;
                case "explicar": if (l.matches("(?:ver |que trae |muestrame |abre )?(?:el )?(?:plan )?avanzado|ver (?:los )?planes")) return "[{\"tipo\":\"planes\",\"cual\":\"avanzado\"}]"; if (mm) return dice("Listo."); return Encargos.esSi(l) || l.matches("(?:si )?(?:explica|cuenta|di)(?:me)?l[oa](?: hablando| ahora| ya)*") ? "[" + paso("explicar").put("pedido", dato) + "]" : null;
                case "confirmar": if (mm || l.matches("(?:todavia|aun|ahora|ahorita) no")) return dice("Listo, no hice nada."); if (Encargos.esSi(l) || l.matches("(?:si )?(?:crea|envia|manda|borra|comparte)(?:se)?(?:l[oa]s?)?(?: asi| ya| todas)?")) return "[" + dato + "]"; return null;
                case "cambio": if (mm) return dice("Listo, no cambié nada."); { String[] q = Creaciones.sobre(t, clase(c, dato), piezas(c, dato)); if (q != null && !q[0].equals("corregir")) return de(c, dato, q, t); if (otra) return null; if (orden != null && !orden.contains("\"que\":\"corregir\"")) return orden; return "[" + paso("corregir").put("id", dato).put("cambio", t.trim()) + "]"; }
                case "quien": if (mm || l.matches("(?:a )?nadie|yo lo mando|dejalo asi")) return dice("Listo."); if (otra) return null; return "[" + paso("enviar").put("id", dato).put("quien", t.trim().replaceFirst("(?i)^(?:m[aá]nda|env[ií]a|p[aá]sa)se?l[oa]s? ", "").replaceFirst("(?i)^(?:a|al) ", "")) + "]";
                case "mias": { if (mm) return dice("Listo."); int k = Creaciones.cual(l, 1); if (orden != null && !(orden.contains("\"abrir\"") && k >= 0)) return orden.contains("\"tipo\":\"" + T + "\"") ? orden : null; if (k < 0) return null; JSONObject x = listaEn(c, k); return "[" + paso(l.matches(".*\\b(?:borr|elimin)\\w*\\b.*") ? "borrar" : l.matches(".*\\blee\\w*\\b.*") ? "leer" : "abrir").put("id", x.optString("id")) + "]"; }
                case "abrir": if (mm) return dice("Listo."); if (Encargos.esSi(l) || l.matches("(?:si )?(?:(?:abre|muestra|ensena|abri|ver|quiero ver|a ver)(?:me)?l?[oa]?|dejame verl[oa])(?: (?:pues|ya|ahora))?")) return "[" + paso("abrir").put("id", dato) + "]"; break;
                case "ensayo": { int b = dato.indexOf('|'), n = Integer.parseInt(dato.substring(b + 1)); dato = dato.substring(0, b); String[] q = Creaciones.sobre(t, "presentacion", null); if (q != null && q[0].matches("sigue|atras|repite")) return "[" + paso("ensayar").put("id", dato).put("lamina", q[0].equals("sigue") ? n + 1 : q[0].equals("atras") ? n - 1 : n) + "]"; break; }
                default:
            }
            if (dato.isEmpty()) return null; String clase = clase(c, dato); if (clase.isEmpty()) return null; String[] q = Creaciones.sobre(t, clase, piezas(c, dato)); if (q == null) return null;
            // Sin haberle preguntado nada, «listo», «ya» o «sigue» no son para la creación
            if (e == null && q[0].matches("cerrar|sigue|atras|repite|bien|volver") && !l.matches("(?:cierra|quita|cerrar).+")) return null; if (e == null && otra && !q[0].matches("corregir|pieza|abrir_piezas|cerrar_piezas|girar|leer|enviar")) return null;
            String nombro = Creaciones.claseDe(l); if (!nombro.isEmpty() && !nombro.equals(clase)) { if (orden != null && !otra) return orden; if (q[0].equals("borrar")) return "[" + paso("borrar").put("cual", l) + "]"; }
            // «Abre mi Excel» con otra abierta es una orden completa, no un cambio a esta
            if (q[0].equals("corregir") && orden != null && !otra && !orden.contains("\"que\":\"corregir\"")) return orden;
            return de(c, dato, q, t);
        } catch (Exception x) { Registro.w(TAG, "creaciones: respuesta", x); return null; }
    }
    private static String clase(Context c, String id) { JSONObject x = enLista(c, id); return x == null ? "" : x.optString("clase"); }
    private static String[] piezas(Context c, String id) { JSONObject x = una(c, id); JSONArray p = x == null ? null : x.optJSONArray("piezas"); if (p == null) return null; String[] r = new String[p.length()]; for (int i = 0; i < r.length; i++) r[i] = p.optJSONObject(i).optString("nombre"); return r; }
    private static String dice(String t) throws JSONException { return new JSONArray().put(new JSONObject().put("tipo", "decir").put("texto", t)).toString(); }
    /** Lo dicho con una abierta, como paso. */
    private static String de(Context c, String id, String[] q, String t) throws JSONException {
        JSONObject a;
        switch (q[0]) {
            case "corregir": a = paso("corregir").put("cambio", q[1]); break;
            case "enviar": a = paso("enviar").put("quien", q[1]); break;
            case "guardar": a = paso("guardar").put("formato", q[1]); break;
            case "pieza": a = paso("pieza").put("n", Integer.parseInt(q[1])); break;
            case "abrir_piezas": a = paso("mover").put("dato", "abrir"); break; case "cerrar_piezas": a = paso("mover").put("dato", "cerrar"); break; case "girar": a = paso("mover").put("dato", q[1]); break;
            case "bien": CreacionActivity.alternar(id, "lista"); return dice("Listo, así queda.");
            case "cerrar": CreacionActivity.cerrar(id); return dice("Listo.");
            case "nueva": case "tema": return Ordenes.entender(t);
            case "otra": a = paso("otra"); break;
            case "sigue": case "atras": case "repite": a = paso("ensayar"); break;
            default: a = paso(q[0]);
        }
        return "[" + a.put("id", id) + "]";
    }
}
