package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * 0.7, lámina 14 «Tus encargos»: los que Nexa hace en su casa, en el servidor, con el celular apagado. Aquí solo se encargan, se mira
 * cómo van y se muestra lo que trajo: el trabajo, los topes y el plan los decide el servidor (/casa).
 *
 * Mientras haya uno vivo se pregunta cada 15 segundos con la pantalla prendida; con el celular apagado, a los 2, 5 y 10 minutos y luego cada 15, y
 * también al desbloquear. Sin ninguno vivo no pregunta nada. El servidor no le avisa al teléfono: hay que preguntarle.
 */
public class EncargosNexa extends JobService {
    static final int TRABAJO = 7321, AVISO = 7322;
    private static final String TAG = "ManosNexa", CANAL = "encargos", ARCHIVO = "nexa_encargos";
    private static final String VIVOS = "fila|trabajando|espera_si|pausa", ANDANDO = "fila|trabajando";

    @Override public boolean onStartJob(final JobParameters q) {
        new Thread(() -> { try { if (CreacionesNexa.andando(getApplicationContext())) CreacionesNexa.mirar(getApplicationContext()); if (primero(lista(getApplicationContext()), ANDANDO) != null) mirar(getApplicationContext()); } catch (Exception e) { Registro.w(TAG, "encargos: no se pudo mirar", e); } jobFinished(q, false); programar(getApplicationContext(), true); }, "nexa-encargos").start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters q) { return true; }

    // ── Lo guardado en el teléfono: la última respuesta del servidor, para verla sin internet ──
    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences(ARCHIVO, MODE_PRIVATE); }
    private static JSONArray lista(Context c) { try { return new JSONArray(p(c).getString("lista", "[]")); } catch (Exception e) { return new JSONArray(); } }
    private static boolean es(JSONObject e, String estados) { return e != null && e.optString("estado").matches(estados); }
    private static JSONObject primero(JSONArray l, String estados) { for (int i = 0; i < l.length(); i++) if (es(l.optJSONObject(i), estados)) return l.optJSONObject(i); return null; }
    /** El que se nombra cuando se dice «el encargo»: el que trabaja, o el que sigue vivo. */
    private static JSONObject vivo(JSONArray l) { for (String s : new String[] { "trabajando", "espera_si", "fila", "pausa" }) { JSONObject e = primero(l, s); if (e != null) return e; } return null; }

    // ── Con la pantalla prendida, en cualquier app: cada 15 segundos ──
    private static volatile boolean vigilando;
    /** Pregunta mientras haya uno en la fila o andando. Se detiene al apagar la pantalla (ahí sigue el trabajo de Android) y vuelve al desbloquear. */
    static void vigilar(final Context x) {
        final Context c = x.getApplicationContext(); if (vigilando || primero(lista(c), ANDANDO) == null) return; vigilando = true;
        new Thread(() -> {
            try {
                android.os.PowerManager pm = (android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE);
                for (int i = 0; i < 240 && primero(lista(c), ANDANDO) != null; i++) {      // una hora de seguido, y después sigue el otro
                    SystemClock.sleep(i < 40 ? 15000 : 60000); if (pm == null || !pm.isInteractive()) break;
                    if (SystemClock.elapsedRealtime() - mireEn > 10000) mirar(c);
                }
            } catch (Exception e) { Registro.w(TAG, "encargos: no se pudo vigilar", e); } finally { vigilando = false; }
        }, "nexa-encargos-vigila").start();
    }
    private static volatile long mireEn; private static volatile String aLaVista = "";      // el que muestra la página «tu encargo»

    /** «Avísame cuando termines», «¿ya terminaste?»: con uno andando (o recién terminado) se refieren a él. null: no hay ninguno, o habla de otra cosa. */
    static String sobreEste(Context c, String texto) {
        String que = Encargos.sobreEste(texto); if (que.isEmpty()) return null;
        JSONArray l = lista(c); JSONObject v = primero(l, ANDANDO); boolean crea = CreacionesNexa.andando(c);
        if (v == null && !crea) { JSONObject h = primero(l, "listo|fallo"); if (h == null || System.currentTimeMillis() - fecha(h, "terminado") > 30 * 60000L) return null; return "[{\"tipo\":\"encargo\",\"que\":\"ver\"}]"; }
        if (v == null) return "como".equals(que) ? "[{\"tipo\":\"crear\",\"que\":\"como\"}]" : "[{\"tipo\":\"decir\",\"texto\":\"Listo, te aviso apenas termine.\"}]";
        return "[{\"tipo\":\"encargo\",\"que\":\"" + que + "\"}]";
    }

    static void programar(Context c) { programar(c, false); }
    /** Empezó algo que sigue solo: se cuenta desde ahora, para preguntar pronto. */
    static void empezo(Context c) { p(c).edit().putLong("desde", System.currentTimeMillis()).commit(); programar(c, true); }
    private static void programar(Context c, boolean otraVez) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); if (js == null) return;
        if (primero(lista(c), ANDANDO) == null && !CreacionesNexa.andando(c)) { js.cancel(TRABAJO); return; }
        JobInfo ya = js.getPendingJob(TRABAJO); if (ya != null && !ya.isPeriodic() && !otraVez) return;      // el periódico es el de antes de la 0.7.1
        long falta = Encargos.faltaParaPreguntar(Math.max(0, System.currentTimeMillis() - p(c).getLong("desde", 0)));
        try { js.schedule(new JobInfo.Builder(TRABAJO, new ComponentName(c, EncargosNexa.class)).setMinimumLatency(falta).setOverrideDeadline(falta + 60000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build()); }
        catch (Exception e) { Registro.w(TAG, "encargos: no se pudo programar", e); }
    }

    /** Una pasada: trae la lista, avisa lo que cambió y guarda. false si no hubo respuesta. */
    static synchronized boolean mirar(Context c) {
        if (Ajustes.token(c).isEmpty()) return true;
        mireEn = SystemClock.elapsedRealtime(); Red.Respuesta r = Red.pedir(c, "GET", "/casa/encargos", null, 15000);
        if (r.status == 0 || r.status >= 500) return false;
        if (r.status != 200) return true;
        JSONArray l = r.json.optJSONArray("encargos"), antes = lista(c); if (l == null) return true;
        List<JSONObject> nuevos = new ArrayList<>();
        for (int i = 0; i < l.length(); i++) {
            JSONObject e = l.optJSONObject(i); if (e == null) continue;
            for (int j = 0; j < antes.length(); j++) {
                JSONObject a = antes.optJSONObject(j);
                if (a == null || !a.optString("id").equals(e.optString("id"))) continue;
                if (es(a, ANDANDO) && (es(e, "listo|fallo|espera_si") || es(e, "pausa") && !"PERSONA".equals(e.optString("motivo")))) nuevos.add(e);
            }
        }
        p(c).edit().putString("lista", l.toString()).apply();
        SharedPreferences.Editor q = p(c).edit(); for (String k : p(c).getAll().keySet()) if (k.startsWith("csv_") && !l.toString().contains(k.substring(4))) q.remove(k); q.apply();
        programar(c);
        JSONObject hecho = primero(l, "listo|fallo"); if (hecho != null) bajar(c, hecho);
        ManosNexa viva = ManosNexa.viva; if (viva != null && !l.toString().equals(antes.toString())) for (int i = 0; i < l.length(); i++) if (l.optJSONObject(i) != null && l.optJSONObject(i).optString("id").equals(aLaVista)) {
            JSONObject e = l.optJSONObject(i); try { viva.cambiaPagina("tu encargo", es(e, VIVOS) ? paginaVoy(vistaDe(c, e, false)).pagina : paginaListo(vista(c)).pagina); } catch (Exception x) { Registro.w(TAG, "encargos: no se pudo poner al día la página", x); }
        }
        for (JSONObject nuevo : nuevos) { bajar(c, nuevo); avisar(c, nuevo); }
        return true;
    }

    /** El CSV que trajo, si trajo uno: se baja una vez y queda guardado. Con red, así que nunca desde la pantalla. */
    private static void bajar(Context c, JSONObject e) {
        String id = e.optString("id"), k = "csv_" + id; if (p(c).contains(k) || !es(e, "listo")) return;
        Red.Respuesta r = Red.pedir(c, "GET", "/casa/encargos/" + id, null, 15000); if (r.status != 200) return;
        JSONObject x = r.json.optJSONObject("encargo"); JSONArray a = x == null ? null : x.optJSONArray("archivos"); String csv = "";
        for (int i = 0; a != null && i < a.length() && csv.isEmpty(); i++) if (a.optJSONObject(i) != null && a.optJSONObject(i).optString("nombre").endsWith(".csv")) { csv = Red.texto(c, "/casa/archivos/" + a.optJSONObject(i).optString("id")); if (csv == null) return; }
        p(c).edit().putString(k, csv.length() > 60000 ? csv.substring(0, 60000) : csv).apply();
    }
    private static List<String[]> tabla(Context c, JSONObject e) { return Encargos.csv(p(c).getString("csv_" + e.optString("id"), "")); }

    // ── El aviso ──
    /** {título, texto} */
    private static String[] anuncio(JSONObject e) {
        String t = Encargos.titulo(e.optString("orden"));
        if (es(e, "listo")) return new String[] { "Terminé un encargo", t };
        if (es(e, "espera_si")) return new String[] { "Tu encargo te espera", t };
        return new String[] { es(e, "fallo") ? "No pude con un encargo" : "Un encargo quedó en pausa", t + ". " + Encargos.motivo(e.optString("estado"), motivo(e)) };
    }
    private static String motivo(JSONObject e) { return e.isNull("motivo") ? "" : e.optString("motivo"); }
    private static void avisar(Context c, JSONObject e) {
        String[] t = anuncio(e); Registro.i(TAG, "encargos: " + e.optString("estado") + ", se avisa");
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Tus encargos", NotificationManager.IMPORTANCE_DEFAULT));
                PendingIntent abrir = PendingIntent.getActivity(c, 8, new Intent(c, MainActivity.class).putExtra("abrir", "encargos").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                // Con el celular bloqueado solo se ve que hay algo, no de qué trata
                nm.notify("encargo", e.optString("id").hashCode(), nota(c, t[0], t[1]).setContentIntent(abrir).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(nota(c, t[0], "Desbloquea para verlo").build()).build());
            }
        } catch (Exception x) { Registro.w(TAG, "encargos: no se pudo notificar", x); }
        // Recién encendido el celular puede terminar antes de que Nexa pueda hablar: queda por decir, y lo dice alVolver
        ManosNexa m = ManosNexa.viva; if (m != null && m.callado()) return;
        final String id = e.optString("id"); p(c).edit().putString("por_decir", id).putLong("por_decir_t", System.currentTimeMillis()).commit();
        if (m == null || m.cerrado()) { Registro.i(TAG, "encargos: queda por decir"); return; }
        if (!m.yaLoDice(id + dicho(e).hashCode())) m.decirCuandoPueda(dicho(e), () -> m.quedoDicho(p(c), id));
    }
    private static String dicho(JSONObject e) { String[] t = anuncio(e); return t[0] + ": " + Encargos.minus(t[1]).replaceAll("[.]+$", "") + (es(e, "listo") ? ". Dime «léeme el encargo» y te lo cuento." : "."); }
    private static Notification.Builder nota(Context c, String titulo, String texto) {
        return (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c)).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle(titulo).setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto));
    }

    /** Ya se lo está contando: no hace falta anunciarlo después. */
    private static void dicha(Context c, JSONObject e) { if (e.optString("id").equals(p(c).getString("por_decir", "-"))) p(c).edit().remove("por_decir").apply(); }

    /** Al desbloquear (o al encender): si hay uno vivo se pregunta ya, y si terminó mientras tanto se dice. */
    static void alVolver(final ManosNexa m) {
        final boolean hay = primero(lista(m), ANDANDO) != null; if (!hay && p(m).getString("por_decir", "").isEmpty()) return;
        new Thread(() -> {
            if (hay) { mirar(m); vigilar(m); }
            synchronized (EncargosNexa.class) {   // después de mirar: esa misma mirada pudo dejarlo por decir
                String id = p(m).getString("por_decir", ""); boolean vale = System.currentTimeMillis() - p(m).getLong("por_decir_t", 0) < 12 * 3600000L; if (id.isEmpty() || m.cerrado()) return;
                if (!vale || m.callado()) { m.quedoDicho(p(m), id); return; } JSONArray l = lista(m); for (int i = 0; i < l.length(); i++) if (l.optJSONObject(i) != null && l.optJSONObject(i).optString("id").equals(id)) { String d = dicho(l.optJSONObject(i)); if (!m.yaLoDice(id + d.hashCode())) m.decirCuandoPueda(d, () -> m.quedoDicho(p(m), id)); return; }
                m.quedoDicho(p(m), id);
            }
        }, "nexa-encargos").start();
    }

    // ── Lo que se pide hablando ──
    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho("encargo", true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho("encargo", false, t); }

    static ManosNexa.Hecho hacer(ManosNexa m, JSONObject a) { try { return hace(m, a); } catch (org.json.JSONException e) { Registro.w(TAG, "encargos", e); return no("No pude hacerlo ahora."); } }
    private static ManosNexa.Hecho hace(ManosNexa m, JSONObject a) throws org.json.JSONException {
        String que = a.optString("que");
        if (Ajustes.token(m).isEmpty()) return no("Para encargarme algo largo entra a tu cuenta de Lurveta en la app.");
        switch (que) {
            case "avisar": { JSONObject e = primero(lista(m), ANDANDO); vigilar(m); if (e != null) return si("Listo, te aviso apenas termine el de " + Encargos.minus(Encargos.titulo(e.optString("orden"))) + "."); que = "ver"; break; }
            case "nuevo": return a.optBoolean("confirmada") ? empezar(m, a) : a.optBoolean("otra") ? otra(m, a) : proponer(m, a);
            case "otro": m.esperarDe("encargo", "que", ""); return si("Dime qué te encargo.");
            case "abrir": try { m.startActivity(new Intent(m, MainActivity.class).putExtra("abrir", "encargos").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)); return si("Aquí está completo."); } catch (Exception e) { return no("No pude abrir la app."); }
            case "ahora": return ahora(m, a.optString("orden"));
            default:
        }
        boolean red = mirar(m); JSONArray l = lista(m); JSONObject v = vivo(l), hecho = primero(l, "listo|fallo");
        if ("borrar_todos".equals(que)) return borrarTodos(m, a, l);
        if (v == null && hecho == null) return red ? si("No tienes encargos. Dime, por ejemplo, «búscame tres portátiles baratos y me avisas».") : no("No tengo internet para mirar tus encargos.");
        String viejo = red ? "" : " Eso fue lo último que supe, porque no tengo internet.";
        switch (que) {
            case "como": return v == null ? listo(m, l, hecho, "No tengo ninguno andando. ") : voy(m, v, viejo);
            // Si terminó uno se muestra lo que trajo, con los demás debajo; si no, el que va
            case "ver": return hecho != null ? listo(m, l, hecho, "") : voy(m, v, viejo);
            case "leer": return hecho == null ? voy(m, v, " Todavía no hay resultado." + viejo) : leer(m, l, hecho);
            case "borrar": {
                JSONObject e = hecho != null ? hecho : v; String t = Encargos.minus(Encargos.titulo(e.optString("orden")));
                if (!a.optBoolean("confirmada")) { m.esperarDe("encargo", "borrar", new JSONObject().put("tipo", "encargo").put("que", "borrar").put("id", e.optString("id")).put("confirmada", true).toString()); return si("¿Borro el de " + t + "? Se va con todo lo que trajo."); }
                int s = Red.pedir(m, "DELETE", "/casa/encargos/" + a.optString("id"), null, 15000).status; mirar(m);
                return s == 200 || s == 404 ? si("Listo, lo borré.").dato(vista(m)) : no("No pude borrarlo ahora.");
            }
            case "pausar": case "seguir": case "cancelar": {
                JSONObject e = "seguir".equals(que) ? primero(l, "pausa") : "pausar".equals(que) ? primero(l, "trabajando") != null ? primero(l, "trabajando") : primero(l, "fila") : v;
                if (e == null) return no("seguir".equals(que) ? "No tienes ninguno en pausa." : "No tengo ninguno andando.");
                return mover(m, e.optString("id"), que);
            }
            default: return no("No te entendí. Puedes decir «cómo va el encargo» o «cancela el encargo».");
        }
    }

    private static ManosNexa.Hecho mover(Context m, String id, String que) {
        Red.Respuesta r = Red.pedir(m, "POST", "/casa/encargos/" + id + "/" + que, new JSONObject(), 15000); mirar(m);
        if (r.status != 200) return no(r.status == 0 ? "No tengo internet. No cambié nada." : r.txt("error", "No pude hacerlo ahora."));
        String t = Encargos.minus(Encargos.titulo(r.json.optJSONObject("encargo") == null ? "" : r.json.optJSONObject("encargo").optString("orden")));
        return si("pausar".equals(que) ? "Listo, dejé en pausa el de " + t + ". Di «sigue con el encargo» cuando quieras." : "seguir".equals(que) ? "Listo, sigo con el de " + t + "." : "Listo, cancelé el de " + t + ".").dato(vista(m));
    }
    private static ManosNexa.Hecho borrarTodos(ManosNexa m, JSONObject a, JSONArray l) throws org.json.JSONException {
        if (l.length() == 0) return si("No tienes encargos guardados.");
        if (!a.optBoolean("confirmada")) { m.esperarDe("encargo", "borrar", new JSONObject().put("tipo", "encargo").put("que", "borrar_todos").put("confirmada", true).toString()); return si(l.length() == 1 ? "¿Borro tu único encargo, con lo que trajo?" : "¿Borro tus " + l.length() + " encargos, con todo lo que trajeron?"); }
        int s = Red.pedir(m, "DELETE", "/casa", null, 20000).status; mirar(m); return s == 200 ? si("Listo, borré todos tus encargos.").dato(vista(m)) : no("No pude borrarlos ahora.");
    }

    /** 14-1: lo repite y pregunta. Con plan que no los trae, la hoja 14-5; sin la casa encendida, ofrece buscarlo ya. */
    private static ManosNexa.Hecho proponer(ManosNexa m, JSONObject a) throws org.json.JSONException {
        String orden = a.optString("orden"), no = Encargos.noVa(orden); if (!no.isEmpty()) return no(no + ".");
        Red.Respuesta r = Red.pedir(m, "GET", "/casa", null, 12000);
        if (r.status == 0) return no("No tengo internet para empezarlo. Pídemelo otra vez cuando vuelva.");
        if (r.status == 401) return no("Tu sesión terminó. Abre Nexa y entra otra vez.");
        boolean hay = r.status == 200; p(m).edit().putBoolean("hay", hay).apply();
        if (!hay) { m.esperarDe("encargo", "ahora", orden); return si("Todavía no puedo seguir con el celular apagado. ¿Te lo busco ahora mismo?"); }
        if (!r.json.optBoolean("puede")) {
            ManosNexa.Hecho ahoraNo = OfertaNexa.ahoraNo(m, "encargo"); if (ahoraNo != null) return ahoraNo;
            m.esperarDe("encargo", "ahora", orden);
            m.proxima = PanelNexa.Tarjeta.hoja("Eso es un encargo largo", "", "Seguir con el celular apagado viene con Avanzado.", "", "", "Ahora mismo te puedo buscar uno y leértelo, sin plan y sin esperar.", new String[] { "Búscalo ahora", "Ver Avanzado" }, new String[] { "búscalo ahora", "ver avanzado" }, 40);
            return si("Eso es un encargo largo. Seguir con el celular apagado viene con Avanzado. Ahora mismo te puedo buscar uno y leértelo, sin plan y sin esperar. ¿Lo busco?");
        }
        JSONObject lim = r.json.optJSONObject("limites"); int mes = lim == null ? 0 : lim.optInt("mes"), min = lim == null ? 0 : lim.optInt("minutos"), llevas = r.json.optInt("llevas");
        if (r.json.optBoolean("apagada")) return no("Mi casa está apagada ahora, así que no puedo empezar encargos. Prueba más tarde.");
        if (mes > 0 && llevas >= mes) return no("Ya usaste tus " + mes + " encargos de este mes. Si quieres te busco algo ahora mismo, en el momento.");
        if (a.has("cambio")) { Encargos.E x = Encargos.cambiar(orden, a.optString("cambio")); return proponer(m, x, x.orden, mes, min, llevas); }
        Encargos.E e = Encargos.armar("te encargo " + Encargos.minus(orden)); if (e == null) { e = new Encargos.E(); e.trae = Encargos.mayus(orden); }
        return proponer(m, e, orden, mes, min, llevas);
    }
    private static ManosNexa.Hecho proponer(ManosNexa m, Encargos.E e, String orden, int mes, int min, int llevas) throws org.json.JSONException {
        String pedido = java.util.UUID.randomUUID().toString();          // el mismo si hay que reintentar: nunca dos encargos por uno
        m.esperarDe("encargo", "empezar", new JSONObject().put("tipo", "encargo").put("que", "nuevo").put("orden", orden).put("pedido", pedido).toString());
        m.proxima = paginaNuevo(e, mes, min, llevas);
        JSONObject v = new JSONObject().put("cab", e.cab).put("trae", e.trae).put("sean", new JSONArray(e.sean)).put("como", como(e)).put("tope", (Encargos.tope(min) + " " + Encargos.mes(llevas, mes)).trim()).put("valor", orden);
        return si(Encargos.repite(e)).dato(new JSONObject().put("encargo", v));
    }
    private static ManosNexa.Hecho otra(ManosNexa m, JSONObject a) throws org.json.JSONException {
        JSONObject g = new JSONObject(a.toString()); g.remove("otra"); m.esperarDe("encargo", "cambio", g.toString()); return si("¿Qué le cambio? Dime, por ejemplo, «mejor cinco» o «que sean de segunda».");
    }
    private static ManosNexa.Hecho empezar(ManosNexa m, JSONObject a) throws org.json.JSONException {
        JSONObject b = new JSONObject().put("orden", a.optString("orden")).put("pedido", a.optString("pedido"));
        Red.Respuesta r = Red.pedir(m, "POST", "/casa/encargos", b, 20000); if (r.status == 0) { SystemClock.sleep(1500); r = Red.pedir(m, "POST", "/casa/encargos", b, 20000); }
        JSONObject e = r.json.optJSONObject("encargo");
        if (r.status != 200 || e == null) { Registro.i(TAG, "encargos: no empezó (" + r.status + " " + r.txt("code") + ")"); return no(r.status == 0 ? "No tengo internet, así que no lo empecé. Pídemelo otra vez cuando vuelva." : r.txt("error", "No pude empezarlo ahora. Prueba en un rato.")); }
        // Antes que el aviso: así, si termina muy pronto, se sabe que estaba vivo
        JSONArray l = lista(m), con = new JSONArray().put(new JSONObject(e.toString()).put("estado", es(e, VIVOS) ? e.optString("estado") : "fila")); for (int i = 0; i < l.length(); i++) if (!l.optJSONObject(i).optString("id").equals(e.optString("id"))) con.put(l.opt(i));
        p(m).edit().putString("lista", con.toString()).commit(); empezo(m); vigilar(m);
        boolean espera = false; for (int i = 1; i < con.length(); i++) espera |= es(con.optJSONObject(i), "trabajando|fila");
        Registro.i(TAG, "encargos: empezó uno, van " + con.length()); aLaVista = e.optString("id"); m.proxima = paginaVoy(vistaDe(m, e, false));
        return si(espera ? "Listo, quedó en la fila. Empiezo apenas termine el otro y te aviso." : "Listo, ya lo empecé. Puedes apagar el celular. Te aviso cuando termine.").dato(vista(m));
    }
    /** «Búscalo ahora»: la búsqueda de siempre, en el momento y sin plan. */
    private static ManosNexa.Hecho ahora(ManosNexa m, String orden) throws org.json.JSONException {
        Red.Respuesta r = Red.pedir(m, "POST", "/nexus/chat", new JSONObject().put("mensaje", "Busca en internet y dime una sola opción, la mejor, con su precio y de dónde sale: " + orden).put("contexto", new JSONObject().put("pestana", "app")), 40000);
        String t = r.txt("texto"); return r.status == 200 && !t.isEmpty() ? si(t) : no(r.status == 0 ? "Sin conexión con Lurveta." : r.txt("error", "No pude buscarlo ahora."));
    }

    private static ManosNexa.Hecho voy(ManosNexa m, JSONObject e, String cola) throws org.json.JSONException {
        JSONObject v = vistaDe(m, e, false); aLaVista = e.optString("id"); vigilar(m); m.proxima = paginaVoy(v); String t = Encargos.minus(v.optString("titulo"));
        String d; if (es(e, "trabajando")) {
            JSONObject paso = null; JSONArray ps = v.optJSONArray("pasos"); for (int i = 0; i < ps.length(); i++) if ("va".equals(ps.optJSONObject(i).optString("estado"))) paso = ps.optJSONObject(i);
            d = "Sigo con el de " + t + ". " + (paso == null ? "" : "Voy en " + Encargos.minus(paso.optString("texto")) + (paso.optString("detalle").isEmpty() ? ". " : ": " + Encargos.minus(paso.optString("detalle")) + ". ")) + "Llevo " + Encargos.minutos(v.optDouble("usado")) + " de " + v.optInt("tope") + ".";
        } else d = es(e, "fila") ? "El de " + t + " está en la fila. " + (motivo(e).equals("TOPE_DIA") ? Encargos.motivo("fila", "TOPE_DIA") : "Empieza apenas termine el anterior.") : "El de " + t + " está en pausa. " + Encargos.motivo("pausa", motivo(e)) + " Di «sigue con el encargo».";
        return si(d + cola).dato(vista(m));
    }
    private static ManosNexa.Hecho listo(ManosNexa m, JSONArray l, JSONObject e, String antes) throws org.json.JSONException {
        dicha(m, e); m.proxima = paginaListo(vista(m)); m.esperarDe("encargo", "leer", ""); String t = Encargos.minus(Encargos.titulo(e.optString("orden"))); int vivos = 0; for (int i = 0; i < l.length(); i++) if (es(l.optJSONObject(i), VIVOS)) vivos++;
        return si(antes + (es(e, "listo") ? "Ya está el de " + t + ". Di «léemelo» y te lo cuento." : "No pude con el de " + t + ".") + (vivos == 0 ? "" : vivos == 1 ? " Tengo otro andando." : " Tengo otros " + vivos + " andando.")).dato(vista(m));
    }
    private static ManosNexa.Hecho leer(ManosNexa m, JSONArray l, JSONObject e) throws org.json.JSONException {
        dicha(m, e); JSONObject r = e.optJSONObject("resultado"); String t = r == null ? "" : r.optString("texto"), filas = Encargos.leida(tabla(m, e), 6); m.proxima = paginaListo(vista(m));
        String d = (es(e, "listo") ? "" : "No lo logré del todo. ") + t + (t.isEmpty() || filas.isEmpty() ? "" : t.matches("(?s).*[.!?]$") ? " " : ". ") + filas;
        return si(d.trim().isEmpty() ? "Ese no trajo nada para leer." : d.trim()).reservado("encargo leído").dato(vista(m));
    }

    // ── Lo que se ve ──
    private static String como(Encargos.E e) { return e.sean.isEmpty() ? "" : Encargos.igual(e.sean.get(0)).matches("(?:en|para|con|sin|cerca|entre|hasta|que|por) .*") ? "Así lo busco" : "Que sean"; }
    private static String hora(long t) { java.util.Calendar k = java.util.Calendar.getInstance(); k.setTimeInMillis(t); int h = k.get(java.util.Calendar.HOUR_OF_DAY), n = k.get(java.util.Calendar.MINUTE), h12 = h % 12 == 0 ? 12 : h % 12; return (h12 == 1 ? "la " : "las ") + h12 + ":" + (n < 10 ? "0" : "") + n + (h < 12 ? " a. m." : " p. m."); }
    /** Cuántos días de calendario hace de eso: 0 hoy, 1 ayer. */
    private static int dias(long t) { java.util.TimeZone z = java.util.TimeZone.getDefault(); long a = System.currentTimeMillis(); return (int) ((a + z.getOffset(a)) / 86400000L - (t + z.getOffset(t)) / 86400000L); }
    private static String cuando(long t) { int d = dias(t); return d <= 0 ? "hoy a " + hora(t) : d == 1 ? "ayer" : "hace " + d + " días"; }
    private static long fecha(JSONObject e, String k) { if (e.isNull(k)) return 0; try { java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US); f.setTimeZone(java.util.TimeZone.getTimeZone("UTC")); return f.parse(e.optString(k)).getTime(); } catch (Exception x) { return 0; } }

    private static JSONObject vistaDe(Context c, JSONObject e, boolean entera) throws org.json.JSONException {
        JSONObject v = new JSONObject(), u = e.optJSONObject("usado"), t = e.optJSONObject("topes"), r = e.optJSONObject("resultado"); JSONArray ps = e.optJSONArray("pasos"), pasos = new JSONArray(); int va = 0;
        for (int i = 0; ps != null && i < ps.length(); i++) { JSONObject p = ps.optJSONObject(i); if (p == null) continue; if (!"falta".equals(p.optString("estado"))) va = i + 1; pasos.put(new JSONObject().put("texto", p.optString("texto")).put("detalle", p.optString("detalle")).put("estado", p.optString("estado"))); }
        long fin = fecha(e, "terminado"), prendido = System.currentTimeMillis() - SystemClock.elapsedRealtime(); int tope = t == null ? 30 : t.optInt("minutos", 30); double usado = u == null ? 0 : u.optDouble("minutos", 0);
        boolean apagado = fin > 0 && fin < prendido && fecha(e, "creado") < prendido;      // encendió después de que terminó: es verdad que estaba apagado
        v.put("id", e.optString("id")).put("titulo", Encargos.titulo(e.optString("orden"))).put("estado", e.optString("estado")).put("pasos", pasos).put("va", va).put("tope", tope).put("usado", usado).put("topeTxt", Encargos.topeVoy(tope, usado))
            .put("motivo", Encargos.motivo(e.optString("estado"), motivo(e))).put("texto", r == null ? "" : r.optString("texto"));
        // Con «es» cada uno en la lista de los demás
        v.put("resumen", es(e, "trabajando") ? va == 0 ? "Empezando" : "Voy en el paso " + va + (pasos.length() > va ? " de " + pasos.length() : "") : es(e, "fila") ? "En fila, sigue después" : es(e, "pausa") ? "En pausa" : es(e, "espera_si") ? "Te espera" : es(e, "cancelado") ? "Cancelado" : fin == 0 ? "" : (es(e, "fallo") ? "No se pudo, " : "Terminado ") + cuando(fin));
        if (fin > 0) { String m = dias(fin) == 0 ? "a " + hora(fin) : cuando(fin); v.put("fin", "Terminé " + m + (apagado ? ", con tu celular apagado." : m.endsWith(".") ? "" : ".")); }
        if (entera) { List<String[]> f = es(e, "listo") ? tabla(c, e) : new ArrayList<>(); if (f.size() > 1) { JSONArray filas = new JSONArray(); for (String[] x : f) filas.put(new JSONArray(java.util.Arrays.asList(x))); JSONArray cols = new JSONArray(); for (int k : Encargos.columnas(f)) cols.put(k); v.put("filas", filas).put("cols", cols); } }
        return v;
    }
    /** Todo para la pantalla «Tus encargos». Nunca va al registro. */
    static JSONObject vista(Context c) {
        try {
            JSONArray l = lista(c), a = new JSONArray(); boolean primera = true;
            for (int i = 0; i < l.length(); i++) { JSONObject e = l.optJSONObject(i); if (e == null || es(e, "cancelado")) continue; boolean h = es(e, "listo|fallo"); a.put(vistaDe(c, e, h && primera)); if (h) primera = false; }
            return new JSONObject().put("encargos", a).put("hay", p(c).getBoolean("hay", false) || a.length() > 0);
        } catch (Exception e) { return null; }
    }
    /** Uno completo, para «Abrir». */
    static JSONObject uno(Context c, String id) { if (android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) for (int i = 0; i < lista(c).length(); i++) { JSONObject e = lista(c).optJSONObject(i); if (e != null && e.optString("id").equals(id)) bajar(c, e); }
        try { JSONArray l = lista(c); for (int i = 0; i < l.length(); i++) if (l.optJSONObject(i) != null && l.optJSONObject(i).optString("id").equals(id)) return vistaDe(c, l.optJSONObject(i), true); } catch (Exception ignorada) { /* no está */ } return null; }
    /** Desde la pantalla: pausar, seguir, cancelar o borrar ese. Devuelve lo que se dice. */
    static JSONObject tocar(Context c, String id, String que) {
        try {
            if ("borrar".equals(que)) { int s = Red.pedir(c, "DELETE", "/casa/encargos/" + id, null, 15000).status; mirar(c); return new JSONObject().put("ok", s == 200 || s == 404).put("texto", s == 200 || s == 404 ? "Listo, lo borré." : "No pude borrarlo ahora."); }
            if (!que.matches("pausar|seguir|cancelar") || !id.matches("[\\w-]{1,64}")) return new JSONObject().put("ok", false).put("texto", ""); ManosNexa.Hecho h = mover(c, id, que); return new JSONObject().put("ok", h.ok).put("texto", h.texto);
        } catch (Exception e) { return new JSONObject(); }
    }

    /** 14-1. */
    private static PanelNexa.Tarjeta paginaNuevo(final Encargos.E e, final int mes, final int min, final int llevas) {
        return PanelNexa.Tarjeta.pagina("un encargo", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).entera().abajo(602); g.cabCampana("Un encargo");
            g.aro(195, 232, 92, 15, -90, 9, Tema.CR, Tema.AM, 12); g.T(195, 229, "¿Lo", true, 30, Tema.CR, 'm').T(195, 265, "empiezo?", true, 30, Tema.CR, 'm');
            g.T(24, 392, e.cab, true, 22, Tema.GR, 'l'); boolean cabe = g.anchoPieza(e.trae, 18, 52) <= 342;
            if (cabe) g.pieza(24, 432, e.trae, 25, 52, "cambiar algo"); else g.P(24, 428, e.trae, true, 23, Tema.CR, 342, 30, 'l');
            if (!e.sean.isEmpty() && cabe) {
                g.T(24, 500, como(e), true, 22, Tema.GR, 'l'); int n = e.sean.size(); float z = n == 1 ? 25 : 18, h = n == 1 ? 52 : 38, y = n == 1 ? 540 : 534, fx = 24; int fila = 0;
                for (int i = 0; i < n; i++) { float w = g.anchoPieza(e.sean.get(i), z, h); if (i > 0 && fx + w > 366) { if (++fila > 1) break; fx = 24; } g.pieza(fx, y + fila * 44, e.sean.get(i), z, h, "cambiar algo"); fx += w + 8; }
            }
            g.T(24, 618, "Puedes apagar el celular.", true, 20, Tema.CR, 'l'); g.P(24, 646, (Encargos.tope(min) + " " + Encargos.mes(llevas, mes)).trim(), false, 16, Tema.GR, 342, 23, 'l');
            g.dos(744, "Sí, empieza", "Cambiar algo", 68, "sí, empieza", "cambiar algo"); return g;
        });
    }
    /** Un renglón con su marca: hecho, el que va o el que falta. */
    private static void paso(PaginaNexa g, float y, String t, String sub, String e) {
        if ("ok".equals(e)) { g.C(46, y - 6, 13, Tema.CR); g.ok(46, y - 6, 13, Tema.BG, 2.4f); }
        else if ("va".equals(e)) g.aro(46, y - 6, 11, 4, -45, 16, Tema.CR, Tema.AM, 3.8f);
        else if ("fallo".equals(e)) { g.onda(46, y - 6, 11, Tema.AM); g.T(46, y, "!", true, 15, Tema.AM, 'm'); }
        else g.onda(46, y - 6, 11, Tema.OS);
        g.T(76, y, t, !"falta".equals(e), 19, "falta".equals(e) ? Tema.GR : Tema.CR, 'l'); if (!sub.isEmpty()) g.T(76, y + 23, sub, false, 15.5f, Tema.GR, 'l');
    }
    /** 14-2. */
    private static PanelNexa.Tarjeta paginaVoy(final JSONObject v) {
        return PanelNexa.Tarjeta.pagina("tu encargo", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).entera().abajo(660); g.cabCampana("Tus encargos"); JSONArray ps = v.optJSONArray("pasos"); int total = ps.length(), va = v.optInt("va"); boolean pausa = "pausa".equals(v.optString("estado")), fila = "fila".equals(v.optString("estado"));
            g.T(24, 134, pausa ? "Tu encargo está en pausa" : fila ? "Tu encargo está en fila" : "Sigo con tu encargo", true, 28, Tema.CR, 'l').T(24, 162, pausa ? v.optString("motivo") : "Puedes apagar el celular.", false, 17, Tema.GR, 'l');
            g.tramos(195, 296, 96, 15, Math.max(total, va + 1), va, !pausa && !fila); String centro = va == 0 ? pausa ? "En pausa" : "En fila" : total > va ? va + " de " + total : "Paso " + va; g.T(195, 308, va == 0 && !pausa && !fila ? "Ya voy" : centro, true, 34, Tema.CR, 'm');
            g.T(24, 454, v.optString("titulo"), true, 21, Tema.CR, 'l'); float y = 500; int de = Encargos.ventana(total, va - 1);
            if (total == 0) g.P(24, 496, fila ? "Empiezo apenas pueda. No tienes que hacer nada." : "Estoy armando los pasos.", false, 18, Tema.GR, 342, 26, 'l');
            for (int i = de; i < Math.min(total, de + 3); i++) { JSONObject p = ps.optJSONObject(i); String sub = "va".equals(p.optString("estado")) ? p.optString("detalle") : ""; paso(g, y, p.optString("texto"), sub, p.optString("estado")); y += sub.isEmpty() ? 48 : 68; }
            g.T(24, 676, v.optString("topeTxt"), true, 16, Tema.AM, 'l'); g.dos(744, pausa ? "Seguir" : "Pausar", "Cancelarlo", 68, pausa ? "sigue con el encargo" : "pausa el encargo", "cancela el encargo"); return g;
        });
    }
    /** 14-3. */
    private static PanelNexa.Tarjeta paginaListo(final JSONObject todo) {
        return PanelNexa.Tarjeta.pagina("tus encargos", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).entera().abajo(690); g.cabCampana("Tus encargos"); JSONArray l = todo == null ? new JSONArray() : todo.optJSONArray("encargos"); JSONObject e = primero(l, "listo|fallo"); if (e == null) return g;
            JSONArray f = e.optJSONArray("filas"), k = e.optJSONArray("cols"); boolean bien = es(e, "listo");
            g.T(24, 134, !bien ? "No lo logré esta vez" : f != null ? "Tu tabla está lista" : "Tu encargo está listo", true, 28, Tema.CR, 'l').T(24, 162, e.optString("fin"), false, 16, Tema.GR, 'l'); g.R(24, 188, 342, 214, 28, Tema.CA);
            if (f != null) {
                int n = k.length(); float[] x = n == 3 ? new float[] { 46, 164, 344 } : new float[] { 46, 344 };
                for (int i = 0; i < Math.min(f.length(), 4); i++) for (int j = 0; j < n; j++) { String t = f.optJSONArray(i).optString(k.optInt(j)); boolean ult = j == n - 1; t = g.corta(t, i > 0 && j != 1, i == 0 ? 15.5f : 18, n == 2 ? 140 : j == 0 ? 110 : j == 1 ? 76 : 100); g.T(x[j], i == 0 ? 222 : 220 + i * 50, t, i > 0 && (j == 0 || ult), i == 0 ? 15.5f : 18, i == 0 ? Tema.GR : Tema.CR, ult ? 'e' : 'l'); }
            } else { String t = e.optString("texto"); g.P(46, 226, g.renglones(t.isEmpty() ? e.optString("motivo") : t, 18, 298, 6), false, 18, Tema.CR, 298, 27, 'l'); }
            g.dos(420, "Abrir", "Léemela", 62, "abre el encargo en la app", "léeme el encargo"); List<JSONObject> otros = new ArrayList<>(); for (int i = 0; i < l.length(); i++) if (l.optJSONObject(i) != e) otros.add(l.optJSONObject(i));
            if (otros.isEmpty()) g.T(24, 528, e.optString("titulo"), true, 19, Tema.CR, 'l');
            else { g.T(24, 528, "Los demás", true, 17, Tema.AM, 'l'); for (int i = 0; i < Math.min(2, otros.size()); i++) { JSONObject o = otros.get(i); paso(g, 568 + i * 66, o.optString("titulo"), o.optString("resumen"), es(o, "trabajando|fila|espera_si") ? "va" : es(o, "listo") ? "ok" : es(o, "fallo") ? "fallo" : "falta"); } }
            g.T(24, 706, "Los guardo 30 días. También puedes borrarlos.", false, 16, Tema.GR, 'l'); g.botonMic(744, 68, "Encárgame otro", "te encargo otro"); return g;
        });
    }
}
