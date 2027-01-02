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
    /**
     * 0.6.4: quién escribió hace poco, aunque la notificación ya se haya ido (para «el audio que ella envió»). Solo el nombre
     * del chat, la app, si es grupo y si lo último fue un audio; nada del texto. Vive en memoria y dura dos horas.
     */
    static final class Reciente { final String titulo, app; final boolean grupo, audio; final long cuando; Reciente(String t, String a, boolean g, boolean au, long c) { titulo = t; app = a; grupo = g; audio = au; cuando = c; } }
    private static final List<Reciente> recientes = new ArrayList<>();
    static List<Reciente> recientes() {
        long viejo = System.currentTimeMillis() - 2 * 3600000L;
        synchronized (recientes) { recientes.removeIf(x -> x.cuando < viejo); return new ArrayList<>(recientes); }
    }
    static void anotarReciente(String titulo, String app, boolean grupo, boolean audio, long cuando) {
        if (titulo == null || titulo.trim().isEmpty()) return;
        synchronized (recientes) {
            recientes.removeIf(x -> x.titulo.equals(titulo) && x.app.equals(app));
            recientes.add(new Reciente(titulo, app, grupo, audio, cuando));
            while (recientes.size() > 20) recientes.remove(0);
        }
    }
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
        ContestoNexa.volver(this);      // 0.7: si Android había cerrado la app con «Contesto por ti» encendido, sigue
    }

    @Override public void onListenerDisconnected() {
        viva = null;
        synchronized (chats) { chats.clear(); }
        Registro.i(TAG, "mensajes: acceso a notificaciones apagado");
    }

    @Override public void onNotificationPosted(StatusBarNotification s) {
        boolean mensaje = false;
        try { mensaje = tomar(s); } catch (Exception e) { Registro.w(TAG, "mensajes: una notificación no se pudo leer"); }
        try { avisar(s, mensaje); } catch (Exception e) { Registro.w(TAG, "avisos: una notificación no se pudo mirar"); }
        InicioNexa.cambio();
    }

    // ── «Avísame si llega alguna notificación» (0.6, punto 2) ───────────────────────
    /** Una notificación vista por fuera: de qué app, su título, y si se puede decir. Su texto solo se usa para decidir; no se guarda. */
    // Las apps de SMS de fábrica: algunas no marcan sus avisos como «mensaje»
    private static final java.util.regex.Pattern SMS = java.util.regex.Pattern.compile("com\\.google\\.android\\.apps\\.messaging|com\\.android\\.(?:mms|messaging)(?:\\..*)?|com\\.samsung\\.android\\.messaging");
    static final class Vista {
        String clave, paquete, app, titulo, texto, largo = ""; boolean mensaje, grupo, secreta, vetada, correo; long cuando; int cuantos = 1;
        /** El texto completo, cuando la notificación trae más que el renglón que se ve. */
        String entero() { return largo.length() > texto.length() ? largo : texto; }
        Avisos.Llegada llegada() { return new Avisos.Llegada(app, secreta ? "" : titulo, mensaje, grupo); }
    }

    private Vista ver(StatusBarNotification s, boolean deWhatsApp) {
        if (s == null) return null;
        Notification n = s.getNotification();
        if (n == null || n.extras == null) return null;
        Bundle x = n.extras;
        String paquete = s.getPackageName(), etiqueta = null;
        String p = pruebaPaquete;
        boolean dePrueba = p != null && p.equals(paquete) && x.getString("nexa.como") != null;
        if (dePrueba) { paquete = x.getString("nexa.como"); etiqueta = x.getString("nexa.app"); }
        else if (getPackageName().equals(paquete)) return null;                              // los avisos de la propia Nexa
        // Lo que no es una llegada: lo fijo (música, descargas, servicios), los resúmenes de grupo y las llamadas (esas tienen su propio aviso)
        if (s.isOngoing() || (n.flags & (Notification.FLAG_FOREGROUND_SERVICE | Notification.FLAG_GROUP_SUMMARY)) != 0) return null;
        if (n.category != null && n.category.matches("call|transport|progress|service|sys|navigation|stopwatch|missed_call")) return null;
        // Las que el teléfono muestra calladas tampoco se dicen
        try { Ranking r = new Ranking(); RankingMap mapa = getCurrentRanking(); if (!dePrueba && mapa != null && mapa.getRanking(s.getKey(), r) && r.getImportance() < android.app.NotificationManager.IMPORTANCE_DEFAULT) return null; } catch (Exception ignorada) { /* sin orden todavía */ }
        Vista v = new Vista();
        v.clave = s.getKey();
        v.paquete = paquete;
        String wa = appDe(s.getPackageName(), x);
        if (wa != null) v.app = Mensajes.appDicha(wa);
        else if (etiqueta != null) v.app = etiqueta;
        else try { v.app = String.valueOf(getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(paquete, 0))); } catch (Exception e) { v.app = "una app"; }
        Parcelable[] crudos = null;
        try { crudos = x.getParcelableArray(Notification.EXTRA_MESSAGES); } catch (Exception ignorada) { /* sin estilo de mensajes */ }
        v.mensaje = deWhatsApp || SMS.matcher(v.paquete).matches() || Notification.CATEGORY_MESSAGE.equals(n.category) || (crudos != null && crudos.length > 0);
        if (crudos != null) v.cuantos = Math.max(1, crudos.length);
        v.grupo = x.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false);
        String titulo = str(cs(x, Notification.EXTRA_CONVERSATION_TITLE));
        if (titulo.isEmpty()) titulo = str(cs(x, Notification.EXTRA_TITLE));
        v.titulo = Mensajes.limpiarTitulo(titulo);
        v.texto = str(cs(x, Notification.EXTRA_TEXT));
        if (crudos != null && crudos.length > 0 && crudos[crudos.length - 1] instanceof Bundle) { String t = str(((Bundle) crudos[crudos.length - 1]).getCharSequence("text")); if (!t.isEmpty()) v.texto = t; }
        if (dePrueba && x.getString("nexa.tapado") != null) v.texto = "Sensitive notification content hidden";
        v.largo = str(cs(x, Notification.EXTRA_BIG_TEXT));
        v.correo = Notification.CATEGORY_EMAIL.equals(n.category);
        v.vetada = NombreApp.vetada(this, paquete) || Vetadas.nombre(v.app);
        v.secreta = v.vetada || Avisos.secreto(paquete, v.app, titulo, v.texto);
        v.cuando = s.getPostTime();
        return v;
    }

    private final Map<String, Long> avisadas = new LinkedHashMap<>();

    private void avisar(StatusBarNotification s, boolean deWhatsApp) {
        ManosNexa m = ManosNexa.viva;
        String modo = Ajustes.avisosModo(this);
        if (m == null) return;
        Vista v = ver(s, deWhatsApp);
        if (v == null) return;
        // La misma notificación vuelta a publicar sin nada nuevo (pasa al encender la pantalla) no se dice dos veces
        Long ya = avisadas.get(v.clave);
        if (ya != null && ya == v.cuando) return;
        if (avisadas.size() > 200) avisadas.clear();
        avisadas.put(v.clave, v.cuando);
        // 0.7: un código o un mensaje con señales de estafa lo dice CuidoNexa, a su manera
        if (System.currentTimeMillis() - v.cuando < 120000 && m.cuido.llego(v)) return;
        if (modo.isEmpty()) return;
        if (v.secreta) { Registro.i(TAG, "avisos: llegó una que no se dice en voz alta (un código, o de una app de banco)"); return; }
        if (!Avisos.aplica(modo, Ajustes.avisosQuien(this), v.app, v.titulo, v.texto, v.mensaje)) return;
        m.llegoAviso(v.llegada());
    }

    /** Las notificaciones que hay ahora mismo, de la más nueva a la más vieja. No se guarda nada: se leen del sistema al momento. */
    static List<Vista> activas() {
        List<Vista> l = new ArrayList<>();
        MensajesNexa yo = viva;
        if (yo == null) return l;
        try {
            StatusBarNotification[] a = yo.getActiveNotifications();
            if (a != null) for (StatusBarNotification s : a) { Vista v = yo.ver(s, appDe(s.getPackageName(), s.getNotification() == null ? null : s.getNotification().extras) != null); if (v != null) l.add(v); }
        } catch (Exception ignorada) { /* sin acceso en este momento */ }
        java.util.Collections.sort(l, (p, q) -> Long.compare(q.cuando, p.cuando));
        return l;
    }

    // Al abrir el chat (o descartar la notificación) esos mensajes ya no están pendientes
    @Override public void onNotificationRemoved(StatusBarNotification s) {
        if (s == null) return;
        synchronized (chats) { if (chats.remove(s.getKey()) != null) dichos.remove(s.getKey()); }
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.llamadaDeAppSeFue(s.getKey());
        InicioNexa.cambio();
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
        anotarReciente(e.chat.titulo, app, e.chat.grupo, Mensajes.terminaEnAudio(e.chat), s.getPostTime());
        Registro.i(TAG, "mensajes: llegó uno por " + Mensajes.appDicha(app) + " (" + e.chat.mensajes.size() + " en ese chat" + (e.responder != null ? ", se puede responder" : "") + ")");
        // 0.6, punto 41: con «Contesto por ti» encendido, lo nuevo de un chat de Business se contesta desde aquí
        if (e.responder != null) try { ContestoNexa.llego(this, s.getKey(), "business".equals(app) ? Ausencia.BUSINESS : "whatsapp".equals(app) ? "com.whatsapp" : app, titulo, grupo, crudos, texto, s.getPostTime()); } catch (Exception x2) { Registro.w(TAG, "contesto: no se pudo mirar ese mensaje"); }
        else if (ContestoNexa.encendida(this) && "business".equals(app)) Registro.i(TAG, "contesto: esa notificación no deja contestar");
        return true;
    }

    /** Los chats con mensajes, del más viejo al más nuevo. Son los objetos vivos: quien los lee marca `dichoHasta` con `dicho`. */
    static List<Mensajes.Chat> pendientes() {
        List<Mensajes.Chat> l = new ArrayList<>();
        synchronized (chats) { for (Entrada e : chats.values()) l.add(e.chat); }
        return l;
    }

    /** Nexa ya dijo este chat en voz alta: no lo repite hasta que llegue algo nuevo. */
    /** Cuándo empezó a leerle el último chat, en el reloj que no se mueve. */
    static volatile long leidoEn = -1;
    static void dicho(Mensajes.Chat c) {
        if (c == null || c.mensajes.isEmpty()) return;
        leidoEn = android.os.SystemClock.uptimeMillis();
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
