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
    /** Solo para las pruebas: cada escucha termina sin voz y con el nivel del micrófono plano, como cuando Android entrega silencio. */
    static volatile boolean pruebaPlano;
    /** Solo para las pruebas: lo que contesta la sonda del micrófono («ceros» o «ruido»); null = se sondea de verdad. */
    static volatile String pruebaSonda;
    /** Solo para las pruebas: el reconocimiento «dentro del teléfono» existe pero contesta siempre este error (12 o 13 = falta el idioma). 0 = no se simula. */
    static volatile int pruebaErrorLocal;
    /** Solo para las pruebas: el reconocedor de voz del sistema contesta siempre este error (2 = sin red). 0 = no se simula. */
    static volatile int pruebaErrorSistema;
    /** Solo para las pruebas: el reconocedor oye bien y cada escucha termina sin voz a los pocos segundos, sea cual sea el del Android de prueba. */
    static volatile boolean pruebaSano;
    /** Escuchas seguidas con el nivel plano antes de sondear el micrófono. */
    private static final int PLANAS_PARA_SONDA = 3;

    private final Context c;
    final String desde;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SpeechRecognizer oido;
    private boolean escuchando, parado;
    private volatile long latido, sesionDesde;
    private volatile int sinMicro;
    // El micrófono tomado y sin oír (su reporte del 23 de diciembre: Android mostraba a Nexa usando el micrófono y ella no
    // respondía). Android no siempre niega el micrófono a una app en segundo plano: a veces se lo «deja» y le entrega puro
    // silencio. Se nota porque el nivel que informa el reconocedor no se mueve nunca; se confirma con una sonda corta.
    // El reconocimiento dentro del teléfono puede «estar» y no servir: sin el español descargado contesta un error de
    // idioma una y otra vez, con el micrófono a la vista como activo (sospecha principal de su reporte del 23 de diciembre:
    // la burbuja, que usa el reconocedor de voz del sistema, sí lo oía). Entonces se pasa al del sistema, como la burbuja.
    private boolean sinLocal, enTelefono;
    private int fallos;                       // errores seguidos que no son «nadie habló»
    private long canceladoEn;                 // cuándo se canceló la escucha a propósito (una pausa): el error que eso provoca no cuenta
    private volatile int ultimoError;
    private volatile long buenaEn;            // la última escucha que terminó bien, con voz o sin ella
    /** Lleva un rato en que ninguna escucha termina bien: aunque el micrófono aparezca activo, desde aquí no está oyendo. */
    boolean fallando() { return fallos >= 6 && SystemClock.uptimeMillis() - buenaEn > 45000; }
    /** El último error del reconocedor (0 si la última escucha terminó bien), para decir por qué no oye. */
    int ultimoError() { return ultimoError; }
    String reconocedor() { return enTelefono ? "dentro del teléfono" : "el del sistema"; }
    private static String idioma() {
        java.util.Locale tel = java.util.Locale.getDefault();
        return "es".equals(tel.getLanguage()) ? tel.toLanguageTag() : "es-US";
    }
    private void bien() { fallos = 0; ultimoError = 0; buenaEn = SystemClock.uptimeMillis(); }
    private float nivelMin, nivelMax;
    private int niveles, planas;
    private long sondaEn;
    private volatile boolean mudo;
    /** Desde aquí el micrófono solo entrega silencio (comprobado con la sonda): este oído no oye aunque Android lo muestre activo. */
    boolean mudo() { return mudo; }
    private final Runnable otraVez = this::escuchar;
    private final Runnable microSuyo = () -> { if (sinMicro > 0) Registro.i("ManosNexa", "escucha: el micrófono volvió a dejarse usar"); sinMicro = 0; };

    OidoClave(Context c, String desde) { this.c = c; this.desde = desde; }

    void empezar() {
        OidoClave otro = activo;
        if (otro != null && otro != this) otro.parar();
        activo = this;
        parado = false;
        sinMicro = 0;
        planas = 0; mudo = false;
        fallos = 0; ultimoError = 0; sinLocal = false;
        latido = buenaEn = SystemClock.uptimeMillis();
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
            if (si) { e.canceladoEn = SystemClock.uptimeMillis(); if (e.oido != null) { try { e.oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } } e.escuchando = false; }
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
        // Oyendo: cuenta desde que empezó esta escucha (el nivel del micrófono llega aunque el reconocedor esté trabado, así
        // que no sirve de señal). Sin oír: desde la última vez que dio señal.
        long quieto = SystemClock.uptimeMillis() - (escuchando ? sesionDesde : latido);
        if (quieto < TRABADO_MS) return false;
        Registro.w(TAG, "escucha: el oído llevaba " + quieto / 1000 + " s sin dar señal; lo rehago");
        latido = SystemClock.uptimeMillis();
        ui.post(() -> { ui.removeCallbacks(otraVez); soltar(); ui.postDelayed(otraVez, 300); });
        return true;
    }

    private void escuchar() {
        if (pausada || escuchando || parado || activo != this) return;
        try {
            if (c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { sinMicro = 3; return; }
            if (oido == null) {
                boolean local = !sinLocal && (pruebaErrorLocal > 0 || (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(c)));
                oido = local && Build.VERSION.SDK_INT >= 31 && pruebaErrorLocal == 0 ? SpeechRecognizer.createOnDeviceSpeechRecognizer(c) : SpeechRecognizer.createSpeechRecognizer(c);
                oido.setRecognitionListener(this);
                enTelefono = local;
                Registro.i(TAG, "escucha: reconocimiento " + (local ? "en el teléfono" : "del servicio de voz"));
            }
            escuchando = true;
            latido = sesionDesde = SystemClock.uptimeMillis();
            nivelMin = Float.MAX_VALUE; nivelMax = -Float.MAX_VALUE; niveles = 0;
            if (pruebaTrabado) { Registro.i(TAG, "prueba: el oído se queda trabado"); return; }
            if (pruebaErrorLocal > 0 && enTelefono) { final int e = pruebaErrorLocal; ui.postDelayed(() -> { if (escuchando) onError(e); }, 300); return; }
            if (pruebaErrorSistema > 0 && !enTelefono) { final int e = pruebaErrorSistema; ui.postDelayed(() -> { if (escuchando) onError(e); }, 300); return; }
            if (pruebaSano && !pruebaSinMicro && !pruebaPlano) { ui.postDelayed(() -> { if (escuchando) { niveles = 60; nivelMin = -2f; nivelMax = 4f; onError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT); } }, 3000); return; }
            if (pruebaPlano) { ui.postDelayed(() -> { if (!escuchando) return; niveles = 60; nivelMin = nivelMax = -2f; onError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT); }, 700); return; }
            if (pruebaSinMicro) { ui.postDelayed(() -> onError(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS), 300); return; }
            oido.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, idioma())          // en español siempre: sin esto, un teléfono en otro idioma nunca oiría «nexa»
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
        bien();
        String dicho = PanelNexa.primero(b), orden = dicho.isEmpty() ? null : EscuchaNexa.orden(dicho);
        if (!dicho.isEmpty()) oyeDeVerdad();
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
        if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
            if (fallos >= 6) Registro.i(TAG, "escucha: el reconocedor volvió a escuchar bien");
            bien();
            sinMicro = 0;   // Android no lo negó… pero puede estar entregando silencio
            if (niveles >= 20 && nivelMax - nivelMin < 0.01f) {
                planas++;
                long cada = pruebaSonda != null ? 4000 : 60000;
                if (planas >= PLANAS_PARA_SONDA && SystemClock.uptimeMillis() - sondaEn > cada) { sondear(); return; }
            } else if (niveles >= 20) oyeDeVerdad();
        }
        else if (pausada || (e == SpeechRecognizer.ERROR_CLIENT && SystemClock.uptimeMillis() - canceladoEn < 2000)) { /* la cancelación de una pausa: no es una falla */ }
        else {
            // Un error de verdad (idioma, red, servidor, ocupado…). Se anota cuando cambia, sin llenar el registro.
            if (e != ultimoError || fallos == 0) Registro.w(TAG, "escucha: el reconocedor (" + reconocedor() + ") contestó el error " + e + " desde " + desde);
            ultimoError = e;
            fallos++;
            boolean faltaIdioma = e == 12 || e == 13 || e == 14;      // idioma no soportado, no descargado, o no se pudo saber
            if (enTelefono && (faltaIdioma || fallos >= 3)) {
                Registro.w(TAG, "escucha: el reconocimiento dentro del teléfono no sirve aquí" + (faltaIdioma ? " (le falta el español)" : "") + "; paso al reconocedor de voz del sistema, el mismo de la burbuja");
                sinLocal = true;
                fallos = 0;
                soltar();
                reintentar(400);
                return;
            }
        }
        if (e == SpeechRecognizer.ERROR_CLIENT) soltar();
        boolean lento = e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || e == SpeechRecognizer.ERROR_SERVER || e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || e == SpeechRecognizer.ERROR_CLIENT || e >= 10;
        reintentar(lento ? 4000 : 250);
    }

    @Override public void onReadyForSpeech(Bundle b) { latido = SystemClock.uptimeMillis(); }
    @Override public void onBeginningOfSpeech() { latido = SystemClock.uptimeMillis(); }
    @Override public void onRmsChanged(float v) { niveles++; if (v < nivelMin) nivelMin = v; if (v > nivelMax) nivelMax = v; }

    private void oyeDeVerdad() {
        planas = 0;
        if (mudo) { mudo = false; Registro.i(TAG, "escucha: desde " + desde + " vuelve a llegar sonido"); }
    }

    // El nivel plano puede ser un cuarto en silencio de verdad. Para saberlo, entre una escucha y la siguiente se graba
    // menos de medio segundo sin guardarlo ni mandarlo a ningún lado: un micrófono real nunca entrega ceros exactos;
    // el silencio que Android le pone a una app sin permiso de fondo, sí.
    private void sondear() {
        sondaEn = SystemClock.uptimeMillis();
        new Thread(() -> {
            final int r = sonda();
            ui.post(() -> {
                if (parado || activo != this) return;
                if (r == 0) {
                    if (!mudo) Registro.w(TAG, "escucha: el micrófono aparece en uso, pero desde " + desde + " solo llega silencio");
                    mudo = true;
                } else if (r == 1) {
                    if (!mudo) Registro.i(TAG, "escucha: nivel plano, pero el micrófono sí entrega sonido: hay silencio alrededor");
                    oyeDeVerdad();
                }
                latido = SystemClock.uptimeMillis();
                reintentar(250);
            });
        }, "nexa-sonda").start();
    }

    /** 1 = llega sonido; 0 = ceros exactos; -1 = no se pudo sondear. */
    private int sonda() {
        String p = pruebaSonda;
        if (p != null) return "ceros".equals(p) ? 0 : 1;
        android.media.AudioRecord g = null;
        try {
            if (c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return -1;
            int hz = 16000, min = android.media.AudioRecord.getMinBufferSize(hz, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) return -1;
            g = new android.media.AudioRecord(android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION, hz, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 12800));
            if (g.getState() != android.media.AudioRecord.STATE_INITIALIZED) return -1;
            g.startRecording();
            if (g.getRecordingState() != android.media.AudioRecord.RECORDSTATE_RECORDING) return -1;
            short[] b = new short[1600];
            int leidas = 0;
            // los primeros instantes pueden venir en cero mientras el micrófono arranca: se mira hasta medio segundo
            for (int k = 0; k < 5; k++) {
                int n = g.read(b, 0, b.length);
                if (n <= 0) break;
                leidas += n;
                for (int i = 0; i < n; i++) if (b[i] != 0) return 1;
            }
            return leidas >= 3200 ? 0 : -1;
        } catch (Exception e) {
            return -1;
        } finally {
            if (g != null) { try { g.stop(); } catch (Exception ignorada) { /* no llegó a grabar */ } try { g.release(); } catch (Exception ignorada) { /* ya suelto */ } }
        }
    }
    @Override public void onBufferReceived(byte[] b) { }
    @Override public void onEndOfSpeech() { latido = SystemClock.uptimeMillis(); }
    @Override public void onPartialResults(Bundle b) { }
    @Override public void onEvent(int t, Bundle b) { }
}
