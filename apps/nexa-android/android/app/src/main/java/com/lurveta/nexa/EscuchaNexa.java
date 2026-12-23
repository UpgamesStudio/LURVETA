package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

// «Di nexa»: Nexa escuchando siempre (EXPERIMENTAL, solo para la versión de prueba del dueño).
// Un servicio en primer plano mantiene el micrófono abierto con el reconocimiento de voz del propio teléfono
// (el de Android, sin modelos añadidos) y lo reinicia en bucle. Cuando lo reconocido contiene «nexa», lo que
// venga después es la orden («nexa abre Spotify»); si solo se dijo «nexa», se abre el panel a escuchar.
// Costos que el dueño aceptó: micrófono siempre encendido (Android muestra su indicador y este aviso fijo),
// más batería y, según el teléfono, el audio puede ir al servicio de voz de Google. Android no deja arrancar
// esto solo tras reiniciar el teléfono: se reanuda al abrir la app.
public class EscuchaNexa extends Service implements RecognitionListener {
    private static final String TAG = "EscuchaNexa", CANAL = "escucha";
    private static final Pattern CLAVE = Pattern.compile("(?:^|\\s)(?:nexa|nexas|nexsa|neksa|necsa|nexia|neza|next a)(?=$|[\\s,.!?])");
    static volatile EscuchaNexa viva;
    private static volatile boolean pausada;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private SpeechRecognizer oido;
    private boolean escuchando;
    private final Runnable otraVez = this::escuchar;

    static void encender(Context c) {
        Ajustes.escucha(c, true);
        try {
            Intent i = new Intent(c, EscuchaNexa.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) { Log.w(TAG, "no se pudo encender", e); }
    }

    static void apagar(Context c) {
        Ajustes.escucha(c, false);
        c.stopService(new Intent(c, EscuchaNexa.class));
    }

    /** El panel pide silencio mientras dicta una orden o Nexa habla, para no oírse a sí misma. */
    static void pausa(boolean si) {
        pausada = si;
        EscuchaNexa e = viva;
        if (e == null) return;
        e.ui.post(() -> {
            e.ui.removeCallbacks(e.otraVez);
            if (si) { if (e.oido != null) { try { e.oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } } e.escuchando = false; }
            else e.ui.postDelayed(e.otraVez, 600);
        });
    }

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && "parar".equals(i.getAction())) { Ajustes.escucha(this, false); stopSelf(); return START_NOT_STICKY; }
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Nexa te escucha", NotificationManager.IMPORTANCE_LOW));
            PendingIntent parar = PendingIntent.getService(this, 1, new Intent(this, EscuchaNexa.class).setAction("parar"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
            Notification n = b.setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle("Nexa te escucha").setContentText("Di «nexa» y lo que necesitas. Toca Apagar para cerrar el micrófono.")
                .setOngoing(true).addAction(new Notification.Action.Builder(null, "Apagar", parar).build()).build();
            if (Build.VERSION.SDK_INT >= 30) startForeground(7302, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE); else startForeground(7302, n);
        } catch (Exception e) {
            Log.w(TAG, "Android no dejó abrir el micrófono en segundo plano", e);   // p. ej. tras reiniciar: se reanuda al abrir la app
            stopSelf();
            return START_NOT_STICKY;
        }
        viva = this;
        pausada = false;
        ui.removeCallbacks(otraVez);
        ui.postDelayed(otraVez, 400);
        Log.i(TAG, "encendida");
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (viva == this) viva = null;
        ui.removeCallbacksAndMessages(null);
        if (oido != null) { try { oido.destroy(); } catch (Exception ignorada) { /* ya destruido */ } oido = null; }
        Log.i(TAG, "apagada");
        super.onDestroy();
    }

    private void escuchar() {
        if (pausada || escuchando || viva != this) return;
        try {
            if (oido == null) {
                boolean local = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this);
                oido = local ? SpeechRecognizer.createOnDeviceSpeechRecognizer(this) : SpeechRecognizer.createSpeechRecognizer(this);
                oido.setRecognitionListener(this);
                Log.i(TAG, "reconocimiento " + (local ? "en el teléfono" : "del servicio de voz"));
            }
            escuchando = true;
            oido.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName()));
        } catch (Exception e) {
            escuchando = false;
            reintentar(5000);
        }
    }

    private void reintentar(long ms) {
        ui.removeCallbacks(otraVez);
        if (!pausada) ui.postDelayed(otraVez, ms);
    }

    /** Si lo dicho trae «nexa», devuelve la orden que viene después ("" si solo se dijo «nexa»); si no, null. */
    static String orden(String dicho) {
        String l = Ordenes.llano(dicho).replaceAll("[¿¡]", "");
        Matcher m = CLAVE.matcher(l);
        if (!m.find()) return null;
        String resto = l.length() == dicho.length() ? dicho.substring(m.end()) : l.substring(m.end());
        return resto.replaceAll("^[\\s,.:;!?]+", "").trim();
    }

    @Override
    public void onResults(Bundle b) {
        escuchando = false;
        String dicho = PanelNexa.primero(b), orden = dicho.isEmpty() ? null : orden(dicho);
        ManosNexa m = ManosNexa.viva;
        if (orden != null && m != null) {
            Log.i(TAG, "oí «nexa»" + (orden.isEmpty() ? "" : " con una orden"));
            m.despertar(orden);
        }
        reintentar(orden != null ? 1500 : 250);
    }

    @Override
    public void onError(int e) {
        escuchando = false;
        if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { Log.w(TAG, "sin permiso de micrófono"); Ajustes.escucha(this, false); stopSelf(); return; }
        if (e == SpeechRecognizer.ERROR_CLIENT) { try { oido.destroy(); } catch (Exception ignorada) { /* ya destruido */ } oido = null; }
        boolean lento = e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || e == SpeechRecognizer.ERROR_SERVER || e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || e == SpeechRecognizer.ERROR_CLIENT || e >= 10;
        reintentar(lento ? 4000 : 250);
    }

    @Override public void onReadyForSpeech(Bundle b) { }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float v) { }
    @Override public void onBufferReceived(byte[] b) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onPartialResults(Bundle b) { }
    @Override public void onEvent(int t, Bundle b) { }
}
