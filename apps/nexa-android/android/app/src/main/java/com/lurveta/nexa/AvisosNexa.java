package com.lurveta.nexa;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.text.Html;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URLEncoder;

// Avisos de Lurveta en el teléfono, sin Firebase: cada ~15 minutos (lo mínimo que Android deja programar)
// la app mira GET /notificaciones/:usuario con la sesión guardada y muestra como notificación lo nuevo sin leer.
// No llegan al instante ni con el teléfono en ahorro de batería estricto; para eso hace falta push de verdad.
final class AvisosNexa {
    static final String CANAL = "avisos";
    static final int TRABAJO = 7301;
    static final int PERMISO = 4712;
    private static final long CADA_MS = 15 * 60 * 1000L;

    private AvisosNexa() {}

    static boolean permiso(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return nm != null && nm.areNotificationsEnabled();
    }

    static void encender(Context c) {
        // Solo se avisa de lo que llegue a partir de ahora
        if (!Ajustes.avisos(c)) Ajustes.ultimoAviso(c, System.currentTimeMillis() / 1000);
        Ajustes.avisos(c, true);
        canal(c);
        programar(c);
    }

    static void apagar(Context c) {
        Ajustes.avisos(c, false);
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(TRABAJO);
    }

    static void programar(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        JobInfo.Builder b = new JobInfo.Builder(TRABAJO, new ComponentName(c, AvisosJob.class))
            .setPeriodic(CADA_MS)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true);          // sigue después de reiniciar el teléfono
        // Si Android rechaza la programación, la app sigue: los avisos se ven igual en la campana
        try { js.schedule(b.build()); } catch (Exception e) { android.util.Log.w("AvisosNexa", "no se pudo programar la revisión", e); }
    }

    private static void canal(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CANAL) != null) return;
        NotificationChannel ch = new NotificationChannel(CANAL, "Avisos de Lurveta", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Lo que pasa con tu cuenta de Lurveta: descargas, comentarios, seguidores y anuncios.");
        nm.createNotificationChannel(ch);
    }

    /** Una pasada: pide los avisos y muestra los nuevos. Devuelve false si conviene reintentar pronto (sin red). */
    static boolean revisar(Context c) {
        String usuario = Ajustes.usuario(c);
        if (!Ajustes.avisos(c) || usuario.isEmpty() || Ajustes.token(c).isEmpty()) return true;
        Red.Respuesta r;
        try {
            r = Red.pedir(c, "GET", "/notificaciones/" + URLEncoder.encode(usuario, "UTF-8"), null, 20000);
        } catch (Exception e) { return true; }
        if (r.status == 0 || r.status >= 500) return false;
        if (r.status == 401) return true;         // sesión vencida: la app lo dirá al abrirla
        JSONArray lista = r.json.optJSONArray("notificaciones");
        if (lista == null || !permiso(c)) return true;
        long desde = Ajustes.ultimoAviso(c), masNuevo = desde;
        JSONArray nuevas = new JSONArray();
        for (int i = 0; i < lista.length(); i++) {
            JSONObject n = lista.optJSONObject(i);
            if (n == null || n.optBoolean("leida")) continue;
            long s = segundo(n.optString("_id"));
            if (s <= desde) continue;
            if (s > masNuevo) masNuevo = s;
            nuevas.put(n);
        }
        if (nuevas.length() == 0) return true;
        canal(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return true;
        if (nuevas.length() > 3) {
            nm.notify(1, armar(c, "Lurveta", "Tienes " + nuevas.length() + " avisos nuevos.", ""));
        } else {
            for (int i = 0; i < nuevas.length(); i++) {
                JSONObject n = nuevas.optJSONObject(i);
                String[] t = texto(n);
                nm.notify(n.optString("_id").hashCode(), armar(c, t[0], t[1], t[2]));
            }
        }
        Ajustes.ultimoAviso(c, masNuevo);
        return true;
    }

    // Los _id de Mongo empiezan por el segundo en que se crearon
    private static long segundo(String id) {
        try { return id.length() >= 8 ? Long.parseLong(id.substring(0, 8), 16) : 0; } catch (Exception e) { return 0; }
    }

    private static String plano(String s) {
        if (s == null || s.isEmpty()) return "";
        String t = Html.fromHtml(s.replaceAll("<[^>]*>", "")).toString().trim();
        return t.length() > 180 ? t.substring(0, 180) + "…" : t;
    }

    /** Mismas frases que la campana de la web: { título, texto, detalle }. */
    static String[] texto(JSONObject n) {
        String emisor = n.optString("emisor"), t = plano(n.optString("itemTitle")), msg = plano(n.optString("mensaje"));
        String e = "NEXUS".equals(emisor) ? "Nexa" : (!emisor.isEmpty() && !"UpGames".equals(emisor) && !"Lurveta".equals(emisor) ? "@" + emisor : "Lurveta");
        switch (n.optString("tipo")) {
            case "nueva_publicacion": return new String[] { e, "Publicó algo nuevo", t };
            case "nueva_entrada": return new String[] { e, "Publicó en su blog", t };
            case "actualizacion": return new String[] { e, "Actualizó una publicación que guardaste", t };
            case "favorito": return new String[] { e, "Guardó tu publicación", t };
            case "republicacion": return new String[] { e, "Republicó tu publicación", msg.isEmpty() ? t : msg };
            case "comentario": return new String[] { e, "Comentó tu publicación", msg.isEmpty() ? t : msg };
            case "seguidor": return new String[] { e, "Empezó a seguirte", "" };
            case "logro": return new String[] { "Lurveta", msg.isEmpty() ? "Nuevo logro desbloqueado" : msg, t };
            case "descarga": return new String[] { e, "Descargó tu contenido", t };
            default: return new String[] { e, msg.isEmpty() ? (t.isEmpty() ? "Tienes un aviso nuevo" : t) : msg, "" };
        }
    }

    private static Notification armar(Context c, String titulo, String texto, String detalle) {
        Intent abrir = new Intent(c, MainActivity.class).putExtra("abrir", "avisos").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c);
        String cuerpo = detalle == null || detalle.isEmpty() ? texto : texto + " · " + detalle;
        b.setSmallIcon(R.drawable.ic_aviso)
            .setColor(0xFFF2A65A)
            .setContentTitle(titulo)
            .setContentText(cuerpo)
            .setStyle(new Notification.BigTextStyle().bigText(cuerpo))
            .setContentIntent(pi)
            .setAutoCancel(true);
        return b.build();
    }
}
