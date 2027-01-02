package com.lurveta.nexa;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.ContactsContract;
import android.telecom.TelecomManager;
import android.telephony.TelephonyManager;

/**
 * Contestar por voz una llamada que entra: cuando el teléfono suena, Nexa dice quién llama, pregunta si contesta
 * y obedece la respuesta hablada («sí» / «no»), sin tocar el teléfono. Vive dentro del servicio de accesibilidad.
 *
 * Qué usa de Android: el aviso de estado del teléfono (READ_PHONE_STATE; el número llega con READ_CALL_LOG), los
 * contactos para ponerle nombre (READ_CONTACTS) y TelecomManager para contestar o rechazar (ANSWER_PHONE_CALLS).
 * Mientras pregunta baja el timbre para poder oír la respuesta, y lo deja como estaba al terminar.
 * Las llamadas de WhatsApp y de WhatsApp Business no pasan por el teléfono: llegan como una notificación con sus
 * botones de contestar y rechazar. Con el acceso a notificaciones, MensajesNexa las trae aquí (deApp) y se preguntan
 * igual; se contesta o se rechaza con los botones de la propia notificación.
 */
final class LlamadasNexa extends BroadcastReceiver {
    private static final String TAG = "ManosNexa";
    private final ManosNexa s;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile boolean enCurso;
    /** Hay una llamada en curso: el micrófono es de la llamada. */
    boolean enLlamada() { return enCurso; }
    /** Timbra ahora mismo, por teléfono o por una app. */
    boolean timbra() { return sonando; }
    private boolean registrado, sonando, atendida;
    private String numero = "";
    private int timbreAntes = -1, intentos;
    private final Runnable empezar = this::preguntar;
    // La llamada que timbra por una app (WhatsApp): quién, por dónde, y sus botones
    private String appClave = "", appQuien = "", appNombre = "", appHecha = "";
    private boolean appVideo;
    private android.app.PendingIntent appContestar, appRechazar;

    /** MensajesNexa vio la notificación de una llamada de WhatsApp: timbrando (con sus botones) o ya en curso. */
    void deApp(final String clave, final String quien, final String app, final boolean video, final android.app.PendingIntent contestar, final android.app.PendingIntent rechazar, final boolean enCursoYa) {
        ui.post(() -> {
            if (enCursoYa) {
                // Contestada (o saliente): el micrófono es de la llamada hasta que su notificación se vaya
                if (sonando && clave.equals(appClave)) fin();
                if (!enCurso) Registro.i(TAG, "llamadas: en curso por " + app);
                appClave = clave; atendida = true; enCurso = true;
                EscuchaNexa.pausa(true);
                return;
            }
            // WhatsApp vuelve a poner la misma notificación mientras timbra: una ya respondida no se pregunta otra vez
            if (!Ajustes.llamadas(s) || sonando || enCurso || clave.equals(appHecha)) return;
            appClave = clave; appQuien = quien == null || quien.trim().isEmpty() ? "alguien" : quien.trim(); appNombre = app; appVideo = video; appContestar = contestar; appRechazar = rechazar;
            sonando = true; atendida = false; intentos = 0;
            ui.removeCallbacks(empezar);
            ui.postDelayed(empezar, 700);
        });
    }

    /** La notificación de esa llamada se fue: dejó de timbrar o terminó. */
    void deAppSeFue(final String clave) {
        ui.post(() -> {
            if (clave.equals(appHecha)) appHecha = "";
            if (!clave.equals(appClave)) return;
            Registro.i(TAG, "llamadas: " + (sonando ? "dejó de timbrar" : "terminó") + " la de " + appNombre);
            fin();
            if (enCurso) EscuchaNexa.pausa(false);
            atendida = false; enCurso = false;
            appClave = ""; appQuien = ""; appContestar = null; appRechazar = null;
        });
    }

    private boolean deUnaApp() { return !appClave.isEmpty() && appContestar != null; }

    // Pulsa un botón de la notificación. Android 14 pide decir que quien pulsa (Nexa, con su ventana a la vista) deja abrir la pantalla de la llamada.
    private boolean pulsar(android.app.PendingIntent boton) {
        if (boton == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                android.app.ActivityOptions o = android.app.ActivityOptions.makeBasic();
                o.setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
                boton.send(s, 0, null, null, null, null, o.toBundle());
            } else boton.send();
            return true;
        } catch (Exception e) { Registro.w(TAG, "llamadas: el botón de la notificación no respondió", e); return false; }
    }

    LlamadasNexa(ManosNexa servicio) { s = servicio; }

    private boolean tiene(String permiso) { return s.checkSelfPermission(permiso) == PackageManager.PERMISSION_GRANTED; }

    /** Se puede llamar muchas veces: se engancha en cuanto estén los permisos y la opción encendida. */
    void revisar() {
        boolean quiere = Ajustes.llamadas(s) && tiene(Manifest.permission.READ_PHONE_STATE);
        if (quiere && !registrado) {
            try {
                IntentFilter f = new IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED);
                if (Build.VERSION.SDK_INT >= 33) s.registerReceiver(this, f, Context.RECEIVER_EXPORTED); else s.registerReceiver(this, f);
                registrado = true;
                Registro.i(TAG, "llamadas: atenta a las que entren");
            } catch (Exception e) { Registro.w(TAG, "llamadas: no pude engancharme", e); }
        } else if (!quiere && registrado) apagar();
    }

    void apagar() {
        if (registrado) { try { s.unregisterReceiver(this); } catch (Exception ignorada) { /* ya no estaba */ } }
        registrado = false;
        fin();
    }

    @Override
    public void onReceive(Context c, Intent i) {
        String estado = i.getStringExtra(TelephonyManager.EXTRA_STATE);
        @SuppressWarnings("deprecation") String n = i.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER);
        if (TelephonyManager.EXTRA_STATE_RINGING.equals(estado)) {
            if (n != null && !n.isEmpty()) numero = n;
            if (sonando) return;
            sonando = true; atendida = false; intentos = 0;
            // Android manda el aviso dos veces (sin número y con número): se espera un momento al segundo
            ui.removeCallbacks(empezar);
            ui.postDelayed(empezar, 900);
        } else if (sonando || atendida) {
            acabo(TelephonyManager.EXTRA_STATE_OFFHOOK.equals(estado));
        }
    }

    /** Dejó de timbrar: la contestaron o se acabó. */
    private void acabo(boolean contestada) {
        Registro.i(TAG, "llamadas: " + (contestada ? "en curso" : "terminó"));
        fin();
        // durante la llamada el micrófono es de la llamada: «di nexa» espera a que termine
        EscuchaNexa.pausa(contestada);
        atendida = contestada;
        enCurso = contestada;
    }

    // 0.7.2: en un celular cargado, los avisos de Android llegan con muchos segundos de retraso. Nexa preguntaba «¿Contestas?» por una llamada
    // que ya había colgado, y la hoja se quedaba en la pantalla. Por eso, antes de preguntar y mientras pregunta, mira si de verdad timbra.
    private int estadoReal() {
        try { TelephonyManager t = (TelephonyManager) s.getSystemService(Context.TELEPHONY_SERVICE); return t == null ? TelephonyManager.CALL_STATE_RINGING : t.getCallState(); }
        catch (Exception e) { return TelephonyManager.CALL_STATE_RINGING; }      // sin ese dato, como antes: vale el aviso
    }
    private final Runnable vigila = new Runnable() {
        @Override public void run() {
            if (!sonando || deUnaApp()) return;
            int e = estadoReal();
            if (e != TelephonyManager.CALL_STATE_RINGING) { Registro.i(TAG, "llamadas: ya no timbra, y el aviso no ha llegado"); acabo(e == TelephonyManager.CALL_STATE_OFFHOOK); return; }
            ui.postDelayed(this, 700);
        }
    };

    private void preguntar() {
        if (!sonando) return;
        boolean app = deUnaApp();
        if (!app) {
            int e = estadoReal();
            // El aviso de que entraba llegó cuando ya se había acabado: no hay nada que preguntar
            if (e != TelephonyManager.CALL_STATE_RINGING && intentos == 0) { Registro.i(TAG, "llamadas: el aviso llegó tarde, ya no timbra"); sonando = false; numero = ""; return; }
            ui.removeCallbacks(vigila); ui.postDelayed(vigila, 700);
        }
        String quien = app ? appQuien : quien(numero);
        Registro.i(TAG, "llamadas: entra una de " + quien + (app ? " por " + appNombre : ""));
        bajarTimbre();
        // Por WhatsApp se dice por dónde, y si es con cámara: quien no ve la pantalla tiene que saberlo antes de contestar
        String como = app ? (appVideo ? " en videollamada, con cámara," : "") + " por " + appNombre : "";
        // pantalla 2-4: a pantalla completa, el aro grande con quién llama y por dónde, la pregunta y «Contestar» / «Rechazar»
        PanelNexa.Tarjeta tj = PanelNexa.Tarjeta.llamada(quien, app ? (appVideo ? "Videollamada por " + appNombre : appNombre) : "Llamada",
            "Te llama " + quien + (app ? (appVideo ? " en videollamada" : "") + " por " + appNombre : "") + ". ¿Contestas?",
            new String[] { "Contestar", "Rechazar" }, new String[] { "sí", "no" });
        s.preguntarEnVoz(intentos == 0 ? "Te llama " + quien + como + ". ¿Contestas?" : "No te entendí. ¿Contesto la llamada de " + quien + "? Di sí o no.", this::respuesta, tj);
    }

    /** Lo que la persona dijo (o "" si no se oyó nada). */
    void respuesta(String dicho) {
        if (!sonando) return;
        String l = ManosNexa.norma(dicho);
        Registro.i(TAG, "llamadas: respuesta «" + l + "»");
        if (l.equals("cancela")) { restaurarTimbre(); return; }            // «cállate», «silencio»: se calla ella, y la llamada sigue timbrando
        switch (Contesta.de(l)) {
            case NO: rechazar(); return;
            case SI: contestar(); return;
            case DEJALA: restaurarTimbre(); s.decirEnVoz("La dejo sonando."); return;
            default: break;
        }
        if (++intentos < 2) { preguntar(); return; }
        restaurarTimbre();
        s.decirEnVoz("La dejo sonando.");
    }

    private void contestar() {
        restaurarTimbre();
        boolean ok = false;
        if (deUnaApp()) {
            ok = pulsar(appContestar) || s.tocarEnPantalla("contestar", "responder", "answer", "aceptar");
            Registro.i(TAG, "llamadas: contestar por " + appNombre + "=" + ok);
            if (!ok) { s.decirEnVoz("No pude contestar por ti. Contesta en la pantalla."); return; }
            sonando = false; atendida = true; enCurso = true; appHecha = appClave;
            EscuchaNexa.pausa(true);
            s.cerrarPanelDeVoz();
            ui.postDelayed(() -> altavoz(1), 2200);
            return;
        }
        try {
            TelecomManager tm = (TelecomManager) s.getSystemService(Context.TELECOM_SERVICE);
            if (tm != null && tiene(Manifest.permission.ANSWER_PHONE_CALLS)) { tm.acceptRingingCall(); ok = true; }
        } catch (Exception e) { Registro.w(TAG, "llamadas: no pude contestar", e); }
        if (!ok) ok = s.tocarEnPantalla("contestar", "responder", "answer", "aceptar");      // plan B: el botón de la pantalla de llamada
        Registro.i(TAG, "llamadas: contestar=" + ok);
        if (!ok) { s.decirEnVoz("No pude contestar por ti. Contesta en la pantalla."); return; }
        atendida = true;
        s.cerrarPanelDeVoz();
        // Con las manos ocupadas hace falta el altavoz. Android solo deja cambiarlo a la app de teléfono, así que se
        // trae su pantalla de llamada al frente y se toca su botón de altavoz.
        ui.postDelayed(() -> {
            try {
                TelecomManager tm = (TelecomManager) s.getSystemService(Context.TELECOM_SERVICE);
                if (tm != null) tm.showInCallScreen(false);
            } catch (Exception ignorada) { /* se intenta con lo que haya en pantalla */ }
        }, 900);
        ui.postDelayed(() -> altavoz(1), 2200);
    }

    // La pantalla de llamada tarda en aparecer: se busca el botón varias veces, y no se toca si ya está encendido
    private void altavoz(int intento) {
        if (!atendida) return;
        int r = s.tocarEnPantalla(true, "altavoz", "speaker", "altoparlante", "manos libres");
        Registro.i(TAG, "llamadas: altavoz=" + (r > 0) + (r == 2 ? " (ya estaba)" : "") + " intento " + intento + (r == 0 && intento == 5 ? " a la vista: " + s.etiquetasEnPantalla() : ""));
        if (r == 0 && intento < 5) ui.postDelayed(() -> altavoz(intento + 1), 1300);
    }

    private void rechazar() {
        restaurarTimbre();
        boolean ok = false;
        if (deUnaApp()) {
            ok = pulsar(appRechazar) || s.tocarEnPantalla("rechazar", "decline", "colgar", "reject");
            Registro.i(TAG, "llamadas: rechazar por " + appNombre + "=" + ok);
            sonando = false; appHecha = appClave;
            s.decirEnVoz(ok ? "Listo, no contesté." : "No pude rechazarla por ti.");
            return;
        }
        try {
            TelecomManager tm = (TelecomManager) s.getSystemService(Context.TELECOM_SERVICE);
            if (Build.VERSION.SDK_INT >= 28 && tm != null && tiene(Manifest.permission.ANSWER_PHONE_CALLS)) ok = tm.endCall();
        } catch (Exception e) { Registro.w(TAG, "llamadas: no pude rechazar", e); }
        if (!ok) ok = s.tocarEnPantalla("rechazar", "decline", "colgar", "reject");
        Registro.i(TAG, "llamadas: rechazar=" + ok);
        // 0.7.2: ya quedó resuelta. Si no, el aviso de Android de que terminó, que llega enseguida, la tomaba por una que dejó de
        // timbrar, cerraba el panel y le cortaba la voz a mitad de «Listo, no contesté.»
        if (ok) { sonando = false; numero = ""; ui.removeCallbacks(empezar); }
        s.decirEnVoz(ok ? "Listo, no contesté." : "No pude rechazarla por ti.");
    }

    private void fin() {
        ui.removeCallbacks(empezar); ui.removeCallbacks(vigila);
        boolean estaba = sonando;
        sonando = false; numero = "";
        restaurarTimbre();
        if (estaba) s.cerrarPanelDeVoz();
    }

    // El timbre tapa la voz y confunde al reconocimiento: se baja mientras Nexa pregunta
    private void bajarTimbre() {
        try {
            AudioManager am = (AudioManager) s.getSystemService(Context.AUDIO_SERVICE);
            if (am == null || timbreAntes >= 0) return;
            int ahora = am.getStreamVolume(AudioManager.STREAM_RING);
            if (ahora <= 1) return;
            timbreAntes = ahora;
            am.setStreamVolume(AudioManager.STREAM_RING, 1, 0);
        } catch (Exception ignorada) { /* con «No molestar» Android no deja: se pregunta con el timbre como esté */ }
    }

    private void restaurarTimbre() {
        if (timbreAntes < 0) return;
        try {
            AudioManager am = (AudioManager) s.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) am.setStreamVolume(AudioManager.STREAM_RING, timbreAntes, 0);
        } catch (Exception ignorada) { /* queda como esté */ }
        timbreAntes = -1;
    }

    /** El nombre del contacto, o el número dicho por cifras, o «un número privado». */
    private String quien(String num) {
        if (num == null || num.trim().isEmpty()) return "un número privado o desconocido";
        if (tiene(Manifest.permission.READ_CONTACTS)) {
            try (Cursor c = s.getContentResolver().query(Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(num)), new String[] { ContactsContract.PhoneLookup.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null && !c.getString(0).trim().isEmpty()) return c.getString(0).trim();
            } catch (Exception ignorada) { /* sin contactos */ }
        }
        String cifras = num.replaceAll("\\D", "");
        if (cifras.length() > 10) cifras = cifras.substring(cifras.length() - 10);
        return "un número que no tienes guardado, terminado en " + cifras.substring(Math.max(0, cifras.length() - 4)).replaceAll("(\\d)", "$1 ").trim();
    }
}
