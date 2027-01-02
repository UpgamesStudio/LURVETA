package com.lurveta.nexa;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.CalendarContract;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;

/**
 * Los recordatorios y las citas, guardados en el teléfono: no pasan por el servidor. Aquí se guardan, se programa la
 * alarma del próximo (exacta, suena con la app cerrada y en reposo), se vuelve a programar al reiniciar y se hace sonar:
 * una notificación siempre y, si las manos de Nexa están encendidas, la voz, que además escucha «listo» o «en 10 minutos».
 * Sin respuesta repite a los 5 minutos, hasta 3 veces. Las citas avisan además una hora antes y, con permiso, quedan en
 * el calendario del teléfono. Qué decir y cómo entender las frases es de Recordatorios (Java puro).
 */
final class RecordatoriosNexa {
    private RecordatoriosNexa() {}

    private static final String TAG = "ManosNexa";
    static final String SUENA = "com.lurveta.nexa.RECORDATORIO_SUENA", LISTO = "com.lurveta.nexa.RECORDATORIO_LISTO", LUEGO = "com.lurveta.nexa.RECORDATORIO_LUEGO";
    private static final String CANAL = "recordatorios", CANAL_CON_VOZ = "recordatorios_voz";
    private static final int AVISO = 7300;
    private static final Object candado = new Object();

    /** Para «deshacer»: lo último que se borró, o el id de lo último que se guardó (vale unos minutos). */
    static volatile Recordatorios.R ultimoBorrado;
    static volatile String ultimoGuardado = "";
    static volatile long ultimoCambio;

    // ── Guardar ─────────────────────────────────────────────────────────────────
    static List<Recordatorios.R> leer(Context c) {
        List<Recordatorios.R> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(Ajustes.recordatorios(c));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Recordatorios.R r = new Recordatorios.R();
                r.id = o.optString("id"); r.texto = o.optString("texto"); r.cuando = o.optLong("cuando"); r.cita = o.optBoolean("cita"); r.antes = o.optInt("antes");
                r.previoDado = o.optBoolean("previo"); r.veces = o.optInt("veces"); r.sigue = o.optLong("sigue"); r.evento = o.optLong("evento"); r.pasos = o.optString("pasos");
                r.repite = o.optString("repite"); r.pendiente = o.optLong("pendiente"); r.hecho = o.optLong("hecho"); r.pago = o.optBoolean("pago");
                if (!r.id.isEmpty() && r.cuando > 0) l.add(r);
            }
        } catch (Exception e) { Registro.w(TAG, "recordatorios: la lista guardada no se pudo leer"); }
        return l;
    }

    private static void escribir(Context c, List<Recordatorios.R> l) {
        JSONArray a = new JSONArray();
        try {
            for (Recordatorios.R r : l) a.put(new JSONObject().put("id", r.id).put("texto", r.texto).put("cuando", r.cuando).put("cita", r.cita).put("antes", r.antes)
                .put("previo", r.previoDado).put("veces", r.veces).put("sigue", r.sigue).put("evento", r.evento).put("pasos", r.pasos == null ? "" : r.pasos)
                .put("repite", r.repite).put("pendiente", r.pendiente).put("hecho", r.hecho).put("pago", r.pago));
        } catch (Exception ignorada) { /* claves fijas */ }
        Ajustes.recordatorios(c, a.toString());
        InicioNexa.cambio();
    }

    static Recordatorios.R agregar(Context c, String texto, long cuando, boolean cita, int antes) { return agregar(c, texto, cuando, cita, antes, "", false); }

    /** `repite`: cada cuánto (Repite), o "" si es una sola vez. Lo que se repite no va al calendario: ahí quedaría una sola vez. */
    static Recordatorios.R agregar(Context c, String texto, long cuando, boolean cita, int antes, String repite, boolean pago) {
        Recordatorios.R r = new Recordatorios.R();
        r.id = Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1296), 36);
        r.texto = texto; r.cuando = cuando; r.cita = cita; r.antes = cita ? antes : 0; r.repite = repite; r.pago = pago;
        if (cita && repite.isEmpty()) r.evento = alCalendario(c, r);
        synchronized (candado) { List<Recordatorios.R> l = leer(c); l.add(r); escribir(c, l); }
        ultimoGuardado = r.id; ultimoBorrado = null; ultimoCambio = System.currentTimeMillis();
        Registro.i(TAG, "recordatorios: guardado uno" + (repite.isEmpty() ? "" : " que se repite") + (cita ? " (cita" + (r.evento > 0 ? ", también en el calendario)" : ")") : "") + ", suena en " + Math.max(0, (r.proximo() - System.currentTimeMillis()) / 1000) + " s");
        programar(c);
        return r;
    }

    /** 0.6.7: una acción programada. Suena con la misma alarma exacta que los recordatorios, y sigue tras reiniciar. */
    static Recordatorios.R programar(Context c, String texto, long cuando, String pasos) {
        Recordatorios.R r = new Recordatorios.R();
        r.id = Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1296), 36);
        r.texto = texto; r.cuando = cuando; r.pasos = pasos == null ? "" : pasos;
        synchronized (candado) { List<Recordatorios.R> l = leer(c); l.add(r); escribir(c, l); }
        ultimoGuardado = r.id; ultimoBorrado = null; ultimoCambio = System.currentTimeMillis();
        Registro.i(TAG, "programada: guardada una, suena en " + Math.max(0, (cuando - System.currentTimeMillis()) / 1000) + " s");
        programar(c);
        return r;
    }

    /** Las acciones programadas que quedan, de la más próxima a la más lejana. */
    static List<Recordatorios.R> programadas(Context c) {
        List<Recordatorios.R> l = new ArrayList<>();
        for (Recordatorios.R r : leer(c)) if (r.pasos != null && !r.pasos.isEmpty()) l.add(r);
        l.sort((a, b) -> Long.compare(a.cuando, b.cuando));
        return l;
    }

    static Recordatorios.R quitar(Context c, String id) {
        Recordatorios.R fuera = null;
        synchronized (candado) {
            List<Recordatorios.R> l = leer(c);
            for (Recordatorios.R r : l) if (r.id.equals(id)) { fuera = r; break; }
            if (fuera != null) { l.remove(fuera); escribir(c, l); }
        }
        if (fuera == null) return null;
        if (fuera.evento > 0) delCalendario(c, fuera.evento);
        programar(c);
        return fuera;
    }

    static void restaurar(Context c, Recordatorios.R r) {
        if (r.cita && r.evento > 0) r.evento = alCalendario(c, r);
        synchronized (candado) { List<Recordatorios.R> l = leer(c); l.add(r); escribir(c, l); }
        programar(c);
    }

    // ── La alarma del próximo ───────────────────────────────────────────────────
    private static PendingIntent pendiente(Context c, String accion, String ids, int codigo) {
        Intent i = new Intent(c, RecordatorioAviso.class).setAction(accion);
        if (ids != null) i.putExtra("ids", ids);
        return PendingIntent.getBroadcast(c, codigo, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void programar(Context c) { programar(c, 0); }

    /** Programa la alarma del recordatorio que sigue. `noAntesDe`: al encender el teléfono se le da un momento a Nexa para arrancar. */
    static void programar(Context c, long noAntesDe) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            PendingIntent pi = pendiente(c, SUENA, null, 0);
            long prox = Long.MAX_VALUE;
            for (Recordatorios.R r : leer(c)) prox = Math.min(prox, r.proximo());
            if (prox == Long.MAX_VALUE) { am.cancel(pi); return; }
            prox = Math.max(prox, Math.max(noAntesDe, System.currentTimeMillis() + 500));
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                Registro.i(TAG, "recordatorios: sin permiso de alarmas exactas, puede sonar con unos minutos de retraso");
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, prox, pi);
            } else {
                Intent abrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
                PendingIntent ver = PendingIntent.getActivity(c, 1, abrir == null ? new Intent() : abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(prox, ver), pi);
            }
        } catch (Exception e) {
            Registro.w(TAG, "recordatorios: no se pudo programar la alarma (" + e.getClass().getSimpleName() + ")");
        }
    }

    // ── Sonar ───────────────────────────────────────────────────────────────────
    /** Llegó la hora de alguno (o el teléfono acaba de encender): dice los que tocan y programa el siguiente. */
    static void alSonar(Context c) {
        long ahora = System.currentTimeMillis();
        TimeZone tz = TimeZone.getDefault();
        StringBuilder dicho = new StringBuilder(), ids = new StringBuilder(), corto = new StringBuilder();
        boolean pregunta = false;
        List<Recordatorios.R> hacer = new ArrayList<>(), suenan = new ArrayList<>(), enPunto = new ArrayList<>(); String uno = ""; int previos = 0;
        synchronized (candado) {
            List<Recordatorios.R> l = leer(c);
            boolean cambio = false;
            for (Recordatorios.R r : new ArrayList<>(l)) {
                if (r.proximo() > ahora + Repite.JUNTO) continue;
                cambio = true;
                if (!r.repite.isEmpty()) {
                    // 0.7: con el teléfono apagado varias vueltas solo se dice la última; «cada 8 horas» ya pasadas no se dicen
                    if (r.cuando <= ahora) Repite.alDia(r, ahora + Repite.JUNTO, tz);
                    if (r.repite.startsWith("min:") && r.sigue == 0 && ahora - r.cuando > 10 * 60000L) { Repite.vencer(r, ahora, tz); r.pendiente = 0; continue; }
                }
                // 0.6.7: una acción programada no se repite ni se pospone: se hace una vez (o se pregunta si se pasó la hora)
                if (r.pasos != null && !r.pasos.isEmpty()) { l.remove(r); hacer.add(r); continue; }
                boolean previo = r.cita && r.antes > 0 && !r.previoDado && r.sigue == 0 && ahora < r.cuando - 60000;
                if (dicho.length() > 0 && dicho.charAt(dicho.length() - 1) != ' ') dicho.append(' ');
                if (corto.length() > 0) corto.append(" · ");
                corto.append(r.texto);
                if (previo) {
                    r.previoDado = true; previos++;
                    dicho.append(Recordatorios.suena(r, ahora, tz, true));
                    continue;
                }
                boolean sePaso = r.veces == 0 && r.sigue == 0 && ahora - r.cuando > 10 * 60000L;
                suenan.add(r); uno = sePaso ? Recordatorios.paso(r, ahora, tz) + Recordatorios.contestar(suenan) : Recordatorios.suena(r, ahora, tz, false);
                if (sePaso) dicho.append(Recordatorios.paso(r, ahora, tz)); else if (r.cita) dicho.append("Es la hora: ").append(r.texto).append('.'); else enPunto.add(r);
                if (ids.length() > 0) ids.append(',');
                ids.append(r.id);
                pregunta = true;
                Recordatorios.sono(r, ahora, tz);
            }
            // Uno solo se dice como siempre. Varios a la vez: el nombre de todos y, una sola vez al final, qué contestar
            if (suenan.size() == 1 && previos == 0) { dicho.setLength(0); dicho.append(uno); }
            else if (!suenan.isEmpty()) { if (!enPunto.isEmpty()) dicho.append(dicho.length() > 0 && dicho.charAt(dicho.length() - 1) != ' ' ? " " : "").append(Recordatorios.suenan(enPunto)); dicho.append(Recordatorios.contestar(suenan)); }
            // Los que nadie atendió se sueltan al día siguiente
            for (Recordatorios.R r : new ArrayList<>(l)) if (r.sigue == Recordatorios.NUNCA && ahora - r.cuando > 86400000L) { l.remove(r); cambio = true; }
            if (cambio) escribir(c, l);
        }
        programar(c);
        for (Recordatorios.R r : hacer) {
            boolean tarde = ahora - r.cuando > 10 * 60000L;
            ManosNexa m0 = ManosNexa.viva;
            Registro.i(TAG, "programada: llegó la hora" + (tarde ? " (se pasó: el teléfono estaba apagado o Nexa no corría)" : "") + (m0 == null ? ", sin las manos de Nexa" : ""));
            if (m0 != null) m0.programadaSuena(r.texto, r.pasos, r.cuando, tarde);
            else notificar(c, "No pude: " + r.texto, "Era la hora de " + r.texto + ", pero Nexa no estaba encendida. No lo hice.", "", false);
        }
        if (dicho.length() == 0) return;
        ManosNexa m = ManosNexa.viva;
        Registro.i(TAG, "recordatorios: suena" + (pregunta ? "" : " (aviso previo)") + (m == null ? ", sin la voz (las manos están apagadas)" : ""));
        notificar(c, corto.toString(), dicho.toString(), ids.toString(), m != null);
        if (m != null) m.recordatorioSuena(dicho.toString(), ids.toString(), pregunta);
    }

    /** «Listo» a secas. Con varios y pagos de por medio no cierra ninguno: devuelve la pregunta de cuál. */
    static String listo(Context c, String ids) {
        List<Recordatorios.R> l = cuales(c, ids); return l.size() > 1 && "cual".equals(Recordatorios.contesta(l, "listo").que) ? Recordatorios.cual(l) : cierra(c, ids);
    }
    /** Se quitan y se cierra el aviso. */
    private static String cierra(Context c, String ids) {
        String vuelve = "";
        synchronized (candado) {
            List<Recordatorios.R> l = leer(c);
            List<String> cuales = java.util.Arrays.asList(ids.split(","));
            List<Recordatorios.R> queda = new ArrayList<>();
            for (Recordatorios.R r : l) { if (cuales.contains(r.id) && !r.repite.isEmpty()) { Repite.cerrar(r, System.currentTimeMillis(), TimeZone.getDefault()); queda.add(r); if (vuelve.isEmpty() && !r.repite.matches("dia|min:.*")) vuelve = " Te lo vuelvo a recordar " + Recordatorios.diaDicho(r.cuando, System.currentTimeMillis(), TimeZone.getDefault()) + "."; } else if (cuales.contains(r.id)) { if (r.evento > 0 && !r.cita) delCalendario(c, r.evento); } else queda.add(r); }
            escribir(c, queda);
        }
        cerrarAviso(c);
        programar(c);
        Registro.i(TAG, "recordatorios: listo" + (vuelve.isEmpty() ? "" : ", y queda para la próxima"));
        return cuantos(ids) > 1 ? "Listo." : "Listo." + vuelve;
    }

    /** Los que sonaron juntos y siguen esperando respuesta. */
    static List<Recordatorios.R> cuales(Context c, String ids) {
        List<String> q = java.util.Arrays.asList(ids.split(",")); List<Recordatorios.R> l = new ArrayList<>(); for (Recordatorios.R r : leer(c)) if (q.contains(r.id)) l.add(r); return l;
    }
    static String ids(List<Recordatorios.R> l) { StringBuilder b = new StringBuilder(); for (Recordatorios.R r : l) b.append(b.length() > 0 ? "," : "").append(r.id); return b.toString(); }
    /**
     * Lo que la persona contestó a los que suenan: se hace, y vuelve lo que hay que decir. Con varios, nunca se cierra uno que no nombró.
     * [frase, "cual"]: hay que preguntarle cuál · [frase, "otro"]: hablaba de algo que no es de estos · null: no era una respuesta.
     */
    static String[] contesta(Context c, String ids, String dicho) {
        List<Recordatorios.R> l = cuales(c, ids), siguen = new ArrayList<>(l); Recordatorios.Contesta q = Recordatorios.contesta(l, dicho); siguen.removeAll(q.cuales);
        long ahora = System.currentTimeMillis(); boolean insiste = !siguen.isEmpty(); for (Recordatorios.R r : siguen) insiste &= r.sigue > ahora && r.sigue <= ahora + Recordatorios.REPITE_MIN * 60000L;
        String quedan = siguen.isEmpty() ? "" : (siguen.size() == 1 ? "Sigue pendiente " : "Siguen pendientes ") + Recordatorios.nombres(siguen) + (insiste ? ". Te lo repito en " + Recordatorios.REPITE_MIN + " minutos." : ".");
        if (!q.que.isEmpty() && l.size() > 1) Registro.i(TAG, "recordatorios: de " + l.size() + " que suenan, " + q.que + " " + q.cuales.size());
        switch (q.que) {
            case "listo": { String t = cierra(c, ids(q.cuales)); return new String[] { l.size() == 1 ? t : "Listo: " + Recordatorios.nombres(q.cuales) + "." + (quedan.isEmpty() ? "" : " " + quedan), "" }; }
            case "luego": posponer(c, ids(q.cuales), q.min); return new String[] { (q.cuales.size() == 1 ? "Te lo recuerdo en " : "Te los recuerdo en ") + Ordenes.duracionDicha(q.min * 60) + "." + (quedan.isEmpty() ? "" : " " + quedan), "" };
            case "cual": return new String[] { Recordatorios.cual(l), "cual" };
            case "ninguno": return new String[] { quedan, "" };
            case "otro": return new String[] { quedan, "otro" };
            default: return null;
        }
    }

    private static int cuantos(String ids) { return ids.split(",").length; }

    /** 0.7: «ya pagué lo de Railway», sin que esté sonando. Devuelve cómo quedó («hecho», «ya») y deja en `r` el recordatorio al día. */
    static String cerrar(Context c, Recordatorios.R r) {
        String como = "hecho";
        synchronized (candado) {
            List<Recordatorios.R> l = leer(c);
            for (Recordatorios.R x : new ArrayList<>(l)) if (x.id.equals(r.id)) {
                if (x.repite.isEmpty()) { if (x.evento > 0 && !x.cita) delCalendario(c, x.evento); l.remove(x); }
                else { como = Repite.cerrar(x, System.currentTimeMillis(), TimeZone.getDefault()); r.cuando = x.cuando; r.hecho = x.hecho; r.pendiente = x.pendiente; }
            }
            escribir(c, l);
        }
        cerrarAviso(c);
        programar(c);
        Registro.i(TAG, "recordatorios: cerrado con «ya lo pagué» (" + como + ")");
        return como;
    }

    /** «En 10 minutos»: vuelven a sonar entonces, y la cuenta de repeticiones empieza de nuevo. */
    static void posponer(Context c, String ids, int minutos) {
        synchronized (candado) {
            List<Recordatorios.R> l = leer(c);
            for (Recordatorios.R r : l) for (String id : ids.split(",")) if (r.id.equals(id)) Repite.posponer(r, minutos, System.currentTimeMillis());
            escribir(c, l);
        }
        cerrarAviso(c);
        programar(c);
        Registro.i(TAG, "recordatorios: pospuesto " + minutos + " min");
    }

    /**
     * Cambia la hora de un recordatorio sin tocar su día (la pantalla «cambiar la hora»), y en una cita cuánto antes avisa.
     * Si esa hora de ese día ya pasó, no cambia nada y devuelve false.
     */
    static boolean cambiar(Context c, String id, int hora, int minuto, int antes) {
        boolean bien = false;
        synchronized (candado) {
            List<Recordatorios.R> l = leer(c);
            for (Recordatorios.R r : l) {
                if (!r.id.equals(id)) continue;
                java.util.Calendar k = java.util.Calendar.getInstance();
                k.setTimeInMillis(r.cuando);
                if (hora >= 0 && hora <= 23 && minuto >= 0 && minuto <= 59) { k.set(java.util.Calendar.HOUR_OF_DAY, hora); k.set(java.util.Calendar.MINUTE, minuto); k.set(java.util.Calendar.SECOND, 0); k.set(java.util.Calendar.MILLISECOND, 0); }
                long nueva = k.getTimeInMillis();
                if (!r.repite.isEmpty() && nueva <= System.currentTimeMillis()) nueva = Repite.proxima(r.repite, nueva, System.currentTimeMillis(), TimeZone.getDefault());
                if (nueva <= System.currentTimeMillis()) break;
                r.cuando = nueva; r.sigue = 0; r.veces = 0; r.previoDado = false;
                if (r.cita && antes >= 0 && antes <= 1440) r.antes = antes;
                bien = true;
            }
            if (bien) escribir(c, l);
        }
        if (bien) { programar(c); Registro.i(TAG, "recordatorios: uno cambiado de hora"); }
        return bien;
    }

    private static void cerrarAviso(Context c) {
        try { NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); if (nm != null) nm.cancel(AVISO); } catch (Exception ignorada) { /* sin avisos */ }
    }

    // Con la voz de Nexa el aviso va callado (habla ella); sin ella, suena como una alarma
    static void notificar(Context c, String titulo, String texto, String ids, boolean conVoz) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (nm.getNotificationChannel(CANAL) == null) {
                NotificationChannel ch = new NotificationChannel(CANAL, "Recordatorios", NotificationManager.IMPORTANCE_HIGH);
                ch.setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM),
                    new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ALARM).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
                NotificationChannel voz = new NotificationChannel(CANAL_CON_VOZ, "Recordatorios (cuando Nexa los dice en voz alta)", NotificationManager.IMPORTANCE_HIGH);
                voz.setSound(null, null);
                voz.enableVibration(true);
                nm.createNotificationChannel(voz);
            }
            Intent abrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            Notification.Builder b = new Notification.Builder(c, conVoz ? CANAL_CON_VOZ : CANAL)
                .setSmallIcon(R.drawable.ic_aviso)
                .setContentTitle(titulo.length() > 80 ? titulo.substring(0, 80) : titulo)
                .setContentText(texto)
                .setStyle(new Notification.BigTextStyle().bigText(texto))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 2, abrir == null ? new Intent() : abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            if (!ids.isEmpty()) {
                List<Recordatorios.R> l = cuales(c, ids); boolean pago = false; for (Recordatorios.R r : l) pago |= Pagos.es(r);
                if (l.size() < 2 || !pago) b.addAction(new Notification.Action.Builder(null, "Listo", pendiente(c, LISTO, ids, 3)).build());
                // Con pagos de por medio, «Listo» no dice cuál: un botón por cada uno (caben dos y «En 10 min»); con más, se contesta a la voz o en la app
                else if (l.size() == 2) for (int k = 0; k < 2; k++) b.addAction(new Notification.Action.Builder(null, Recordatorios.boton(l.get(k)), pendiente(c, LISTO, l.get(k).id, 5 + k)).build());
                b.addAction(new Notification.Action.Builder(null, "En " + Recordatorios.LUEGO_MIN + " min", pendiente(c, LUEGO, ids, 4)).build());
            }
            nm.notify(AVISO, b.build());
        } catch (Exception e) {
            Registro.w(TAG, "recordatorios: sin notificación (" + e.getClass().getSimpleName() + ")");
        }
    }

    // ── El calendario del teléfono (solo citas, y solo si la persona dio el permiso) ─
    static boolean conCalendario(Context c) {
        return c.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED && c.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED;
    }

    private static long alCalendario(Context c, Recordatorios.R r) {
        if (!conCalendario(c)) return 0;
        try {
            long cal = -1;
            try (Cursor k = c.getContentResolver().query(CalendarContract.Calendars.CONTENT_URI, new String[] { CalendarContract.Calendars._ID, CalendarContract.Calendars.IS_PRIMARY },
                    CalendarContract.Calendars.VISIBLE + "=1 AND " + CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + ">=" + CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR, null, null)) {
                while (k != null && k.moveToNext()) { if (cal < 0 || k.getInt(1) == 1) cal = k.getLong(0); if (k.getInt(1) == 1) break; }
            }
            if (cal < 0) return 0;
            ContentValues v = new ContentValues();
            v.put(CalendarContract.Events.CALENDAR_ID, cal);
            v.put(CalendarContract.Events.TITLE, r.texto.substring(0, 1).toUpperCase() + r.texto.substring(1));
            v.put(CalendarContract.Events.DESCRIPTION, "Guardado por Nexa");
            v.put(CalendarContract.Events.DTSTART, r.cuando);
            v.put(CalendarContract.Events.DTEND, r.cuando + 3600000L);
            v.put(CalendarContract.Events.EVENT_TIMEZONE, TimeZone.getDefault().getID());
            Uri u = c.getContentResolver().insert(CalendarContract.Events.CONTENT_URI, v);
            return u == null ? 0 : ContentUris.parseId(u);
        } catch (Exception e) {
            Registro.w(TAG, "recordatorios: la cita no se pudo poner en el calendario (" + e.getClass().getSimpleName() + ")");
            return 0;
        }
    }

    private static void delCalendario(Context c, long evento) {
        if (!conCalendario(c)) return;
        try { c.getContentResolver().delete(ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, evento), null, null); } catch (Exception ignorada) { /* ya no estaba */ }
    }
}
