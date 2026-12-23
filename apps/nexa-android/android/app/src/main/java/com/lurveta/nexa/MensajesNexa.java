package com.lurveta.nexa;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Lee los mensajes de WhatsApp y WhatsApp Business desde sus notificaciones, para que Nexa los diga en voz alta sin
 * abrir el chat (así no quedan como leídos) y pueda responder por la respuesta de la propia notificación (así no hay
 * pantalla donde equivocarse de chat, de estado o de sticker).
 *
 * Lo que este servicio NO hace, a propósito:
 * - No mira notificaciones de otras apps: las descarta sin leerlas.
 * - No guarda nada en disco ni lo manda a ningún lado: los mensajes viven en memoria mientras exista su notificación.
 * - No escribe el texto de ningún mensaje en el registro del teléfono: solo cuentas.
 * - No trata lo leído como una orden: de aquí solo salen datos para decir en voz alta (Mensajes.java).
 *
 * Necesita el «acceso a notificaciones» de Android, que la persona da a mano en Ajustes.
 */
public class MensajesNexa extends NotificationListenerService {
    private static final String TAG = "ManosNexa";
    static volatile MensajesNexa viva;
    /** Solo en pruebas (lo fija PruebaOrden): las notificaciones de este paquete cuentan como de WhatsApp, según su extra «nexa.como». */
    static volatile String pruebaPaquete;

    // Un chat con su notificación: por dónde responder y por dónde abrirlo
    private static final class Entrada {
        Mensajes.Chat chat;
        Notification.Action responder;
        PendingIntent abrir;
    }

    private static final Map<String, Entrada> chats = new LinkedHashMap<>();
    // Hasta dónde dijo Nexa cada chat: sobrevive a que WhatsApp vuelva a publicar la notificación con un mensaje más
    private static final Map<String, Long> dichos = new LinkedHashMap<>();

    /** ¿La persona le dio a Nexa el acceso a notificaciones? */
    static boolean permitido(Context c) {
        try {
            String l = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
            return l != null && l.contains(new ComponentName(c, MensajesNexa.class).flattenToString());
        } catch (Exception e) { return false; }
    }

    private static String appDe(String paquete, Bundle extras) {
        if ("com.whatsapp".equals(paquete)) return "whatsapp";
        if ("com.whatsapp.w4b".equals(paquete)) return "business";
        String p = pruebaPaquete;
        if (p != null && p.equals(paquete) && extras != null) {
            String como = extras.getString("nexa.como");
            if ("com.whatsapp".equals(como)) return "whatsapp";
            if ("com.whatsapp.w4b".equals(como)) return "business";
        }
        return null;
    }

    @Override public void onListenerConnected() {
        viva = this;
        int n = 0;
        try { StatusBarNotification[] a = getActiveNotifications(); if (a != null) for (StatusBarNotification s : a) if (tomar(s)) n++; } catch (Exception ignorada) { /* sin acceso todavía */ }
        Registro.i(TAG, "mensajes: acceso a notificaciones activo, " + n + " chats con mensajes");
    }

    @Override public void onListenerDisconnected() {
        viva = null;
        synchronized (chats) { chats.clear(); }
        Registro.i(TAG, "mensajes: acceso a notificaciones apagado");
    }

    @Override public void onNotificationPosted(StatusBarNotification s) {
        try { tomar(s); } catch (Exception e) { Registro.w(TAG, "mensajes: una notificación no se pudo leer"); }
    }

    // Al abrir el chat (o descartar la notificación) esos mensajes ya no están pendientes
    @Override public void onNotificationRemoved(StatusBarNotification s) {
        if (s == null) return;
        synchronized (chats) { if (chats.remove(s.getKey()) != null) dichos.remove(s.getKey()); }
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.llamadaDeAppSeFue(s.getKey());
    }

    private static android.app.PendingIntent boton(Bundle x, String k) { try { Parcelable p = x.getParcelable(k); return p instanceof android.app.PendingIntent ? (android.app.PendingIntent) p : null; } catch (Exception e) { return null; } }

    // Una llamada de WhatsApp (timbrando, o ya en curso) no es un mensaje: se le pasa a quien pregunta «¿contestas?».
    // Se reconoce por la categoría «llamada» o por el estilo de llamada de Android 12+, y sus botones salen de ahí.
    private boolean llamada(StatusBarNotification s, Notification n, String app) {
        Bundle x = n.extras;
        int tipo = x.getInt("android.callType", 0);                     // 1 entrante, 2 en curso, 3 filtrando
        if (!Notification.CATEGORY_CALL.equals(n.category) && tipo == 0) return false;
        android.app.PendingIntent contestar = boton(x, "android.answerIntent"), rechazar = boton(x, "android.declineIntent");
        boolean colgar = boton(x, "android.hangUpIntent") != null;
        if (n.actions != null) for (Notification.Action a : n.actions) {
            if (a.actionIntent == null) continue;
            String t = Parecido.llano(str(a.title));
            if (contestar == null && t.matches("^(?:contestar|responder|atender|aceptar|answer|accept)\\b.*")) contestar = a.actionIntent;
            if (rechazar == null && t.matches("^(?:rechazar|declinar|decline|reject|ignorar)\\b.*")) rechazar = a.actionIntent;
            if (t.matches("^(?:colgar|finalizar|terminar|hang ?up|end)\\b.*")) colgar = true;
        }
        // En curso: lo dice Android, o es una notificación fija con botón de colgar. Una «llamada perdida» no es ninguna
        // de las dos (ni timbra ni está en curso): sigue su camino de siempre, como un aviso que se puede leer.
        boolean enCurso = contestar == null && (tipo == 2 || ((n.flags & Notification.FLAG_ONGOING_EVENT) != 0 && colgar));
        if (contestar == null && !enCurso) return false;
        ManosNexa m = ManosNexa.viva;
        if (m == null) return true;
        String nombreApp = Mensajes.appDicha(app);
        if (enCurso) { m.llamadaDeApp(s.getKey(), null, nombreApp, false, null, null, true); return true; }
        String quien = "";
        try { Parcelable p = x.getParcelable("android.callPerson"); if (p instanceof android.app.Person && ((android.app.Person) p).getName() != null) quien = ((android.app.Person) p).getName().toString(); } catch (Exception ignorada) { /* sin persona */ }
        if (quien.isEmpty()) quien = str(cs(x, Notification.EXTRA_TITLE));
        boolean video = x.getBoolean("android.callIsVideo", false) || Parecido.llano(str(cs(x, Notification.EXTRA_TEXT))).matches(".*\\bvideo.*");
        m.llamadaDeApp(s.getKey(), quien, nombreApp, video, contestar, rechazar, false);
        return true;
    }

    private static CharSequence cs(Bundle b, String k) { try { return b.getCharSequence(k); } catch (Exception e) { return null; } }
    private static String str(CharSequence c) { return c == null ? "" : c.toString().trim(); }

    // Guarda la notificación si es de un chat de WhatsApp. Devuelve true si lo era.
    private boolean tomar(StatusBarNotification s) {
        if (s == null) return false;
        Notification n = s.getNotification();
        if (n == null || n.extras == null) return false;
        String app = appDe(s.getPackageName(), n.extras);
        if (app == null) return false;                                                    // otra app: ni se mira
        if (llamada(s, n, app)) return false;                                             // una llamada timbrando o en curso no es un mensaje
        if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return false;                 // el resumen «5 mensajes de 2 chats» repite lo demás
        Bundle x = n.extras;
        Parcelable[] crudos = null;
        try { crudos = x.getParcelableArray(Notification.EXTRA_MESSAGES); } catch (Exception ignorada) { /* notificación sin estilo de mensajes */ }
        String titulo = str(cs(x, Notification.EXTRA_CONVERSATION_TITLE));
        boolean grupo = x.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false);
        if (titulo.isEmpty()) titulo = str(cs(x, Notification.EXTRA_TITLE));
        // Sin estilo de mensajes y sin ser de la categoría «mensaje»: copias de seguridad, «buscando mensajes», llamadas en curso…
        boolean esMensaje = Notification.CATEGORY_MESSAGE.equals(n.category) || (crudos != null && crudos.length > 0);
        String texto = str(cs(x, Notification.EXTRA_TEXT));
        if (!esMensaje && !"llamada".equals(Mensajes.tipo(texto)) && !"llamada".equals(Mensajes.tipo(str(cs(x, Notification.EXTRA_TITLE))))) return false;
        if (titulo.isEmpty()) return false;
        // «Ana @ Familia» o «Familia: Ana» en teléfonos donde el título trae al que escribió
        String autorDelTitulo = "";
        if (crudos == null || crudos.length == 0) {
            int arroba = titulo.indexOf(" @ ");
            if (arroba > 0) { autorDelTitulo = titulo.substring(0, arroba).trim(); titulo = titulo.substring(arroba + 3).trim(); grupo = true; }
        }
        Entrada e = new Entrada();
        e.chat = new Mensajes.Chat(s.getKey(), app, titulo, grupo);
        if (crudos != null) for (Parcelable p : crudos) {
            if (!(p instanceof Bundle)) continue;
            Bundle m = (Bundle) p;
            String t = str(cs(m, "text"));
            if (t.isEmpty()) continue;
            String de = "";
            if (grupo) {
                try {
                    Parcelable persona = m.getParcelable("sender_person");
                    if (persona instanceof android.app.Person && ((android.app.Person) persona).getName() != null) de = ((android.app.Person) persona).getName().toString();
                } catch (Exception ignorada) { /* sin persona */ }
                if (de.isEmpty()) de = str(cs(m, "sender"));
            }
            e.chat.mensajes.add(new Mensajes.M(de, t, m.getLong("time", s.getPostTime())));
        }
        if (e.chat.mensajes.isEmpty()) {
            if (texto.isEmpty()) texto = str(cs(x, Notification.EXTRA_TITLE));
            if (texto.isEmpty()) return false;
            e.chat.mensajes.add(new Mensajes.M(autorDelTitulo, texto, s.getPostTime()));
        }
        if (n.actions != null) for (Notification.Action a : n.actions) {
            RemoteInput[] r = a.getRemoteInputs();
            if (r != null && r.length > 0 && a.actionIntent != null) { e.responder = a; break; }
        }
        e.abrir = n.contentIntent;
        synchronized (chats) {
            Long ya = dichos.get(s.getKey());
            if (ya != null) e.chat.dichoHasta = ya;
            chats.put(s.getKey(), e);
        }
        Registro.i(TAG, "mensajes: llegó uno por " + Mensajes.appDicha(app) + " (" + e.chat.mensajes.size() + " en ese chat" + (e.responder != null ? ", se puede responder" : "") + ")");
        return true;
    }

    /** Los chats con mensajes, del más viejo al más nuevo. Son los objetos vivos: quien los lee marca `dichoHasta` con `dicho`. */
    static List<Mensajes.Chat> pendientes() {
        List<Mensajes.Chat> l = new ArrayList<>();
        synchronized (chats) { for (Entrada e : chats.values()) l.add(e.chat); }
        return l;
    }

    /** Nexa ya dijo este chat en voz alta: no lo repite hasta que llegue algo nuevo. */
    static void dicho(Mensajes.Chat c) {
        if (c == null || c.mensajes.isEmpty()) return;
        c.dichoHasta = c.mensajes.get(c.mensajes.size() - 1).cuando;
        synchronized (chats) { dichos.put(c.clave, c.dichoHasta); }
    }

    static boolean puedeResponder(String clave) {
        synchronized (chats) { Entrada e = chats.get(clave); return e != null && e.responder != null; }
    }

    /** Responde por la propia notificación: el texto llega a ese chat y a ningún otro, sin abrir WhatsApp. */
    static boolean responder(Context c, String clave, String texto) {
        Entrada e;
        synchronized (chats) { e = chats.get(clave); }
        if (e == null || e.responder == null || texto == null || texto.trim().isEmpty()) return false;
        try {
            RemoteInput[] r = e.responder.getRemoteInputs();
            Intent i = new Intent();
            Bundle b = new Bundle();
            for (RemoteInput x : r) b.putCharSequence(x.getResultKey(), texto.trim());
            RemoteInput.addResultsToIntent(r, i, b);
            e.responder.actionIntent.send(c, 0, i);
            Registro.i(TAG, "mensajes: respuesta enviada por la notificación de " + Mensajes.appDicha(e.chat.app));
            return true;
        } catch (Exception x) {
            Registro.w(TAG, "mensajes: la notificación no aceptó la respuesta");
            return false;
        }
    }

    /** Abre ese chat tocando su notificación (para oír un audio). Desde ese momento WhatsApp lo da por leído. */
    static boolean abrir(Context c, String clave) {
        Entrada e;
        synchronized (chats) { e = chats.get(clave); }
        if (e == null || e.abrir == null) return false;
        try {
            // Desde Android 14, quien dispara la notificación de otra app tiene que decir que acepta abrir una pantalla
            if (android.os.Build.VERSION.SDK_INT >= 34) {
                android.app.ActivityOptions o = android.app.ActivityOptions.makeBasic();
                o.setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
                e.abrir.send(c, 0, null, null, null, null, o.toBundle());
            } else e.abrir.send();
            return true;
        } catch (Exception x) { return false; }
    }
}
