package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.app.AlarmManager;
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

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * 0.7, láminas 13 y 15: «Tu día», «Una frente a otra», «Avísame cuando» y «Tu semana en Lurveta». Los números los da el servidor
 * (/nexus/lurveta/dia, comparar, alerta y semana), que también decide si el plan lo trae. La hora y las alertas se guardan aquí, en
 * el celular. Una alerta avisa una sola vez y se va. Un día quieto no se anuncia.
 */
public class CreadorNexa extends JobService {
    static final int TRABAJO = 7331, AVISO = 7332, OTRA_VEZ = 7333, ALARMA = 7460;
    static final String SUENA = "com.lurveta.nexa.CREADOR_SUENA", ARCHIVO = "nexa_creador";
    private static final String TAG = "ManosNexa", CANAL = "creador";
    private static final int DIA = 20 * 60, SEMANA = 18 * 60;      // a las 8 de la noche; el informe, los domingos a las 6

    // ── Lo guardado ─────────────────────────────────────────────────────────────
    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences(ARCHIVO, MODE_PRIVATE); }
    private static List<Creador.A> alertas(Context c) { return Creador.leer(p(c).getString("alertas", "")); }
    private static void alertas(Context c, List<Creador.A> l) { p(c).edit().putString("alertas", Creador.guardar(l)).apply(); vigilar(c); }

    /** Las horas y la vigilancia, como estén guardadas: al encender, al cambiar de hora, de cuenta o de versión. */
    static void programar(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); long ahora = System.currentTimeMillis();
        for (String cual : new String[] { "dia", "semana" }) {
            int min = p(c).getInt(cual, -1); long t = min < 0 ? -1 : Creador.proxima(min, cual.equals("dia") ? 0 : p(c).getInt("semana_dia", 7), ahora + 1000, java.util.TimeZone.getDefault());
            // Se pasó con el celular apagado: se dice ahora, con unos segundos para que las manos de Nexa ya estén arriba
            long toca = min < 0 ? 0 : p(c).getLong(cual + "_toca", 0), cuando = Creador.alcanza(toca, ahora, java.util.TimeZone.getDefault()) ? toca : t; if (cuando != t) t = ahora + 25000; else p(c).edit().putLong(cual + "_toca", t).apply();
            PendingIntent pi = PendingIntent.getBroadcast(c, ALARMA + (cual.equals("dia") ? 0 : 1), new Intent(c, RecordatorioAviso.class).setAction(SUENA + "_" + cual).putExtra("cuando", cuando), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            AlarmasNexa.anota(c, "creador_" + cual, t);
            try { if (t < 0) am.cancel(pi); else if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); }
            catch (Exception e) { Registro.w(TAG, "creador: no se pudo programar", e); }
        }
        vigilar(c);
    }
    private static void vigilar(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); if (js == null) return;
        if (alertas(c).isEmpty()) { js.cancel(TRABAJO); return; }
        if (js.getPendingJob(TRABAJO) != null) return;
        try { js.schedule(new JobInfo.Builder(TRABAJO, new ComponentName(c, CreadorNexa.class)).setPeriodic(30 * 60000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build()); }
        catch (Exception e) { Registro.w(TAG, "creador: no se pudo vigilar", e); }
    }
    @Override public boolean onStartJob(final JobParameters q) { new Thread(() -> { boolean bien = true; try { bien = q.getJobId() == TRABAJO ? mirar(getApplicationContext()) : otraVez(getApplicationContext(), q.getExtras().getString("cual"), q.getExtras().getLong("cuando")); } catch (Exception e) { Registro.w(TAG, "creador: no se pudo mirar", e); } jobFinished(q, !bien); }, "nexa-creador").start(); return true; }
    @Override public boolean onStopJob(JobParameters q) { return true; }

    /** Una pasada por las alertas: la que llegó avisa una sola vez y se quita. false si no hubo red. */
    static synchronized boolean mirar(Context c) {
        List<Creador.A> l = alertas(c), quedan = new ArrayList<>(), llegaron = new ArrayList<>(); if (l.isEmpty() || Ajustes.token(c).isEmpty()) return true;
        for (Creador.A a : l) {
            Red.Respuesta r = Red.pedir(c, "GET", "/nexus/lurveta/alerta?que=" + a.cosa + "&de=" + q(a.pub), null, 15000);
            if (r.status == 0 || r.status >= 500) return false;
            if (r.status == 200 && r.json.has("van")) a.van = r.json.optLong("van");
            if (r.status == 200 && a.van >= a.meta) llegaron.add(a); else if (r.status != 404) quedan.add(a);        // la publicación ya no está: no hay qué vigilar
        }
        List<Creador.A> siguen = Creador.alMirar(l, quedan, llegaron, alertas(c));
        alertas(c, siguen);
        for (Creador.A a : llegaron) { Registro.i(TAG, "creador: llegó una alerta, quedan " + siguen.size()); avisar(c, "alerta", "Llegaste a la meta", Creador.cumplida(a, a.van), paginaAlerta(a, true)); }
        return true;
    }
    private static boolean misma(Creador.A a, Creador.A b) { return a.cosa.equals(b.cosa) && a.pub.equals(b.pub); }

    // ── A su hora ──────────────────────────────────────────────────────────────
    static void alSonar(final Context c, final String cual, final long cuando) {
        long ahora = System.currentTimeMillis(); p(c).edit().remove(cual + "_toca").apply(); programar(c); if (cuando <= ahora && !Creador.alcanza(cuando, ahora, java.util.TimeZone.getDefault())) return;
        // Si a esa hora no hay internet, o Android cierra a Nexa a medias, queda un segundo intento para cuando vuelva
        guardarOtraVez(c, cual, cuando);
        new Thread(() -> { for (int i = 0; i < 3; i++) { if (i > 0) android.os.SystemClock.sleep(20000); if (contar(c, cual)) return; } Registro.i(TAG, "creador: " + cual + " sin internet, lo digo cuando vuelva"); }, "nexa-creador").start();
    }
    private static int trabajo(String cual) { return OTRA_VEZ + (cual.equals("dia") ? 0 : 1); }
    private static void guardarOtraVez(Context c, String cual, long cuando) {
        try {
            android.os.PersistableBundle b = new android.os.PersistableBundle(); b.putString("cual", cual); b.putLong("cuando", cuando); JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js != null) js.schedule(new JobInfo.Builder(trabajo(cual), new ComponentName(c, CreadorNexa.class)).setMinimumLatency(120000).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setExtras(b).setPersisted(true).build());
        } catch (Exception e) { Registro.w(TAG, "creador: sin segundo intento", e); }
    }
    /** El segundo intento. true si ya no hay que volver. */
    private static boolean otraVez(Context c, String cual, long cuando) { return cual == null || p(c).getInt(cual, -1) < 0 || !Creador.alcanza(cuando, System.currentTimeMillis(), java.util.TimeZone.getDefault()) || contar(c, cual); }
    /** Lo pide y lo dice. false si no hubo internet. */
    private static boolean contar(Context c, String cual) {
        Red.Respuesta r = Red.pedir(c, "GET", "/nexus/lurveta/" + cual, null, 15000); if (r.status == 0) return false;
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); if (js != null) js.cancel(trabajo(cual));
        if (r.status != 200) { Registro.i(TAG, "creador: " + cual + " sin respuesta (" + r.status + ")"); if (r.status == 403) { p(c).edit().putInt(cual, -1).apply(); programar(c); } else if (r.status == 402) vencido(c, cual); return true; }
        if (p(c).getBoolean(cual + "_vencido", false)) p(c).edit().remove(cual + "_vencido").apply();
        if (r.json.optBoolean("ninguna") || r.json.optBoolean("quieto")) { Registro.i(TAG, "creador: " + cual + " quieto, no molesto"); return true; }
        JSONObject d = r.json; avisar(c, cual, cual.equals("dia") ? "Tu día en Lurveta" : "Tu semana en Lurveta", d.optString("texto"), cual.equals("dia") ? paginaDia(d) : paginaSemana(d)); return true;
    }

    /** El plan terminó: se dice una vez y se deja puesto, para que vuelva solo al renovar. */
    private static void vencido(Context c, String cual) {
        ManosNexa m = ManosNexa.viva; if (p(c).getBoolean(cual + "_vencido", false) || m != null && OfertaNexa.callada(m)) return;
        p(c).edit().putBoolean(cual + "_vencido", true).apply(); String t = "Tu plan terminó, así que dejé en pausa " + (cual.equals("dia") ? "tu día en Lurveta" : "el informe de la semana") + ". Si lo renuevas, vuelve solo. Si me preguntas cómo vas, te lo digo siempre.";
        notificar(c, AVISO + (cual.equals("dia") ? 0 : 1), "Tu plan terminó", t); if (m != null && !m.callado() && !m.cerrado()) m.decirCuandoPueda(t);
    }
    /** Solo la notificación, en el canal de lo suyo. */
    static void notificar(Context c, int id, String titulo, String texto) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Lo tuyo en Lurveta", NotificationManager.IMPORTANCE_DEFAULT));
            nm.notify(id, nota(c, titulo, texto).setAutoCancel(true).setContentIntent(PendingIntent.getActivity(c, id, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        } catch (Exception x) { Registro.w(TAG, "creador: no se pudo notificar", x); }
    }

    private static void avisar(Context c, String cual, String titulo, String texto, PanelNexa.Tarjeta t) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Lo tuyo en Lurveta", NotificationManager.IMPORTANCE_DEFAULT));
            PendingIntent abrir = PendingIntent.getActivity(c, 9, new Intent(c, MainActivity.class).putExtra("abrir", "creador:" + cual).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            nm.notify(AVISO + (cual.equals("dia") ? 0 : cual.equals("semana") ? 1 : 2 + Math.abs(texto.hashCode() % 50)), nota(c, titulo, texto).setContentIntent(abrir).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(nota(c, titulo, "Desbloquea para verlo").build()).build());
        } catch (Exception x) { Registro.w(TAG, "creador: no se pudo notificar", x); }
        ManosNexa m = ManosNexa.viva; if (m != null && m.callado()) return;
        if (m == null || m.cerrado()) { synchronized (pendientes) { pendientes.add(new Object[] { t, texto, System.currentTimeMillis() + 3 * 3600000L }); if (pendientes.size() > 5) pendientes.remove(0); } return; }
        decir(m, texto, t);
    }
    // Dos noticias en el mismo instante (al desbloquear o al encender): la segunda pregunta un poco después, cuando la primera ya está sonando, y
    // espera a que acabe. Si salieran juntas, la segunda le cortaría la voz y le quitaría la hoja a la primera
    private static long turno;
    private static synchronized void decir(ManosNexa m, String texto, PanelNexa.Tarjeta t) {
        long ahora = android.os.SystemClock.uptimeMillis(), va = Math.max(ahora, turno); turno = va + 1500;
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> m.decirCuandoPueda(texto, t), va - ahora);
    }
    private static Notification.Builder nota(Context c, String titulo, String texto) { return (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c)).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle(titulo).setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)); }
    /** Lo que llegó con el celular bloqueado, o antes de que Nexa terminara de encender: página, lo dicho y hasta cuándo sirve. */
    private static final List<Object[]> pendientes = new ArrayList<>();
    /** Al desbloquear: lo que llegó con el celular bloqueado, y una pasada por las alertas («al desbloquearlo»). */
    static void alVolver(final ManosNexa m) {
        if (m.cerrado()) return;
        List<Object[]> hay; synchronized (pendientes) { hay = new ArrayList<>(pendientes); pendientes.clear(); }
        if (!m.callado()) for (Object[] x : hay) if (System.currentTimeMillis() < (Long) x[2]) decir(m, (String) x[1], (PanelNexa.Tarjeta) x[0]);
        long ultima = p(m).getLong("mirada", 0); if (alertas(m).isEmpty() || Math.abs(System.currentTimeMillis() - ultima) < 5 * 60000L) return;
        p(m).edit().putLong("mirada", System.currentTimeMillis()).apply(); new Thread(() -> mirar(m), "nexa-creador").start();
    }

    // ── Lo que se pide hablando ──────────────────────────────────────────────────
    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho("creador", true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho("creador", false, t); }
    private static String q(String t) { try { return URLEncoder.encode(t == null ? "" : t, "UTF-8"); } catch (Exception e) { return ""; } }
    /** Lo que se dice cuando no hubo respuesta buena; null si la hubo. */
    private static ManosNexa.Hecho falla(ManosNexa m, Red.Respuesta r, String funcion) {
        if (r.status == 200) return null;
        if (r.status == 0) return no("No tengo internet para mirar Lurveta.");
        if (r.status == 401) return no("Tu sesión de Lurveta terminó. Abre Nexa y entra otra vez.");
        if (r.status == 402) return OfertaNexa.dar(m, "creador", funcion, r.txt("plan"), false, "");
        return no(r.txt("error", "No pude leerlo ahora. Inténtalo en un momento."));
    }

    static ManosNexa.Hecho hacer(ManosNexa m, JSONObject a) { try { return hace(m, a); } catch (Exception e) { Registro.w(TAG, "creador", e); return no("No pude mirar eso ahora. Inténtalo en un momento."); } }
    private static ManosNexa.Hecho hace(ManosNexa m, JSONObject a) throws JSONException {
        String que = a.optString("que");
        if (Ajustes.token(m).isEmpty()) return no("Primero entra con tu cuenta de Lurveta en la app de Nexa.");
        switch (que) {
            case "dia": {
                Red.Respuesta r = Red.pedir(m, "GET", "/nexus/lurveta/dia", null, 15000);
                // Preguntar cómo va hoy es gratis siempre: sin el plan se dice el resumen de toda la vida
                if (r.status == 402 || r.status == 403 || r.status == 404) { r = Red.pedir(m, "GET", "/nexus/lurveta/resumen", null, 15000); ManosNexa.Hecho f = falla(m, r, "resumen_dia"); return f != null ? f : si(r.txt("texto")); }
                ManosNexa.Hecho f = falla(m, r, "resumen_dia"); if (f != null) return f;
                if (!r.json.optBoolean("ninguna")) m.proxima = paginaDia(r.json); return si(r.txt("texto"));
            }
            case "semana": {
                Red.Respuesta r = Red.pedir(m, "GET", "/nexus/lurveta/semana", null, 20000); ManosNexa.Hecho f = falla(m, r, "informe"); if (f != null) return f;
                if (!r.json.optBoolean("ninguna")) m.proxima = paginaSemana(r.json); return si(r.txt("texto"));
            }
            case "comparar": if (a.has("otra")) { m.esperarDe("creador", "par", "{}"); return si("¿Cuál con cuál? Dime los dos nombres."); } return comparar(m, a);
            case "hora": return hora(m, a);
            case "apagar": { String cual = a.optString("cual"); boolean estaba = p(m).getInt(cual, -1) >= 0; p(m).edit().putInt(cual, -1).remove(cual + "_toca").apply(); programar(m); return si(cual.equals("dia") ? estaba ? "Listo, ya no te digo tu día en Lurveta." : "No te lo estaba diciendo. Así sigo." : estaba ? "Listo, ya no te doy el informe de la semana." : "No te lo estaba dando. Así sigo."); }
            case "alerta": return alerta(m, a);
            case "alertas": { List<Creador.A> l = alertas(m); if (l.size() == 1) m.proxima = paginaAlerta(l.get(0), false); return si(Creador.lista(l)); }
            case "alerta_quitar": return quitar(m, a);
            default: return no("No te entendí. Puedes decir «mi día en Lurveta» o «avísame cuando llegue a cien descargas».");
        }
    }

    private static ManosNexa.Hecho comparar(ManosNexa m, JSONObject a) throws JSONException {
        Red.Respuesta r = Red.pedir(m, "GET", "/nexus/lurveta/comparar?a=" + q(a.optString("a")) + "&b=" + q(a.optString("b")), null, 15000);
        if (r.status == 404 || r.status == 409 || r.status == 400 && "LA_MISMA".equals(r.txt("code"))) {
            // No nombró nada de Lurveta y tampoco es suyo: era una comparación cualquiera, la contesta la charla de siempre
            if (r.status == 404 && a.optString("segura").isEmpty() && !a.has("vuelta")) return charla(m, a.optString("dicho"));
            boolean dos = !a.optString("b").isEmpty() && !parecida(r.txt("error"), a.optString("a"));
            m.esperarDe("creador", dos ? "b" : "a", new JSONObject(a.toString()).put("vuelta", 1).toString()); String e = r.txt("error"); return si(e + (e.contains("¿") ? "" : " ¿Cuál es?"));
        }
        ManosNexa.Hecho f = falla(m, r, "comparar"); if (f != null) return f;
        if (r.json.has("a") && r.json.has("b")) m.proxima = paginaCompara(r.json);
        return si(r.txt("texto"));
    }
    private static ManosNexa.Hecho charla(ManosNexa m, String t) throws JSONException {
        Red.Respuesta r = Red.pedir(m, "POST", "/nexus/chat", new JSONObject().put("mensaje", t).put("contexto", new JSONObject().put("pestana", "app")), 40000); String d = r.txt("texto");
        return r.status == 200 && !d.isEmpty() ? si(d) : no(r.status == 0 ? "Sin conexión con Lurveta." : r.txt("error", "Nexa no pudo responder ahora."));
    }
    private static boolean parecida(String error, String dicho) { return !dicho.isEmpty() && Codigos.llano(error).contains(Codigos.llano(dicho)); }

    private static ManosNexa.Hecho hora(ManosNexa m, JSONObject a) {
        String cual = a.optString("cual"); boolean dia = cual.equals("dia"); int min = a.has("min") ? a.optInt("min") : Math.max(p(m).getInt(cual, -1), -1), d = a.optInt("dia", dia ? 0 : p(m).getInt("semana_dia", 7)); if (min < 0) min = dia ? DIA : SEMANA;
        Red.Respuesta r = Red.pedir(m, "GET", "/nexus/lurveta/" + cual, null, 20000); ManosNexa.Hecho f = falla(m, r, cual.equals("dia") ? "resumen_dia" : "informe"); if (f != null) return f;
        p(m).edit().putInt(cual, min).putInt("semana_dia", dia ? p(m).getInt("semana_dia", 7) : d).remove(cual + "_toca").apply(); programar(m); Registro.i(TAG, "creador: " + cual + " a las " + min / 60 + ":" + min % 60);
        return si(dia ? "Listo, todos los días a " + Creador.horaDicha(min) + " te digo cómo te fue en Lurveta. Si el día estuvo quieto, no te molesto." : "Listo, los " + Creador.DIAS_DICHOS[Math.max(0, d - 1)] + " a " + Creador.horaDicha(min) + " te doy el informe de la semana.");
    }

    private static ManosNexa.Hecho alerta(ManosNexa m, JSONObject a) throws JSONException {
        if (a.has("otra")) { JSONObject g = new JSONObject(a.toString()); g.remove("otra"); m.esperarDe("creador", "cambio", g.toString()); return si("Dime el número nuevo, por ejemplo «mejor 200»."); }
        Creador.A n = new Creador.A(); n.cosa = a.optString("cosa", "descargas"); n.meta = a.optLong("meta");
        Red.Respuesta r = Red.pedir(m, "GET", "/nexus/lurveta/alerta?que=" + q(n.cosa) + "&de=" + q(a.has("pub") ? a.optString("pub") : a.optString("de")), null, 15000);
        if (r.status == 404 || r.status == 409) { m.esperarDe("creador", "de", a.toString()); String e = r.txt("error"); return si(e + (e.contains("¿") ? "" : " ¿Cuál es?")); }
        ManosNexa.Hecho f = falla(m, r, "alertas"); if (f != null) return f; if (r.json.optBoolean("ninguna")) return si(r.txt("texto"));
        JSONObject pub = r.json.optJSONObject("publicacion"); n.pub = pub == null ? "" : pub.optString("id"); n.de = pub == null ? "" : pub.optString("titulo"); n.van = r.json.optLong("van");
        String de = n.cosa.equals("seguidores") ? "Tienes " : "«" + n.de + "» va en ";
        if (n.van >= n.meta) return si("Ya llegó: " + Encargos.minus(r.txt("texto")) + " Si quieres, dime otro número.");
        List<Creador.A> l = alertas(m), q = new ArrayList<>(); boolean cambio = false; for (Creador.A x : l) if (misma(x, n)) cambio = true; else q.add(x);
        if (q.size() >= Creador.MAX) return no("Ya tienes " + Creador.MAX + " alertas. Quita una y te pongo esta.");
        q.add(n); alertas(m, q); Registro.i(TAG, "creador: alerta puesta, van " + q.size());
        m.proxima = paginaAlerta(n, false); m.esperarDe("creador", "cambio", new JSONObject(a.toString()).put("pub", n.pub).put("de", n.de).toString());
        return si((cambio ? "Listo, la cambié. " : "Listo. ") + "Te aviso una sola vez, cuando " + Creador.dicha(n) + ". " + de + Creador.mil(n.van) + ".");
    }
    private static ManosNexa.Hecho quitar(ManosNexa m, JSONObject a) throws JSONException {
        List<Creador.A> l = alertas(m), q = new ArrayList<>(); if (l.isEmpty()) return si("No tienes alertas puestas.");
        String de = Codigos.llano(a.optString("de")); if (a.has("todas") || l.size() == 1 && de.isEmpty()) { alertas(m, q); return si(l.size() == 1 ? "Listo, quité la alerta." : "Listo, quité tus " + l.size() + " alertas."); }
        if (de.isEmpty()) { m.esperarDe("creador", "quitar", a.toString()); return si(Creador.lista(l) + " ¿Cuál quito?"); }
        List<Creador.A> son = Creador.cuales(l, a.optString("de")); if (son.size() > 1) { m.esperarDe("creador", "quitar", a.toString()); return si("Tienes " + son.size() + " así. " + Creador.lista(son) + " ¿Cuál quito?"); }
        q.addAll(l); q.removeAll(son); if (q.size() == l.size()) return no("No tengo una alerta de «" + a.optString("de") + "». " + Creador.lista(l));
        alertas(m, q); return si("Listo, la quité." + (q.isEmpty() ? "" : " Te " + (q.size() == 1 ? "queda una." : "quedan " + q.size() + ".")));
    }

    /** La respuesta a lo que preguntó: el paso que sigue, o null si dijo otra cosa. */
    static String respuesta(JSONObject e, String t, String l) throws JSONException {
        String falta = e.optString("falta"), texto = e.optString("texto"); boolean no = l.matches("(?:no|nada|ninguna?|olvidalo|dejalo asi|dejalo|ya no|cancela|asi esta bien|esta bien|listo|gracias)(?: gracias| nexa)?");
        if (falta.equals("cambio")) {
            JSONObject g = new JSONObject(texto); long n = Creador.cambio(t);
            if (n > 0) return "[" + g.put("meta", n) + "]";
            if (l.matches("(?:si |quiero )?(?:cambia(?:r|le|la)?|cambio)(?: algo| el numero| la alerta)?|cambiar algo")) return "[" + g.put("otra", true) + "]";
            if (l.matches("avisame|si|dale|listo|asi esta bien|esta bien|perfecto|ok(?:ay)?|gracias|bueno|no")) return "[{\"tipo\":\"decir\",\"texto\":\"Listo.\"}]";
            return null;
        }
        if (no) return "[{\"tipo\":\"decir\",\"texto\":\"Listo, lo dejo así.\"}]";
        if (falta.equals("par")) { String p = Creador.entender("compara mis publicaciones " + t.replaceAll("(?i)^compara(?:me)?\\s+", "")); return p == null || Ordenes.entender(t) != null && !Ordenes.entender(t).contains("\"creador\"") ? null : "[" + p + "]"; }
        if (Ordenes.entender(t) != null) return null;
        String n = Creador.nombre(t.replaceAll("(?i)^(?:es |la de |el de |digo |quise decir |a )+", "")); if (n.isEmpty()) n = t.trim();
        return "[" + new JSONObject(texto).put(falta.equals("quitar") ? "de" : falta, n) + "]";
    }

    // ── Las láminas ────────────────────────────────────────────────────────────────
    private static void renglon(PaginaNexa g, float y, String t, String sub, String der) {
        g.R(24, y, 342, 72, 24, CA); float hay = der.isEmpty() ? 298 : 298 - 14 - Math.min(110, der.length() * 13f); g.T(46, y + 32, g.corta(t, true, 19, hay), true, 19, CR, 'l'); g.T(46, y + 55, g.corta(sub, false, 15.5f, hay), false, 15.5f, GR, 'l');
        if (!der.isEmpty()) g.T(344, y + 43, der, true, 19, AM, 'e');
    }
    /** 13-1. */
    private static PanelNexa.Tarjeta paginaDia(final JSONObject d) {
        final long h = n(d, "hoy"), a = n(d, "ayer"), falta = d.optLong("sinResponder"); final JSONObject v = d.optJSONObject("masVisto");
        return PanelNexa.Tarjeta.pagina("tu día en Lurveta", "", c -> {
            PaginaNexa g = new PaginaNexa(c, BG, 0).entera().abajo(660); g.cabCampana("Tu día en Lurveta");
            g.aro(195, 266, 104, 16, 110, 8, CR, AM, 13); g.T(195, 276, Creador.mil(h), true, h > 9999 ? 48 : 70, CR, 'm').T(195, 308, h == 1 ? "descarga hoy" : "descargas hoy", false, 18, GR, 'm');
            float y = 420; renglon(g, y, h == a ? "Igual que ayer" : h > a ? "Más que ayer" : "Menos que ayer", "Ayer " + (a == 1 ? "fue 1" : "fueron " + Creador.mil(a)), h == a ? "" : (h > a ? "+" : "−") + Creador.mil(Math.abs(h - a))); y += 80;
            if (v != null) { renglon(g, y, "Lo más visto", "«" + v.optString("titulo") + "»", Creador.mil(v.optLong("cuantas"))); y += 80; }
            renglon(g, y, falta == 0 ? "Todo respondido" : "Sin responder", falta == 0 ? "No quedan comentarios de hoy" : falta == 1 ? "Un comentario de hoy" : "Comentarios de hoy", falta == 0 ? "" : Creador.mil(falta)); y += 80;
            int min = p(c).getInt("dia", -1);
            g.P(24, 688, min < 0 ? "¿Quieres que te lo diga sola? Di «dime mi día en Lurveta a las 8»." : "Te lo digo a " + Creador.horaDicha(min) + ". Si el día estuvo quieto, no te molesto.", false, 16, GR, 342, 23, 'l');
            if (falta > 0) g.dos(744, "Responder", "Hasta mañana", 68, "léeme los comentarios sin responder", "listo"); else g.dos(744, "Léemelo", "Hasta mañana", 68, "mi día en Lurveta", "listo"); return g;
        }).enApp();
    }
    private static long n(JSONObject d, String k) { JSONObject x = d.optJSONObject(k); return x == null ? 0 : x.optLong("descargas"); }
    /** 13-2. */
    private static PanelNexa.Tarjeta paginaCompara(final JSONObject d) throws JSONException {
        final JSONObject a = d.getJSONObject("a"), b = d.getJSONObject("b"); final int dias = d.optInt("dias");
        return PanelNexa.Tarjeta.pagina("una frente a otra", "", c -> {
            PaginaNexa g = new PaginaNexa(c, BG, 0).entera().abajo(700); g.cabCampana("Una frente a otra"); g.P(24, 146, g.renglones(d.optString("titulo"), 24, 342, 2), true, 26, CR, 342, 34, 'l');
            float y = 226; for (String k : new String[] { "descargas", "vistas", "comentarios" }) {
                g.T(24, y + 18, Encargos.mayus(k), false, 17, GR, 'l'); long va = a.optLong(k), vb = b.optLong(k), m = Math.max(1, Math.max(va, vb));
                for (int i = 0; i < 2; i++) { long v = i == 0 ? va : vb; float w = Math.max(22, 250f * v / m), yy = y + 34 + i * 32; g.R(24, yy, w, 22, 11, i == 0 ? CR : OS); g.T(24 + w + 12, yy + 17, Creador.mil(v), true, 18, i == 0 ? CR : GR, 'l'); }
                y += 128;
            }
            g.C(32, y + 16, 7, CR); g.T(48, y + 22, g.corta(a.optString("titulo"), true, 16, 126), true, 16, CR, 'l'); g.C(188, y + 16, 7, OS); g.T(204, y + 22, g.corta(b.optString("titulo"), true, 16, 160), true, 16, GR, 'l');
            g.P(24, y + 60, dias == 7 ? "Las dos en sus primeros siete días." : dias == 1 ? "Las dos en su primer día." : "Las dos en sus primeros " + dias + " días.", false, 16, GR, 342, 23, 'l');
            g.dos(744, "Léemelo", "Otra", 68, "compara mis publicaciones " + a.optString("titulo") + " con " + b.optString("titulo"), "comparar otra"); return g;
        }).enApp();
    }
    /** 13-3. */
    private static PanelNexa.Tarjeta paginaAlerta(final Creador.A a, final boolean llego) {
        return PanelNexa.Tarjeta.pagina("avísame cuando", "", c -> {
            PaginaNexa g = new PaginaNexa(c, BG, 0).entera().abajo(700); g.cabCampana("Avísame cuando"); float va = Math.max(.02f, Math.min(1, a.meta < 1 ? 1 : (float) a.van / a.meta));
            g.parte(195, 250, 104, 16, va, CA2, CR, AM); String n = Creador.mil(a.van); g.T(195, 262, n, true, n.length() > 5 ? 42 : 62, CR, 'm').T(195, 292, "de " + Creador.mil(a.meta), false, 18, GR, 'm');
            boolean s = a.cosa.equals("seguidores"); g.T(24, 430, "Cuando", true, 22, GR, 'l'); g.pieza(24, 470, s ? "Tu cuenta" : g.corta(a.de, true, 25, 290), 25, 52, null); g.T(24, 538, llego ? "Llegó a" : "Llegue a", true, 22, GR, 'l'); g.pieza(24, 578, Creador.mil(a.meta) + " " + Creador.cosas(a.cosa, a.meta), 25, 52, llego ? null : "cambiar algo");
            g.P(24, 650, llego ? "Te avisé una sola vez. Si quieres otra, dime el número." : "Te aviso una sola vez, con el celular prendido o al desbloquearlo. Di «mejor " + Creador.mil(a.meta * 2) + "» para cambiarlo.", false, 16, GR, 342, 23, 'l');
            if (llego) g.boton(24, 744, 342, 68, "Listo", CR, BG, "listo"); else g.dos(744, "Avísame", "Cambiar algo", 68, "listo", "cambiar algo"); return g;
        }).enApp();
    }
    /** 15-3. */
    private static PanelNexa.Tarjeta paginaSemana(final JSONObject d) {
        final JSONArray ds = d.optJSONArray("dias"); final JSONObject mejor = d.optJSONObject("mejor"), gusto = d.optJSONObject("gusto"); final long total = d.optLong("total"), falta = d.optLong("sinResponder");
        return PanelNexa.Tarjeta.pagina("tu semana en Lurveta", "", c -> {
            PaginaNexa g = new PaginaNexa(c, BG, 0).entera().abajo(700); g.cabCampana("Tu semana en Lurveta");
            g.T(24, 140, mejor != null ? "Tu mejor día fue el " + mejor.optString("nombre") : total == 0 ? "Una semana quieta" : "Una semana pareja", true, 26, CR, 'l').T(24, 168, rango(d.optString("desde"), d.optString("hasta")), false, 16, GR, 'l');
            long max = 1; for (int i = 0; ds != null && i < ds.length(); i++) max = Math.max(max, ds.optJSONObject(i).optLong("descargas"));
            for (int i = 0; ds != null && i < ds.length(); i++) {
                long v = ds.optJSONObject(i).optLong("descargas"); boolean es = mejor != null && ds.optJSONObject(i).optString("dia").equals(mejor.optString("dia")); float x = 30 + i * 48.5f, h = Math.max(6, 130f * v / max);
                g.R(x, 344 - h, 38, h, Math.min(12, h / 2), es ? CR : OS); g.T(x + 19, 368, "LMMJVSD".substring(i, i + 1), true, 16, es ? CR : GR, 'm'); if (es) g.T(x + 19, 344 - h - 9, Creador.mil(v), true, 18, AM, 'm');
            }
            float y = 396; renglon(g, y, "Descargas", "La semana anterior fueron " + Creador.mil(d.optLong("antes")), Creador.mil(total)); y += 80;
            if (gusto != null) { renglon(g, y, "Lo que más gustó", "«" + gusto.optString("titulo") + "»", Creador.mil(gusto.optLong("cuantas"))); y += 80; }
            renglon(g, y, falta == 0 ? "Todo respondido" : "Sin responder", falta == 0 ? "No quedan comentarios" : "Comentarios de esa semana", falta == 0 ? "" : Creador.mil(falta)); y += 80;
            int min = p(c).getInt("semana", -1); g.P(24, y + 30, (min < 0 ? "Di «los domingos a las 6 dame el informe» y te lo digo sola. " : "Los " + Creador.DIAS_DICHOS[Math.max(0, p(c).getInt("semana_dia", 7) - 1)] + " a " + Creador.horaDicha(min) + ". ") + (min < 0 ? "" : "Son tus números, sin adivinar el porqué."), false, 16, GR, 342, 23, 'l');
            g.dos(744, "Léemelo", falta > 0 ? "Responder" : "Listo", 68, "dame el informe semanal", falta > 0 ? "léeme los comentarios sin responder" : "listo"); return g;
        }).enApp();
    }
    private static final String[] MESES = { "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre" };
    private static String rango(String a, String b) { try { int d1 = Integer.parseInt(a.substring(8)), d2 = Integer.parseInt(b.substring(8)), m1 = Integer.parseInt(a.substring(5, 7)), m2 = Integer.parseInt(b.substring(5, 7)); return "Del " + d1 + (m1 == m2 ? "" : " de " + MESES[m1 - 1]) + " al " + d2 + " de " + MESES[m2 - 1]; } catch (Exception e) { return ""; } }
}
