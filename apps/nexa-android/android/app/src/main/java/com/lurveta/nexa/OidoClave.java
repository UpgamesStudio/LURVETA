package com.lurveta.nexa;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

// El oído que espera la palabra «nexa». Es el bucle que antes vivía dentro de EscuchaNexa, separado para que
// lo pueda sostener cualquiera de los dos: el servicio con aviso fijo (EscuchaNexa) o, si Android no deja
// arrancar ese servicio con la app cerrada, el servicio de accesibilidad (ManosNexa), que el sistema mantiene vivo.
// Aquí no se decide nada sobre el ajuste «Despertar con Nexa»: este oído nunca lo apaga por su cuenta.
final class OidoClave implements RecognitionListener {
    private static final String TAG = "ManosNexa";   // el mismo registro que el resto de Nexa: ahí miran las pruebas
    /** Tras este tiempo sin una sola señal del reconocedor, se da por trabado y se rehace. */
    static final long TRABADO_MS = 40000;
    /** El oído que está escuchando ahora, si hay alguno. */
    static volatile OidoClave activo;
    private static volatile boolean pausada;
    /** Solo para las pruebas: el reconocedor contesta siempre «sin permiso», como hace Android con una app en segundo plano. */
    static volatile boolean pruebaSinMicro;
    /** Solo para las pruebas: el reconocedor empieza a oír y no vuelve a dar señal. */
    static volatile boolean pruebaTrabado;

    private final Context c;
    final String desde;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SpeechRecognizer oido;
    private boolean escuchando, parado;
    private volatile long latido;
    private volatile int sinMicro;
    private final Runnable otraVez = this::escuchar;
    private final Runnable microSuyo = () -> { if (sinMicro > 0) Registro.i("ManosNexa", "escucha: el micrófono volvió a dejarse usar"); sinMicro = 0; };

    OidoClave(Context c, String desde) { this.c = c; this.desde = desde; }

    void empezar() {
        OidoClave otro = activo;
        if (otro != null && otro != this) otro.parar();
        activo = this;
        parado = false;
        sinMicro = 0;
        latido = SystemClock.uptimeMillis();
        ui.removeCallbacks(otraVez);
        ui.postDelayed(otraVez, 400);
        Registro.i(TAG, "escucha: oído de «nexa» desde " + desde);
    }

    void parar() {
        parado = true;
        if (activo == this) activo = null;
        ui.post(() -> {
            ui.removeCallbacksAndMessages(null);
            soltar();
        });
    }

    private void soltar() {
        escuchando = false;
        if (oido != null) { try { oido.destroy(); } catch (Exception ignorada) { /* ya destruido */ } oido = null; }
    }

    /** El panel pide silencio mientras dicta una orden o Nexa habla, para no oírse a sí misma. */
    static void pausa(boolean si) {
        if (si && !pausada) pausaEn = SystemClock.uptimeMillis();
        pausada = si;
        OidoClave e = activo;
        if (e == null) return;
        e.ui.post(() -> {
            e.ui.removeCallbacks(e.otraVez);
            e.latido = SystemClock.uptimeMillis();
            if (si) { if (e.oido != null) { try { e.oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } } e.escuchando = false; }
            else e.ui.postDelayed(e.otraVez, 600);
        });
    }

    static boolean enPausa() { return pausada; }
    private static volatile long pausaEn;
    /** Cuánto lleva en pausa (0 si no lo está). */
    static long msEnPausa() { return pausada ? SystemClock.uptimeMillis() - pausaEn : 0; }

    /** Android contestó varias veces seguidas que este oído no puede usar el micrófono: desde aquí no se oye. */
    boolean sordo() { return sinMicro >= 3; }

    /** El vigilante: si el reconocedor lleva demasiado sin dar señal, se rehace. Devuelve true si tuvo que rehacerlo. */
    boolean revisar() {
        if (parado || pausada || activo != this) return false;
        if (SystemClock.uptimeMillis() - latido < TRABADO_MS) return false;
        Registro.w(TAG, "escucha: el oído llevaba " + (SystemClock.uptimeMillis() - latido) / 1000 + " s sin dar señal; lo rehago");
        latido = SystemClock.uptimeMillis();
        ui.post(() -> { ui.removeCallbacks(otraVez); soltar(); ui.postDelayed(otraVez, 300); });
        return true;
    }

    private void escuchar() {
        if (pausada || escuchando || parado || activo != this) return;
        try {
            if (c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { sinMicro = 3; return; }
            if (oido == null) {
                boolean local = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(c);
                oido = local ? SpeechRecognizer.createOnDeviceSpeechRecognizer(c) : SpeechRecognizer.createSpeechRecognizer(c);
                oido.setRecognitionListener(this);
                Registro.i(TAG, "escucha: reconocimiento " + (local ? "en el teléfono" : "del servicio de voz"));
            }
            escuchando = true;
            latido = SystemClock.uptimeMillis();
            if (pruebaTrabado) { Registro.i(TAG, "prueba: el oído se queda trabado"); return; }
            if (pruebaSinMicro) { ui.postDelayed(() -> onError(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS), 300); return; }
            oido.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, c.getPackageName()));
            // El «no puedes usar el micrófono» llega enseguida. Si en unos segundos no llegó, el micrófono sí es de este oído
            ui.removeCallbacks(microSuyo);
            ui.postDelayed(microSuyo, 4000);
        } catch (Exception e) {
            escuchando = false;
            reintentar(5000);
        }
    }

    private void reintentar(long ms) {
        ui.removeCallbacks(otraVez);
        if (!pausada && !parado) ui.postDelayed(otraVez, ms);
    }

    @Override
    public void onResults(Bundle b) {
        escuchando = false;
        latido = SystemClock.uptimeMillis();
        sinMicro = 0;
        String dicho = PanelNexa.primero(b), orden = dicho.isEmpty() ? null : EscuchaNexa.orden(dicho);
        ManosNexa m = ManosNexa.viva;
        if (orden != null && m != null) {
            Registro.i(TAG, "escucha: oí «nexa»" + (orden.isEmpty() ? "" : " con una orden"));
            m.despertar(orden);
        }
        reintentar(orden != null ? 1500 : 250);
    }

    @Override
    public void onError(int e) {
        escuchando = false;
        latido = SystemClock.uptimeMillis();
        if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
            ui.removeCallbacks(microSuyo);
            // Pasa con el permiso quitado, y también con el permiso dado cuando Android no deja grabar a una app en
            // segundo plano. El ajuste no se toca: quien vigila decide si se oye desde otro lado y se lo dice a la persona.
            sinMicro++;
            if (sinMicro <= 3) Registro.w(TAG, "escucha: el micrófono no se dejó usar desde " + desde + " (" + sinMicro + ")");
            soltar();
            reintentar(sinMicro < 3 ? 2500 : pruebaSinMicro ? 3000 : 20000);
            return;
        }
        if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) sinMicro = 0;   // oyó, aunque nadie habló: el micrófono sí es suyo
        if (e == SpeechRecognizer.ERROR_CLIENT) soltar();
        boolean lento = e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || e == SpeechRecognizer.ERROR_SERVER || e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || e == SpeechRecognizer.ERROR_CLIENT || e >= 10;
        reintentar(lento ? 4000 : 250);
    }

    @Override public void onReadyForSpeech(Bundle b) { latido = SystemClock.uptimeMillis(); }
    @Override public void onBeginningOfSpeech() { latido = SystemClock.uptimeMillis(); }
    @Override public void onRmsChanged(float v) { latido = SystemClock.uptimeMillis(); }
    @Override public void onBufferReceived(byte[] b) { }
    @Override public void onEndOfSpeech() { latido = SystemClock.uptimeMillis(); }
    @Override public void onPartialResults(Bundle b) { }
    @Override public void onEvent(int t, Bundle b) { }
}
